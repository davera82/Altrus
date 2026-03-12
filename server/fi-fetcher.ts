import fs from "fs";
import path from "path";

const FI_API_BASE = "https://FI-API.replit.app";
const CACHE_PATH = path.join("/tmp", "fi_funds_cache.json");
const CACHE_TTL = 1 * 60 * 60 * 1000;

export interface FISerie {
  serie: string;
  moneda: string;
  valor_cuota: number;
  fecha: string;
  patrimonio: number;
  aportantes: string;
}

export interface FIFundSummary {
  rut: string;
  name: string;
  administradora: string;
  tipo: string;
  currency: string;
  categoriaAcafi: string;
  series: FISerie[];
  nSeries: number;
  ultimoPeriodoCartera: string;
}

interface CacheData {
  timestamp: number;
  funds: FIFundSummary[];
}

let cachedFunds: FIFundSummary[] = [];
let fetchInProgress = false;
let lastFetchTime = 0;

function loadFromDisk(): { data: CacheData; stale: boolean } | null {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const raw = fs.readFileSync(CACHE_PATH, "utf-8");
      const data: CacheData = JSON.parse(raw);
      if (Array.isArray(data.funds) && data.funds.length > 0) {
        const stale = Date.now() - data.timestamp >= CACHE_TTL;
        return { data, stale };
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
    console.error("[FI-Fetch] Error saving cache:", err.message);
  }
}

export async function scanAllFIFunds(): Promise<void> {
  if (fetchInProgress) return;
  fetchInProgress = true;
  console.log("[FI-Fetch] Fetching all funds from FI-API...");
  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(`${FI_API_BASE}/fondos`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      console.error(`[FI-Fetch] API returned ${res.status}`);
      fetchInProgress = false;
      return;
    }

    const data = await res.json();
    const fundsMap: Record<string, any> = data.funds || {};
    const results: FIFundSummary[] = [];

    for (const [rutNum, f] of Object.entries(fundsMap)) {
      const fund = f as any;
      results.push({
        rut: fund.rut || rutNum,
        name: fund.name || "",
        administradora: fund.administradora || "",
        tipo: fund.tipo || "",
        currency: fund.moneda || "",
        categoriaAcafi: fund.categoria_acafi || "",
        series: (fund.series || []).map((s: any) => ({
          serie: s.serie || "",
          moneda: s.moneda || "",
          valor_cuota: s.valor_cuota ?? 0,
          fecha: s.fecha || "",
          patrimonio: s.patrimonio ?? 0,
          aportantes: s.aportantes || "0",
        })),
        nSeries: fund.n_series ?? (fund.series?.length || 0),
        ultimoPeriodoCartera: fund.ultimo_periodo_cartera || "",
      });
    }

    results.sort((a, b) => a.name.localeCompare(b.name));
    cachedFunds = results;
    lastFetchTime = Date.now();

    // Only persist to disk if we got a meaningful number of funds
    if (results.length >= 50) {
      saveToDisk(results);
    } else {
      console.warn(`[FI-Fetch] Only got ${results.length} funds — skipping disk write to protect existing cache`);
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[FI-Fetch] Loaded ${results.length} funds in ${elapsed}s`);
  } catch (err: any) {
    console.error("[FI-Fetch] Error:", err.message);
  }

  fetchInProgress = false;
}

export function getFIFunds(): FIFundSummary[] {
  return cachedFunds;
}

export function isScanInProgress(): boolean {
  return fetchInProgress;
}

export function getFIScanStatus(): { fundsFound: number; scanning: boolean; lastScan: number } {
  return { fundsFound: cachedFunds.length, scanning: fetchInProgress, lastScan: lastFetchTime };
}

export function initFIFetcher() {
  const result = loadFromDisk();
  if (result) {
    const { data, stale } = result;
    cachedFunds = data.funds;
    lastFetchTime = data.timestamp;
    const ageH = ((Date.now() - data.timestamp) / 3600000).toFixed(1);
    if (stale) {
      console.log(`[FI-Fetch] Loaded ${cachedFunds.length} funds from stale cache (${ageH}h old), refreshing in background...`);
      scanAllFIFunds().catch((err) => console.error("[FI-Fetch] Background refresh failed:", err.message));
    } else {
      console.log(`[FI-Fetch] Loaded ${cachedFunds.length} funds from cache (age: ${ageH}h)`);
    }
  } else {
    console.log("[FI-Fetch] No valid cache, fetching from API...");
    scanAllFIFunds().catch((err) => console.error("[FI-Fetch] Initial fetch failed:", err.message));
  }
}
