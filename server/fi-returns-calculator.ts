import fs from "fs";
import path from "path";

const FI_API_BASE = "https://FI-API.replit.app";
const RETURNS_CACHE_PATH = path.join("/tmp", "fi_returns_cache.json");
const CACHE_MAX_AGE = 6 * 60 * 60 * 1000;
const CONCURRENCY = 3;
const BATCH_DELAY = 800;
const REQUEST_TIMEOUT = 90000;

export interface FIFundReturns {
  rut: string;
  series: FISerieReturn[];
  updatedAt: number;
}

export interface FISerieReturn {
  serie: string;
  moneda: string;
  lastDate: string;
  rentMtd: number | null;
  rent3m: number | null;
  rent6m: number | null;
  rentYtd: number | null;
  rent1a: number | null;
  rent3a: number | null;
  rent5a: number | null;
}

interface ReturnsCacheData {
  timestamp: number;
  returns: Record<string, FIFundReturns>;
}

interface ValorCuotaEntry {
  fecha: string;
  valor_libro: number;
  valor_economico: number;
  patrimonio: number;
  activo_total: number;
  aportantes: string;
}

interface ValorCuotaSerie {
  serie: string;
  moneda: string;
  entries: ValorCuotaEntry[];
}

interface ValorCuotaResponse {
  fund: { rut: string; name: string };
  series: ValorCuotaSerie[];
  total_entries: number;
}

let returnsCache: Record<string, FIFundReturns> = {};
let computing = false;

function todayChile(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
}

function normalizeDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("/");
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }
  return dateStr;
}

function stripCheckDigit(rut: string): string {
  const idx = rut.indexOf("-");
  return idx > 0 ? rut.substring(0, idx) : rut;
}

function calcReturn(startPrice: number, endPrice: number): number {
  if (startPrice <= 0) return 0;
  return Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100;
}

function computePeriodDates(): Record<string, string> {
  const today = todayChile();
  const now = new Date(today + "T12:00:00");
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const lastDayPrev = new Date(now.getFullYear(), now.getMonth(), 0);
  const d3m = new Date(now); d3m.setMonth(d3m.getMonth() - 3);
  const d6m = new Date(now); d6m.setMonth(d6m.getMonth() - 6);
  const d1a = new Date(now); d1a.setFullYear(d1a.getFullYear() - 1);
  const d3a = new Date(now); d3a.setFullYear(d3a.getFullYear() - 3);
  const d5a = new Date(now); d5a.setFullYear(d5a.getFullYear() - 5);

  return {
    mtd: fmt(lastDayPrev),
    "3m": fmt(d3m),
    "6m": fmt(d6m),
    ytd: `${now.getFullYear() - 1}-12-31`,
    "1a": fmt(d1a),
    "3a": fmt(d3a),
    "5a": fmt(d5a),
  };
}

function findValueAtOrBefore(
  entries: { date: string; price: number }[],
  targetDate: string,
  maxGapDays = 10,
): number | null {
  let closest: { date: string; price: number } | null = null;
  for (const e of entries) {
    if (e.date <= targetDate) {
      if (!closest || e.date > closest.date) closest = e;
    }
  }
  if (!closest || closest.price <= 0) return null;
  const diffMs = new Date(targetDate).getTime() - new Date(closest.date).getTime();
  if (diffMs / (1000 * 60 * 60 * 24) > maxGapDays) return null;
  return closest.price;
}

function computeSerieReturns(
  entries: { date: string; price: number }[],
  periodDates: Record<string, string>,
): Omit<FISerieReturn, "serie" | "moneda"> | null {
  if (entries.length < 2) return null;
  const latestPrice = entries[entries.length - 1].price;
  if (latestPrice <= 0) return null;

  const ret: any = {
    rentMtd: null, rent3m: null, rent6m: null, rentYtd: null,
    rent1a: null, rent3a: null, rent5a: null,
  };
  const mapping: [string, string][] = [
    ["rentMtd", "mtd"], ["rent3m", "3m"], ["rent6m", "6m"],
    ["rentYtd", "ytd"], ["rent1a", "1a"], ["rent3a", "3a"], ["rent5a", "5a"],
  ];

  let hasAny = false;
  for (const [retKey, dateKey] of mapping) {
    const startPrice = findValueAtOrBefore(entries, periodDates[dateKey]);
    if (startPrice !== null) {
      ret[retKey] = calcReturn(startPrice, latestPrice);
      hasAny = true;
    }
  }
  return hasAny ? ret : null;
}

function desdeDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 5);
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}

async function fetchValorCuota(rut: string): Promise<ValorCuotaResponse | null> {
  const numericRut = stripCheckDigit(rut);
  const desde = desdeDate();
  const url = `${FI_API_BASE}/valor-cuota/${numericRut}?desde=${desde}`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    clearTimeout(timeout);
    if (!res.ok) {
      return null;
    }
    const data = await res.json() as ValorCuotaResponse;
    if (!data.series || data.series.length === 0) return null;
    return data;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      console.error(`[FI-Returns] Timeout fetching valor-cuota for ${rut}`);
    }
    return null;
  }
}

function computeFundReturns(data: ValorCuotaResponse, rut: string): FIFundReturns | null {
  const periodDates = computePeriodDates();
  const seriesReturns: FISerieReturn[] = [];

  for (const s of data.series) {
    if (!s.entries || s.entries.length < 2) continue;
    const sorted = s.entries
      .map(e => ({ date: normalizeDate(e.fecha), price: e.valor_libro }))
      .filter(e => e.date && e.price > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length < 2) continue;

    const ret = computeSerieReturns(sorted, periodDates);
    if (ret) {
      const lastDate = sorted[sorted.length - 1].date;
      seriesReturns.push({ serie: s.serie, moneda: s.moneda || "", lastDate, ...ret });
    }
  }

  if (seriesReturns.length === 0) return null;
  return { rut, series: seriesReturns, updatedAt: Date.now() };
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

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms));
}

export async function fetchAndBuildHistory(funds: { rut: string }[]): Promise<void> {
  if (computing) {
    console.log("[FI-Returns] Already computing, skipping");
    return;
  }
  computing = true;
  const ruts = funds.map(f => f.rut);
  console.log(`[FI-Returns] Starting returns computation for ${ruts.length} funds via /valor-cuota...`);

  let ok = 0;
  let fail = 0;
  const periodDates = computePeriodDates();

  for (let i = 0; i < ruts.length; i += CONCURRENCY) {
    const batch = ruts.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async (rut) => {
        const data = await fetchValorCuota(rut);
        if (!data) return null;
        return computeFundReturns(data, rut);
      }),
    );

    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        returnsCache[r.value.rut] = r.value;
        ok++;
      } else {
        fail++;
      }
    }

    const processed = Math.min(i + CONCURRENCY, ruts.length);
    if (processed % 30 < CONCURRENCY || processed >= ruts.length) {
      console.log(`[FI-Returns] Progress: ${processed}/${ruts.length} (${ok} ok, ${fail} failed)`);
      if (ok > 0) saveReturnsCacheToDisk();
    }

    if (i + CONCURRENCY < ruts.length) await sleep(BATCH_DELAY);
  }

  saveReturnsCacheToDisk();
  console.log(`[FI-Returns] Done. ${ok} funds with returns, ${fail} without data.`);
  computing = false;
}

export async function fetchReturnsForRut(rut: string): Promise<FIFundReturns | null> {
  const data = await fetchValorCuota(rut);
  if (!data) return null;
  const result = computeFundReturns(data, rut);
  if (result) {
    returnsCache[rut] = result;
    saveReturnsCacheToDisk();
  }
  return result;
}

export function getFIReturns(): Record<string, FIFundReturns> {
  return returnsCache;
}

export function getFIReturnsByRut(rut: string): FIFundReturns | null {
  return returnsCache[rut] || null;
}

export function isComputeInProgress(): boolean {
  return computing;
}

export function initFIReturns() {
  const cached = loadReturnsCacheFromDisk();
  if (cached) {
    const age = Date.now() - cached.timestamp;
    returnsCache = cached.returns;
    console.log(
      `[FI-Returns] Loaded ${Object.keys(returnsCache).length} cached returns (age: ${(age / 3600000).toFixed(1)}h)`,
    );
  }
}

export function recordCuotaFromScan(_funds: any[]) {}
