import * as https from "https";
import * as fs from "fs";
import * as path from "path";
import type { CMFFondo } from "../lib/fondos-data";

const FI_API_BASE = "https://FI-API.replit.app";
const CACHE_JSON = path.join("/tmp", "ffmm_api_cache.json");
const CACHE_TTL = 60 * 60 * 1000;
const STALE_CACHE_TTL = 24 * 60 * 60 * 1000;

let cachedData: CMFFondo[] | null = null;
let cachedFechaCierre: string | null = null;
let lastFetchTime = 0;
let scheduledRefreshTimer: NodeJS.Timeout | null = null;

function fetchJSON<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        timeout: 60000,
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "application/json",
        },
      },
      (response) => {
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            fetchJSON<T>(redirectUrl).then(resolve).catch(reject);
            return;
          }
        }
        if (response.statusCode && response.statusCode >= 400) {
          reject(new Error(`HTTP ${response.statusCode} from ${url}`));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          try {
            const body = Buffer.concat(chunks).toString();
            resolve(JSON.parse(body));
          } catch (err) {
            reject(new Error(`Failed to parse JSON from ${url}`));
          }
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

interface FIFund {
  rut: string;
  name: string;
  administradora: string;
  tipo_fondo: string;
  categoria: string;
  categoria_descripcion: string;
  moneda: string;
  patrimonio: string | number | null;
  n_series: number;
  series: {
    serie: string;
    moneda: string;
    valor_cuota: number | null;
    fecha: string;
    patrimonio: number | string | null;
    aportantes: string;
  }[];
}

interface FIRentabilidadesResponse {
  fecha_cierre?: string;
  last_computed?: string;
  funds: Record<string, {
    rut: string;
    name: string;
    administradora: string;
    categoria: string;
    moneda: string;
    series: Record<string, {
      moneda: string;
      tipo: string;
      fecha_valor_cuota?: string;
      valor_cuota_actual?: number;
      rentabilidades: {
        MTD?: { valor: number | null };
        "3M"?: { valor: number | null };
        "6M"?: { valor: number | null };
        YTD?: { valor: number | null };
        "1A"?: { valor: number | null };
        "3A"?: { valor: number | null };
        "5A"?: { valor: number | null };
      };
      is_institutional: boolean;
      min_amount: string | null;
    }>;
  }>;
}

interface FIStatsResponse {
  funds: Record<string, {
    rut: string;
    name: string;
    series: Record<string, {
      tac: string | null;
      volatilidad: string | null;
      srri: string | null;
      rar: string | null;
      performance: string | null;
      tipo: string;
      is_institutional: boolean;
      min_amount: string | null;
      moneda: string;
    }>;
  }>;
}

function mapClaseInversionista(isInstitutional: boolean, tipo: string): string {
  if (isInstitutional) return "Calificado";
  if (tipo && tipo.toUpperCase() === "APV") return "APV";
  return "General";
}

function safeParseFloat(val: string | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = parseFloat(val);
  return isNaN(n) ? null : n;
}

function safeParseInt(val: string | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = parseInt(val, 10);
  return isNaN(n) ? null : n;
}

function roundTo2(val: number | null): number | null {
  if (val === null) return null;
  return Math.round(val * 100) / 100;
}

async function fetchAllFFMMData(): Promise<CMFFondo[]> {
  console.log("[FFMM] Fetching data from FI-API...");

  const [fundsResult, rentResult, statsResult] = await Promise.allSettled([
    fetchJSON<{ funds: Record<string, FIFund> }>(`${FI_API_BASE}/ffmm`),
    fetchJSON<FIRentabilidadesResponse & { last_computed?: string }>(`${FI_API_BASE}/ffmm/rentabilidades`),
    fetchJSON<FIStatsResponse>(`${FI_API_BASE}/ffmm/stats`),
  ]);

  const fundsResponse = fundsResult.status === "fulfilled" ? fundsResult.value : null;
  const rentResponse = rentResult.status === "fulfilled" ? rentResult.value : null;
  const statsResponse = statsResult.status === "fulfilled" ? statsResult.value : null;

  if (fundsResult.status === "rejected") console.warn("[FFMM] /ffmm failed:", (fundsResult.reason as Error).message);
  if (rentResult.status === "rejected") console.warn("[FFMM] /ffmm/rentabilidades failed:", (rentResult.reason as Error).message);
  if (statsResult.status === "rejected") console.warn("[FFMM] /ffmm/stats failed:", (statsResult.reason as Error).message);

  if (!fundsResponse?.funds || typeof fundsResponse.funds !== "object") {
    throw new Error("[FFMM] Cannot load fund data: /ffmm endpoint failed");
  }
  if (!rentResponse?.funds || typeof rentResponse.funds !== "object") {
    throw new Error("[FFMM] Cannot load fund data: /ffmm/rentabilidades endpoint failed");
  }

  const hasStats = statsResponse?.funds && typeof statsResponse.funds === "object";
  if (!hasStats) {
    console.warn("[FFMM] Stats endpoint unavailable — proceeding without TAC/volatility/SRRI data");
  }

  const fundsList = Object.values(fundsResponse.funds);
  const rentCount = Object.keys(rentResponse.funds).length;
  const statsCount = hasStats ? Object.keys(statsResponse!.funds).length : 0;
  console.log(`[FFMM] Received ${fundsList.length} funds, ${rentCount} with returns, ${statsCount} with stats`);

  if (fundsList.length === 0 && (rentCount > 0 || statsCount > 0)) {
    throw new Error(`[FFMM] API returned 0 funds but ${rentCount} returns/${statsCount} stats — likely transient error`);
  }

  let rentLastComputedDate = "";
  if (rentResponse?.last_computed) {
    const lc = rentResponse.last_computed;
    const dateMatch = lc.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateMatch) {
      rentLastComputedDate = `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`;
    }
  }

  if (rentResponse?.fecha_cierre) {
    console.log(`[FFMM] fecha_cierre from API (ignored, will derive from real data): ${rentResponse.fecha_cierre}`);
  }

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const fondos: CMFFondo[] = [];

  for (const fund of fundsList) {
    const rut = fund.rut;
    const foRun = parseInt(rut, 10);
    if (isNaN(foRun)) continue;

    const rentFund = rentResponse.funds[rut];
    const statsFund = hasStats ? statsResponse!.funds[rut] : undefined;
    const tipoFondoAPI = fund.tipo_fondo || "";
    const categoriaDescAPI = fund.categoria_descripcion || fund.categoria || "";
    const patrimonio = fund.patrimonio != null ? parseFloat(String(fund.patrimonio)) : null;

    const seriesFromFund = fund.series || [];
    const seriesFromRent = rentFund?.series || {};
    const seriesFromStats = statsFund?.series || {};

    const fundSerieFechaMap = new Map<string, string>();
    for (const s of seriesFromFund) {
      if (s.serie && s.fecha) fundSerieFechaMap.set(s.serie, s.fecha);
    }

    const allSerieNames = new Set<string>();
    for (const s of seriesFromFund) allSerieNames.add(s.serie);
    for (const sn of Object.keys(seriesFromRent)) allSerieNames.add(sn);
    for (const sn of Object.keys(seriesFromStats)) allSerieNames.add(sn);

    for (const serieName of allSerieNames) {
      const rent = seriesFromRent[serieName];
      const stats = seriesFromStats[serieName];

      const r = rent?.rentabilidades || {};
      const rentMtd = r.MTD?.valor ?? null;
      const rent3m = r["3M"]?.valor ?? null;
      const rent6m = r["6M"]?.valor ?? null;
      const rentYtd = r.YTD?.valor ?? null;
      const rent1a = r["1A"]?.valor ?? null;
      const rent3a = r["3A"]?.valor ?? null;
      const rent5a = r["5A"]?.valor ?? null;

      const hasAnyReturn = rentMtd !== null || rent3m !== null || rent6m !== null ||
        rentYtd !== null || rent1a !== null || rent3a !== null || rent5a !== null;
      if (!hasAnyReturn) continue;

      const tacVal = roundTo2(safeParseFloat(stats?.tac));
      const volVal = roundTo2(safeParseFloat(stats?.volatilidad));
      const srriVal = safeParseInt(stats?.srri);
      const rarVal = safeParseFloat(stats?.rar);
      const perfStr = stats?.performance;
      const perfVal = perfStr ? safeParseFloat(perfStr) : null;

      const isInstitutional = rent?.is_institutional ?? stats?.is_institutional ?? false;
      const tipo = rent?.tipo ?? stats?.tipo ?? "";

      const minAmountStr = rent?.min_amount ?? stats?.min_amount;
      const minAmount = minAmountStr ? parseFloat(minAmountStr) : null;

      const serieMoneda = rent?.moneda ?? stats?.moneda ?? fund.moneda ?? "CLP";
      const fundMoneda = fund.moneda || "CLP";

      const fechaValorCuotaRaw = rent?.fecha_valor_cuota || fundSerieFechaMap.get(serieName) || undefined;
      const valorCuotaActual = rent?.valor_cuota_actual ?? null;

      const cacheKey = `${foRun}-${serieName}`;

      fondos.push({
        id: cacheKey,
        foRun,
        serie: serieName,
        nombre: fund.name || "",
        agf: fund.administradora || rentFund?.administradora || "",
        categoria: tipoFondoAPI || "Otros",
        categoriaDetalle: categoriaDescAPI,
        claseInversionista: mapClaseInversionista(isInstitutional, tipo),
        serieDigital: false,
        fechaReporte: todayStr,
        fechaValorCuota: fechaValorCuotaRaw,
        valorCuotaActual: valorCuotaActual,
        moneda: fundMoneda,
        rentMtd,
        rent3m,
        rent6m,
        rentYtd,
        rentNominal1a: rent1a,
        rentReal1a: null,
        rentNominal3a: rent3a,
        rentReal3a: null,
        rentNominal5a: rent5a,
        rentReal5a: null,
        rentNominal10a: null,
        rentReal10a: null,
        indRarPond: rarVal,
        tac: tacVal,
        volatilidad: volVal,
        srri: srriVal,
        performanceRating: perfVal,
        patrimonio: patrimonio !== null && !isNaN(patrimonio) ? patrimonio : null,
        minAmount: minAmount !== null && !isNaN(minAmount) ? minAmount : null,
        minAmountMoneda: serieMoneda,
        tipoInversion: "Otros",
        fechaStats: undefined,
        fechaInicio: null,
        tipoFondo: null,
        registroCMF: null,
      });
    }
  }

  cachedFechaCierre = null;
  const serieDates = fondos
    .map(f => f.fechaValorCuota)
    .filter((d): d is string => !!d && d !== "");
  if (serieDates.length > 0) {
    const parseAnyDate = (d: string): number => {
      if (d.includes("/")) {
        const p = d.split("/");
        return new Date(+p[2], +p[1] - 1, +p[0]).getTime();
      }
      if (d.includes("-")) {
        return new Date(d).getTime();
      }
      if (d.length === 8) {
        return new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getTime();
      }
      return 0;
    };
    const toDMY = (d: string): string => {
      if (d.includes("/")) return d;
      if (d.includes("-")) {
        const p = d.split("-");
        return `${p[2]}/${p[1]}/${p[0]}`;
      }
      if (d.length === 8) {
        return `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;
      }
      return d;
    };
    serieDates.sort((a, b) => parseAnyDate(b) - parseAnyDate(a));
    cachedFechaCierre = toDMY(serieDates[0]);
    console.log(`[FFMM] fecha_cierre from real valor cuota data: ${cachedFechaCierre}`);
  }

  console.log(`[FFMM] Built ${fondos.length} fund-series entries`);
  return fondos;
}

function getChileTime(): Date {
  const now = new Date();
  const chileStr = now.toLocaleString("en-US", { timeZone: "America/Santiago" });
  return new Date(chileStr);
}

const PEAK_START = 9;
const MIDDAY_END = 13;
const REFRESH_INTERVAL = 30 * 60 * 1000;

function isWithinActiveWindow(): boolean {
  const chile = getChileTime();
  const h = chile.getHours();
  return h >= PEAK_START && h < MIDDAY_END;
}

export function getFechaCierre(): string | null {
  return cachedFechaCierre;
}

export async function getFFMMData(forceRefresh = false): Promise<CMFFondo[]> {
  if (!forceRefresh && cachedData && cachedData.length > 0 && (Date.now() - lastFetchTime < CACHE_TTL)) {
    return cachedData;
  }

  if (!forceRefresh && fs.existsSync(CACHE_JSON)) {
    try {
      const stat = fs.statSync(CACHE_JSON);
      const cacheAge = Date.now() - stat.mtimeMs;
      if (cacheAge < CACHE_TTL) {
        const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
        const parsed = JSON.parse(jsonData);
        const entries = Array.isArray(parsed) ? parsed : parsed?.data;
        if (Array.isArray(entries) && entries.length > 0) {
          cachedData = entries;
          if (!Array.isArray(parsed) && parsed?.fechaCierre) {
            cachedFechaCierre = parsed.fechaCierre;
          }
          lastFetchTime = Date.now();
          console.log(`[FFMM] Loaded ${cachedData!.length} entries from file cache (fechaCierre: ${cachedFechaCierre})`);
          return cachedData!;
        } else {
          console.warn(`[FFMM] File cache is empty, ignoring and fetching fresh data`);
        }
      }
    } catch {}
  }

  try {
    cachedData = await fetchAllFFMMData();
    lastFetchTime = Date.now();
    if (cachedData.length > 0) {
      fs.writeFileSync(CACHE_JSON, JSON.stringify({ data: cachedData, fechaCierre: cachedFechaCierre }));
    } else {
      console.warn("[FFMM] Fetched 0 entries, not overwriting cache file");
    }
    console.log(`[FFMM] Fetched and cached ${cachedData.length} fund entries from FI-API (fechaCierre: ${cachedFechaCierre})`);
    return cachedData;
  } catch (err) {
    console.error("[FFMM] Error fetching FI-API data:", err);

    if (fs.existsSync(CACHE_JSON)) {
      try {
        const stat = fs.statSync(CACHE_JSON);
        const cacheAge = Date.now() - stat.mtimeMs;
        if (cacheAge < STALE_CACHE_TTL) {
          const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
          const parsed = JSON.parse(jsonData);
          const entries = Array.isArray(parsed) ? parsed : parsed?.data;
          if (Array.isArray(entries) && entries.length > 0) {
            cachedData = entries;
            if (!Array.isArray(parsed) && parsed?.fechaCierre) {
              cachedFechaCierre = parsed.fechaCierre;
            }
            lastFetchTime = Date.now();
            const ageMin = Math.round(cacheAge / 60000);
            console.log(`[FFMM] Falling back to stale file cache (${cachedData!.length} entries, ${ageMin}min old, fechaCierre: ${cachedFechaCierre})`);
            return cachedData!;
          }
        }
      } catch {}
    }

    if (cachedData) return cachedData;
    throw err;
  }
}

async function scheduledRefresh() {
  const chile = getChileTime();
  console.log(`[FFMM-Scheduler] Triggered refresh at ${chile.toLocaleString("es-CL")}`);
  try {
    cachedData = await fetchAllFFMMData();
    fs.writeFileSync(CACHE_JSON, JSON.stringify({ data: cachedData, fechaCierre: cachedFechaCierre }));
    lastFetchTime = Date.now();
    console.log(`[FFMM-Scheduler] Refreshed ${cachedData.length} fund entries (fechaCierre: ${cachedFechaCierre})`);
  } catch (err: any) {
    console.error("[FFMM-Scheduler] Refresh failed:", err.message);
  }
  scheduleNext();
}

function scheduleNext() {
  if (scheduledRefreshTimer) clearTimeout(scheduledRefreshTimer);

  const chile = getChileTime();
  const h = chile.getHours();
  const m = chile.getMinutes();

  let delayMs: number;
  let label: string;

  if (h >= PEAK_START && h < MIDDAY_END) {
    delayMs = REFRESH_INTERVAL;
    label = "30min (horario activo 9:00-13:00)";
  } else if (h < PEAK_START) {
    const target = new Date(chile);
    target.setHours(PEAK_START, 0, 0, 0);
    delayMs = target.getTime() - chile.getTime();
    label = `${(delayMs / 60000).toFixed(0)}min (esperando hasta las 9:00)`;
  } else {
    const nextMorning = new Date(chile);
    nextMorning.setDate(nextMorning.getDate() + 1);
    nextMorning.setHours(PEAK_START, 0, 0, 0);
    delayMs = nextMorning.getTime() - chile.getTime();
    label = `${(delayMs / 3600000).toFixed(1)}h (sin llamadas hasta mañana 9:00)`;
  }

  console.log(`[FFMM-Scheduler] Next refresh in ${label} (Chile: ${h}:${String(m).padStart(2, "0")})`);
  scheduledRefreshTimer = setTimeout(scheduledRefresh, delayMs) as unknown as NodeJS.Timeout;
}

export function startScheduler() {
  const chile = getChileTime();
  const h = chile.getHours();
  console.log(`[FFMM-Scheduler] Started. Chile time: ${chile.toLocaleString("es-CL")}`);

  if (h >= PEAK_START && h < MIDDAY_END) {
    console.log(`[FFMM-Scheduler] Within active window (9-13), refreshing now...`);
    scheduledRefresh();
  } else {
    console.log(`[FFMM-Scheduler] Outside active window, loading initial data...`);
    getFFMMData().then((data) => {
      console.log(`[FFMM-Scheduler] Initial load: ${data.length} fund entries`);
    }).catch((err: any) => {
      console.error(`[FFMM-Scheduler] Initial load failed: ${err.message}`);
    });
    scheduleNext();
  }
}

export function getAGFList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.agf))].sort();
}

export function getCategoriaList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.categoria))].sort();
}

export function getCategoriaDetalleList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.categoriaDetalle))].sort();
}

export function getMonedaList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.moneda))].sort();
}
