import * as https from "https";
import * as fs from "fs";
import * as path from "path";

const CMF_CARTERA_URL = "https://www.cmfchile.cl/institucional/mercados/entidad.php";
const CACHE_FILE = path.join("/tmp", "cmf_cartera_cache.json");
const CACHE_TTL = 24 * 60 * 60 * 1000;

export interface CarteraInversiones {
  foRun: number;
  periodo: string;
  acciones: number;
  cfi: number;
  cuotasFM: number;
  opciones: number;
  otrosCapitalizacion: number;
  depositosBancarios: number;
  bonosBancarios: number;
  letrasCredito: number;
  pagaresEmpresas: number;
  bonosEmpresas: number;
  pagaresEstado: number;
  bonosEstado: number;
  otrosDeuda: number;
  otrosInstrumentos: number;
  totalInvertido: number;
  pctRentaVariable: number;
  pctRentaFija: number;
  pctOtros: number;
}

let carteraCache: Map<number, CarteraInversiones> = new Map();
let cacheLoadedFromFile = false;

function loadCacheFromFile(): void {
  if (cacheLoadedFromFile) return;
  cacheLoadedFromFile = true;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const stat = fs.statSync(CACHE_FILE);
      if (Date.now() - stat.mtimeMs < CACHE_TTL) {
        const data = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"));
        for (const item of data) {
          carteraCache.set(item.foRun, item);
        }
        console.log(`[CMF-Cartera] Loaded ${carteraCache.size} entries from cache`);
      }
    }
  } catch {}
}

function saveCacheToFile(): void {
  try {
    const data = Array.from(carteraCache.values());
    fs.writeFileSync(CACHE_FILE, JSON.stringify(data));
  } catch {}
}

function fetchHTML(url: string, postData?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: postData ? "POST" : "GET",
      timeout: 15000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "text/html",
        Referer: "https://www.cmfchile.cl/institucional/mercados/",
        ...(postData ? { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(postData).toString() } : {}),
      },
    };

    const req = https.request(options, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
    if (postData) req.write(postData);
    req.end();
  });
}

function parseCarteraHTML(html: string, foRun: number, periodo: string): CarteraInversiones | null {
  const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
  const rows: string[][] = [];
  for (const tr of trMatches) {
    const tdMatches = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
    const cells = tdMatches.map((td) =>
      td.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cells.length >= 5) rows.push(cells);
  }

  if (rows.length < 10) return null;

  const parseAmount = (nacional: string, extranjero: string): number => {
    const n = parseInt(nacional.replace(/\./g, "").replace(/,/g, ""), 10) || 0;
    const e = parseInt(extranjero.replace(/\./g, "").replace(/,/g, ""), 10) || 0;
    return n + e;
  };

  const parsePct = (s: string): number => {
    return parseFloat(s.replace(",", ".")) || 0;
  };

  const getRow = (code: string): string[] | undefined => {
    return rows.find((r) => r[1] && r[1].includes(code));
  };

  const acciones = parseAmount(getRow("4.31.01")?.[2] || "0", getRow("4.31.01")?.[3] || "0");
  const cfi = parseAmount(getRow("4.31.02")?.[2] || "0", getRow("4.31.02")?.[3] || "0");
  const cuotasFM = parseAmount(getRow("4.31.03")?.[2] || "0", getRow("4.31.03")?.[3] || "0");
  const opcionesRow = getRow("4.31.04");
  const opcionesVal = parseAmount(opcionesRow?.[2] || "0", opcionesRow?.[3] || "0");
  const otrosCap = parseAmount(getRow("4.31.09")?.[2] || "0", getRow("4.31.09")?.[3] || "0");
  const depositos = parseAmount(getRow("4.32.01")?.[2] || "0", getRow("4.32.01")?.[3] || "0");
  const bonosBanc = parseAmount(getRow("4.32.02")?.[2] || "0", getRow("4.32.02")?.[3] || "0");
  const letras = parseAmount(getRow("4.32.03")?.[2] || "0", getRow("4.32.03")?.[3] || "0");
  const pagEmp = parseAmount(getRow("4.32.04")?.[2] || "0", getRow("4.32.04")?.[3] || "0");
  const bonosEmp = parseAmount(getRow("4.32.05")?.[2] || "0", getRow("4.32.05")?.[3] || "0");
  const pagEstado = parseAmount(getRow("4.32.06")?.[2] || "0", getRow("4.32.06")?.[3] || "0");
  const bonosEstado = parseAmount(getRow("4.32.07")?.[2] || "0", getRow("4.32.07")?.[3] || "0");
  const otrosDeuda = parseAmount(getRow("4.32.09")?.[2] || "0", getRow("4.32.09")?.[3] || "0");
  const otrosInst = parseAmount(getRow("4.33.01")?.[2] || "0", getRow("4.33.01")?.[3] || "0");

  const totalRow = getRow("4.30.00");
  const totalInvertido = totalRow ? parseAmount(totalRow[2], totalRow[3]) : 0;
  const totalPct = totalRow ? parsePct(totalRow[4]) : 0;

  const rentaVariable = acciones + cfi + cuotasFM + opcionesVal + otrosCap;
  const rentaFija = depositos + bonosBanc + letras + pagEmp + bonosEmp + pagEstado + bonosEstado + otrosDeuda;
  const otros = otrosInst;
  const total = rentaVariable + rentaFija + otros;

  const pctRV = total > 0 ? Math.round((rentaVariable / total) * 1000) / 10 : 0;
  const pctRF = total > 0 ? Math.round((rentaFija / total) * 1000) / 10 : 0;
  const pctOtros = total > 0 ? Math.round((otros / total) * 1000) / 10 : 0;

  return {
    foRun,
    periodo,
    acciones,
    cfi,
    cuotasFM,
    opciones: opcionesVal,
    otrosCapitalizacion: otrosCap,
    depositosBancarios: depositos,
    bonosBancarios: bonosBanc,
    letrasCredito: letras,
    pagaresEmpresas: pagEmp,
    bonosEmpresas: bonosEmp,
    pagaresEstado: pagEstado,
    bonosEstado: bonosEstado,
    otrosDeuda,
    otrosInstrumentos: otrosInst,
    totalInvertido,
    pctRentaVariable: pctRV,
    pctRentaFija: pctRF,
    pctOtros,
  };
}

function getLatestPeriod(): { mm: string; aa: string; label: string } {
  const now = new Date();
  let month = now.getMonth();
  let year = now.getFullYear();
  month -= 1;
  if (month <= 0) { month = 12; year -= 1; }
  const mm = String(month).padStart(2, "0");
  return { mm, aa: String(year), label: `${mm}/${year}` };
}

export async function fetchCarteraForFund(foRun: number): Promise<CarteraInversiones | null> {
  loadCacheFromFile();

  const cached = carteraCache.get(foRun);
  if (cached) return cached;

  const { mm, aa, label } = getLatestPeriod();

  try {
    const url = `${CMF_CARTERA_URL}?mercado=V&rut=${foRun}&tipoentidad=RGFMU&vig=VI&control=svs&pestania=6&`;
    const html = await fetchHTML(url, `tipo=R&mm=${mm}&aa=${aa}`);
    const result = parseCarteraHTML(html, foRun, label);

    if (result) {
      carteraCache.set(foRun, result);
      saveCacheToFile();
    }
    return result;
  } catch (err) {
    console.warn(`[CMF-Cartera] Failed to fetch for RUN ${foRun}:`, (err as Error).message);
    return null;
  }
}

export async function fetchCarteraBatch(foRuns: number[], delayMs = 200): Promise<Map<number, CarteraInversiones>> {
  loadCacheFromFile();
  const results = new Map<number, CarteraInversiones>();
  const toFetch = foRuns.filter((r) => {
    const cached = carteraCache.get(r);
    if (cached) { results.set(r, cached); return false; }
    return true;
  });

  console.log(`[CMF-Cartera] Batch: ${results.size} cached, ${toFetch.length} to fetch`);

  for (let i = 0; i < toFetch.length; i++) {
    const run = toFetch[i];
    const result = await fetchCarteraForFund(run);
    if (result) results.set(run, result);
    if (i < toFetch.length - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    if ((i + 1) % 20 === 0) {
      console.log(`[CMF-Cartera] Fetched ${i + 1}/${toFetch.length}`);
    }
  }

  return results;
}

export function getCachedCartera(foRun: number): CarteraInversiones | null {
  loadCacheFromFile();
  return carteraCache.get(foRun) || null;
}
