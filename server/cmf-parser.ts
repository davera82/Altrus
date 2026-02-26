import ExcelJS from "exceljs";
import * as https from "https";
import * as fs from "fs";
import * as path from "path";

export interface CMFFondo {
  id: string;
  foRun: number;
  serie: string;
  nombre: string;
  agf: string;
  categoria: string;
  categoriaDetalle: string;
  claseInversionista: string;
  serieDigital: boolean;
  fechaReporte: string;
  moneda: string;
  rentMtd: number | null;
  rent3m: number | null;
  rent6m: number | null;
  rentYtd: number | null;
  rentNominal1a: number | null;
  rentReal1a: number | null;
  rentNominal3a: number | null;
  rentReal3a: number | null;
  rentNominal5a: number | null;
  rentReal5a: number | null;
  rentNominal10a: number | null;
  rentReal10a: number | null;
  indRarPond: number | null;
  tac: number | null;
  volatilidad: number | null;
  srri: number | null;
  performanceRating: number | null;
  patrimonio: number | null;
  fechaStats?: string;
}

const CMF_RENT_URL = "https://www.cmfchile.cl/portal/estadisticas/617/articles-91848_document_2.xlsx";
const CMF_TAC_URL = "https://www.cmfchile.cl/portal/estadisticas/617/articles-91847_document_2.xlsx";
const PERSISTENT_CACHE_DIR = path.join(process.cwd(), ".cache");
const CACHE_RENT_FILE = path.join("/tmp", "cmf_fondos_cache.xlsx");
const CACHE_TAC_FILE = path.join("/tmp", "cmf_tac_cache.xlsx");
const CACHE_JSON = path.join(PERSISTENT_CACHE_DIR, "cmf_fondos_parsed.json");
const CACHE_TTL = 6 * 60 * 60 * 1000;

let cachedData: CMFFondo[] | null = null;
let lastFetchTime = 0;

function getCellValue(cell: ExcelJS.Cell): any {
  const v = cell.value;
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && "richText" in (v as any)) {
    return (v as any).richText.map((r: any) => r.text).join("");
  }
  if (typeof v === "object" && "result" in (v as any)) {
    return (v as any).result;
  }
  return v;
}

export function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { timeout: 30000 }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        const redirectUrl = response.headers.location;
        if (redirectUrl) {
          file.close();
          downloadFile(redirectUrl, dest).then(resolve).catch(reject);
          return;
        }
      }
      response.pipe(file);
      file.on("finish", () => {
        file.close();
        resolve();
      });
    }).on("error", (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

function mapCategoria(familiaVisual: string): string {
  if (!familiaVisual) return "Otros";
  const f = familiaVisual.toLowerCase();
  if (f.includes("accionario")) return "Accionario";
  if (f.includes("deuda")) return "Deuda";
  if (f.includes("balanceado")) return "Balanceado";
  if (f.includes("estructurado")) return "Estructurado";
  return "Otros";
}

interface TacEntry {
  foRun: number;
  serie: string;
  tac: number;
}

export async function parseTacExcel(filePath: string): Promise<Map<string, number>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);

  const ws = wb.getWorksheet("datos") || wb.worksheets[0];
  if (!ws) return new Map();

  const tacMap = new Map<string, number>();
  let headers: string[] = [];

  ws.eachRow((row, rowNumber) => {
    const values = row.values as any[];
    if (rowNumber === 1) {
      headers = values.slice(1).map((v) => (v !== null && v !== undefined ? String(v) : ""));
      return;
    }
    const obj: Record<string, any> = {};
    for (let i = 0; i < headers.length; i++) {
      const cell = row.getCell(i + 1);
      obj[headers[i]] = getCellValue(cell);
    }

    const foRun = obj.fo_run;
    const serie = obj.fm_serie || "";
    const tac = obj.tac_sintetica;
    if (foRun && tac !== undefined && tac !== null) {
      tacMap.set(`${foRun}-${serie}`, Number(tac));
    }
  });

  return tacMap;
}

async function parseExcel(filePath: string, tacMap: Map<string, number>): Promise<CMFFondo[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);

  const ws = wb.getWorksheet("datos_rentabilidades");
  if (!ws) throw new Error("Sheet 'datos_rentabilidades' not found");

  const fondos: CMFFondo[] = [];
  let headers: string[] = [];

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      const values = row.values as any[];
      headers = values.slice(1).map((v) => (v !== null && v !== undefined ? String(v) : ""));
      return;
    }

    const obj: Record<string, any> = {};
    for (let i = 0; i < headers.length; i++) {
      const cell = row.getCell(i + 1);
      obj[headers[i]] = getCellValue(cell);
    }

    const foRun = obj.fo_run;
    const serie = obj.fm_serie || "";
    const id = `${foRun}-${serie}`;
    const tac = tacMap.get(id) ?? null;

    fondos.push({
      id,
      foRun,
      serie,
      nombre: obj.nombre_fondo || "",
      agf: obj.nombre_agf || "",
      categoria: mapCategoria(obj.familia_visualizador),
      categoriaDetalle: obj.familia_visualizador || "",
      claseInversionista: obj.clase_inversionista || "",
      serieDigital: obj.serie_digital === 1,
      fechaReporte: String(obj.fm_fecha || ""),
      rentNominal1a: obj.rent_nominal_1a ?? null,
      rentReal1a: obj.rent_real_1a ?? null,
      rentNominal3a: obj.rent_nominal_3a_ann ?? null,
      rentReal3a: obj.rent_real_3a_ann ?? null,
      rentNominal5a: obj.rent_nominal_5a_ann ?? null,
      rentReal5a: obj.rent_real_5a_ann ?? null,
      rentNominal10a: obj.rent_nominal_10a_ann ?? null,
      rentReal10a: obj.rent_real_10a_ann ?? null,
      indRarPond: obj.ind_rar_pond ?? null,
      tac: tac !== null ? Math.round(tac * 100) / 100 : null,
      volatilidad: null,
      srri: null,
      performanceRating: null,
      patrimonio: null,
      moneda: "CLP",
      rentMtd: null,
      rent3m: null,
      rent6m: null,
      rentYtd: null,
      minAmount: null,
      tipoInversion: "Otros" as const,
      fechaInicio: null,
      tipoFondo: null,
      registroCMF: null,
    });
  });

  return fondos;
}

export async function getCMFData(forceRefresh = false): Promise<CMFFondo[]> {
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
        return cachedData!;
      }
    } catch {}
  }

  try {
    console.log("[CMF] Downloading rentability data from CMF...");
    await downloadFile(CMF_RENT_URL, CACHE_RENT_FILE);

    console.log("[CMF] Downloading TAC data from CMF...");
    let tacMap = new Map<string, number>();
    try {
      await downloadFile(CMF_TAC_URL, CACHE_TAC_FILE);
      tacMap = await parseTacExcel(CACHE_TAC_FILE);
      console.log(`[CMF] Parsed ${tacMap.size} TAC entries`);
    } catch (tacErr) {
      console.warn("[CMF] Warning: Could not download/parse TAC data:", tacErr);
    }

    console.log("[CMF] Parsing rentability Excel file...");
    cachedData = await parseExcel(CACHE_RENT_FILE, tacMap);
    fs.writeFileSync(CACHE_JSON, JSON.stringify(cachedData));
    lastFetchTime = now;
    console.log(`[CMF] Parsed ${cachedData.length} fund entries successfully (${tacMap.size} with TAC)`);
    return cachedData;
  } catch (err) {
    console.error("[CMF] Error fetching CMF data:", err);

    if (fs.existsSync(CACHE_JSON)) {
      const jsonData = fs.readFileSync(CACHE_JSON, "utf-8");
      cachedData = JSON.parse(jsonData);
      lastFetchTime = now;
      return cachedData!;
    }

    if (fs.existsSync(CACHE_RENT_FILE)) {
      cachedData = await parseExcel(CACHE_RENT_FILE, new Map());
      lastFetchTime = now;
      return cachedData;
    }

    throw new Error("No CMF data available");
  }
}

export function getAGFList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.agf))].sort();
}

export function getCategoriaList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.categoria))].sort();
}

export function getCategoriaDetalleList(data: CMFFondo[]): string[] {
  return [...new Set(data.map((f) => f.categoriaDetalle))].sort();
}
