import * as https from "https";
import * as fs from "fs";
import * as path from "path";
import type { CMFFondo } from "./cmf-parser";

const CMF_ENTITY_URL = "https://www.cmfchile.cl/institucional/mercados/entidad.php";
const CMF_LISTING_URL = "https://www.cmfchile.cl/institucional/mercados/consulta.php";
const CACHE_JSON = path.join("/tmp", "fires_fondos_parsed.json");
const CACHE_TTL = 12 * 60 * 60 * 1000;

let cachedData: CMFFondo[] | null = null;
let lastFetchTime = 0;

function fetchHTML(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: "GET",
      timeout: 20000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "text/html",
        Referer: "https://www.cmfchile.cl/institucional/mercados/",
      },
    };
    const req = https.request(options, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
    req.end();
  });
}

function decodeHTMLEntities(text: string): string {
  return text
    .replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í")
    .replace(/&oacute;/g, "ó").replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ")
    .replace(/&Aacute;/g, "Á").replace(/&Eacute;/g, "É").replace(/&Iacute;/g, "Í")
    .replace(/&Oacute;/g, "Ó").replace(/&Uacute;/g, "Ú").replace(/&Ntilde;/g, "Ñ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function extractTableCells(html: string): string[][] {
  const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
  const rows: string[][] = [];
  for (const tr of trMatches) {
    const tdMatches = tr.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi) || [];
    const cells = tdMatches.map((td) => decodeHTMLEntities(td));
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

async function fetchActiveRuns(): Promise<number[]> {
  const url = `${CMF_LISTING_URL}?mercado=V&Estado=VI&entidad=FIRES`;
  const html = await fetchHTML(url);
  const matches = html.match(/rut=(\d+)/g) || [];
  const runs = new Set<number>();
  for (const m of matches) {
    const num = parseInt(m.replace("rut=", ""), 10);
    if (!isNaN(num)) runs.add(num);
  }
  return [...runs].sort((a, b) => a - b);
}

interface FundBasicInfo {
  foRun: number;
  nombre: string;
  nombreCorto: string;
  tipoFondo: string;
  rutAdmin: string;
  administradora: string;
  fechaInicio: string | null;
  fechaTermino: string | null;
  vigencia: string;
}

function parseBasicInfo(html: string, foRun: number): FundBasicInfo | null {
  const rows = extractTableCells(html);
  const info: FundBasicInfo = {
    foRun,
    nombre: "",
    nombreCorto: "",
    tipoFondo: "",
    rutAdmin: "",
    administradora: "",
    fechaInicio: null,
    fechaTermino: null,
    vigencia: "",
  };

  for (const cells of rows) {
    if (cells.length < 2) continue;
    const label = cells[0].toLowerCase();
    const value = cells[1];

    if (label.includes("nombre fondo") && !label.includes("corto")) {
      info.nombre = value;
    } else if (label.includes("nombre corto")) {
      info.nombreCorto = value;
    } else if (label.includes("tipo de fondo")) {
      info.tipoFondo = value;
    } else if (label.includes("r.u.t. administradora") || label.includes("rut administradora")) {
      info.rutAdmin = value;
    } else if (label.includes("social administradora") || label.includes("razon social")) {
      info.administradora = value;
    } else if (label.includes("inicio operaciones")) {
      info.fechaInicio = value || null;
    } else if (label.includes("termino operaciones") || label.includes("término operaciones")) {
      info.fechaTermino = value || null;
    } else if (label.includes("vigencia")) {
      info.vigencia = value;
    }
  }

  if (!info.nombre && !info.nombreCorto) return null;
  if (!info.nombre) info.nombre = info.nombreCorto;

  return info;
}

interface SerieInfo {
  serie: string;
  caracteristica: string;
  fechaInicio: string | null;
  fechaTermino: string | null;
  valorInicial: number | null;
}

function parseSeriesInfo(html: string): SerieInfo[] {
  const rows = extractTableCells(html);
  const series: SerieInfo[] = [];

  let headerFound = false;
  for (const cells of rows) {
    if (cells.some(c => c.toLowerCase().includes("serie") && c.length < 20)) {
      if (cells.some(c => c.toLowerCase().includes("valor inicial") || c.toLowerCase().includes("fecha inicio"))) {
        headerFound = true;
        continue;
      }
    }
    if (!headerFound) continue;
    if (cells.length < 3) continue;

    const serie = cells[0].trim();
    if (!serie || serie.toLowerCase() === "serie") continue;

    const caracteristica = cells.length > 1 ? cells[1].trim() : "";
    const fechaInicio = cells.length > 2 ? (cells[2].trim() || null) : null;
    const fechaTermino = cells.length > 3 ? (cells[3].trim() || null) : null;
    const valorStr = cells.length > 4 ? cells[4].trim() : "";
    const valorInicial = valorStr ? parseFloat(valorStr.replace(/,/g, ".")) || null : null;

    if (serie.length > 30) continue;

    series.push({ serie, caracteristica, fechaInicio, fechaTermino, valorInicial });
  }

  return series;
}

function parseFechaToISO(fecha: string | null): string | null {
  if (!fecha) return null;
  const m = fecha.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const m2 = fecha.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m2) return fecha;
  return null;
}

function mapTipoFondoToCategoria(tipo: string): string {
  const t = tipo.toLowerCase();
  if (t.includes("inmobiliario") || t.includes("real estate")) return "Inmobiliario";
  if (t.includes("deuda") || t.includes("credito") || t.includes("renta fija")) return "Deuda";
  if (t.includes("accion") || t.includes("equity") || t.includes("renta variable")) return "Accionario";
  if (t.includes("infraestructura")) return "Infraestructura";
  if (t.includes("privado") || t.includes("private")) return "Private Equity";
  if (t.includes("venture") || t.includes("capital riesgo")) return "Venture Capital";
  if (t.includes("balanceado") || t.includes("mixto")) return "Balanceado";
  if (t.includes("money market") || t.includes("monetario")) return "Money Market";
  return "Otros";
}

async function fetchFundData(foRun: number): Promise<CMFFondo[] | null> {
  try {
    const tab1Url = `${CMF_ENTITY_URL}?mercado=V&rut=${foRun}&tipoentidad=FIRES&vig=VI&control=svs&pestania=1`;
    const tab1Html = await fetchHTML(tab1Url);
    const basicInfo = parseBasicInfo(tab1Html, foRun);
    if (!basicInfo) return null;

    await new Promise(r => setTimeout(r, 100));

    const tab14Url = `${CMF_ENTITY_URL}?mercado=V&rut=${foRun}&tipoentidad=FIRES&vig=VI&control=svs&pestania=14`;
    const tab14Html = await fetchHTML(tab14Url);
    const seriesInfo = parseSeriesInfo(tab14Html);

    const activeSeries = seriesInfo.filter(s => !s.fechaTermino || s.fechaTermino.trim() === "");
    const seriesToUse = activeSeries.length > 0 ? activeSeries : (seriesInfo.length > 0 ? [seriesInfo[seriesInfo.length - 1]] : [{ serie: "UNICA", caracteristica: "", fechaInicio: null, fechaTermino: null, valorInicial: null }]);

    const fechaInicioISO = parseFechaToISO(basicInfo.fechaInicio);
    const categoria = mapTipoFondoToCategoria(basicInfo.tipoFondo);
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");

    return seriesToUse.map(serie => ({
      id: `FI-${foRun}-${serie.serie}`,
      foRun,
      serie: serie.serie,
      nombre: basicInfo.nombre,
      agf: basicInfo.administradora,
      categoria,
      categoriaDetalle: basicInfo.tipoFondo,
      claseInversionista: serie.caracteristica || "",
      serieDigital: false,
      fechaReporte: today,
      moneda: "CLP",
      rentMtd: null,
      rent3m: null,
      rent6m: null,
      rentYtd: null,
      rentNominal1a: null,
      rentReal1a: null,
      rentNominal3a: null,
      rentReal3a: null,
      rentNominal5a: null,
      rentReal5a: null,
      rentNominal10a: null,
      rentReal10a: null,
      indRarPond: null,
      tac: null,
      volatilidad: null,
      srri: null,
      performanceRating: null,
      patrimonio: null,
      minAmount: null,
      minAmountMoneda: "CLP",
      tipoInversion: "Otros" as const,
      fechaInicio: fechaInicioISO,
      tipoFondo: basicInfo.tipoFondo,
      registroCMF: `FIRES-${foRun}`,
      fechaStats: undefined,
    }));
  } catch (err) {
    console.warn(`[FIRES] Failed to fetch fund ${foRun}:`, (err as Error).message);
    return null;
  }
}

async function fetchAllFIRES(): Promise<CMFFondo[]> {
  console.log("[FIRES] Fetching active FIRES fund listing...");
  const runs = await fetchActiveRuns();
  console.log(`[FIRES] Found ${runs.length} active FIRES funds`);

  const allFondos: CMFFondo[] = [];
  for (let i = 0; i < runs.length; i++) {
    const fondos = await fetchFundData(runs[i]);
    if (fondos) allFondos.push(...fondos);

    if (i < runs.length - 1) {
      await new Promise(r => setTimeout(r, 150));
    }
    if ((i + 1) % 20 === 0) {
      console.log(`[FIRES] Fetched ${i + 1}/${runs.length} funds (${allFondos.length} series total)`);
    }
  }

  console.log(`[FIRES] Fetched ${allFondos.length} fund series from ${runs.length} funds`);
  return allFondos;
}

export async function getFIRESData(forceRefresh = false): Promise<CMFFondo[]> {
  const now = Date.now();

  if (!forceRefresh && cachedData && now - lastFetchTime < CACHE_TTL) {
    return cachedData;
  }

  if (!forceRefresh && fs.existsSync(CACHE_JSON)) {
    try {
      const stat = fs.statSync(CACHE_JSON);
      if (now - stat.mtimeMs < CACHE_TTL) {
        const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
        cachedData = JSON.parse(jsonData);
        lastFetchTime = now;
        console.log(`[FIRES] Loaded ${cachedData!.length} entries from cache`);
        return cachedData!;
      }
    } catch {}
  }

  try {
    cachedData = await fetchAllFIRES();
    fs.writeFileSync(CACHE_JSON, JSON.stringify(cachedData));
    lastFetchTime = now;
    return cachedData;
  } catch (err) {
    console.error("[FIRES] Error fetching FIRES data:", err);

    if (fs.existsSync(CACHE_JSON)) {
      const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
      cachedData = JSON.parse(jsonData);
      lastFetchTime = now;
      return cachedData!;
    }

    throw new Error("No FIRES data available");
  }
}

export function getFIRESAGFList(data: CMFFondo[]): string[] {
  return [...new Set(data.map(f => f.agf).filter(Boolean))].sort();
}

export function getFIRESCategoriaList(data: CMFFondo[]): string[] {
  return [...new Set(data.map(f => f.categoria))].sort();
}

export function getFIRESCategoriaDetalleList(data: CMFFondo[]): string[] {
  return [...new Set(data.map(f => f.categoriaDetalle).filter(Boolean))].sort();
}
