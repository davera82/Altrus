import * as https from "https";
import * as http from "http";

const CACHE_TTL = 10 * 60 * 1000;

export interface NewsItem {
  title: string;
  description: string;
  link: string;
  pubDate: string;
  source: string;
  sourceIcon: string;
  category: string;
}

interface NewsData {
  articles: NewsItem[];
  lastUpdate: string;
}

let cachedNews: NewsData | null = null;
let lastFetchTime = 0;
let needsFirstFetch = true;

interface RSSSource {
  url: string;
  name: string;
  icon: string;
  category: string;
}

const RSS_SOURCES: RSSSource[] = [
  {
    url: "https://news.google.com/rss/search?q=bolsa+mercados+acciones+fondos+mutuos+inversiones+chile+IPSA&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News Chile",
    icon: "GN",
    category: "Mercados Chile",
  },
  {
    url: "https://news.google.com/rss/search?q=dolar+peso+inflacion+banco+central+chile+TPM+economia+chilena&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News Chile",
    icon: "GN",
    category: "Economía Chile",
  },
  {
    url: "https://news.google.com/rss/search?q=mercados+globales+Wall+Street+S%26P+500+Nasdaq+Dow+Jones+bolsas+mundiales&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News",
    icon: "GN",
    category: "Mercados Globales",
  },
  {
    url: "https://news.google.com/rss/search?q=commodities+cobre+litio+petroleo+oro+materias+primas&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News",
    icon: "GN",
    category: "Commodities",
  },
  {
    url: "https://news.google.com/rss/search?q=dolar+tipo+cambio+divisa+moneda+forex+peso&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News",
    icon: "GN",
    category: "Divisas",
  },
  {
    url: "https://news.google.com/rss/search?q=empresas+latinoamericanas+Latam+Mercado+Libre+Falabella+Copec+SQM+BBVA&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News",
    icon: "GN",
    category: "Empresas LatAm",
  },
  {
    url: "https://news.google.com/rss/search?q=empresas+tecnologicas+Apple+Google+Microsoft+Nvidia+Amazon+Meta+Tesla&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News",
    icon: "GN",
    category: "Tecnología",
  },
  {
    url: "https://www.df.cl/mercados/rss",
    name: "Diario Financiero",
    icon: "DF",
    category: "Mercados Chile",
  },
  {
    url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada",
    name: "El País Economía",
    icon: "EP",
    category: "Internacional",
  },
];

const BLOCKED_SOURCES = ["investing.com", "investing"];

const RELEVANCE_KEYWORDS = [
  { pattern: /\b(chile|chileno|chilena|santiago|IPSA|peso chileno|CLP)\b/i, score: 6 },
  { pattern: /\b(fondos?\s+mutuos?|AFP|AGF|SVS|CMF|superintendencia)\b/i, score: 6 },
  { pattern: /\b(Falabella|SQM|Copec|LATAM|Cencosud|Enel Chile|BCI|Banco de Chile|Itaú)\b/i, score: 5 },
  { pattern: /\b(bolsa|acciones|renta\s+variable|renta\s+fija|bono|ETF|índice|indice)\b/i, score: 4 },
  { pattern: /\b(banco\s+central|tasa\s+de\s+inter[eé]s|pol[ií]tica\s+monetaria|TPM)\b/i, score: 5 },
  { pattern: /\b(inflaci[oó]n|IPC|PIB|crecimiento\s+econ[oó]mico|recesi[oó]n)\b/i, score: 3 },
  { pattern: /\b(d[oó]lar|euro|divisa|tipo\s+de\s+cambio|forex|peso)\b/i, score: 4 },
  { pattern: /\b(cobre|litio|commodit|materias?\s+primas?|petr[oó]leo|oro|plata)\b/i, score: 4 },
  { pattern: /\b(Wall\s+Street|S&P\s+500|Nasdaq|Dow\s+Jones|Fed|Reserva\s+Federal|BCE)\b/i, score: 3 },
  { pattern: /\b(Mercado\s+Libre|Nubank|Globant|BBVA|Santander|Bancolombia)\b/i, score: 3 },
  { pattern: /\b(Apple|Google|Microsoft|Nvidia|Amazon|Meta|Tesla|Netflix|AMD|Intel)\b/i, score: 3 },
  { pattern: /\b(inversi[oó]n|inversionistas?|portafolio|rendimiento|rentabilidad|dividendo)\b/i, score: 3 },
  { pattern: /\b(mercados?\s+financieros?|econom[ií]a|finanzas)\b/i, score: 2 },
  { pattern: /\b(aranceles?|tarifa|comercio\s+internacional|exportaci[oó]n|importaci[oó]n)\b/i, score: 2 },
  { pattern: /\b(bitcoin|cripto|ethereum|blockchain)\b/i, score: 2 },
  { pattern: /\b(latinoam[eé]rica|M[eé]xico|Brasil|Colombia|Per[uú]|Argentina)\b/i, score: 2 },
];

function fetchRaw(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith("https") ? https : http;
    const req = protocol.get(
      url,
      {
        timeout: 10000,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ClarityFondos/1.0)",
          Accept: "application/rss+xml, application/xml, text/xml, */*",
        },
      },
      (response) => {
        if (response.statusCode === 301 || response.statusCode === 302 || response.statusCode === 308) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            const full = redirectUrl.startsWith("http") ? redirectUrl : new URL(redirectUrl, url).href;
            fetchRaw(full).then(resolve).catch(reject);
            return;
          }
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)))
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function parseRSS(xml: string, source: RSSSource): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];

    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const linkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const dateMatch = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)
      || block.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i);
    const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    let title = titleMatch ? decodeEntities(titleMatch[1]) : "";
    if (!title) continue;

    let description = descMatch ? decodeEntities(descMatch[1]).slice(0, 200) : "";
    const link = linkMatch ? decodeEntities(linkMatch[1]).trim() : "";
    const pubDate = dateMatch ? dateMatch[1].trim() : new Date().toISOString();

    let itemSource = source.name;
    let itemIcon = source.icon;

    if (sourceMatch) {
      const realSource = decodeEntities(sourceMatch[1]);
      if (realSource) {
        itemSource = realSource;
        itemIcon = realSource.slice(0, 2).toUpperCase();
      }
    }

    if (title.includes(" - ") && source.name.includes("Google")) {
      const lastDash = title.lastIndexOf(" - ");
      const possibleSource = title.slice(lastDash + 3).trim();
      if (possibleSource.length < 30 && possibleSource.length > 1) {
        itemSource = possibleSource;
        itemIcon = possibleSource.slice(0, 2).toUpperCase();
        title = title.slice(0, lastDash).trim();
      }
    }

    items.push({
      title,
      description,
      link,
      pubDate,
      source: itemSource,
      sourceIcon: itemIcon,
      category: source.category,
    });
  }

  return items;
}

async function fetchFromSource(source: RSSSource): Promise<NewsItem[]> {
  try {
    const xml = await fetchRaw(source.url);
    return parseRSS(xml, source);
  } catch (err) {
    console.warn(`[News] Failed to fetch ${source.name} (${source.url}):`, (err as Error).message);
    return [];
  }
}

export async function getFinancialNews(forceRefresh = false): Promise<NewsData> {
  const now = Date.now();

  if (!forceRefresh && !needsFirstFetch && cachedNews && now - lastFetchTime < CACHE_TTL) {
    return cachedNews;
  }
  needsFirstFetch = false;

  console.log(`[News] Fetching from ${RSS_SOURCES.length} sources...`);
  const results = await Promise.allSettled(RSS_SOURCES.map((s) => fetchFromSource(s)));

  let allArticles: NewsItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allArticles.push(...result.value);
    }
  }

  console.log(`[News] Raw articles before filtering: ${allArticles.length}`);

  const beforeBlock = allArticles.length;
  allArticles = allArticles.filter((a) => {
    const srcLower = a.source.toLowerCase();
    return !BLOCKED_SOURCES.some((b) => srcLower.includes(b));
  });
  if (beforeBlock !== allArticles.length) {
    console.log(`[News] Blocked ${beforeBlock - allArticles.length} articles from excluded sources`);
  }

  const spanishPattern = /[áéíóúñü¿¡]/i;
  const commonSpanishWords = /\b(el|la|los|las|del|de|en|que|por|con|para|una|este|esta|sobre|tras|ante|más|según|entre|como|ha|han|fue|ser|son)\b/i;
  allArticles = allArticles.filter((a) => {
    const text = a.title + " " + a.description;
    return spanishPattern.test(text) || commonSpanishWords.test(text);
  });

  const SPAIN_MARKET_PATTERNS = /\b(ibex\s*35|ibex35|mercado\s+español|bolsa\s+(de\s+)?madrid|bolsa\s+española|mercado\s+bursátil\s+español|selectivo\s+español|parqué\s+madrileño|renta\s+variable\s+española|deuda\s+española|bono[s]?\s+español(es)?|prima\s+de\s+riesgo\s+española|tesoro\s+español|letras\s+del\s+tesoro\s+español|productos?\s+español(es)?|economía\s+española|pib\s+español|hacienda\s+española|vivienda.{0,30}españa|hipoteca[s]?\s+español|salario[s]?\s+español|empleo\s+español|paro\s+español|inflación\s+española|poder\s+adquisitivo.{0,20}españa)\b/i;
  const SPAIN_COMPANY_PATTERNS = /\b(telefónica|telefonica|bankinter|caixabank|banco\s+sabadell|sabadell|repsol|iberdrola|endesa|naturgy|inditex|mercadona|mapfre|aena|ferrovial|acciona|amadeus\s+it|sacyr|solaria|cellnex|grifols|fluidra|colonial|merlín\s+properties|logista|redeia|enagás|indra|amancio\s+ortega|ana\s+botín)\b/i;
  const SPAIN_CONTEXT = /\b(españa|español[aes]*|madrid|barcelona|gobierno\s+español|banco\s+de\s+españa|cnmv|ministerio|hacienda|euros?\s+(al\s+)?(año|mes)|seguridad\s+social|autónomos|comunidades\s+autónomas)\b/i;
  const beforeSpain = allArticles.length;
  allArticles = allArticles.filter((a) => {
    const text = a.title + " " + a.description;
    if (SPAIN_MARKET_PATTERNS.test(text)) return false;
    if (SPAIN_COMPANY_PATTERNS.test(text)) return false;
    if (SPAIN_CONTEXT.test(text) && /\b(bolsa|acciones|mercado|inversión|cotiza|bursátil|financier[oa]|ahorro|tributar|fiscal|impuesto|hipoteca|vivienda|salario|empleo|paro|pensión|deuda|déficit)\b/i.test(text)) return false;
    return true;
  });
  if (beforeSpain !== allArticles.length) {
    console.log(`[News] Filtered ${beforeSpain - allArticles.length} Spanish market/company articles`);
  }

  const seen = new Set<string>();
  allArticles = allArticles.filter((a) => {
    const key = a.title.toLowerCase().slice(0, 50);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const MAX_AGE_MS = 48 * 3600 * 1000;
  allArticles = allArticles.filter((a) => {
    const pubTime = new Date(a.pubDate).getTime();
    if (isNaN(pubTime)) return false;
    return Date.now() - pubTime <= MAX_AGE_MS;
  });

  const scored = allArticles.map((a) => {
    const text = a.title + " " + a.description;
    let relevance = 0;
    for (const kw of RELEVANCE_KEYWORDS) {
      if (kw.pattern.test(text)) relevance += kw.score;
    }
    return { article: a, relevance, pubTime: new Date(a.pubDate).getTime() || 0 };
  });

  scored.sort((a, b) => b.pubTime - a.pubTime);

  const MIN_RELEVANCE = 2;
  allArticles = scored
    .filter((s) => s.relevance >= MIN_RELEVANCE)
    .slice(0, 25)
    .map((s) => s.article);

  if (allArticles.length === 0 && cachedNews) {
    console.log("[News] No articles fetched, returning cached data");
    return cachedNews;
  }

  cachedNews = {
    articles: allArticles,
    lastUpdate: new Date().toISOString(),
  };
  lastFetchTime = now;

  console.log(`[News] Fetched ${allArticles.length} articles from ${RSS_SOURCES.length} sources`);
  return cachedNews;
}
