import * as https from "https";

interface FintualProvider {
  id: string;
  name: string;
}

interface FintualConceptualAsset {
  id: string;
  name: string;
  run: string;
  symbol: string;
  currency: string | null;
}

interface FintualRealAsset {
  id: string;
  symbol: string;
  name: string;
  serie: string;
}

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

const runToConceptualId = new Map<number, string>();
const conceptualToRealAssets = new Map<string, FintualRealAsset[]>();

let providersLoaded = false;
const allConceptualAssets: FintualConceptualAsset[] = [];

const seriesDaysCache = new Map<string, { days: ValorCuotaDay[]; ts: number }>();
const DAYS_CACHE_TTL = 2 * 60 * 60 * 1000;

function fetchJson(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "application/json",
      },
      timeout: 30000,
    }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        const loc = response.headers.location;
        if (loc) return fetchJson(loc).then(resolve).catch(reject);
      }
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        try {
          const text = Buffer.concat(chunks).toString("utf-8");
          resolve(JSON.parse(text));
        } catch (e) {
          reject(new Error(`Failed to parse JSON from ${url}`));
        }
      });
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
  });
}

function extractRunNumber(runStr: string): number {
  const match = runStr.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

function extractSerieName(symbol: string): string {
  const parts = symbol.split("-");
  return parts.length >= 4 ? parts.slice(3).join("-") : "UNICA";
}

async function loadAllProviders(): Promise<void> {
  if (providersLoaded && allConceptualAssets.length > 0) return;

  console.log("[ValorCuota] Loading Fintual providers and conceptual assets...");
  const providerData = await fetchJson("https://fintual.cl/api/asset_providers");
  const providers: FintualProvider[] = providerData.data.map((p: any) => ({
    id: p.id,
    name: p.attributes.name,
  }));

  const agfProviders = providers.filter(p =>
    p.name.toUpperCase().includes("ADMINISTRADORA") ||
    p.name.toUpperCase().includes("FONDO")
  );

  console.log(`[ValorCuota] Found ${agfProviders.length} AGF providers`);

  const batchSize = 5;
  for (let i = 0; i < agfProviders.length; i += batchSize) {
    const batch = agfProviders.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(p =>
        fetchJson(`https://fintual.cl/api/asset_providers/${p.id}/conceptual_assets`)
          .then(data => ({ providerId: p.id, assets: data.data || [] }))
      )
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        for (const asset of result.value.assets) {
          const attrs = asset.attributes;
          if (attrs.category === "mutual_fund" && attrs.run) {
            const ca: FintualConceptualAsset = {
              id: asset.id,
              name: attrs.name,
              run: attrs.run,
              symbol: attrs.symbol || "",
              currency: attrs.currency,
            };
            allConceptualAssets.push(ca);
            const runNum = extractRunNumber(attrs.run);
            if (runNum > 0) {
              runToConceptualId.set(runNum, asset.id);
            }
          }
        }
      }
    }
    if (i + batchSize < agfProviders.length) {
      await new Promise(r => setTimeout(r, 100));
    }
  }

  providersLoaded = true;
  console.log(`[ValorCuota] Indexed ${allConceptualAssets.length} conceptual assets, ${runToConceptualId.size} unique runs`);
}

async function getSeriesForFund(conceptualAssetId: string): Promise<FintualRealAsset[]> {
  if (conceptualToRealAssets.has(conceptualAssetId)) {
    return conceptualToRealAssets.get(conceptualAssetId)!;
  }

  const data = await fetchJson(`https://fintual.cl/api/conceptual_assets/${conceptualAssetId}/real_assets`);
  const assets: FintualRealAsset[] = (data.data || []).map((ra: any) => ({
    id: ra.id,
    symbol: ra.attributes.symbol || "",
    name: ra.attributes.name || "",
    serie: extractSerieName(ra.attributes.symbol || ""),
  }));

  conceptualToRealAssets.set(conceptualAssetId, assets);
  return assets;
}

async function getHistoricalDays(
  realAssetId: string,
  fromDate: string,
  toDate: string
): Promise<ValorCuotaDay[]> {
  const cacheKey = `${realAssetId}_${fromDate}_${toDate}`;
  const cached = seriesDaysCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < DAYS_CACHE_TTL) {
    return cached.days;
  }

  const url = `https://fintual.cl/api/real_assets/${realAssetId}/days?from_day=${fromDate}&to_day=${toDate}`;
  const data = await fetchJson(url);

  const days: ValorCuotaDay[] = (data.data || [])
    .map((d: any) => ({
      date: d.attributes.date,
      price: d.attributes.price,
    }))
    .filter((d: ValorCuotaDay) => {
      return d.date >= fromDate && d.date <= toDate && d.price > 0;
    })
    .sort((a: ValorCuotaDay, b: ValorCuotaDay) => a.date.localeCompare(b.date));

  seriesDaysCache.set(cacheKey, { days, ts: Date.now() });
  return days;
}

export async function getValorCuota(
  foRun: number,
  serieName: string | null,
  fromDate: string,
  toDate: string
): Promise<ValorCuotaSeries[]> {
  await loadAllProviders();

  const conceptualId = runToConceptualId.get(foRun);
  if (!conceptualId) {
    throw new Error(`Fondo con foRun ${foRun} no encontrado en Fintual`);
  }

  const allSeries = await getSeriesForFund(conceptualId);

  let targetSeries = allSeries;
  if (serieName) {
    const normalized = serieName.toUpperCase().trim();
    const matched = allSeries.filter(s => s.serie.toUpperCase() === normalized);
    if (matched.length > 0) {
      targetSeries = matched;
    } else {
      const partial = allSeries.filter(s =>
        s.serie.toUpperCase().includes(normalized) || normalized.includes(s.serie.toUpperCase())
      );
      if (partial.length > 0) targetSeries = partial;
    }
  }

  const results: ValorCuotaSeries[] = [];
  for (const series of targetSeries) {
    try {
      const days = await getHistoricalDays(series.id, fromDate, toDate);
      results.push({
        serieId: series.id,
        serieName: series.serie,
        symbol: series.symbol,
        days,
      });
    } catch (err) {
      console.warn(`[ValorCuota] Error fetching days for series ${series.id}: ${(err as Error).message}`);
    }
  }

  return results;
}

export function calculateReturn(startPrice: number, endPrice: number): number {
  if (startPrice <= 0) return 0;
  return Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100;
}

export async function getCustomReturn(
  foRun: number,
  serieName: string,
  fromDate: string,
  toDate: string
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

export function getRunMapping(): Map<number, string> {
  return runToConceptualId;
}
