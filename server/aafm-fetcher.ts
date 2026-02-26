import * as https from "https";
import * as fs from "fs";
import * as path from "path";
import type { CMFFondo } from "./cmf-parser";
import { downloadFile as cmfDownload, parseTacExcel, getCMFData } from "./cmf-parser";

const AAFM_API_BASE = "https://api.dashboardffmm.abaqus.cl/api";
const PERSISTENT_CACHE_DIR = path.join(process.cwd(), ".cache");
const CACHE_JSON = path.join(PERSISTENT_CACHE_DIR, "aafm_fondos_parsed.json");
const STATS_CACHE_JSON = path.join(PERSISTENT_CACHE_DIR, "aafm_stats_cache.json");
const CMF_TAC_URL = "https://www.cmfchile.cl/portal/estadisticas/617/articles-91847_document_2.xlsx";
const CMF_TAC_CACHE = path.join("/tmp", "cmf_tac_fallback.xlsx");
const BATCH_SIZE = 5;

if (!fs.existsSync(PERSISTENT_CACHE_DIR)) {
  fs.mkdirSync(PERSISTENT_CACHE_DIR, { recursive: true });
}
const REQUEST_DELAY = 100;

let cachedData: CMFFondo[] | null = null;
let lastFetchTime = 0;
let scheduledRefreshTimer: NodeJS.Timeout | null = null;

interface CachedStatsEntry {
  tac: number | null;
  volatilidad: number | null;
  srri: number | null;
  indRarPond: number | null;
  performanceRating: number | null;
  fechaStats: string;
}

type StatsCache = Record<string, CachedStatsEntry>;

function loadStatsCache(): StatsCache {
  try {
    if (fs.existsSync(STATS_CACHE_JSON)) {
      return JSON.parse(fs.readFileSync(STATS_CACHE_JSON, "utf-8"));
    }
  } catch {}
  return {};
}

function saveStatsCache(cache: StatsCache): void {
  try {
    fs.writeFileSync(STATS_CACHE_JSON, JSON.stringify(cache));
  } catch (err) {
    console.warn("[AAFM] Failed to save stats cache:", err);
  }
}

interface AAFMFund {
  id: string;
  run: number;
  name: string;
  abbreviation: string;
  administrator: { id: string; run: number; name: string };
  category: string;
  fund_type: string;
  is_active: boolean;
  has_visible_share_classes: boolean;
  currency: string;
  net_worth: string | null;
  updated_at: string | null;
  operations_start_date: string | null;
  registration_number: string | null;
}

interface AAFMFundsList {
  funds: AAFMFund[];
  asset_managers: { id: string; name: string; run: number }[];
  fund_types: { code: string; description: string }[];
}

interface AAFMShareClassReturns {
  id: string;
  name: string;
  type: string | null;
  min_amount: string;
  is_institutional: boolean;
  predecessor_chain: string[];
  standard_periods_returns: {
    mtd: number | null;
    "3m": number | null;
    "6m": number | null;
    ytd: number | null;
    "1y": number | null;
    "3y": number | null;
    "5y": number | null;
  };
}

interface AAFMFundReturns {
  fund: {
    id: string;
    run: number;
    name: string;
    abbreviation: string;
    administrator: string;
    fund_type: string;
    currency: string;
  };
  standard_periods_returns: Record<string, string>;
  share_classes: AAFMShareClassReturns[];
}

interface AAFMShareClassStats {
  name: string;
  type: string;
  tac: string | null;
  is_institutional: boolean;
  min_amount: string;
  currency: string;
  srri: string | null;
  performance: string | null;
  rar: string | null;
  vol: string | null;
}

interface AAFMFundStats {
  run: number;
  name: string;
  currency: string;
  administrator: { id: string; run: number; name: string };
  share_classes: AAFMShareClassStats[];
  fund_type: string;
}

function fetchJSON<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        timeout: 30000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "application/json",
          Origin: "https://fondosmutuos.aafm.cl",
          Referer: "https://fondosmutuos.aafm.cl/",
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapCategoriaFromAAFM(fundType: string): string {
  if (!fundType) return "Otros";
  const f = fundType.toLowerCase();
  if (f.includes("money market") || f.includes("mercado monetario") || f.includes("corto plazo") || f.includes("< 90")) return "Money Market";
  if (f.includes("estructurado")) return "Estructurado";
  if (f.includes("accionario")) return "Accionario";
  if (f.includes("deuda") || f.includes("rf")) return "Deuda";
  if (f.includes("balanceado")) return "Balanceado";
  if (f.includes("inversionistas calificados")) return "Otros";
  return "Otros";
}

const EXTRA_CATEGORY_CODES: Record<string, string> = {
  "RF<365INT": "Deuda < 365 Dias Int.",
  "FDOICALNAC": "Inversionistas Calificados Nacional",
  "FDOACCNACO": "Accionario Nac. Otros",
  "FDOACCBRA": "Accionario Brasil",
  "FDOACCSECT": "Accionario Sectorial",
  "FDOACCEEME": "Accionario Europa Emergente",
  "FDOICALINT": "Inversionistas Calificados Internacional",
  "FDOACCGLO": "Accionario Global",
  "FDOACCEEUU": "Accionario EE.UU.",
  "FDOACCHI": "Accionario Chile",
  "FDORFNAC": "Deuda Nacional",
  "FDORFINT": "Deuda Internacional",
};

function mapTipoInversion(categoriaDetalle: string): "Nacional" | "Internacional" | "Money Market" | "Otros" {
  const c = categoriaDetalle.toLowerCase();
  if (c.includes("money market") || c.includes("mercado monetario") || c.includes("corto plazo") || c.includes("< 90")) return "Money Market";
  if (c.includes("internacional") || c.includes("global") || c.includes("eeuu") || c.includes("ee.uu") ||
      c.includes("europa") || c.includes("asia") || c.includes("emergente") || c.includes("desarrollado") ||
      c.includes("america latina") || c.includes("latam") || c.includes("brasil") || c.includes("sectorial") ||
      /\bint\b/.test(c) || /\bint\./.test(c)) return "Internacional";
  if (c.includes("nacional") || c.includes("chile") || /\bnac\b/.test(c) || /\bnac\./.test(c)) return "Nacional";
  return "Otros";
}

function mapCategoryCode(code: string, fundTypes: Map<string, string>): string {
  return fundTypes.get(code) || EXTRA_CATEGORY_CODES[code] || code || "Sin Categoria";
}

async function fetchAllFundsData(): Promise<CMFFondo[]> {
  console.log("[AAFM] Fetching fund list...");
  const fundsList = await fetchJSON<AAFMFundsList>(`${AAFM_API_BASE}/funds-list/`);

  const fundTypeMap = new Map<string, string>();
  for (const ft of fundsList.fund_types) {
    fundTypeMap.set(ft.code, ft.description);
  }

  const activeFunds = fundsList.funds.filter((f) => f.is_active && f.has_visible_share_classes);
  console.log(`[AAFM] Found ${activeFunds.length} active funds with series`);

  const latestUpdate = activeFunds.reduce((latest, f) => {
    const d = f.updated_at ? new Date(f.updated_at) : new Date(0);
    return d > latest ? d : latest;
  }, new Date(0));
  const dataDateStr = latestUpdate.getTime() > 0
    ? latestUpdate.toISOString().slice(0, 10).replace(/-/g, "")
    : new Date().toISOString().slice(0, 10).replace(/-/g, "");
  console.log(`[AAFM] Data date (from updated_at): ${dataDateStr}`);

  const allReturns = new Map<string, AAFMFundReturns>();
  const allStats = new Map<number, Map<string, AAFMShareClassStats>>();

  for (let i = 0; i < activeFunds.length; i += BATCH_SIZE) {
    const batch = activeFunds.slice(i, i + BATCH_SIZE);

    const returnsPromises = batch.map((fund) =>
      fetchJSON<AAFMFundReturns>(`${AAFM_API_BASE}/fund-series-returns/?fund_ids=${fund.id}`).catch((err) => {
        console.warn(`[AAFM] Failed to fetch returns for ${fund.name} (${fund.run}):`, err.message);
        return null;
      })
    );

    const statsQuery = batch.map((f) => `fund_ids=${f.id}`).join("&");
    const statsPromise = fetchJSON<AAFMFundStats[]>(`${AAFM_API_BASE}/funds-stats/?${statsQuery}&period=1Y`).catch(
      (err) => {
        console.warn(`[AAFM] Failed to fetch stats for batch starting at ${i}:`, err.message);
        return [] as AAFMFundStats[];
      }
    );

    const [returnsResults, statsResults] = await Promise.all([Promise.all(returnsPromises), statsPromise]);

    for (const ret of returnsResults) {
      if (ret) allReturns.set(ret.fund.id, ret);
    }

    for (const stat of statsResults) {
      const seriesMap = new Map<string, AAFMShareClassStats>();
      for (const sc of stat.share_classes) {
        seriesMap.set(sc.name, sc);
      }
      allStats.set(stat.run, seriesMap);
    }

    if (i + BATCH_SIZE < activeFunds.length) {
      await sleep(REQUEST_DELAY);
    }

    if ((i + BATCH_SIZE) % 50 === 0 || i + BATCH_SIZE >= activeFunds.length) {
      console.log(`[AAFM] Fetched ${Math.min(i + BATCH_SIZE, activeFunds.length)}/${activeFunds.length} funds`);
    }
  }

  let cmfTacMap = new Map<string, number>();
  console.log(`[AAFM] Stats from AAFM: ${allStats.size}/${activeFunds.length} funds. Fetching CMF TAC to complement...`);
  try {
    await cmfDownload(CMF_TAC_URL, CMF_TAC_CACHE);
    cmfTacMap = await parseTacExcel(CMF_TAC_CACHE);
    console.log(`[AAFM] CMF TAC complement: ${cmfTacMap.size} entries loaded`);
  } catch (tacErr: any) {
    console.warn("[AAFM] CMF TAC complement failed:", tacErr.message);
  }

  const previousStats = loadStatsCache();
  const updatedStats: StatsCache = { ...previousStats };
  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");

  let freshStatsCount = 0;
  let cachedStatsCount = 0;
  let cmfTacCount = 0;
  let skippedNoReturns = 0;

  const fondos: CMFFondo[] = [];

  for (const fund of activeFunds) {
    const returns = allReturns.get(fund.id);
    const statsMap = allStats.get(fund.run);
    const categoriaDetalle = returns?.fund.fund_type || mapCategoryCode(fund.category, fundTypeMap);

    if (!returns || returns.share_classes.length === 0) {
      continue;
    }

    for (const sc of returns.share_classes) {
      const serieName = sc.name;
      const stats = statsMap?.get(serieName);
      const r = sc.standard_periods_returns;
      const serieType = sc.type || "";

      const minAmountStr = sc.min_amount || stats?.min_amount;
      const minAmount = minAmountStr ? parseFloat(minAmountStr) : null;
      const minAmountMoneda = fund.currency || stats?.currency || "CLP";

      const patrimonioVal = fund.net_worth ? parseFloat(fund.net_worth) : null;
      const cacheKey = `${fund.run}-${serieName}`;

      let tacVal: number | null = null;
      let volVal: number | null = null;
      let srriVal: number | null = null;
      let rarVal: number | null = null;
      let perfVal: number | null = null;
      let statsDate: string | undefined = undefined;

      if (stats) {
        tacVal = stats.tac ? Math.round(parseFloat(stats.tac) * 100) / 100 : null;
        volVal = stats.vol ? Math.round(parseFloat(stats.vol) * 100) / 100 : null;
        srriVal = stats.srri ? parseInt(stats.srri, 10) : null;
        rarVal = stats.rar ? parseFloat(stats.rar) : null;
        const pf = stats.performance ? parseFloat(stats.performance) : null;
        perfVal = pf && !isNaN(pf) ? pf : null;
      }

      if (tacVal === null && cmfTacMap.size > 0) {
        const cmfTac = cmfTacMap.get(cacheKey);
        if (cmfTac !== undefined) {
          tacVal = Math.round(cmfTac * 100) / 100;
          cmfTacCount++;
        }
      }

      const hasAnyFreshStat = tacVal !== null || volVal !== null || srriVal !== null || rarVal !== null;

      if (hasAnyFreshStat) {
        freshStatsCount++;
        updatedStats[cacheKey] = {
          tac: tacVal,
          volatilidad: volVal,
          srri: srriVal,
          indRarPond: rarVal,
          performanceRating: perfVal,
          fechaStats: dataDateStr,
        };
      } else if (previousStats[cacheKey]) {
        cachedStatsCount++;
        const cached = previousStats[cacheKey];
        tacVal = cached.tac;
        volVal = cached.volatilidad;
        srriVal = cached.srri;
        rarVal = cached.indRarPond;
        perfVal = cached.performanceRating;
        statsDate = cached.fechaStats;
      }

      const hasAnyReturn = (r["mtd"] ?? null) !== null || (r["3m"] ?? null) !== null ||
        (r["6m"] ?? null) !== null || (r["ytd"] ?? null) !== null ||
        (r["1y"] ?? null) !== null || (r["3y"] ?? null) !== null || (r["5y"] ?? null) !== null;
      if (!hasAnyReturn) {
        skippedNoReturns++;
        continue;
      }

      fondos.push({
        id: cacheKey,
        foRun: fund.run,
        serie: serieName,
        nombre: returns.fund.name || fund.name.replace(/^FONDO MUTUO\s+/i, ""),
        agf: fund.administrator.name,
        categoria: mapCategoriaFromAAFM(categoriaDetalle),
        categoriaDetalle,
        claseInversionista: sc.is_institutional ? "Calificado" : (serieType === "APV" ? "APV" : "General"),
        serieDigital: false,
        fechaReporte: dataDateStr,
        moneda: fund.currency || stats?.currency || "CLP",
        rentMtd: r["mtd"] ?? null,
        rent3m: r["3m"] ?? null,
        rent6m: r["6m"] ?? null,
        rentYtd: r["ytd"] ?? null,
        rentNominal1a: r["1y"] ?? null,
        rentReal1a: null,
        rentNominal3a: r["3y"] ?? null,
        rentReal3a: null,
        rentNominal5a: r["5y"] ?? null,
        rentReal5a: null,
        rentNominal10a: null,
        rentReal10a: null,
        indRarPond: rarVal,
        tac: tacVal,
        volatilidad: volVal,
        srri: srriVal,
        performanceRating: perfVal,
        patrimonio: patrimonioVal && !isNaN(patrimonioVal) ? patrimonioVal : null,
        minAmount: minAmount,
        minAmountMoneda: minAmountMoneda,
        tipoInversion: mapTipoInversion(categoriaDetalle),
        fechaStats: statsDate,
        fechaInicio: fund.operations_start_date || null,
        tipoFondo: fund.fund_type || null,
        registroCMF: fund.registration_number || null,
      });
    }
  }

  saveStatsCache(updatedStats);
  console.log(`[AAFM] Stats: ${freshStatsCount} fresh, ${cachedStatsCount} from previous cache, ${cmfTacCount} TAC from CMF fallback`);
  if (skippedNoReturns > 0) {
    console.log(`[AAFM] Excluded ${skippedNoReturns} series with no return data (inactive)`);
  }

  return fondos;
}

function isWithinActiveWindow(): boolean {
  const chile = getChileTime();
  const h = chile.getHours();
  return h >= PEAK_START && h < MIDDAY_END;
}

let pendingFetch: Promise<CMFFondo[]> | null = null;

export async function getAAFMData(forceRefresh = false): Promise<CMFFondo[]> {
  if (!forceRefresh && cachedData) {
    return cachedData;
  }

  if (fs.existsSync(CACHE_JSON)) {
    try {
      const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
      cachedData = JSON.parse(jsonData);
      lastFetchTime = Date.now();
      console.log(`[AAFM] Loaded ${cachedData!.length} entries from cache`);
      return cachedData!;
    } catch {}
  }

  if (pendingFetch) {
    console.log("[AAFM] Fetch already in progress, waiting for result...");
    return pendingFetch;
  }

  if (!isWithinActiveWindow() && !forceRefresh) {
    console.log("[AAFM] Outside active window (9-13) and no cache available, fetching once...");
  }

  pendingFetch = (async () => {
    try {
      cachedData = await fetchAllFundsData();
      fs.writeFileSync(CACHE_JSON, JSON.stringify(cachedData));
      lastFetchTime = Date.now();
      console.log(`[AAFM] Fetched and cached ${cachedData.length} fund entries`);
      return cachedData;
    } catch (err) {
      console.error("[AAFM] Error fetching AAFM data:", err);

      if (fs.existsSync(CACHE_JSON)) {
        const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
        cachedData = JSON.parse(jsonData);
        lastFetchTime = Date.now();
        return cachedData!;
      }

      throw err;
    } finally {
      pendingFetch = null;
    }
  })();

  return pendingFetch;
}

function getChileTime(): Date {
  const now = new Date();
  const chileStr = now.toLocaleString("en-US", { timeZone: "America/Santiago" });
  return new Date(chileStr);
}

const PEAK_START = 9;
const PEAK_END = 11;
const MIDDAY_END = 13;
const PEAK_INTERVAL = 10 * 60 * 1000;
const MIDDAY_INTERVAL = 30 * 60 * 1000;

async function scheduledRefresh() {
  const chile = getChileTime();
  console.log(`[AAFM-Scheduler] Triggered refresh at ${chile.toLocaleString("es-CL")}`);

  try {
    const cmfData = await getCMFData(false);
    cachedData = cmfData;
    console.log(`[AAFM-Scheduler] Loaded ${cmfData.length} fund entries via CMF`);
  } catch (err: any) {
    console.error("[AAFM-Scheduler] CMF refresh failed:", err.message);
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

  if (h >= PEAK_START && h < PEAK_END) {
    delayMs = PEAK_INTERVAL;
    label = "10min (horario pico 9:00-11:00)";
  } else if (h >= PEAK_END && h < MIDDAY_END) {
    delayMs = MIDDAY_INTERVAL;
    label = "30min (horario medio 11:00-13:00)";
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

  console.log(`[AAFM-Scheduler] Next refresh in ${label} (Chile: ${h}:${String(m).padStart(2, "0")})`);
  scheduledRefreshTimer = setTimeout(scheduledRefresh, delayMs);
}

export function startScheduler() {
  const chile = getChileTime();
  const h = chile.getHours();
  console.log(`[AAFM-Scheduler] Started. Chile time: ${chile.toLocaleString("es-CL")}`);

  if (h >= PEAK_START && h < MIDDAY_END) {
    console.log(`[AAFM-Scheduler] Within active window (9-13), scheduling first refresh in 2min...`);
    scheduledRefreshTimer = setTimeout(scheduledRefresh, 2 * 60 * 1000);
  } else {
    console.log(`[AAFM-Scheduler] Outside active window, using cached data until 9:00`);
    scheduleNext();
  }
}
