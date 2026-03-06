import * as https from "https";
import * as fs from "fs";
import * as path from "path";
import type { CMFFondo } from "../lib/fondos-data";

const FI_API_BASE = "https://FI-API.replit.app";
const CACHE_JSON = path.join("/tmp", "ffmm_api_cache.json");
const CACHE_TTL = 60 * 60 * 1000;

let cachedData: CMFFondo[] | null = null;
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
  categoria: string;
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
  funds: Record<string, {
    rut: string;
    name: string;
    administradora: string;
    categoria: string;
    moneda: string;
    series: Record<string, {
      moneda: string;
      tipo: string;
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

function mapCategoriaFromFI(categoria: string): string {
  if (!categoria) return "Otros";
  const c = categoria.toLowerCase();
  if (c.includes("< 90") || c.includes("money market") || c.includes("mercado monetario") || c.includes("corto plazo")) return "Money Market";
  if (c.includes("deuda") || c.includes("rf")) return "Deuda";
  if (c.includes("estructurado")) return "Estructurado";
  if (c === "capitalización" || c.includes("accionario")) return "Accionario";
  if (c === "mixto" || c.includes("balanceado")) return "Balanceado";
  if (c === "libre inversión") return "Libre Inversión";
  if (c.includes("inv. calificados") || c.includes("inversionistas calificados")) return "Inv. Calificados";
  return "Otros";
}

function mapTipoInversion(categoriaDetalle: string, fundName: string): "Nacional" | "Internacional" | "Money Market" | "Otros" {
  const c = categoriaDetalle.toLowerCase();
  const n = fundName.toLowerCase();
  if (c.includes("< 90") || c.includes("money market") || c.includes("mercado monetario") || c.includes("corto plazo")) return "Money Market";

  const intlKeywords = ["internacional", "global", "eeuu", "ee.uu", "europa", "asia",
    "emergente", "desarrollado", "america latina", "latam", "brasil", "sectorial",
    "emerging", "world", "japan", "china", "india", "us equity", "s&p"];
  const naclKeywords = ["nacional", "chile", "chileno", "chilena", "local"];

  for (const kw of intlKeywords) {
    if (c.includes(kw) || n.includes(kw)) return "Internacional";
  }
  if (/\bint\b/.test(c) || /\bint\./.test(c) || /\bint\b/.test(n) || /\bint\./.test(n)) return "Internacional";

  for (const kw of naclKeywords) {
    if (c.includes(kw) || n.includes(kw)) return "Nacional";
  }
  if (/\bnac\b/.test(c) || /\bnac\./.test(c) || /\bnac\b/.test(n) || /\bnac\./.test(n)) return "Nacional";

  if (c.includes("deuda") || c.includes("< 365") || c.includes("> 365")) return "Nacional";

  return "Otros";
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

  const [fundsResponse, rentResponse, statsResponse] = await Promise.all([
    fetchJSON<{ funds: Record<string, FIFund> }>(`${FI_API_BASE}/ffmm`),
    fetchJSON<FIRentabilidadesResponse>(`${FI_API_BASE}/ffmm/rentabilidades`),
    fetchJSON<FIStatsResponse>(`${FI_API_BASE}/ffmm/stats`),
  ]);

  if (!fundsResponse?.funds || typeof fundsResponse.funds !== "object") {
    throw new Error("[FFMM] Invalid response from /ffmm: missing 'funds' object");
  }
  if (!rentResponse?.funds || typeof rentResponse.funds !== "object") {
    throw new Error("[FFMM] Invalid response from /ffmm/rentabilidades: missing 'funds' object");
  }
  if (!statsResponse?.funds || typeof statsResponse.funds !== "object") {
    throw new Error("[FFMM] Invalid response from /ffmm/stats: missing 'funds' object");
  }

  const fundsList = Object.values(fundsResponse.funds);
  console.log(`[FFMM] Received ${fundsList.length} funds, ${Object.keys(rentResponse.funds).length} with returns, ${Object.keys(statsResponse.funds).length} with stats`);

  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const fondos: CMFFondo[] = [];

  for (const fund of fundsList) {
    const rut = fund.rut;
    const foRun = parseInt(rut, 10);
    if (isNaN(foRun)) continue;

    const rentFund = rentResponse.funds[rut];
    const statsFund = statsResponse.funds[rut];
    const categoriaDetalle = fund.categoria || "";
    const patrimonio = fund.patrimonio != null ? parseFloat(String(fund.patrimonio)) : null;

    const seriesFromFund = fund.series || [];
    const seriesFromRent = rentFund?.series || {};
    const seriesFromStats = statsFund?.series || {};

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

      const cacheKey = `${foRun}-${serieName}`;

      fondos.push({
        id: cacheKey,
        foRun,
        serie: serieName,
        nombre: fund.name || "",
        agf: fund.administradora || rentFund?.administradora || "",
        categoria: mapCategoriaFromFI(categoriaDetalle),
        categoriaDetalle,
        claseInversionista: mapClaseInversionista(isInstitutional, tipo),
        serieDigital: false,
        fechaReporte: todayStr,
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
        tipoInversion: mapTipoInversion(categoriaDetalle, fund.name || ""),
        fechaStats: undefined,
        fechaInicio: null,
        tipoFondo: null,
        registroCMF: null,
      });
    }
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

export async function getFFMMData(forceRefresh = false): Promise<CMFFondo[]> {
  if (!forceRefresh && cachedData && (Date.now() - lastFetchTime < CACHE_TTL)) {
    return cachedData;
  }

  if (!forceRefresh && fs.existsSync(CACHE_JSON)) {
    try {
      const stat = fs.statSync(CACHE_JSON);
      if (Date.now() - stat.mtimeMs < CACHE_TTL) {
        const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
        cachedData = JSON.parse(jsonData);
        lastFetchTime = Date.now();
        console.log(`[FFMM] Loaded ${cachedData!.length} entries from file cache`);
        return cachedData!;
      }
    } catch {}
  }

  try {
    cachedData = await fetchAllFFMMData();
    fs.writeFileSync(CACHE_JSON, JSON.stringify(cachedData));
    lastFetchTime = Date.now();
    console.log(`[FFMM] Fetched and cached ${cachedData.length} fund entries from FI-API`);
    return cachedData;
  } catch (err) {
    console.error("[FFMM] Error fetching FI-API data:", err);

    if (fs.existsSync(CACHE_JSON)) {
      try {
        const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
        cachedData = JSON.parse(jsonData);
        lastFetchTime = Date.now();
        console.log(`[FFMM] Falling back to file cache (${cachedData!.length} entries)`);
        return cachedData!;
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
    fs.writeFileSync(CACHE_JSON, JSON.stringify(cachedData));
    lastFetchTime = Date.now();
    console.log(`[FFMM-Scheduler] Refreshed ${cachedData.length} fund entries`);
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
    console.log(`[FFMM-Scheduler] Outside active window, using cached data until 9:00`);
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
