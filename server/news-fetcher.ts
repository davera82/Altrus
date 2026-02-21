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

interface RSSSource {
  url: string;
  name: string;
  icon: string;
  category: string;
}

const RSS_SOURCES: RSSSource[] = [
  {
    url: "https://news.google.com/rss/search?q=bolsa+mercados+acciones+fondos+mutuos+inversiones+chile&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News Chile",
    icon: "GN",
    category: "Mercados",
  },
  {
    url: "https://news.google.com/rss/search?q=dolar+peso+inflacion+PIB+tasas+banco+central+chile&hl=es-419&gl=CL&ceid=CL:es-419",
    name: "Google News Chile",
    icon: "GN",
    category: "Economia",
  },
  {
    url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada",
    name: "El Pais Economia",
    icon: "EP",
    category: "Internacional",
  },
  {
    url: "https://es.investing.com/rss/news.rss",
    name: "Investing.com",
    icon: "IN",
    category: "Mercados",
  },
];

const RELEVANCE_KEYWORDS = [
  { pattern: /\b(chile|chileno|chilena|santiago|IPSA|peso chileno|CLP)\b/i, score: 5 },
  { pattern: /\b(fondos?\s+mutuos?|AFP|AGF|SVS|CMF|superintendencia)\b/i, score: 5 },
  { pattern: /\b(bolsa|acciones|renta\s+variable|renta\s+fija|bono|ETF)\b/i, score: 4 },
  { pattern: /\b(banco\s+central|tasa\s+de\s+inter[eé]s|pol[ií]tica\s+monetaria|TPM)\b/i, score: 4 },
  { pattern: /\b(inflaci[oó]n|IPC|PIB|crecimiento\s+econ[oó]mico|recesi[oó]n)\b/i, score: 3 },
  { pattern: /\b(d[oó]lar|euro|divisa|tipo\s+de\s+cambio|forex)\b/i, score: 3 },
  { pattern: /\b(cobre|litio|commodit|materias?\s+primas?|petr[oó]leo|oro)\b/i, score: 3 },
  { pattern: /\b(bitcoin|cripto|ethereum|blockchain)\b/i, score: 2 },
  { pattern: /\b(Wall\s+Street|S&P\s+500|Nasdaq|Fed|Reserva\s+Federal|BCE)\b/i, score: 2 },
  { pattern: /\b(inversi[oó]n|inversionistas?|portafolio|rendimiento|rentabilidad|dividendo)\b/i, score: 3 },
  { pattern: /\b(mercados?\s+financieros?|econom[ií]a|finanzas)\b/i, score: 2 },
  { pattern: /\b(aranceles?|tarifa|comercio\s+internacional|exportaci[oó]n|importaci[oó]n)\b/i, score: 2 },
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

  if (!forceRefresh && cachedNews && now - lastFetchTime < CACHE_TTL) {
    return cachedNews;
  }

  const results = await Promise.allSettled(RSS_SOURCES.map((s) => fetchFromSource(s)));

  let allArticles: NewsItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allArticles.push(...result.value);
    }
  }

  const spanishPattern = /[áéíóúñü¿¡]/i;
  const commonSpanishWords = /\b(el|la|los|las|del|de|en|que|por|con|para|una|este|esta|sobre|tras|ante|más|según|entre|como|ha|han|fue|ser|son)\b/i;
  allArticles = allArticles.filter((a) => {
    const text = a.title + " " + a.description;
    return spanishPattern.test(text) || commonSpanishWords.test(text);
  });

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
    const ageMs = Date.now() - (new Date(a.pubDate).getTime() || Date.now());
    const ageHours = ageMs / 3600000;
    if (ageHours < 2) relevance += 3;
    else if (ageHours < 6) relevance += 2;
    else if (ageHours < 12) relevance += 1;

    return { article: a, relevance };
  });

  scored.sort((a, b) => {
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    const da = new Date(a.article.pubDate).getTime() || 0;
    const db = new Date(b.article.pubDate).getTime() || 0;
    return db - da;
  });

  const MIN_RELEVANCE = 2;
  allArticles = scored
    .filter((s) => s.relevance >= MIN_RELEVANCE)
    .slice(0, 15)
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
