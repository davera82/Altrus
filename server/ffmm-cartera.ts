import * as fs from "fs";
import * as path from "path";

const FI_API_BASE = "https://FI-API.replit.app";
const CACHE_FILE = path.join("/tmp", "ffmm_cartera_cache.json");
const CACHE_TTL = 24 * 60 * 60 * 1000;

let fundNameMap: Map<number, string> = new Map();
let fundCurrencyMap: Map<number, string> = new Map();

export function setFundNameMap(map: Map<number, string>) {
  fundNameMap = map;
}

export function setFundCurrencyMap(map: Map<number, string>) {
  fundCurrencyMap = map;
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

const ASSET_CLASS_LABELS: Record<string, string> = {
  ACC: "Acciones",
  CFI: "C.F.I.",
  CFM: "Cuotas F. Mutuos",
  OPC: "Opciones",
  DPC: "Depósitos a Plazo",
  BB: "Bonos Bancarios",
  LC: "Letras de Crédito",
  PE: "Pagarés Empresas",
  BE: "Bonos Empresas",
  PES: "Pagarés Estado",
  BES: "Bonos Estado",
  OIIF: "Otros Instrumentos",
  ETF: "ETF",
  FWD: "Forward",
  FUT: "Futuros",
  "Bonos Bancarios": "Bonos Bancarios",
  "Depósitos a Plazo": "Depósitos a Plazo",
  "Acciones": "Acciones",
  "C.F.I.": "C.F.I.",
  "Cuotas F. Mutuos": "Cuotas F. Mutuos",
  "Opciones": "Opciones",
  "Letras de Crédito": "Letras de Crédito",
  "Pagarés Empresas": "Pagarés Empresas",
  "Bonos Empresas": "Bonos Empresas",
  "Pagarés Estado": "Pagarés Estado",
  "Bonos Estado": "Bonos Estado",
  "Otros Instrumentos": "Otros Instrumentos",
  "Dep. y/o Pag. Bcos. e Inst. Fin.": "Depósitos a Plazo",
  "Bonos Bancos e Inst. Financieras": "Bonos Bancarios",
  "Pagarés de Empresas": "Pagarés Empresas",
  "Bonos de empresas y Sociedades securitizadoras": "Bonos Empresas",
  "Bonos emitidos por Estados y Bcos. Centrales": "Bonos Estado",
  "Letras hipotecarias": "Letras de Crédito",
  "Acciones de S.A. abiertas": "Acciones",
  "Acciones de S.A. cerradas": "Acciones",
  "Cuotas de Fondos Mutuos": "Cuotas F. Mutuos",
  "Cuotas de Fondos de Inversión": "C.F.I.",
  "Otros instrumentos de capitalización": "Otros Instrumentos",
  "Otros instrumentos o activos": "Otros Instrumentos",
};

const ASSET_CLASS_TO_FIELD: Record<string, string> = {
  ACC: "acciones",
  Acciones: "acciones",
  CFI: "cfi",
  "C.F.I.": "cfi",
  CFM: "cuotasFM",
  "Cuotas F. Mutuos": "cuotasFM",
  OPC: "opciones",
  Opciones: "opciones",
  DPC: "depositosBancarios",
  "Depósitos a Plazo": "depositosBancarios",
  BB: "bonosBancarios",
  "Bonos Bancarios": "bonosBancarios",
  LC: "letrasCredito",
  "Letras de Crédito": "letrasCredito",
  PE: "pagaresEmpresas",
  "Pagarés Empresas": "pagaresEmpresas",
  BE: "bonosEmpresas",
  "Bonos Empresas": "bonosEmpresas",
  PES: "pagaresEstado",
  "Pagarés Estado": "pagaresEstado",
  BES: "bonosEstado",
  "Bonos Estado": "bonosEstado",
  OIIF: "otrosInstrumentos",
  "Otros Instrumentos": "otrosInstrumentos",
  ETF: "acciones",
  FWD: "otrosInstrumentos",
  FUT: "otrosInstrumentos",
  "Dep. y/o Pag. Bcos. e Inst. Fin.": "depositosBancarios",
  "Bonos Bancos e Inst. Financieras": "bonosBancarios",
  "Pagarés de Empresas": "pagaresEmpresas",
  "Bonos de empresas y Sociedades securitizadoras": "bonosEmpresas",
  "Bonos emitidos por Estados y Bcos. Centrales": "bonosEstado",
  "Letras hipotecarias": "letrasCredito",
  "Acciones de S.A. abiertas": "acciones",
  "Acciones de S.A. cerradas": "acciones",
  "Cuotas de Fondos Mutuos": "cuotasFM",
  "Cuotas de Fondos de Inversión": "cfi",
  "Otros instrumentos de capitalización": "otrosInstrumentos",
  "Otros instrumentos o activos": "otrosInstrumentos",
};

const RV_FIELDS = new Set(["acciones", "cfi", "cuotasFM", "opciones", "otrosCapitalizacion"]);
const RF_FIELDS = new Set(["depositosBancarios", "bonosBancarios", "letrasCredito", "pagaresEmpresas", "bonosEmpresas", "pagaresEstado", "bonosEstado", "otrosDeuda"]);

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
  PES: "Pagaré Estado",
  BES: "Bono Estado",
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
        console.log(`[FFMM-Cartera] Loaded ${carteraCache.size} entries from cache`);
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

function mapAssetClassDist(assetClassDist: Record<string, number>): {
  fields: Record<string, number>;
  tipoInstrumentoBreakdown: PieSlice[];
  pctRentaVariable: number;
  pctRentaFija: number;
  pctOtros: number;
} {
  const fields: Record<string, number> = {
    acciones: 0, cfi: 0, cuotasFM: 0, opciones: 0, otrosCapitalizacion: 0,
    depositosBancarios: 0, bonosBancarios: 0, letrasCredito: 0,
    pagaresEmpresas: 0, bonosEmpresas: 0, pagaresEstado: 0, bonosEstado: 0,
    otrosDeuda: 0, otrosInstrumentos: 0,
  };

  const sliceEntries: { label: string; value: number }[] = [];

  for (const [key, pct] of Object.entries(assetClassDist)) {
    if (pct <= 0) continue;
    const fieldName = ASSET_CLASS_TO_FIELD[key] || "otrosInstrumentos";
    fields[fieldName] = (fields[fieldName] || 0) + pct;
    const label = ASSET_CLASS_LABELS[key] || key;
    sliceEntries.push({ label, value: pct });
  }

  const total = sliceEntries.reduce((s, e) => s + e.value, 0);
  const tipoInstrumentoBreakdown: PieSlice[] = sliceEntries
    .sort((a, b) => b.value - a.value)
    .map(e => ({
      label: e.label,
      value: Math.round(e.value * 100) / 100,
      pct: total > 0 ? Math.round((e.value / total) * 1000) / 10 : 0,
    }));

  let rvTotal = 0, rfTotal = 0, otrosTotal = 0;
  for (const [field, val] of Object.entries(fields)) {
    if (RV_FIELDS.has(field)) rvTotal += val;
    else if (RF_FIELDS.has(field)) rfTotal += val;
    else otrosTotal += val;
  }
  const grandTotal = rvTotal + rfTotal + otrosTotal;

  return {
    fields,
    tipoInstrumentoBreakdown,
    pctRentaVariable: grandTotal > 0 ? Math.round((rvTotal / grandTotal) * 1000) / 10 : 0,
    pctRentaFija: grandTotal > 0 ? Math.round((rfTotal / grandTotal) * 1000) / 10 : 0,
    pctOtros: grandTotal > 0 ? Math.round((otrosTotal / grandTotal) * 1000) / 10 : 0,
  };
}

function mapRiskClassification(riskClass: Record<string, number>): PieSlice[] {
  const entries = Object.entries(riskClass)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  return entries.map(([key, value]) => ({
    label: RISK_LABELS[key] || key,
    value: Math.round(value * 100) / 100,
    pct: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
  }));
}

function mapTopIssuers(topIssuers: Array<{ name: string; percentage: number; instrument: string }>): TopHolding[] {
  return topIssuers
    .filter(i => i.percentage > 0)
    .sort((a, b) => b.percentage - a.percentage)
    .slice(0, 10)
    .map(i => ({
      nombre: i.name,
      tipo: TIPO_FULL_LABELS[i.instrument] || i.instrument,
      riesgo: "N/A",
      moneda: "CLP",
      pct: Math.round(i.percentage * 100) / 100,
    }));
}

export async function fetchCarteraForFund(foRun: number): Promise<CarteraInversiones | null> {
  loadCacheFromFile();

  const cached = carteraCache.get(foRun);
  if (cached) return cached;

  try {
    const url = `${FI_API_BASE}/ffmm/portfolio/${foRun}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      if (response.status === 404) return null;
      console.warn(`[FFMM-Cartera] HTTP ${response.status} for RUN ${foRun}`);
      return null;
    }

    const data = await response.json() as any;
    if (!data || !data.portfolio_summary) {
      console.warn(`[FFMM-Cartera] No portfolio_summary for RUN ${foRun}`);
      return null;
    }

    const summary = data.portfolio_summary;
    const assetClassDist = summary.asset_class_dist || {};
    const riskClassification = summary.risk_classification || {};
    const topIssuers = summary.top_issuers || [];

    const { fields, tipoInstrumentoBreakdown, pctRentaVariable, pctRentaFija, pctOtros } = mapAssetClassDist(assetClassDist);
    const riesgoBreakdown = mapRiskClassification(riskClassification);
    const topHoldings = mapTopIssuers(topIssuers);

    const totalInvertido = Object.values(fields).reduce((s, v) => s + (v as number), 0);

    let periodo = "";
    if (data.metadata && data.metadata.periodo) {
      const p = data.metadata.periodo;
      if (p.length === 6) {
        periodo = `${p.slice(4, 6)}/${p.slice(0, 4)}`;
      } else {
        periodo = p;
      }
    }

    const result: CarteraInversiones = {
      foRun,
      periodo,
      acciones: fields.acciones,
      cfi: fields.cfi,
      cuotasFM: fields.cuotasFM,
      opciones: fields.opciones,
      otrosCapitalizacion: fields.otrosCapitalizacion,
      depositosBancarios: fields.depositosBancarios,
      bonosBancarios: fields.bonosBancarios,
      letrasCredito: fields.letrasCredito,
      pagaresEmpresas: fields.pagaresEmpresas,
      bonosEmpresas: fields.bonosEmpresas,
      pagaresEstado: fields.pagaresEstado,
      bonosEstado: fields.bonosEstado,
      otrosDeuda: fields.otrosDeuda,
      otrosInstrumentos: fields.otrosInstrumentos,
      totalInvertido,
      pctRentaVariable,
      pctRentaFija,
      pctOtros,
      monedaBreakdown: [],
      tipoInstrumentoBreakdown,
      riesgoBreakdown,
      paisBreakdown: [],
      topHoldings,
      plazoPromedioDias: null,
    };

    carteraCache.set(foRun, result);
    saveCacheToFile();
    return result;
  } catch (err) {
    console.warn(`[FFMM-Cartera] Failed to fetch for RUN ${foRun}:`, (err as Error).message);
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

  console.log(`[FFMM-Cartera] Batch: ${results.size} cached, ${toFetch.length} to fetch`);

  for (let i = 0; i < toFetch.length; i++) {
    const run = toFetch[i];
    const result = await fetchCarteraForFund(run);
    if (result) results.set(run, result);
    if (i < toFetch.length - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    if ((i + 1) % 20 === 0) {
      console.log(`[FFMM-Cartera] Fetched ${i + 1}/${toFetch.length}`);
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
