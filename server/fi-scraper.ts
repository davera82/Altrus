import * as https from "https";
import * as fs from "fs";
import * as path from "path";

const CMF_BASE = "https://www.cmfchile.cl/institucional/mercados";
const CMF_LIST_URL = `${CMF_BASE}/consulta.php`;
const CMF_ENTITY_URL = `${CMF_BASE}/entidad.php`;
const CMF_CARTERA_BASE = "https://www.cmfchile.cl/institucional/inc/inf_financiera/ifrs_xml";

const CACHE_DIR = "/tmp/fi_cache";
const LIST_CACHE_FILE = path.join(CACHE_DIR, "fi_list.json");
const CUOTAS_CACHE_FILE = path.join(CACHE_DIR, "fi_cuotas.json");
const CARTERAS_CACHE_FILE = path.join(CACHE_DIR, "fi_carteras.json");
const LIST_CACHE_TTL = 24 * 60 * 60 * 1000;
const CUOTA_CACHE_TTL = 6 * 60 * 60 * 1000;

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0",
];

function randomUA(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function randomDelay(): Promise<void> {
  return sleep(1500 + Math.random() * 2500);
}

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

export interface FIFund {
  rut: string;
  rutNum: number;
  nombre: string;
  administradora: string;
  tipo: "FIRES" | "FINRE";
  cmfRow: string;
}

export interface FICuotaEntry {
  fecha: string;
  serie: string;
  moneda: string;
  valorLibro: number | null;
  valorEconomico: number | null;
  patrimonioNeto: number | null;
  activoTotal: number | null;
  numAportantes: number | null;
  aportantesInstitucionales: number | null;
}

export interface FICuotaData {
  rutNum: number;
  nombre: string;
  tipo: "FIRES" | "FINRE";
  entries: FICuotaEntry[];
  fetchedAt: number;
}

export interface FICarteraHolding {
  clasificacion: string;
  nemotecnico: string;
  rutEmisor: string;
  codigoPais: string;
  tipoInstrumento: string;
  fechaVencimiento: string;
  situacion: string;
  riesgo: string;
  grupoEmpresarial: string;
  cantidad: number | null;
  tipoUnidades: string;
  tirValorPar: number | null;
  codigoValorizacion: string;
  baseTasa: string;
  tipoInteres: string;
  valorizacionCierre: number | null;
  monedaLiquidacion: string;
  paisTransaccion: string;
  pctCapitalEmisor: number | null;
  pctActivoEmisor: number | null;
  pctActivoFondo: number | null;
}

export interface FICarteraExtHolding {
  clasificacion: string;
  isinCusip: string;
  nemotecnico: string;
  nombreEmisor: string;
  codigoPais: string;
  tipoInstrumento: string;
  fechaVencimiento: string;
  situacion: string;
  riesgo: string;
  grupoEmpresarial: string;
  cantidad: number | null;
  tipoUnidades: string;
  tirValorPar: number | null;
  codigoValorizacion: string;
  baseTasa: string;
  tipoInteres: string;
  valorizacionCierre: number | null;
  monedaLiquidacion: string;
  paisTransaccion: string;
  pctCapitalEmisor: number | null;
  pctActivoEmisor: number | null;
  pctActivoFondo: number | null;
}

export interface FICarteraData {
  rutNum: number;
  periodo: string;
  nacional: FICarteraHolding[];
  extranjera: FICarteraExtHolding[];
  fetchedAt: number;
}

function fetchHTMLRaw(url: string, postData?: string, timeoutMs: number = 30000): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      method: postData ? "POST" : "GET",
      timeout: timeoutMs,
      headers: {
        "User-Agent": randomUA(),
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-CL,es;q=0.9,en;q=0.8",
        Referer: "https://www.cmfchile.cl/institucional/mercados/",
        ...(postData
          ? {
              "Content-Type": "application/x-www-form-urlencoded",
              "Content-Length": Buffer.byteLength(postData).toString(),
            }
          : {}),
      },
    };

    const req = https.request(options, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        const redirectUrl = response.headers.location;
        if (redirectUrl) {
          const fullUrl = redirectUrl.startsWith("http") ? redirectUrl : `https://${parsedUrl.hostname}${redirectUrl}`;
          fetchHTMLRaw(fullUrl, undefined, timeoutMs).then(resolve).catch(reject);
          response.resume();
          return;
        }
      }
      if (response.statusCode === 404) {
        resolve("");
        response.resume();
        return;
      }
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Timeout"));
    });
    if (postData) req.write(postData);
    req.end();
  });
}

async function fetchWithRetry(url: string, postData?: string, maxRetries: number = 3): Promise<string> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fetchHTMLRaw(url, postData);
    } catch (err: any) {
      if (attempt === maxRetries - 1) throw err;
      const waitMs = Math.pow(2, attempt) * 2000 + Math.random() * 1000;
      console.log(`[FI-Scraper] Retry ${attempt + 1}/${maxRetries} after ${Math.round(waitMs)}ms: ${err.message}`);
      await sleep(waitMs);
    }
  }
  return "";
}

function extractTableRows(html: string): string[][] {
  const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
  const rows: string[][] = [];
  for (const tr of trMatches) {
    const cellMatches = tr.match(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi) || [];
    const cells = cellMatches.map((cell) =>
      cell.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&oacute;/gi, "ó").replace(/&ordm;/gi, "º").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cells.length >= 2) rows.push(cells);
  }
  return rows;
}

function parseChileanNumber(s: string): number | null {
  if (!s || s.trim() === "" || s.trim() === "-") return null;
  const cleaned = s.replace(/\./g, "").replace(",", ".").trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function parseCurrency(s: string): string {
  const trimmed = s.trim();
  if (trimmed === "$$" || trimmed.includes("$$")) return "CLP";
  if (trimmed.includes("US$") || trimmed === "US$") return "USD";
  if (trimmed === "UF" || trimmed.includes("UF")) return "UF";
  if (trimmed.includes("EUR") || trimmed === "EUR") return "EUR";
  return trimmed || "CLP";
}

export async function fetchFIList(): Promise<FIFund[]> {
  ensureCacheDir();

  try {
    if (fs.existsSync(LIST_CACHE_FILE)) {
      const stat = fs.statSync(LIST_CACHE_FILE);
      if (Date.now() - stat.mtimeMs < LIST_CACHE_TTL) {
        const cached = JSON.parse(fs.readFileSync(LIST_CACHE_FILE, "utf-8")) as FIFund[];
        console.log(`[FI-Scraper] Loaded ${cached.length} funds from cache`);
        return cached;
      }
    }
  } catch {}

  const funds: FIFund[] = [];

  for (const tipo of ["FIRES", "FINRE"] as const) {
    console.log(`[FI-Scraper] Fetching ${tipo} fund list...`);
    const url = `${CMF_LIST_URL}?mercado=V&Estado=VI&entidad=${tipo}`;
    const html = await fetchWithRetry(url);

    const rows = extractTableRows(html);
    let skippedFirst = false;
    for (const cells of rows) {
      if (!skippedFirst) {
        if (cells.some((c) => c.toLowerCase().includes("r.u.t") || c.toLowerCase().includes("entidad"))) {
          skippedFirst = true;
          continue;
        }
      }
      if (cells.length < 3) continue;

      const rut = cells[0].trim();
      const nombre = cells[1].trim();
      const administradora = cells[2].trim();

      if (!rut || !nombre) continue;

      const rutParts = rut.split("-");
      const rutNum = parseInt(rutParts[0].replace(/\./g, ""), 10);
      if (isNaN(rutNum)) continue;

      let cmfRow = "";
      const trHtml = html;
      const rowPattern = new RegExp(`row=([^&"']+)[^>]*>[^<]*${rut.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
      const rowMatchInHtml = trHtml.match(rowPattern);
      if (rowMatchInHtml) {
        cmfRow = rowMatchInHtml[1];
      } else {
        const genericRowPattern = new RegExp(`row=([^&"']+)`, "gi");
        const allRows: string[] = [];
        let m;
        while ((m = genericRowPattern.exec(html)) !== null) {
          allRows.push(m[1]);
        }
        const fundIndex = rows.indexOf(cells) - 1;
        if (fundIndex >= 0 && fundIndex < allRows.length) {
          cmfRow = allRows[fundIndex];
        }
      }

      funds.push({ rut, rutNum, nombre, administradora, tipo, cmfRow });
    }

    console.log(`[FI-Scraper] Found ${funds.filter((f) => f.tipo === tipo).length} ${tipo} funds`);

    if (tipo === "FIRES") {
      await randomDelay();
    }
  }

  try {
    fs.writeFileSync(LIST_CACHE_FILE, JSON.stringify(funds, null, 2));
    console.log(`[FI-Scraper] Cached ${funds.length} funds to file`);
  } catch {}

  return funds;
}

export async function fetchFICuotas(
  fund: FIFund,
  fromDate?: Date,
  toDate?: Date
): Promise<FICuotaData> {
  const now = toDate || new Date();
  const from = fromDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const queryParams = new URLSearchParams({
    mercado: "V",
    rut: fund.rutNum.toString(),
    grupo: "",
    tipoentidad: fund.tipo,
    row: fund.cmfRow,
    vig: "VI",
    control: "svs",
    pestania: "7",
  });

  const url = `${CMF_ENTITY_URL}?${queryParams.toString()}`;

  const postBody = new URLSearchParams({
    dia1: from.getDate().toString(),
    mes1: (from.getMonth() + 1).toString().padStart(2, "0"),
    anio1: from.getFullYear().toString(),
    dia2: now.getDate().toString(),
    mes2: (now.getMonth() + 1).toString().padStart(2, "0"),
    anio2: now.getFullYear().toString(),
    sub_consulta_fi: "Consultar",
    enviado: "1",
  });

  const html = await fetchWithRetry(url, postBody.toString());

  const entries: FICuotaEntry[] = [];
  const rows = extractTableRows(html);

  let headerFound = false;
  for (const cells of rows) {
    if (!headerFound) {
      if (
        cells.some(
          (c) =>
            c.toLowerCase().includes("fecha") ||
            c.toLowerCase().includes("serie") ||
            c.toLowerCase().includes("valor")
        )
      ) {
        headerFound = true;
        continue;
      }
      continue;
    }

    if (cells.length < 9) continue;

    const fechaStr = cells[0].trim();
    if (!fechaStr || !fechaStr.includes("/")) continue;

    const fechaParts = fechaStr.split("/");
    if (fechaParts.length !== 3) continue;
    const fecha = `${fechaParts[2]}-${fechaParts[1].padStart(2, "0")}-${fechaParts[0].padStart(2, "0")}`;

    entries.push({
      fecha,
      serie: cells[1].trim(),
      moneda: parseCurrency(cells[2]),
      valorLibro: parseChileanNumber(cells[3]),
      valorEconomico: parseChileanNumber(cells[4]),
      patrimonioNeto: parseChileanNumber(cells[5]),
      activoTotal: parseChileanNumber(cells[6]),
      numAportantes: parseChileanNumber(cells[7]),
      aportantesInstitucionales: parseChileanNumber(cells[8]),
    });
  }

  return {
    rutNum: fund.rutNum,
    nombre: fund.nombre,
    tipo: fund.tipo,
    entries,
    fetchedAt: Date.now(),
  };
}

export async function fetchFICartera(
  rutNum: number,
  periodo: string
): Promise<FICarteraData> {
  const cartera: FICarteraData = {
    rutNum,
    periodo,
    nacional: [],
    extranjera: [],
    fetchedAt: Date.now(),
  };

  const nacUrl = `${CMF_CARTERA_BASE}/ifrs_cartera_nac.php?rut=${rutNum}&periodo=${periodo}`;
  const nacHtml = await fetchWithRetry(nacUrl);
  if (nacHtml && !nacHtml.includes("404")) {
    const rows = extractTableRows(nacHtml);
    let dataStarted = false;
    for (const cells of rows) {
      if (!dataStarted) {
        if (
          cells.some(
            (c) =>
              c.toLowerCase().includes("clasif") ||
              c.toLowerCase().includes("nemot") ||
              c.toLowerCase().includes("instrumento")
          )
        ) {
          dataStarted = true;
          continue;
        }
        continue;
      }

      if (cells.some((c) => c.toUpperCase().includes("TOTAL"))) continue;
      if (cells.length < 15) continue;

      cartera.nacional.push({
        clasificacion: cells[0] || "",
        nemotecnico: cells[1] || "",
        rutEmisor: cells[2] || "",
        codigoPais: cells[3] || "",
        tipoInstrumento: cells[4] || "",
        fechaVencimiento: cells[5] || "",
        situacion: cells[6] || "",
        riesgo: cells[7] || "",
        grupoEmpresarial: cells[8] || "",
        cantidad: parseChileanNumber(cells[9] || ""),
        tipoUnidades: cells[10] || "",
        tirValorPar: parseChileanNumber(cells[11] || ""),
        codigoValorizacion: cells[12] || "",
        baseTasa: cells[13] || "",
        tipoInteres: cells[14] || "",
        valorizacionCierre: parseChileanNumber(cells[15] || ""),
        monedaLiquidacion: cells[16] || "",
        paisTransaccion: cells[17] || "",
        pctCapitalEmisor: parseChileanNumber(cells[18] || ""),
        pctActivoEmisor: parseChileanNumber(cells[19] || ""),
        pctActivoFondo: parseChileanNumber(cells[20] || ""),
      });
    }
  }

  await sleep(1500 + Math.random() * 1500);

  const extUrl = `${CMF_CARTERA_BASE}/ifrs_cartera_ext.php?rut=${rutNum}&periodo=${periodo}`;
  const extHtml = await fetchWithRetry(extUrl);
  if (extHtml && !extHtml.includes("404")) {
    const rows = extractTableRows(extHtml);
    let dataStarted = false;
    for (const cells of rows) {
      if (!dataStarted) {
        if (
          cells.some(
            (c) =>
              c.toLowerCase().includes("clasif") ||
              c.toLowerCase().includes("isin") ||
              c.toLowerCase().includes("cusip")
          )
        ) {
          dataStarted = true;
          continue;
        }
        continue;
      }

      if (cells.some((c) => c.toUpperCase().includes("TOTAL"))) continue;
      if (cells.length < 10) continue;

      cartera.extranjera.push({
        clasificacion: cells[0] || "",
        isinCusip: cells[1] || "",
        nemotecnico: cells[2] || "",
        nombreEmisor: cells[3] || "",
        codigoPais: cells[4] || "",
        tipoInstrumento: cells[5] || "",
        fechaVencimiento: cells[6] || "",
        situacion: cells[7] || "",
        riesgo: cells[8] || "",
        grupoEmpresarial: cells[9] || "",
        cantidad: parseChileanNumber(cells[10] || ""),
        tipoUnidades: cells[11] || "",
        tirValorPar: parseChileanNumber(cells[12] || ""),
        codigoValorizacion: cells[13] || "",
        baseTasa: cells[14] || "",
        tipoInteres: cells[15] || "",
        valorizacionCierre: parseChileanNumber(cells[16] || ""),
        monedaLiquidacion: cells[17] || "",
        paisTransaccion: cells[18] || "",
        pctCapitalEmisor: parseChileanNumber(cells[19] || ""),
        pctActivoEmisor: parseChileanNumber(cells[20] || ""),
        pctActivoFondo: parseChileanNumber(cells[21] || ""),
      });
    }
  }

  return cartera;
}

export async function runFullScrape(options?: {
  cuotaDays?: number;
  carteraPeriodo?: string;
  maxFunds?: number;
  skipCuotas?: boolean;
  skipCarteras?: boolean;
}): Promise<{
  funds: FIFund[];
  cuotas: FICuotaData[];
  carteras: FICarteraData[];
}> {
  ensureCacheDir();

  const opts = {
    cuotaDays: 30,
    carteraPeriodo: "",
    maxFunds: 0,
    skipCuotas: false,
    skipCarteras: false,
    ...options,
  };

  if (!opts.carteraPeriodo) {
    const now = new Date();
    const quarters = [3, 6, 9, 12];
    let qMonth = quarters.filter((q) => q <= now.getMonth() + 1).pop();
    let qYear = now.getFullYear();
    if (!qMonth) {
      qMonth = 12;
      qYear -= 1;
    }
    if (qMonth === now.getMonth() + 1 && now.getDate() < 15) {
      const idx = quarters.indexOf(qMonth);
      if (idx > 0) {
        qMonth = quarters[idx - 1];
      } else {
        qMonth = 12;
        qYear -= 1;
      }
    }
    opts.carteraPeriodo = `${qYear}${qMonth.toString().padStart(2, "0")}`;
  }

  console.log(`[FI-Scraper] === Starting full scrape ===`);
  console.log(`[FI-Scraper] Cuota range: last ${opts.cuotaDays} days`);
  console.log(`[FI-Scraper] Cartera periodo: ${opts.carteraPeriodo}`);

  const funds = await fetchFIList();
  console.log(`[FI-Scraper] Total funds: ${funds.length} (${funds.filter((f) => f.tipo === "FIRES").length} FIRES, ${funds.filter((f) => f.tipo === "FINRE").length} FINRE)`);

  const fundsToProcess = opts.maxFunds > 0 ? funds.slice(0, opts.maxFunds) : funds;
  const cuotas: FICuotaData[] = [];
  const carteras: FICarteraData[] = [];

  if (!opts.skipCuotas) {
    console.log(`[FI-Scraper] Fetching cuotas for ${fundsToProcess.length} funds...`);
    const toDate = new Date();
    const fromDate = new Date(toDate.getTime() - opts.cuotaDays * 24 * 60 * 60 * 1000);

    for (let i = 0; i < fundsToProcess.length; i++) {
      const fund = fundsToProcess[i];
      try {
        const data = await fetchFICuotas(fund, fromDate, toDate);
        cuotas.push(data);
        if ((i + 1) % 10 === 0 || i === fundsToProcess.length - 1) {
          console.log(`[FI-Scraper] Cuotas: ${i + 1}/${fundsToProcess.length} (${data.entries.length} entries for ${fund.nombre})`);
        }
      } catch (err: any) {
        console.log(`[FI-Scraper] Failed cuotas for ${fund.nombre} (${fund.rutNum}): ${err.message}`);
      }
      await randomDelay();
    }

    try {
      fs.writeFileSync(CUOTAS_CACHE_FILE, JSON.stringify(cuotas, null, 2));
      const totalEntries = cuotas.reduce((sum, c) => sum + c.entries.length, 0);
      console.log(`[FI-Scraper] Cached ${cuotas.length} cuota datasets (${totalEntries} total entries)`);
    } catch {}
  }

  if (!opts.skipCarteras) {
    console.log(`[FI-Scraper] Fetching carteras for ${fundsToProcess.length} funds (periodo: ${opts.carteraPeriodo})...`);

    for (let i = 0; i < fundsToProcess.length; i++) {
      const fund = fundsToProcess[i];
      try {
        const data = await fetchFICartera(fund.rutNum, opts.carteraPeriodo);
        carteras.push(data);
        const holdingsCount = data.nacional.length + data.extranjera.length;
        if ((i + 1) % 10 === 0 || i === fundsToProcess.length - 1) {
          console.log(`[FI-Scraper] Carteras: ${i + 1}/${fundsToProcess.length} (${holdingsCount} holdings for ${fund.nombre})`);
        }
      } catch (err: any) {
        console.log(`[FI-Scraper] Failed cartera for ${fund.nombre} (${fund.rutNum}): ${err.message}`);
      }
      await randomDelay();
    }

    try {
      fs.writeFileSync(CARTERAS_CACHE_FILE, JSON.stringify(carteras, null, 2));
      const totalHoldings = carteras.reduce((sum, c) => sum + c.nacional.length + c.extranjera.length, 0);
      console.log(`[FI-Scraper] Cached ${carteras.length} cartera datasets (${totalHoldings} total holdings)`);
    } catch {}
  }

  console.log(`[FI-Scraper] === Scrape complete ===`);
  console.log(`[FI-Scraper] Funds: ${funds.length}, Cuotas: ${cuotas.length}, Carteras: ${carteras.length}`);

  return { funds, cuotas, carteras };
}
