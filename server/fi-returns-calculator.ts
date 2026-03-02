import fs from "fs";
import path from "path";
import type { FIFundSummary } from "./fi-fetcher";

const HISTORY_PATH = path.join("/tmp", "fi_cuota_history.json");
const RETURNS_CACHE_PATH = path.join("/tmp", "fi_returns_cache.json");

export interface FIFundReturns {
  rut: string;
  series: FISerieReturn[];
  updatedAt: number;
}

export interface FISerieReturn {
  serie: string;
  rentMtd: number | null;
  rent3m: number | null;
  rent6m: number | null;
  rentYtd: number | null;
  rent1a: number | null;
  rent3a: number | null;
  rent5a: number | null;
}

interface CuotaHistoryEntry {
  date: string;
  price: number;
  serie: string;
}

interface CuotaHistory {
  [rut: string]: CuotaHistoryEntry[];
}

interface ReturnsCacheData {
  timestamp: number;
  returns: Record<string, FIFundReturns>;
}

let cuotaHistory: CuotaHistory = {};
let returnsCache: Record<string, FIFundReturns> = {};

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

function loadHistoryFromDisk(): CuotaHistory {
  try {
    if (fs.existsSync(HISTORY_PATH)) {
      const raw = fs.readFileSync(HISTORY_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch {}
  return {};
}

function saveHistoryToDisk() {
  try {
    fs.writeFileSync(HISTORY_PATH, JSON.stringify(cuotaHistory));
  } catch (err: any) {
    console.error("[FI-Returns] Error saving history:", err.message);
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
    console.error("[FI-Returns] Error saving returns cache:", err.message);
  }
}

export function recordCuotaFromScan(funds: FIFundSummary[]) {
  let newEntries = 0;
  for (const fund of funds) {
    if (!fund.lastValueCuota || fund.lastValueCuota <= 0 || !fund.date) continue;
    const rut = fund.rut;
    const normalDate = normalizeDate(fund.date);
    if (!normalDate) continue;

    if (!cuotaHistory[rut]) cuotaHistory[rut] = [];
    const existing = cuotaHistory[rut].find(e => e.date === normalDate && e.serie === fund.serie);
    if (!existing) {
      cuotaHistory[rut].push({
        date: normalDate,
        price: fund.lastValueCuota,
        serie: fund.serie || "UNICA",
      });
      cuotaHistory[rut].sort((a, b) => a.date.localeCompare(b.date));
      newEntries++;
    }
  }
  if (newEntries > 0) {
    saveHistoryToDisk();
    console.log(`[FI-Returns] Recorded ${newEntries} new cuota entries from scan`);
  }
}

function calculateReturn(startPrice: number, endPrice: number): number {
  if (startPrice <= 0) return 0;
  return Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100;
}

function findPriceAtOrBefore(entries: CuotaHistoryEntry[], targetDate: string, serie: string): number | null {
  const serieEntries = entries.filter(e => e.serie === serie);
  let closest: CuotaHistoryEntry | null = null;
  for (const e of serieEntries) {
    if (e.date <= targetDate) {
      if (!closest || e.date > closest.date) closest = e;
    }
  }
  if (closest && closest.price > 0) {
    const diffDays = Math.abs(
      (new Date(targetDate).getTime() - new Date(closest.date).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays <= 45) return closest.price;
  }
  return null;
}

function computePeriodDates(): Record<string, string> {
  const today = todayChile();
  const now = new Date(today + "T12:00:00");
  const dates: Record<string, string> = {};

  const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
  dates.mtd = `${lastDayPrevMonth.getFullYear()}-${String(lastDayPrevMonth.getMonth() + 1).padStart(2, "0")}-${String(lastDayPrevMonth.getDate()).padStart(2, "0")}`;

  const d3m = new Date(now); d3m.setMonth(d3m.getMonth() - 3);
  dates["3m"] = `${d3m.getFullYear()}-${String(d3m.getMonth() + 1).padStart(2, "0")}-${String(d3m.getDate()).padStart(2, "0")}`;

  const d6m = new Date(now); d6m.setMonth(d6m.getMonth() - 6);
  dates["6m"] = `${d6m.getFullYear()}-${String(d6m.getMonth() + 1).padStart(2, "0")}-${String(d6m.getDate()).padStart(2, "0")}`;

  dates.ytd = `${now.getFullYear() - 1}-12-31`;

  const d1a = new Date(now); d1a.setFullYear(d1a.getFullYear() - 1);
  dates["1a"] = `${d1a.getFullYear()}-${String(d1a.getMonth() + 1).padStart(2, "0")}-${String(d1a.getDate()).padStart(2, "0")}`;

  const d3a = new Date(now); d3a.setFullYear(d3a.getFullYear() - 3);
  dates["3a"] = `${d3a.getFullYear()}-${String(d3a.getMonth() + 1).padStart(2, "0")}-${String(d3a.getDate()).padStart(2, "0")}`;

  const d5a = new Date(now); d5a.setFullYear(d5a.getFullYear() - 5);
  dates["5a"] = `${d5a.getFullYear()}-${String(d5a.getMonth() + 1).padStart(2, "0")}-${String(d5a.getDate()).padStart(2, "0")}`;

  return dates;
}

export function computeReturnsFromHistory() {
  const periodDates = computePeriodDates();
  let computed = 0;

  for (const [rut, entries] of Object.entries(cuotaHistory)) {
    if (entries.length < 2) continue;

    const seriesSet = new Set(entries.map(e => e.serie));
    const seriesReturns: FISerieReturn[] = [];

    for (const serie of seriesSet) {
      const serieEntries = entries.filter(e => e.serie === serie);
      if (serieEntries.length < 2) continue;

      const latestEntry = serieEntries[serieEntries.length - 1];
      const latestPrice = latestEntry.price;
      if (latestPrice <= 0) continue;

      const ret: FISerieReturn = {
        serie,
        rentMtd: null,
        rent3m: null,
        rent6m: null,
        rentYtd: null,
        rent1a: null,
        rent3a: null,
        rent5a: null,
      };

      const periods: { key: keyof FISerieReturn; dateKey: string }[] = [
        { key: "rentMtd", dateKey: "mtd" },
        { key: "rent3m", dateKey: "3m" },
        { key: "rent6m", dateKey: "6m" },
        { key: "rentYtd", dateKey: "ytd" },
        { key: "rent1a", dateKey: "1a" },
        { key: "rent3a", dateKey: "3a" },
        { key: "rent5a", dateKey: "5a" },
      ];

      let hasAnyReturn = false;
      for (const p of periods) {
        const startDate = periodDates[p.dateKey];
        const startPrice = findPriceAtOrBefore(entries, startDate, serie);
        if (startPrice && startPrice > 0) {
          (ret[p.key] as number | null) = calculateReturn(startPrice, latestPrice);
          hasAnyReturn = true;
        }
      }

      if (hasAnyReturn) seriesReturns.push(ret);
    }

    if (seriesReturns.length > 0) {
      returnsCache[rut] = {
        rut,
        series: seriesReturns,
        updatedAt: Date.now(),
      };
      computed++;
    }
  }

  if (computed > 0) {
    saveReturnsCacheToDisk();
    console.log(`[FI-Returns] Computed returns for ${computed} funds from history (${Object.keys(cuotaHistory).length} funds in history)`);
  }
}

export async function fetchAndBuildHistory(funds: FIFundSummary[]): Promise<void> {
  console.log(`[FI-Returns] Building cuota history from ${funds.length} funds...`);
  recordCuotaFromScan(funds);
  computeReturnsFromHistory();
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

export function getCuotaHistoryCount(): number {
  return Object.keys(cuotaHistory).length;
}

export function getCuotaHistoryStats(): { fundsWithHistory: number; totalEntries: number; oldestEntry: string | null } {
  let totalEntries = 0;
  let oldestEntry: string | null = null;
  for (const entries of Object.values(cuotaHistory)) {
    totalEntries += entries.length;
    for (const e of entries) {
      if (!oldestEntry || e.date < oldestEntry) oldestEntry = e.date;
    }
  }
  return { fundsWithHistory: Object.keys(cuotaHistory).length, totalEntries, oldestEntry };
}

export function initFIReturns() {
  cuotaHistory = loadHistoryFromDisk();
  const histStats = getCuotaHistoryStats();
  console.log(`[FI-Returns] Loaded cuota history: ${histStats.fundsWithHistory} funds, ${histStats.totalEntries} entries, oldest: ${histStats.oldestEntry || "none"}`);

  const cachedReturns = loadReturnsCacheFromDisk();
  if (cachedReturns) {
    returnsCache = cachedReturns.returns;
    console.log(`[FI-Returns] Loaded ${Object.keys(returnsCache).length} cached returns (age: ${((Date.now() - cachedReturns.timestamp) / 3600000).toFixed(1)}h)`);
  }

  if (histStats.totalEntries > 0) {
    computeReturnsFromHistory();
  }
}
