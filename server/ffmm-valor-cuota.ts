export interface ValorCuotaDay {
  date: string;
  price: number;
}

export interface ValorCuotaSeries {
  serieId: string;
  serieName: string;
  symbol: string;
  days: ValorCuotaDay[];
}

const FI_API_BASE = "https://FI-API.replit.app";

const cache = new Map<string, { series: ValorCuotaSeries[]; ts: number }>();
const CACHE_TTL = 6 * 60 * 60 * 1000;

function parseDateDMY(dateStr: string): string | null {
  const m = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

interface FIEntry {
  fecha: string;
  valor_libro: number;
  patrimonio: number | null;
  aportantes: string | null;
}

interface FISeries {
  serie: string;
  moneda: string;
  entries: FIEntry[];
}

interface FIValorCuotaResponse {
  fund: { rut: string; name: string; administradora: string };
  total_entries: number;
  series: FISeries[];
}

async function fetchFromFIAPI(
  foRun: number,
  serieName: string | null,
  fromDate: string,
): Promise<FIValorCuotaResponse> {
  const url = new URL(`/ffmm/valor-cuota/${foRun}`, FI_API_BASE);
  if (serieName) {
    url.searchParams.set("serie", serieName);
  }
  if (fromDate) {
    url.searchParams.set("desde", fromDate);
  }

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent": "Altrus-App/1.0",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    throw new Error(`FI-API error ${response.status}: ${response.statusText}`);
  }

  return response.json() as Promise<FIValorCuotaResponse>;
}

function mapFIResponse(
  data: FIValorCuotaResponse,
  foRun: number,
  fromDate: string,
  toDate: string,
): ValorCuotaSeries[] {
  const results: ValorCuotaSeries[] = [];

  for (const fiSeries of data.series) {
    const days: ValorCuotaDay[] = [];

    for (const entry of fiSeries.entries) {
      const isoDate = parseDateDMY(entry.fecha);
      if (!isoDate) continue;
      if (isoDate < fromDate || isoDate > toDate) continue;
      if (entry.valor_libro == null || entry.valor_libro <= 0) continue;

      days.push({
        date: isoDate,
        price: entry.valor_libro,
      });
    }

    days.sort((a, b) => a.date.localeCompare(b.date));

    if (days.length > 0) {
      results.push({
        serieId: `${foRun}-${fiSeries.serie}`,
        serieName: fiSeries.serie,
        symbol: `FFMM-${foRun}-${fiSeries.serie}`,
        days,
      });
    }
  }

  return results;
}

function filterBySerie(series: ValorCuotaSeries[], serieName: string): ValorCuotaSeries[] {
  const normalized = serieName.toUpperCase().trim();
  const exact = series.filter(s => s.serieName.toUpperCase() === normalized);
  if (exact.length > 0) return exact;

  const partial = series.filter(s =>
    s.serieName.toUpperCase().includes(normalized) || normalized.includes(s.serieName.toUpperCase())
  );
  if (partial.length > 0) return partial;

  return series;
}

export async function getValorCuota(
  foRun: number,
  serieName: string | null,
  fromDate: string,
  toDate: string,
): Promise<ValorCuotaSeries[]> {
  const cacheKey = `${foRun}_${fromDate}_${toDate}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    let series = cached.series;
    if (serieName) {
      series = filterBySerie(series, serieName);
    }
    return series;
  }

  console.log(`[ValorCuota-FI] Fetching foRun=${foRun} from=${fromDate} to=${toDate}`);
  const data = await fetchFromFIAPI(foRun, null, fromDate);
  const allSeries = mapFIResponse(data, foRun, fromDate, toDate);

  cache.set(cacheKey, { series: allSeries, ts: Date.now() });

  if (serieName) {
    return filterBySerie(allSeries, serieName);
  }
  return allSeries;
}

export function calculateReturn(startPrice: number, endPrice: number): number {
  if (startPrice <= 0) return 0;
  return Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100;
}

export async function getCustomReturn(
  foRun: number,
  serieName: string,
  fromDate: string,
  toDate: string,
): Promise<{ serie: string; fromDate: string; toDate: string; startPrice: number; endPrice: number; returnPct: number } | null> {
  const series = await getValorCuota(foRun, serieName, fromDate, toDate);
  if (series.length === 0) return null;

  const target = series[0];
  if (target.days.length < 2) return null;

  const startDay = target.days[0];
  const endDay = target.days[target.days.length - 1];

  return {
    serie: target.serieName,
    fromDate: startDay.date,
    toDate: endDay.date,
    startPrice: startDay.price,
    endPrice: endDay.price,
    returnPct: calculateReturn(startDay.price, endDay.price),
  };
}
