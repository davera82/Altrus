import * as https from "https";

const CACHE_TTL = 5 * 60 * 1000;

interface MarketQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: "index" | "currency" | "commodity" | "crypto";
}

interface MarketData {
  quotes: MarketQuote[];
  lastUpdate: string;
}

let cachedMarketData: MarketData | null = null;
let lastFetchTime = 0;

const SYMBOLS_CONFIG: { symbol: string; name: string; type: MarketQuote["type"] }[] = [
  { symbol: "^IPSA", name: "IPSA Chile", type: "index" },
  { symbol: "^GSPC", name: "S&P 500", type: "index" },
  { symbol: "^DJI", name: "Dow Jones", type: "index" },
  { symbol: "^IXIC", name: "NASDAQ", type: "index" },
  { symbol: "^STOXX50E", name: "Euro Stoxx 50", type: "index" },
  { symbol: "USDCLP=X", name: "Dolar/CLP", type: "currency" },
  { symbol: "EURCLP=X", name: "Euro/CLP", type: "currency" },
  { symbol: "GBPCLP=X", name: "Libra/CLP", type: "currency" },
  { symbol: "CL=F", name: "Petroleo WTI", type: "commodity" },
  { symbol: "GC=F", name: "Oro", type: "commodity" },
  { symbol: "SI=F", name: "Plata", type: "commodity" },
  { symbol: "HG=F", name: "Cobre", type: "commodity" },
  { symbol: "BTC-USD", name: "Bitcoin", type: "crypto" },
  { symbol: "ETH-USD", name: "Ethereum", type: "crypto" },
];

function fetchUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        timeout: 15000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "application/json",
        },
      },
      (response) => {
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            fetchUrl(redirectUrl).then(resolve).catch(reject);
            return;
          }
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks).toString()));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

async function fetchYahooQuotes(symbols: string[]): Promise<MarketQuote[]> {
  const symbolsStr = symbols.join(",");
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbolsStr)}&fields=regularMarketPrice,regularMarketChange,regularMarketChangePercent,shortName,currency`;

  try {
    const body = await fetchUrl(url);
    const data = JSON.parse(body);
    const results = data?.quoteResponse?.result || [];

    return results.map((q: any) => {
      const config = SYMBOLS_CONFIG.find((s) => s.symbol === q.symbol);
      return {
        symbol: q.symbol,
        name: config?.name || q.shortName || q.symbol,
        price: q.regularMarketPrice ?? 0,
        change: q.regularMarketChange ?? 0,
        changePercent: q.regularMarketChangePercent ?? 0,
        currency: q.currency || "USD",
        type: config?.type || "index",
      };
    });
  } catch (err) {
    console.warn("[Market] Yahoo Finance API failed:", (err as Error).message);
    return [];
  }
}

async function fetchViaYahooV8(symbols: string[]): Promise<MarketQuote[]> {
  const quotes: MarketQuote[] = [];

  for (const sym of symbols) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`;
      const body = await fetchUrl(url);
      const data = JSON.parse(body);
      const result = data?.chart?.result?.[0];
      if (!result) continue;

      const meta = result.meta;
      const config = SYMBOLS_CONFIG.find((s) => s.symbol === sym);
      const price = meta.regularMarketPrice ?? 0;
      const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
      const change = price - prevClose;
      const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      quotes.push({
        symbol: sym,
        name: config?.name || meta.shortName || sym,
        price,
        change: Math.round(change * 100) / 100,
        changePercent: Math.round(changePct * 100) / 100,
        currency: meta.currency || "USD",
        type: config?.type || "index",
      });
    } catch {}
  }

  return quotes;
}

export async function getMarketData(forceRefresh = false): Promise<MarketData> {
  const now = Date.now();

  if (!forceRefresh && cachedMarketData && now - lastFetchTime < CACHE_TTL) {
    return cachedMarketData;
  }

  const symbols = SYMBOLS_CONFIG.map((s) => s.symbol);

  let quotes = await fetchYahooQuotes(symbols);

  if (quotes.length === 0) {
    console.log("[Market] v7 failed, trying v8 chart API...");
    quotes = await fetchViaYahooV8(symbols);
  }

  if (quotes.length === 0 && cachedMarketData) {
    console.log("[Market] All APIs failed, returning cached data");
    return cachedMarketData;
  }

  const ordered = SYMBOLS_CONFIG.map((config) => {
    const quote = quotes.find((q) => q.symbol === config.symbol);
    return quote || {
      symbol: config.symbol,
      name: config.name,
      price: 0,
      change: 0,
      changePercent: 0,
      currency: "USD",
      type: config.type,
    };
  }).filter((q) => q.price > 0);

  cachedMarketData = {
    quotes: ordered,
    lastUpdate: new Date().toISOString(),
  };
  lastFetchTime = now;

  console.log(`[Market] Fetched ${ordered.length}/${symbols.length} market quotes`);
  return cachedMarketData;
}
