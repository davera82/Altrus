import fs from "fs";
import path from "path";

const FI_API_BASE = "https://FI-API.replit.app";
const RETURNS_CACHE_PATH = path.join("/tmp", "fi_returns_cache.json");
const CACHE_MAX_AGE = 2 * 60 * 60 * 1000;

export interface FIFundReturns {
  rut: string;
  series: FISerieReturn[];
  updatedAt: number;
  lastComputed: string | null;
}

export interface FIPeriodDates {
  fechaInicio: string;
  fechaFin: string;
}

export interface FISerieReturn {
  serie: string;
  moneda: string;
  lastDate: string;
  valorCuota: number | null;
  rentMtd: number | null;
  rentMtdPrecio: number | null;
  rent3m: number | null;
  rent3mPrecio: number | null;
  rent6m: number | null;
  rent6mPrecio: number | null;
  rentYtd: number | null;
  rentYtdPrecio: number | null;
  rent1a: number | null;
  rent1aPrecio: number | null;
  rent3a: number | null;
  rent3aPrecio: number | null;
  rent5a: number | null;
  rent5aPrecio: number | null;
  periodDates?: Record<string, FIPeriodDates>;
}

interface ReturnsCacheData {
  timestamp: number;
  returns: Record<string, FIFundReturns>;
}

let returnsCache: Record<string, FIFundReturns> = {};

function stripCheckDigit(rut: string): string {
  const idx = rut.indexOf("-");
  return idx > 0 ? rut.substring(0, idx) : rut;
}

function toPercent(v: any): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && v.valor !== undefined) {
    return Math.round(v.valor * 10000) / 100;
  }
  if (typeof v === "number") return Math.round(v * 10000) / 100;
  return null;
}

function toPrecioPercent(v: any): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && v.valor_precio !== undefined) {
    return Math.round(v.valor_precio * 10000) / 100;
  }
  return null;
}

function mapApiReturns(apiData: any, rut: string): FIFundReturns | null {
  const fund = apiData.fund;
  if (!fund || !fund.series) return null;

  const seriesMap: Record<string, any> = fund.series;
  const seriesReturns: FISerieReturn[] = [];

  for (const [serieName, serieData] of Object.entries(seriesMap)) {
    const sd = serieData as any;
    const r = sd.rentabilidades || {};

    const periodDates: Record<string, FIPeriodDates> = {};
    const periodKeys = ["MTD", "3M", "6M", "YTD", "1A", "3A", "5A"];
    for (const pk of periodKeys) {
      const p = r[pk];
      if (p && typeof p === "object" && p.fecha_inicio && p.fecha_fin) {
        periodDates[pk] = { fechaInicio: p.fecha_inicio, fechaFin: p.fecha_fin };
      }
    }

    seriesReturns.push({
      serie: serieName,
      moneda: sd.moneda || "",
      lastDate: sd.fecha_valor_cuota || "",
      valorCuota: sd.valor_cuota_actual ?? null,
      rentMtd: toPercent(r.MTD),
      rentMtdPrecio: toPrecioPercent(r.MTD),
      rent3m: toPercent(r["3M"]),
      rent3mPrecio: toPrecioPercent(r["3M"]),
      rent6m: toPercent(r["6M"]),
      rent6mPrecio: toPrecioPercent(r["6M"]),
      rentYtd: toPercent(r.YTD),
      rentYtdPrecio: toPrecioPercent(r.YTD),
      rent1a: toPercent(r["1A"]),
      rent1aPrecio: toPrecioPercent(r["1A"]),
      rent3a: toPercent(r["3A"]),
      rent3aPrecio: toPrecioPercent(r["3A"]),
      rent5a: toPercent(r["5A"]),
      rent5aPrecio: toPrecioPercent(r["5A"]),
      periodDates: Object.keys(periodDates).length > 0 ? periodDates : undefined,
    });
  }

  if (seriesReturns.length === 0) return null;

  return {
    rut,
    series: seriesReturns,
    updatedAt: Date.now(),
    lastComputed: apiData.last_computed || null,
  };
}

export async function fetchReturnsForRut(rut: string): Promise<FIFundReturns | null> {
  const numericRut = stripCheckDigit(rut);
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    const res = await fetch(`${FI_API_BASE}/rentabilidades/${numericRut}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    const result = mapApiReturns(data, rut);
    if (result) {
      returnsCache[rut] = result;
      saveReturnsCacheToDisk();
    }
    return result;
  } catch (err: any) {
    console.error(`[FI-Returns] Error fetching returns for ${rut}:`, err.message);
    return null;
  }
}

function loadReturnsCacheFromDisk(): ReturnsCacheData | null {
  try {
    if (fs.existsSync(RETURNS_CACHE_PATH)) {
      const raw = fs.readFileSync(RETURNS_CACHE_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch {}
  return null;
}

function saveReturnsCacheToDisk() {
  try {
    const data: ReturnsCacheData = { timestamp: Date.now(), returns: returnsCache };
    fs.writeFileSync(RETURNS_CACHE_PATH, JSON.stringify(data));
  } catch (err: any) {
    console.error("[FI-Returns] Error saving cache:", err.message);
  }
}

export function getFIReturns(): Record<string, FIFundReturns> {
  return returnsCache;
}

export function getFIReturnsByRut(rut: string): FIFundReturns | null {
  return returnsCache[rut] || null;
}

export function isComputeInProgress(): boolean {
  return batchFetchInProgress;
}

let batchFetchInProgress = false;
let lastBatchFetch = 0;
const BATCH_COOLDOWN = 30 * 60 * 1000;

// Parse DD/MM/YYYY → milliseconds for comparison
function parseFechaDMY(dateStr: string): number {
  const parts = dateStr.split("/");
  if (parts.length !== 3) return 0;
  return new Date(+parts[2], +parts[1] - 1, +parts[0]).getTime();
}

// Sentinel: fetch the true latest fecha from 3 liquid FI funds via individual CMF endpoint.
// The bulk /rentabilidades may be stale; /valor-cuota/{rut} is updated every 30 min 09-13h.
const SENTINEL_FI_RUTS = ["7010", "7015", "7252"];
async function fetchSentinelFIFecha(): Promise<string | null> {
  const results = await Promise.allSettled(
    SENTINEL_FI_RUTS.map(async (rut) => {
      const res = await fetch(`${FI_API_BASE}/valor-cuota/${rut}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return null;
      const data = await res.json() as { series?: { serie: string; entries?: { fecha: string; valor_libro: number }[] }[] };
      let latest: string | null = null;
      for (const s of (data.series || [])) {
        for (const entry of (s.entries || [])) {
          if (entry.fecha && entry.valor_libro > 0) {
            if (!latest || parseFechaDMY(entry.fecha) > parseFechaDMY(latest)) {
              latest = entry.fecha;
            }
          }
        }
      }
      return latest;
    })
  );
  let best: string | null = null;
  for (const r of results) {
    if (r.status === "fulfilled" && r.value) {
      if (!best || parseFechaDMY(r.value) > parseFechaDMY(best)) best = r.value;
    }
  }
  if (best) console.log(`[FI-Returns] Sentinel fecha from individual endpoints: ${best}`);
  return best;
}

// Auto-refresh: trigger POST /admin/refresh on the upstream FI-API when its data is stale
const UPSTREAM_STALE_THRESHOLD = 16 * 60 * 60 * 1000; // 16 hours = more than 1 business day
const UPSTREAM_REFRESH_COOLDOWN = 4 * 60 * 60 * 1000; // don't spam: max once every 4h
let lastUpstreamRefreshTriggered = 0;

async function triggerUpstreamRefreshIfStale(lastComputedIso: string | undefined) {
  if (!lastComputedIso) return;
  const computedAt = new Date(lastComputedIso).getTime();
  if (isNaN(computedAt)) return;
  const age = Date.now() - computedAt;
  const cooldownOk = Date.now() - lastUpstreamRefreshTriggered > UPSTREAM_REFRESH_COOLDOWN;
  if (age > UPSTREAM_STALE_THRESHOLD && cooldownOk) {
    const ageH = (age / 3600000).toFixed(1);
    console.log(`[FI-Returns] Upstream data is ${ageH}h old (last_computed: ${lastComputedIso}). Triggering admin/refresh...`);
    lastUpstreamRefreshTriggered = Date.now();
    try {
      const res = await fetch(`${FI_API_BASE}/admin/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      const body = await res.json().catch(() => ({}));
      console.log(`[FI-Returns] admin/refresh response (${res.status}):`, body.status || body.message || "ok");
    } catch (err: any) {
      console.warn(`[FI-Returns] admin/refresh failed:`, err.message);
    }
  }
}

export async function fetchAllFIReturns(): Promise<number> {
  if (batchFetchInProgress) return Object.keys(returnsCache).length;
  if (Date.now() - lastBatchFetch < BATCH_COOLDOWN && Object.keys(returnsCache).length > 100) {
    return Object.keys(returnsCache).length;
  }
  batchFetchInProgress = true;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(`${FI_API_BASE}/rentabilidades`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);
    if (!res.ok) {
      console.error(`[FI-Returns] Batch fetch failed: ${res.status}`);
      return Object.keys(returnsCache).length;
    }
    const data = await res.json();
    // Fire-and-forget: refresh upstream if its data is stale
    triggerUpstreamRefreshIfStale(data.last_computed).catch(() => {});
    const funds = data.funds || {};
    let count = 0;
    for (const [numericRut, fundData] of Object.entries(funds)) {
      const fd = fundData as any;
      const rut = fd.rut || numericRut;
      const mapped = mapApiReturns({ fund: fd, last_computed: data.last_computed }, rut);
      if (mapped) {
        // Never let lastDate go backwards for any series
        const existing = returnsCache[rut];
        if (existing) {
          for (const newSerie of mapped.series) {
            const existingSerie = existing.series.find((s) => s.serie === newSerie.serie);
            if (existingSerie?.lastDate && newSerie.lastDate && newSerie.lastDate < existingSerie.lastDate) {
              newSerie.lastDate = existingSerie.lastDate;
            }
          }
        }
        returnsCache[rut] = mapped;
        count++;
      }
    }
    lastBatchFetch = Date.now();

    // Refresh stale fechas via sentinel: the bulk /rentabilidades fecha_valor_cuota
    // may lag behind CMF. /valor-cuota/{rut} individual endpoints have fresher data.
    if (count > 0) {
      const sentinelFecha = await fetchSentinelFIFecha().catch(() => null);
      if (sentinelFecha) {
        // Identify "stale" dates: dates shared by >100 series = bulk computation cutoff
        const dateCount: Record<string, number> = {};
        for (const ret of Object.values(returnsCache)) {
          for (const s of ret.series) {
            if (s.lastDate) dateCount[s.lastDate] = (dateCount[s.lastDate] || 0) + 1;
          }
        }
        const staleDates = new Set(
          Object.entries(dateCount).filter(([, c]) => c > 100).map(([d]) => d)
        );
        let updateCount = 0;
        for (const ret of Object.values(returnsCache)) {
          for (const s of ret.series) {
            if (staleDates.has(s.lastDate) && parseFechaDMY(sentinelFecha) > parseFechaDMY(s.lastDate)) {
              s.lastDate = sentinelFecha;
              updateCount++;
            }
          }
        }
        if (updateCount > 0) {
          console.log(`[FI-Returns] Sentinel updated ${updateCount} stale series dates → ${sentinelFecha}`);
        }
      }
    }

    // Only persist to disk if we got a meaningful number of funds — protects against
    // partial responses during upstream re-indexing overwriting a good cache.
    const MIN_FUNDS_TO_SAVE = 100;
    if (count >= MIN_FUNDS_TO_SAVE) {
      saveReturnsCacheToDisk();
    } else {
      console.warn(`[FI-Returns] Batch returned only ${count} funds — skipping disk write to protect existing cache`);
    }
    console.log(`[FI-Returns] Batch fetched ${count} funds' returns`);
    return count;
  } catch (err: any) {
    console.error(`[FI-Returns] Batch fetch error: ${err.message}`);
    return Object.keys(returnsCache).length;
  } finally {
    batchFetchInProgress = false;
  }
}

export interface FIRankedFund {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  categoriaAcafi: string;
  currency: string;
  bestRentMtd: number | null;
  bestRent3m: number | null;
  bestRent6m: number | null;
  bestRentYtd: number | null;
  bestRent1a: number | null;
  bestRent3a: number | null;
  bestRent5a: number | null;
  bestRentMtdPrecio: number | null;
  bestRent3mPrecio: number | null;
  bestRent6mPrecio: number | null;
  bestRentYtdPrecio: number | null;
  bestRent1aPrecio: number | null;
  bestRent3aPrecio: number | null;
  bestRent5aPrecio: number | null;
  nSeries: number;
}

function bestVal(series: FISerieReturn[], field: keyof FISerieReturn): number | null {
  let best: number | null = null;
  for (const s of series) {
    const v = s[field] as number | null;
    if (v !== null && (best === null || v > best)) best = v;
  }
  return best;
}

export function buildFIRanking(fiFunds: any[]): FIRankedFund[] {
  const ranked: FIRankedFund[] = [];
  for (const fund of fiFunds) {
    const ret = returnsCache[fund.rut];
    if (!ret || ret.series.length === 0) continue;
    ranked.push({
      rut: fund.rut,
      name: fund.name,
      administradora: fund.administradora,
      tipo: fund.tipo || "",
      categoriaAcafi: fund.categoriaAcafi || "",
      currency: fund.currency || "CLP",
      bestRentMtd: bestVal(ret.series, "rentMtd"),
      bestRent3m: bestVal(ret.series, "rent3m"),
      bestRent6m: bestVal(ret.series, "rent6m"),
      bestRentYtd: bestVal(ret.series, "rentYtd"),
      bestRent1a: bestVal(ret.series, "rent1a"),
      bestRent3a: bestVal(ret.series, "rent3a"),
      bestRent5a: bestVal(ret.series, "rent5a"),
      bestRentMtdPrecio: bestVal(ret.series, "rentMtdPrecio"),
      bestRent3mPrecio: bestVal(ret.series, "rent3mPrecio"),
      bestRent6mPrecio: bestVal(ret.series, "rent6mPrecio"),
      bestRentYtdPrecio: bestVal(ret.series, "rentYtdPrecio"),
      bestRent1aPrecio: bestVal(ret.series, "rent1aPrecio"),
      bestRent3aPrecio: bestVal(ret.series, "rent3aPrecio"),
      bestRent5aPrecio: bestVal(ret.series, "rent5aPrecio"),
      nSeries: fund.nSeries || ret.series.length,
    });
  }
  return ranked;
}

// Returns the most recent last_computed ISO string found in the in-memory cache
function getLatestLastComputed(): string | undefined {
  let latest: string | undefined;
  for (const entry of Object.values(returnsCache)) {
    if (entry.lastComputed) {
      if (!latest || entry.lastComputed > latest) latest = entry.lastComputed;
    }
  }
  return latest;
}

export function initFIReturns() {
  const cached = loadReturnsCacheFromDisk();
  if (cached) {
    const age = Date.now() - cached.timestamp;
    // Always load from disk even if stale — prevents empty returnsCache on startup
    returnsCache = cached.returns;
    const count = Object.keys(returnsCache).length;
    if (age < CACHE_MAX_AGE) {
      console.log(`[FI-Returns] Loaded ${count} cached returns (age: ${(age / 3600000).toFixed(1)}h)`);
    } else {
      console.log(`[FI-Returns] Loaded ${count} stale cached returns (${(age / 3600000).toFixed(1)}h old), will refresh on next request`);
    }
  }

  // On startup: check if upstream FI-API data is stale and trigger refresh if needed
  const lastComputed = getLatestLastComputed();
  if (lastComputed) {
    triggerUpstreamRefreshIfStale(lastComputed).catch(() => {});
  }

  // Periodic check every 4 hours: ensure upstream doesn't drift stale while server is running
  setInterval(() => {
    const lc = getLatestLastComputed();
    if (lc) {
      triggerUpstreamRefreshIfStale(lc).catch(() => {});
    }
  }, 4 * 60 * 60 * 1000);
}
