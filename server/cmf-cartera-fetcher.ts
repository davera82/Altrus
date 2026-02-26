import * as https from "https";
import * as fs from "fs";
import * as path from "path";

const CMF_CARTERA_URL = "https://www.cmfchile.cl/institucional/mercados/entidad.php";
const CACHE_FILE = path.join("/tmp", "cmf_cartera_cache.json");
const CACHE_TTL = 24 * 60 * 60 * 1000;

let fundNameMap: Map<number, string> = new Map();
let fundCurrencyMap: Map<number, string> = new Map();

export function setFundNameMap(map: Map<number, string>) {
  fundNameMap = map;
}

export function setFundCurrencyMap(map: Map<number, string>) {
  fundCurrencyMap = map;
}

function resolveHoldingName(nemo: string, rut: string, tipo: string): string {
  if (tipo === "CFM" || tipo === "CFI") {
    const rutNum = parseInt(rut.split("-")[0].replace(/\./g, ""), 10);
    if (!isNaN(rutNum) && fundNameMap.has(rutNum)) {
      return fundNameMap.get(rutNum)!;
    }
  }
  return nemo;
}

export interface PieSlice {
  label: string;
  value: number;
  pct: number;
}

export interface TopHolding {
  nombre: string;
  tipo: string;
  riesgo: string;
  moneda: string;
  pct: number;
}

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
  monedaBreakdown: PieSlice[];
  tipoInstrumentoBreakdown: PieSlice[];
  riesgoBreakdown: PieSlice[];
  paisBreakdown: PieSlice[];
  topHoldings: TopHolding[];
  plazoPromedioDias: number | null;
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

function parseNum(s: string): number {
  return parseInt(s.replace(/\./g, "").replace(/,/g, ""), 10) || 0;
}

function parsePct(s: string): number {
  return parseFloat(s.replace(",", ".")) || 0;
}

function extractTableRows(html: string): string[][] {
  const trMatches = html.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
  const rows: string[][] = [];
  for (const tr of trMatches) {
    const tdMatches = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
    const cells = tdMatches.map((td) =>
      td.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cells.length >= 3) rows.push(cells);
  }
  return rows;
}

const INST_TYPE_LABELS: Record<string, string> = {
  DPC: "Depósitos a Plazo",
  PE: "Pagarés Empresas",
  BE: "Bonos Empresas",
  BB: "Bonos Bancarios",
  LC: "Letras de Crédito",
  BES: "Bonos Estado",
  PES: "Pagarés Estado",
  OIIF: "Otros Instrumentos",
  ACC: "Acciones",
  CFI: "C.F.I.",
  CFM: "Cuotas Fondos Mutuos",
  OPC: "Opciones",
  ETF: "ETF",
  FWD: "Forward",
  FUT: "Futuros",
};

const RISK_LABELS: Record<string, string> = {
  "N-1": "N-1 (Máxima)",
  "N-2": "N-2 (Alta)",
  "N-3": "N-3 (Satisfactoria)",
  "N-4": "N-4 (Adecuada)",
  "N-5": "N-5 (Insuficiente)",
  "AAA": "AAA",
  "AA+": "AA+",
  "AA": "AA",
  "AA-": "AA-",
  "A+": "A+",
  "A": "A",
  "A-": "A-",
  "BBB+": "BBB+",
  "BBB": "BBB",
  "BBB-": "BBB-",
  "BB": "BB",
  "B": "B",
  "NL": "No Clasificado",
};

const CURRENCY_LABELS: Record<string, string> = {
  CLP: "Pesos (CLP)",
  UF: "UF",
  US: "USD (Dólar USA)",
  EU: "EUR (Euro)",
  EUR: "EUR (Euro)",
  USD: "USD (Dólar USA)",
  GBP: "GBP (Libra)",
  JPY: "JPY (Yen)",
  CHF: "CHF (Franco Suizo)",
  GB: "GBP (Libra)",
  JP: "JPY (Yen)",
  BR: "BRL (Real)",
  MX: "MXN (Peso Mex.)",
  CN: "CNY (Yuan)",
  CL: "CLP (Peso Chileno)",
  CH: "CHF (Franco Suizo)",
  AU: "AUD (Dólar Aust.)",
  CA: "CAD (Dólar Can.)",
  NO: "NOK (Corona Nor.)",
  SE: "SEK (Corona Sueca)",
  DK: "DKK (Corona Dan.)",
  KR: "KRW (Won)",
  HK: "HKD (Dólar HK)",
  SG: "SGD (Dólar Sing.)",
  NZ: "NZD (Dólar NZ)",
  TW: "TWD (Dólar Taiwán)",
  IN: "INR (Rupia India)",
  ZA: "ZAR (Rand)",
};


const TIPO_FULL_LABELS: Record<string, string> = {
  BB: "Bono Bancario",
  BE: "Bono Empresa",
  BTU: "Bono Tesoro UF",
  BTP: "Bono Tesoro Pesos",
  DPC: "Depósito a Plazo",
  PE: "Pagaré Empresa",
  LC: "Letra de Crédito",
  ACC: "Acción",
  CFM: "Cuota F. Mutuo",
  CFI: "C.F.I.",
  ETF: "ETF",
  OIIF: "Otro Instrumento",
  OPC: "Opción",
};

const KNOWN_CURRENCY_CODES = new Set(["US", "EU", "GB", "JP", "BR", "MX", "CN", "CH", "AU", "CA", "NO", "SE", "DK", "KR", "HK", "SG", "NZ", "TW", "IN", "ZA", "CL"]);

const COUNTRY_TO_CURRENCY_FALLBACK: Record<string, string> = {
  KY: "US", BM: "US", VG: "US", PA: "US",
  LU: "EU", IE: "EU",
  DE: "EU", FR: "EU", NL: "EU", ES: "EU", IT: "EU", AT: "EU", BE: "EU", FI: "EU", PT: "EU", GR: "EU",
};

const EXCHANGE_SUFFIX_CURRENCY: Record<string, string> = {
  " DE": "EU", " GR": "EU", " FP": "EU", " NA": "EU", " IM": "EU", " SM": "EU",
  " AV": "EU", " BB": "EU", " FH": "EU", " PL": "EU",
  " LN": "GB", " LS": "GB",
  " US": "US", " UN": "US", " UQ": "US", " UA": "US", " UW": "US",
  " JT": "JP", " JP": "JP",
  " HK": "HK",
  " AU": "AU", " AT": "AU",
  " CN": "CA",
  " SS": "CN", " SZ": "CN",
  " KS": "KR", " KQ": "KR",
  " SP": "SG",
  " SJ": "ZA",
  " BS": "BR",
  " MF": "MX",
  " SW": "CH",
  " NO": "NO", " SS": "SE", " DC": "DK",
};

function extractCurrencyFromName(name: string): string | null {
  const upper = name.toUpperCase().trim();
  if (/\bUSD\b|\bU\.?S\.?\s*D|\-USD|CUSD|IUSD|\$\s/.test(upper)) return "US";
  if (/\bEUR\b|\bEURO\b|\-EUR|CEUR|IEUR/.test(upper)) return "EU";
  if (/\bGBP\b|\bSTERLING\b|\-GBP/.test(upper)) return "GB";
  if (/\bJPY\b|\bYEN\b|\-JPY/.test(upper)) return "JP";
  if (/\bCHF\b|\-CHF/.test(upper)) return "CH";
  if (/\bBRL\b|\-BRL/.test(upper)) return "BR";
  if (/\bAUD\b|\-AUD/.test(upper)) return "AU";
  if (/\bCAD\b|\-CAD/.test(upper)) return "CA";
  for (const [suffix, curr] of Object.entries(EXCHANGE_SUFFIX_CURRENCY)) {
    if (upper.endsWith(suffix)) return curr;
  }
  return null;
}

function resolveCurrency(cells: string[], isIntl: boolean, denomination: string, parentFundCurrency?: string): string {
  const col17 = cells[17] || "";
  const col2 = cells[2] || "";
  const name = cells[1] || "";
  const nemo = cells[0] || "";

  if (!isIntl) {
    const fromNameNac = extractCurrencyFromName(name) || extractCurrencyFromName(nemo);
    if (fromNameNac && fromNameNac !== "CL") return fromNameNac;

    if (col17 && COUNTRY_TO_CURRENCY_FALLBACK[col17]) {
      return COUNTRY_TO_CURRENCY_FALLBACK[col17];
    }

    if (col2 === "CL" || !col17 || col17 === "CL") {
      return denomination === "UF" ? "UF" : "CLP";
    }
    return CURRENCY_LABELS[col17] ? col17 : "CLP";
  }

  const fromName = extractCurrencyFromName(name) || extractCurrencyFromName(nemo);
  if (fromName) return fromName;

  if (KNOWN_CURRENCY_CODES.has(col17) && col17 !== "CL") {
    return col17;
  }

  if (COUNTRY_TO_CURRENCY_FALLBACK[col17]) {
    return COUNTRY_TO_CURRENCY_FALLBACK[col17];
  }

  if (col17 && col17.length === 2) {
    return col17;
  }

  if (parentFundCurrency) {
    const currMap: Record<string, string> = { USD: "US", EUR: "EU", GBP: "GB", JPY: "JP", CHF: "CH", CLP: "CL" };
    if (currMap[parentFundCurrency]) return currMap[parentFundCurrency];
  }

  return col17 || col2 || "US";
}

function isInternationalPage(html: string): boolean {
  return html.includes("Extranjera") || html.includes("Internacional");
}

interface DetailParseResult {
  riesgo: Record<string, number>;
  tipoInst: Record<string, number>;
  moneda: Record<string, number>;
  pais: Record<string, number>;
  holdings: TopHolding[];
  maturityWeightedDays: number;
  maturityTotalPct: number;
}

const COUNTRY_LABELS: Record<string, string> = {
  CL: "Chile",
  US: "Estados Unidos",
  EU: "Zona Euro",
  GB: "Reino Unido",
  JP: "Japón",
  BR: "Brasil",
  MX: "México",
  CN: "China",
  CH: "Suiza",
  AU: "Australia",
  CA: "Canadá",
  NO: "Noruega",
  SE: "Suecia",
  DK: "Dinamarca",
  KR: "Corea del Sur",
  HK: "Hong Kong",
  SG: "Singapur",
  NZ: "Nueva Zelanda",
  TW: "Taiwán",
  IN: "India",
  ZA: "Sudáfrica",
  KY: "Islas Caimán",
  BM: "Bermudas",
  VG: "Islas Vírgenes",
  PA: "Panamá",
  LU: "Luxemburgo",
  IE: "Irlanda",
  DE: "Alemania",
  FR: "Francia",
  NL: "Países Bajos",
  ES: "España",
  IT: "Italia",
  AT: "Austria",
  BE: "Bélgica",
  FI: "Finlandia",
  PT: "Portugal",
  GR: "Grecia",
  PE: "Perú",
  CO: "Colombia",
  AR: "Argentina",
  UY: "Uruguay",
  IL: "Israel",
  TH: "Tailandia",
  MY: "Malasia",
  ID: "Indonesia",
  PH: "Filipinas",
  PL: "Polonia",
  CZ: "Rep. Checa",
  HU: "Hungría",
  RU: "Rusia",
  TR: "Turquía",
  SA: "Arabia Saudita",
  AE: "Emiratos Árabes",
  QA: "Qatar",
};

function resolveCountry(cells: string[], isIntl: boolean): string {
  const col17 = cells[17] || "";
  const col2 = cells[2] || "";
  const nemo = cells[0] || "";

  if (!isIntl) {
    if (col17 && col17.length === 2 && col17 !== "CL") {
      return col17;
    }
    for (const [suffix, curr] of Object.entries(EXCHANGE_SUFFIX_CURRENCY)) {
      if (nemo.toUpperCase().endsWith(suffix.trim())) {
        const countryFromExchange: Record<string, string> = {
          EU: "LU", US: "US", GB: "GB", JP: "JP", HK: "HK",
          AU: "AU", CA: "CA", CN: "CN", KR: "KR", SG: "SG",
          ZA: "ZA", BR: "BR", MX: "MX", CH: "CH", NO: "NO", SE: "SE", DK: "DK",
        };
        return countryFromExchange[curr] || "CL";
      }
    }
    return "CL";
  }

  if (col17 && col17.length === 2) return col17;
  if (col2 && col2.length === 2) return col2;

  for (const [suffix, curr] of Object.entries(EXCHANGE_SUFFIX_CURRENCY)) {
    if (nemo.toUpperCase().endsWith(suffix.trim())) {
      const countryFromExchange: Record<string, string> = {
        EU: "LU", US: "US", GB: "GB", JP: "JP", HK: "HK",
        AU: "AU", CA: "CA", CN: "CN", KR: "KR", SG: "SG",
        ZA: "ZA", BR: "BR", MX: "MX", CH: "CH", NO: "NO", SE: "SE", DK: "DK",
      };
      return countryFromExchange[curr] || "US";
    }
  }

  return "US";
}

function parseMaturityDate(dateStr: string): Date | null {
  const m = dateStr.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return null;
  return new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
}

function parseDetailHTML(html: string, forceInternational = false, parentFundCurrency?: string, refDate?: Date): DetailParseResult {
  const riesgo: Record<string, number> = {};
  const tipoInst: Record<string, number> = {};
  const moneda: Record<string, number> = {};
  const pais: Record<string, number> = {};
  const holdingsMap: Map<string, TopHolding> = new Map();
  const isIntl = forceInternational || isInternationalPage(html);
  const ref = refDate || new Date();

  let maturityWeightedDays = 0;
  let maturityTotalPct = 0;

  const rows = extractTableRows(html);
  for (const cells of rows) {
    if (cells.length < 21) continue;
    const risk = cells[6] || "";
    const type = cells[3] || "";
    const countryCurr = cells[17] || cells[2] || "";
    const denomination = cells[9] || "";
    const pct = parsePct(cells[20]);
    if (pct <= 0) continue;

    if (risk && risk !== "NA") riesgo[risk] = (riesgo[risk] || 0) + pct;
    const baseType = type.replace(/[AE]$/, "");
    if (type) tipoInst[baseType || type] = (tipoInst[baseType || type] || 0) + pct;

    let currKey = resolveCurrency(cells, isIntl, denomination, parentFundCurrency);
    if (currKey) moneda[currKey] = (moneda[currKey] || 0) + pct;

    let paisKey = resolveCountry(cells, isIntl);
    if (paisKey) pais[paisKey] = (pais[paisKey] || 0) + pct;

    const matDate = parseMaturityDate(cells[4] || "");
    if (matDate) {
      const days = Math.max(0, Math.round((matDate.getTime() - ref.getTime()) / 86400000));
      maturityWeightedDays += days * pct;
      maturityTotalPct += pct;
    }

    const nemo = cells[0] || "";
    const col1 = cells[1] || "";
    let instrName: string;
    if (isIntl) {
      instrName = col1 || nemo;
    } else {
      instrName = resolveHoldingName(nemo, col1, type) || nemo;
    }
    if (instrName) {
      const existing = holdingsMap.get(instrName);
      if (existing) {
        existing.pct += pct;
      } else {
        holdingsMap.set(instrName, {
          nombre: instrName,
          tipo: TIPO_FULL_LABELS[baseType] || TIPO_FULL_LABELS[type] || type,
          riesgo: risk === "NA" ? "N/A" : risk,
          moneda: CURRENCY_LABELS[currKey] || currKey,
          pct,
        });
      }
    }
  }

  const holdings = Array.from(holdingsMap.values());

  return { riesgo, tipoInst, moneda, pais, holdings, maturityWeightedDays, maturityTotalPct };
}

function mapToSlices(data: Record<string, number>, labelMap: Record<string, string>): PieSlice[] {
  const entries = Object.entries(data)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  return entries.map(([key, value]) => ({
    label: labelMap[key] || key,
    value: Math.round(value * 100) / 100,
    pct: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
  }));
}

function parseCarteraResumen(html: string, foRun: number, periodo: string): Omit<CarteraInversiones, "monedaBreakdown" | "tipoInstrumentoBreakdown" | "riesgoBreakdown" | "paisBreakdown" | "topHoldings" | "plazoPromedioDias"> | null {
  const rows = extractTableRows(html).filter(r => r.length >= 5);
  if (rows.length < 10) return null;

  const getRow = (code: string): string[] | undefined => {
    return rows.find((r) => r[1] && r[1].includes(code));
  };

  const pa = (nac: string, ext: string) => parseNum(nac) + parseNum(ext);

  const acciones = pa(getRow("4.31.01")?.[2] || "0", getRow("4.31.01")?.[3] || "0");
  const cfi = pa(getRow("4.31.02")?.[2] || "0", getRow("4.31.02")?.[3] || "0");
  const cuotasFM = pa(getRow("4.31.03")?.[2] || "0", getRow("4.31.03")?.[3] || "0");
  const opcionesVal = pa(getRow("4.31.04")?.[2] || "0", getRow("4.31.04")?.[3] || "0");
  const otrosCap = pa(getRow("4.31.09")?.[2] || "0", getRow("4.31.09")?.[3] || "0");
  const depositos = pa(getRow("4.32.01")?.[2] || "0", getRow("4.32.01")?.[3] || "0");
  const bonosBanc = pa(getRow("4.32.02")?.[2] || "0", getRow("4.32.02")?.[3] || "0");
  const letras = pa(getRow("4.32.03")?.[2] || "0", getRow("4.32.03")?.[3] || "0");
  const pagEmp = pa(getRow("4.32.04")?.[2] || "0", getRow("4.32.04")?.[3] || "0");
  const bonosEmp = pa(getRow("4.32.05")?.[2] || "0", getRow("4.32.05")?.[3] || "0");
  const pagEstado = pa(getRow("4.32.06")?.[2] || "0", getRow("4.32.06")?.[3] || "0");
  const bonosEstado = pa(getRow("4.32.07")?.[2] || "0", getRow("4.32.07")?.[3] || "0");
  const otrosDeuda = pa(getRow("4.32.09")?.[2] || "0", getRow("4.32.09")?.[3] || "0");
  const otrosInst = pa(getRow("4.33.01")?.[2] || "0", getRow("4.33.01")?.[3] || "0");

  const totalRow = getRow("4.30.00");
  const totalInvertido = totalRow ? pa(totalRow[2], totalRow[3]) : 0;

  const rentaVariable = acciones + cfi + cuotasFM + opcionesVal + otrosCap;
  const rentaFija = depositos + bonosBanc + letras + pagEmp + bonosEmp + pagEstado + bonosEstado + otrosDeuda;
  const otros = otrosInst;
  const total = rentaVariable + rentaFija + otros;

  return {
    foRun,
    periodo,
    acciones, cfi, cuotasFM, opciones: opcionesVal, otrosCapitalizacion: otrosCap,
    depositosBancarios: depositos, bonosBancarios: bonosBanc, letrasCredito: letras,
    pagaresEmpresas: pagEmp, bonosEmpresas: bonosEmp, pagaresEstado: pagEstado, bonosEstado: bonosEstado,
    otrosDeuda, otrosInstrumentos: otrosInst, totalInvertido,
    pctRentaVariable: total > 0 ? Math.round((rentaVariable / total) * 1000) / 10 : 0,
    pctRentaFija: total > 0 ? Math.round((rentaFija / total) * 1000) / 10 : 0,
    pctOtros: total > 0 ? Math.round((otros / total) * 1000) / 10 : 0,
  };
}

function buildInstrumentBreakdownFromResumen(resumen: Omit<CarteraInversiones, "monedaBreakdown" | "tipoInstrumentoBreakdown" | "riesgoBreakdown" | "paisBreakdown" | "topHoldings" | "plazoPromedioDias">): PieSlice[] {
  const items: { label: string; value: number }[] = [];
  if (resumen.acciones > 0) items.push({ label: "Acciones", value: resumen.acciones });
  if (resumen.cfi > 0) items.push({ label: "C.F.I.", value: resumen.cfi });
  if (resumen.cuotasFM > 0) items.push({ label: "Cuotas F. Mutuos", value: resumen.cuotasFM });
  if (resumen.opciones > 0) items.push({ label: "Opciones", value: resumen.opciones });
  if (resumen.otrosCapitalizacion > 0) items.push({ label: "Otros Capitalización", value: resumen.otrosCapitalizacion });
  if (resumen.depositosBancarios > 0) items.push({ label: "Depósitos Bancarios", value: resumen.depositosBancarios });
  if (resumen.bonosBancarios > 0) items.push({ label: "Bonos Bancarios", value: resumen.bonosBancarios });
  if (resumen.letrasCredito > 0) items.push({ label: "Letras Crédito", value: resumen.letrasCredito });
  if (resumen.pagaresEmpresas > 0) items.push({ label: "Pagarés Empresas", value: resumen.pagaresEmpresas });
  if (resumen.bonosEmpresas > 0) items.push({ label: "Bonos Empresas", value: resumen.bonosEmpresas });
  if (resumen.pagaresEstado > 0) items.push({ label: "Pagarés Estado", value: resumen.pagaresEstado });
  if (resumen.bonosEstado > 0) items.push({ label: "Bonos Estado", value: resumen.bonosEstado });
  if (resumen.otrosDeuda > 0) items.push({ label: "Otros Deuda", value: resumen.otrosDeuda });
  if (resumen.otrosInstrumentos > 0) items.push({ label: "Otros Instrumentos", value: resumen.otrosInstrumentos });

  const total = items.reduce((s, i) => s + i.value, 0);
  return items
    .sort((a, b) => b.value - a.value)
    .map(i => ({
      label: i.label,
      value: i.value,
      pct: total > 0 ? Math.round((i.value / total) * 1000) / 10 : 0,
    }));
}

function buildCurrencyFromResumen(html: string): PieSlice[] {
  const rows = extractTableRows(html).filter(r => r.length >= 5);
  const totalRow = rows.find((r) => r[1] && r[1].includes("4.30.00"));
  if (!totalRow) return [];
  const nacional = parseNum(totalRow[2]);
  const extranjero = parseNum(totalRow[3]);
  const total = nacional + extranjero;
  if (total <= 0) return [];

  const slices: PieSlice[] = [];
  if (nacional > 0) slices.push({ label: "Nacional (CLP)", value: nacional, pct: Math.round((nacional / total) * 1000) / 10 });
  if (extranjero > 0) slices.push({ label: "Extranjero", value: extranjero, pct: Math.round((extranjero / total) * 1000) / 10 });
  return slices;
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

let firesRunSet: Set<number> = new Set();

export function setFIRESRuns(runs: number[]) {
  firesRunSet = new Set(runs);
}

export async function fetchCarteraForFund(foRun: number): Promise<CarteraInversiones | null> {
  loadCacheFromFile();

  const cached = carteraCache.get(foRun);
  if (cached) return cached;

  const parentCurrency = fundCurrencyMap.get(foRun);
  const { mm, aa, label } = getLatestPeriod();
  const tipoEntidad = firesRunSet.has(foRun) ? "FIRES" : "RGFMU";
  const baseUrl = `${CMF_CARTERA_URL}?mercado=V&rut=${foRun}&tipoentidad=${tipoEntidad}&vig=VI&control=svs&pestania=6&`;

  try {
    const resumenHtml = await fetchHTML(baseUrl, `tipo=R&mm=${mm}&aa=${aa}`);
    const resumen = parseCarteraResumen(resumenHtml, foRun, label);
    if (!resumen) return null;

    const tipoInstrumentoBreakdown = buildInstrumentBreakdownFromResumen(resumen);
    const monedaBreakdown = buildCurrencyFromResumen(resumenHtml);

    let riesgoBreakdown: PieSlice[] = [];
    let paisBreakdown: PieSlice[] = [];
    let allHoldings: TopHolding[] = [];
    let totalMaturityWeightedDays = 0;
    let totalMaturityPct = 0;

    const refDate = new Date(parseInt(aa), parseInt(mm) - 1, new Date(parseInt(aa), parseInt(mm), 0).getDate());

    try {
      const nacHtml = await fetchHTML(baseUrl, `tipo=N&mm=${mm}&aa=${aa}`);
      const nacDetail = parseDetailHTML(nacHtml, false, parentCurrency, refDate);
      const allRiesgo = { ...nacDetail.riesgo };
      const combinedMoneda: Record<string, number> = { ...nacDetail.moneda };
      const combinedPais: Record<string, number> = { ...nacDetail.pais };
      allHoldings = [...nacDetail.holdings];
      totalMaturityWeightedDays += nacDetail.maturityWeightedDays;
      totalMaturityPct += nacDetail.maturityTotalPct;

      if (monedaBreakdown.some(s => s.label === "Extranjero" && s.pct > 0)) {
        try {
          const intHtml = await fetchHTML(baseUrl, `tipo=E&mm=${mm}&aa=${aa}`);
          const intDetail = parseDetailHTML(intHtml, true, parentCurrency, refDate);
          for (const [k, v] of Object.entries(intDetail.riesgo)) {
            allRiesgo[k] = (allRiesgo[k] || 0) + v;
          }
          for (const [k, v] of Object.entries(intDetail.moneda)) {
            combinedMoneda[k] = (combinedMoneda[k] || 0) + v;
          }
          for (const [k, v] of Object.entries(intDetail.pais)) {
            combinedPais[k] = (combinedPais[k] || 0) + v;
          }
          allHoldings.push(...intDetail.holdings);
          totalMaturityWeightedDays += intDetail.maturityWeightedDays;
          totalMaturityPct += intDetail.maturityTotalPct;
        } catch {}
      }

      if (Object.keys(combinedMoneda).length > 0) {
        const detailMonedaSlices = mapToSlices(combinedMoneda, CURRENCY_LABELS);
        if (detailMonedaSlices.length > 0) {
          monedaBreakdown.length = 0;
          monedaBreakdown.push(...detailMonedaSlices);
        }
      }

      riesgoBreakdown = mapToSlices(allRiesgo, RISK_LABELS);
      paisBreakdown = mapToSlices(combinedPais, COUNTRY_LABELS);
    } catch {}

    const deduped = new Map<string, TopHolding>();
    for (const h of allHoldings) {
      const key = h.nombre.toUpperCase().replace(/\s+/g, " ").trim();
      const existing = deduped.get(key);
      if (existing) {
        existing.pct += h.pct;
        if (h.moneda && h.moneda !== "CLP" && h.moneda !== "CLP (Peso Chileno)") {
          existing.moneda = h.moneda;
        }
      } else {
        deduped.set(key, { ...h });
      }
    }
    const topHoldings = Array.from(deduped.values())
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 10)
      .map(h => ({ ...h, pct: Math.round(h.pct * 100) / 100 }));

    const plazoPromedioDias = totalMaturityPct >= 50
      ? Math.round(totalMaturityWeightedDays / totalMaturityPct)
      : null;

    const result: CarteraInversiones = {
      ...resumen,
      monedaBreakdown,
      tipoInstrumentoBreakdown,
      riesgoBreakdown,
      paisBreakdown,
      topHoldings,
      plazoPromedioDias,
    };

    carteraCache.set(foRun, result);
    saveCacheToFile();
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

export function getAllCachedCarteras(): Map<number, CarteraInversiones> {
  loadCacheFromFile();
  return carteraCache;
}
