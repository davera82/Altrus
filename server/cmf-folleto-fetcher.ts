import https from "https";
import http from "http";

interface FolletoResult {
  url: string;
  serie: string;
  foRun: number;
}

const rutAdminCache: Map<number, string> = new Map();

function fetchHtml(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https") ? https : http;
    client.get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(data));
      res.on("error", reject);
    }).on("error", reject);
  });
}

function postData(url: string, body: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const options = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(body),
        "User-Agent": "Mozilla/5.0",
      },
    };
    const client = url.startsWith("https") ? https : http;
    const req = client.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(data));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function getRutAdmin(foRun: number): Promise<string | null> {
  if (rutAdminCache.has(foRun)) {
    return rutAdminCache.get(foRun)!;
  }

  const url = `https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=RGFMU&vig=VI&control=svs&pestania=68`;
  const html = await fetchHtml(url);

  const match = html.match(/verFolleto\('\d+','[^']+','(\d+)'\)/);
  if (match) {
    const rutAdmin = match[1];
    rutAdminCache.set(foRun, rutAdmin);
    return rutAdmin;
  }
  return null;
}

export async function getFolletoUrl(foRun: number, serie: string): Promise<FolletoResult | null> {
  const rutAdmin = await getRutAdmin(foRun);
  if (!rutAdmin) {
    console.warn(`[Folleto] No rutAdmin found for foRun=${foRun}`);
    return null;
  }

  const body = `runFondo=${foRun}&serie=${encodeURIComponent(serie)}&rutAdmin=${rutAdmin}`;
  const response = await postData(
    "https://www.cmfchile.cl/institucional/inc/ver_folleto_fm.php",
    body
  );

  const path = response.trim();
  if (!path || path.length < 10) {
    console.warn(`[Folleto] Empty or invalid response for foRun=${foRun} serie=${serie}`);
    return null;
  }

  const fullUrl = `https://www.cmfchile.cl${path}`;
  return { url: fullUrl, serie, foRun };
}
