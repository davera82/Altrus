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
    url: "https://www.df.cl/mercados/rss",
    name: "Diario Financiero",
    icon: "DF",
    category: "Mercados",
  },
  {
    url: "https://www.df.cl/economia-y-politica/rss",
    name: "Diario Financiero",
    icon: "DF",
    category: "Economia",
  },
  {
    url: "https://www.emol.com/rss/rss.asp?tipo=economia",
    name: "Emol Economia",
    icon: "EM",
    category: "Economia",
  },
  {
    url: "https://www.latercera.com/feed/pulso/",
    name: "Pulso La Tercera",
    icon: "LT",
    category: "Mercados",
  },
  {
    url: "https://www.biobiochile.cl/lista/categorias/economia/feed",
    name: "BioBio Economia",
    icon: "BB",
    category: "Economia",
  },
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

    const title = titleMatch ? decodeEntities(titleMatch[1]) : "";
    if (!title) continue;

    const description = descMatch ? decodeEntities(descMatch[1]).slice(0, 200) : "";
    const link = linkMatch ? decodeEntities(linkMatch[1]).trim() : "";
    const pubDate = dateMatch ? dateMatch[1].trim() : new Date().toISOString();

    items.push({
      title,
      description,
      link,
      pubDate,
      source: source.name,
      sourceIcon: source.icon,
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

  allArticles.sort((a, b) => {
    const da = new Date(a.pubDate).getTime() || 0;
    const db = new Date(b.pubDate).getTime() || 0;
    return db - da;
  });

  const seen = new Set<string>();
  allArticles = allArticles.filter((a) => {
    const key = a.title.toLowerCase().slice(0, 50);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  allArticles = allArticles.slice(0, 50);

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
