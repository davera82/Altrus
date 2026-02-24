import * as https from "https";
import * as http from "http";

export interface DolarHistorico {
  fecha: string;
  valor: number;
}

const yearCache = new Map<number, { data: DolarHistorico[]; ts: number }>();
const CACHE_TTL = 6 * 60 * 60 * 1000;

function fetchUrl(url: string): Promise<string> {
  const client = url.startsWith("https") ? https : http;
  return new Promise((resolve, reject) => {
    const req = client.get(url, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      timeout: 15000,
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
  });
}

async function fetchDolarYear(year: number): Promise<DolarHistorico[]> {
  const cached = yearCache.get(year);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    return cached.data;
  }

  const url = `https://mindicador.cl/api/dolar/${year}`;
  const text = await fetchUrl(url);
  const json = JSON.parse(text);

  if (!json.serie || !Array.isArray(json.serie)) {
    return [];
  }

  const data: DolarHistorico[] = json.serie.map((entry: any) => {
    const dateStr = entry.fecha ? entry.fecha.substring(0, 10) : "";
    return {
      fecha: dateStr,
      valor: entry.valor,
    };
  }).filter((d: DolarHistorico) => d.fecha && d.valor > 0)
    .sort((a: DolarHistorico, b: DolarHistorico) => a.fecha.localeCompare(b.fecha));

  yearCache.set(year, { data, ts: Date.now() });
  return data;
}

export async function getDolarHistorico(fromDate: string, toDate: string): Promise<DolarHistorico[]> {
  const fromYear = parseInt(fromDate.substring(0, 4), 10);
  const toYear = parseInt(toDate.substring(0, 4), 10);

  const allData: DolarHistorico[] = [];

  for (let year = fromYear; year <= toYear; year++) {
    try {
      const yearData = await fetchDolarYear(year);
      allData.push(...yearData);
    } catch (err) {
      console.warn(`[DolarHist] Error fetching year ${year}: ${(err as Error).message}`);
    }
  }

  return allData.filter(d => d.fecha >= fromDate && d.fecha <= toDate);
}

export function findClosestDolar(data: DolarHistorico[], targetDate: string): DolarHistorico | null {
  if (data.length === 0) return null;

  let closest = data[0];
  let minDiff = Math.abs(new Date(data[0].fecha).getTime() - new Date(targetDate).getTime());

  for (const d of data) {
    const diff = Math.abs(new Date(d.fecha).getTime() - new Date(targetDate).getTime());
    if (diff < minDiff) {
      minDiff = diff;
      closest = d;
    }
  }

  return closest;
}

export async function getDolarForDates(dates: string[]): Promise<Map<string, number>> {
  if (dates.length === 0) return new Map();

  const sorted = [...dates].sort();
  const fromDate = sorted[0];
  const toDate = sorted[sorted.length - 1];

  const fromYear = parseInt(fromDate.substring(0, 4), 10);
  const toYear = parseInt(toDate.substring(0, 4), 10);

  const padFrom = `${fromYear}-01-01`;
  const padTo = `${toYear}-12-31`;
  const allData = await getDolarHistorico(padFrom, padTo);

  const result = new Map<string, number>();
  for (const date of dates) {
    const closest = findClosestDolar(allData, date);
    if (closest) {
      result.set(date, closest.valor);
    }
  }

  return result;
}
