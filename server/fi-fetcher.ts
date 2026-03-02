import fs from "fs";
import path from "path";

const FI_API_BASE = "https://FI-API.replit.app";
const CACHE_PATH = path.join("/tmp", "fi_funds_cache.json");
const CACHE_TTL = 12 * 60 * 60 * 1000;
const SCAN_MIN = 7000;
const SCAN_MAX = 11000;
const BATCH_SIZE = 50;
const BATCH_DELAY = 500;

export interface FIFundSummary {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  currency: string;
  categoriaAcafi: string;
  lastValueCuota: number;
  date: string;
  serie: string;
  totalInstruments: number;
  topIssuers: { name: string; percentage: number; instrument: string }[];
  assetClassDist: Record<string, number>;
}

interface CacheData {
  timestamp: number;
  funds: FIFundSummary[];
}

let cachedFunds: FIFundSummary[] = [];
let scanInProgress = false;
let lastScanTime = 0;

function loadFromDisk(): CacheData | null {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const raw = fs.readFileSync(CACHE_PATH, "utf-8");
      const data: CacheData = JSON.parse(raw);
      if (Date.now() - data.timestamp < CACHE_TTL) {
        return data;
      }
    }
  } catch {}
  return null;
}

function saveToDisk(funds: FIFundSummary[]) {
  try {
    const data: CacheData = { timestamp: Date.now(), funds };
    fs.writeFileSync(CACHE_PATH, JSON.stringify(data));
  } catch (err: any) {
    console.error("[FI-Scan] Error saving cache:", err.message);
  }
}

async function fetchFund(rut: number): Promise<FIFundSummary | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${FI_API_BASE}/portfolio/${rut}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const d = await res.json();
    if (!d.fund || !d.market_data) return null;
    return {
      rut: d.fund.rut || String(rut),
      name: d.fund.name || "",
      administradora: d.fund.administradora || "",
      tipo: d.fund.tipo || "",
      currency: d.fund.currency || "",
      categoriaAcafi: d.fund.categoria_acafi || "",
      lastValueCuota: d.market_data.last_value_cuota ?? 0,
      date: d.market_data.date || "",
      serie: d.market_data.serie || "",
      totalInstruments: d.portfolio_summary?.total_instruments ?? 0,
      topIssuers: (d.portfolio_summary?.top_issuers || []).slice(0, 5),
      assetClassDist: d.portfolio_summary?.asset_class_dist || {},
    };
  } catch {
    return null;
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function scanAllFIFunds(): Promise<void> {
  if (scanInProgress) return;
  scanInProgress = true;
  console.log(`[FI-Scan] Starting full scan of RUTs ${SCAN_MIN}-${SCAN_MAX}...`);
  const startTime = Date.now();
  const results: FIFundSummary[] = [];

  for (let batchStart = SCAN_MIN; batchStart <= SCAN_MAX; batchStart += BATCH_SIZE) {
    const batchEnd = Math.min(batchStart + BATCH_SIZE - 1, SCAN_MAX);
    const promises: Promise<FIFundSummary | null>[] = [];
    for (let rut = batchStart; rut <= batchEnd; rut++) {
      promises.push(fetchFund(rut));
    }
    const batchResults = await Promise.all(promises);
    for (const r of batchResults) {
      if (r) results.push(r);
    }
    if (batchStart % 300 === 0) {
      console.log(`[FI-Scan] Progress: ${batchStart - SCAN_MIN}/${SCAN_MAX - SCAN_MIN} checked, ${results.length} found`);
      cachedFunds = [...results].sort((a, b) => a.name.localeCompare(b.name));
    }
    await sleep(BATCH_DELAY);
  }

  results.sort((a, b) => a.name.localeCompare(b.name));
  cachedFunds = results;
  lastScanTime = Date.now();
  saveToDisk(results);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`[FI-Scan] Complete! Found ${results.length} funds in ${elapsed}s`);
  scanInProgress = false;
}

export function getFIFunds(): FIFundSummary[] {
  return cachedFunds;
}

export function isScanInProgress(): boolean {
  return scanInProgress;
}

export function getFIScanStatus(): { fundsFound: number; scanning: boolean; lastScan: number } {
  return { fundsFound: cachedFunds.length, scanning: scanInProgress, lastScan: lastScanTime };
}

export function initFIFetcher() {
  const diskData = loadFromDisk();
  if (diskData) {
    cachedFunds = diskData.funds;
    lastScanTime = diskData.timestamp;
    console.log(`[FI-Scan] Loaded ${cachedFunds.length} funds from cache (age: ${((Date.now() - diskData.timestamp) / 3600000).toFixed(1)}h)`);
  } else {
    console.log("[FI-Scan] No valid cache, starting background scan...");
    scanAllFIFunds().catch((err) => console.error("[FI-Scan] Scan failed:", err.message));
  }
}
