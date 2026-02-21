import * as https from "https";
import * as http from "http";

const CACHE_TTL = 5 * 60 * 1000;

interface MarketQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: string;
}

interface MarketSection {
  title: string;
  columns: string[];
  items: MarketQuote[];
}

interface MarketData {
  sections: MarketSection[];
  lastUpdate: string;
}

let cachedMarketData: MarketData | null = null;
let lastFetchTime = 0;

interface SymbolConfig {
  symbol: string;
  name: string;
  section: string;
  type: string;
}

const YAHOO_SYMBOLS: SymbolConfig[] = [
  { symbol: "^IPSA", name: "IPSA", section: "indices", type: "index" },
  { symbol: "^GSPC", name: "S&P 500", section: "indices", type: "index" },
  { symbol: "^DJI", name: "Dow Jones", section: "indices", type: "index" },
  { symbol: "^IXIC", name: "NASDAQ Comp", section: "indices", type: "index" },
  { symbol: "^NDX", name: "NASDAQ 100", section: "indices", type: "index" },
  { symbol: "^BVSP", name: "Bovespa", section: "indices", type: "index" },
  { symbol: "^MERV", name: "Merval", section: "indices", type: "index" },
  { symbol: "^FTSE", name: "FTSE 100", section: "indices", type: "index" },
  { symbol: "^GDAXI", name: "DAX", section: "indices", type: "index" },
  { symbol: "^IBEX", name: "IBEX 35", section: "indices", type: "index" },
  { symbol: "^N225", name: "Nikkei 225", section: "indices", type: "index" },
  { symbol: "^HSI", name: "Hang Seng", section: "indices", type: "index" },
  { symbol: "^STOXX50E", name: "Euro Stoxx 50", section: "indices", type: "index" },

  { symbol: "USDCLP=X", name: "Dólar (USD/CLP)", section: "monedas", type: "currency" },
  { symbol: "EURCLP=X", name: "Euro (EUR/CLP)", section: "monedas", type: "currency" },
  { symbol: "EURUSD=X", name: "Euro (EUR/USD)", section: "monedas", type: "currency" },
  { symbol: "GBPUSD=X", name: "Libra (GBP/USD)", section: "monedas", type: "currency" },
  { symbol: "USDBRL=X", name: "Real (USD/BRL)", section: "monedas", type: "currency" },
  { symbol: "USDMXN=X", name: "Peso Mex. (USD/MXN)", section: "monedas", type: "currency" },
  { symbol: "USDARS=X", name: "Peso Arg. (USD/ARS)", section: "monedas", type: "currency" },
  { symbol: "USDCOP=X", name: "Peso Col. (USD/COP)", section: "monedas", type: "currency" },
  { symbol: "USDJPY=X", name: "Yen (USD/JPY)", section: "monedas", type: "currency" },
  { symbol: "AUDUSD=X", name: "Dólar Aus. (AUD/USD)", section: "monedas", type: "currency" },

  { symbol: "HG=F", name: "Cobre", section: "commodities", type: "commodity" },
  { symbol: "CL=F", name: "Petróleo WTI", section: "commodities", type: "commodity" },
  { symbol: "GC=F", name: "Oro Oz.", section: "commodities", type: "commodity" },
  { symbol: "SI=F", name: "Plata", section: "commodities", type: "commodity" },
  { symbol: "NG=F", name: "Gas Natural", section: "commodities", type: "commodity" },

  { symbol: "^TNX", name: "US Treasury 10Y", section: "bonos", type: "bond" },
  { symbol: "^FVX", name: "US Treasury 5Y", section: "bonos", type: "bond" },
  { symbol: "^IRX", name: "US Treasury 2Y", section: "bonos", type: "bond" },

  { symbol: "BTC-USD", name: "Bitcoin", section: "crypto", type: "crypto" },
  { symbol: "ETH-USD", name: "Ethereum", section: "crypto", type: "crypto" },
];

function fetchUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith("https") ? https : http;
    const req = protocol.get(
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
            const full = redirectUrl.startsWith("http") ? redirectUrl : new URL(redirectUrl, url).href;
            fetchUrl(full).then(resolve).catch(reject);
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

async function fetchYahooQuotes(symbols: string[]): Promise<Map<string, MarketQuote>> {
  const result = new Map<string, MarketQuote>();
  const symbolsStr = symbols.join(",");
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbolsStr)}&fields=regularMarketPrice,regularMarketChange,regularMarketChangePercent,shortName,currency`;

  try {
    const body = await fetchUrl(url);
    const data = JSON.parse(body);
    const results = data?.quoteResponse?.result || [];

    for (const q of results) {
      const config = YAHOO_SYMBOLS.find((s) => s.symbol === q.symbol);
      result.set(q.symbol, {
        symbol: q.symbol,
        name: config?.name || q.shortName || q.symbol,
        price: q.regularMarketPrice ?? 0,
        change: q.regularMarketChange ?? 0,
        changePercent: q.regularMarketChangePercent ?? 0,
        currency: q.currency || "USD",
        type: config?.type || "index",
      });
    }
  } catch (err) {
    console.warn("[Market] Yahoo v7 failed:", (err as Error).message);
  }

  return result;
}

async function fetchViaYahooV8(symbols: string[]): Promise<Map<string, MarketQuote>> {
  const result = new Map<string, MarketQuote>();

  const batchSize = 5;
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const promises = batch.map(async (sym) => {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`;
        const body = await fetchUrl(url);
        const data = JSON.parse(body);
        const r = data?.chart?.result?.[0];
        if (!r) return;

        const meta = r.meta;
        const config = YAHOO_SYMBOLS.find((s) => s.symbol === sym);
        const price = meta.regularMarketPrice ?? 0;
        const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
        const change = price - prevClose;
        const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;

        result.set(sym, {
          symbol: sym,
          name: config?.name || meta.shortName || sym,
          price,
          change: Math.round(change * 100) / 100,
          changePercent: Math.round(changePct * 100) / 100,
          currency: meta.currency || "USD",
          type: config?.type || "index",
        });
      } catch {}
    });
    await Promise.all(promises);
  }

  return result;
}

interface MindicadorData {
  uf: { valor: number };
  utm: { valor: number };
  dolar: { valor: number };
  euro: { valor: number };
  ipc: { valor: number };
  tpm: { valor: number };
  bitcoin: { valor: number };
}

async function fetchMindicador(): Promise<MarketQuote[]> {
  const quotes: MarketQuote[] = [];
  try {
    const body = await fetchUrl("https://mindicador.cl/api");
    const data: MindicadorData = JSON.parse(body);

    if (data.uf?.valor) {
      quotes.push({
        symbol: "UF", name: "UF", price: data.uf.valor,
        change: 0, changePercent: 0, currency: "CLP", type: "indicator",
      });
    }
    if (data.utm?.valor) {
      quotes.push({
        symbol: "UTM", name: "UTM", price: data.utm.valor,
        change: 0, changePercent: 0, currency: "CLP", type: "indicator",
      });
    }
    if (data.dolar?.valor) {
      quotes.push({
        symbol: "DOLAR_OBS", name: "Dólar Observado", price: data.dolar.valor,
        change: 0, changePercent: 0, currency: "CLP", type: "indicator",
      });
    }
    if (data.ipc?.valor !== undefined) {
      quotes.push({
        symbol: "IPC", name: "IPC Mensual", price: data.ipc.valor,
        change: 0, changePercent: 0, currency: "%", type: "indicator",
      });
    }
    if (data.tpm?.valor !== undefined) {
      quotes.push({
        symbol: "TPM", name: "TPM (Tasa Pol. Monetaria)", price: data.tpm.valor,
        change: 0, changePercent: 0, currency: "%", type: "indicator",
      });
    }
  } catch (err) {
    console.warn("[Market] Mindicador.cl failed:", (err as Error).message);
  }
  return quotes;
}

export async function getMarketData(forceRefresh = false): Promise<MarketData> {
  const now = Date.now();

  if (!forceRefresh && cachedMarketData && now - lastFetchTime < CACHE_TTL) {
    return cachedMarketData;
  }

  const symbols = YAHOO_SYMBOLS.map((s) => s.symbol);

  let quotesMap = await fetchYahooQuotes(symbols);

  if (quotesMap.size === 0) {
    console.log("[Market] v7 failed, trying v8 chart API...");
    quotesMap = await fetchViaYahooV8(symbols);
  } else {
    const missing = symbols.filter((s) => !quotesMap.has(s));
    if (missing.length > 0) {
      const fallback = await fetchViaYahooV8(missing);
      for (const [k, v] of fallback) quotesMap.set(k, v);
    }
  }

  const chileanIndicators = await fetchMindicador();

  if (quotesMap.size === 0 && chileanIndicators.length === 0 && cachedMarketData) {
    console.log("[Market] All APIs failed, returning cached data");
    return cachedMarketData;
  }

  const sectionOrder = ["indicadores", "indices", "monedas", "commodities", "bonos", "crypto"];
  const sectionTitles: Record<string, string> = {
    indicadores: "Indicadores Chile",
    indices: "Índices",
    monedas: "Monedas",
    commodities: "Commodities",
    bonos: "Renta Fija / Bonos",
    crypto: "Criptomonedas",
  };
  const sectionColumns: Record<string, string[]> = {
    indicadores: ["Indicador", "Valor", ""],
    indices: ["Índice", "Puntos", "Var.%"],
    monedas: ["Moneda", "Valor", "Var.%"],
    commodities: ["Commodity", "Valor (USD)", "Var.%"],
    bonos: ["Bono", "Tasa", "Var.%"],
    crypto: ["Cripto", "Valor (USD)", "Var.%"],
  };

  const sectionItems: Record<string, MarketQuote[]> = {};
  for (const s of sectionOrder) sectionItems[s] = [];

  sectionItems["indicadores"] = chileanIndicators;

  for (const config of YAHOO_SYMBOLS) {
    const quote = quotesMap.get(config.symbol);
    if (quote && quote.price > 0) {
      sectionItems[config.section]?.push(quote);
    }
  }

  const sections: MarketSection[] = sectionOrder
    .filter((s) => sectionItems[s].length > 0)
    .map((s) => ({
      title: sectionTitles[s],
      columns: sectionColumns[s],
      items: sectionItems[s],
    }));

  cachedMarketData = {
    sections,
    lastUpdate: new Date().toISOString(),
  };
  lastFetchTime = now;

  const total = sections.reduce((acc, s) => acc + s.items.length, 0);
  console.log(`[Market] Fetched ${total} market quotes across ${sections.length} sections`);
  return cachedMarketData;
}
