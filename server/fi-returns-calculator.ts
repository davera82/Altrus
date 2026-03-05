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
  return false;
}

export function initFIReturns() {
  const cached = loadReturnsCacheFromDisk();
  if (cached) {
    const age = Date.now() - cached.timestamp;
    if (age < CACHE_MAX_AGE) {
      returnsCache = cached.returns;
      console.log(
        `[FI-Returns] Loaded ${Object.keys(returnsCache).length} cached returns (age: ${(age / 3600000).toFixed(1)}h)`,
      );
    }
  }
}
