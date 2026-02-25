import * as https from "https";
import ExcelJS from "exceljs";

export interface ValorCuotaDay {
  date: string;
  price: number;
}

export interface ValorCuotaSeries {
  serieId: string;
  serieName: string;
  symbol: string;
  days: ValorCuotaDay[];
}

const cmfCache = new Map<string, { series: ValorCuotaSeries[]; ts: number }>();
const CMF_CACHE_TTL = 6 * 60 * 60 * 1000;

function fetchBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/vnd.ms-excel, */*",
      },
      timeout: 60000,
    }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        const loc = response.headers.location;
        if (loc) return fetchBuffer(loc).then(resolve).catch(reject);
      }
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks)));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("Timeout fetching CMF data")); });
  });
}

function parseDateDMY(dateStr: string): string | null {
  const m = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

function getCellRawValue(cell: ExcelJS.Cell): any {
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

async function fetchCMFValorCuota(
  foRun: number,
  fromDate: string,
  toDate: string
): Promise<ValorCuotaSeries[]> {
  const fromParts = fromDate.split("-");
  const toParts = toDate.split("-");
  if (fromParts.length !== 3 || toParts.length !== 3) {
    throw new Error("Fechas deben tener formato YYYY-MM-DD");
  }

  const dia2 = parseInt(fromParts[2], 10);
  const mes2 = fromParts[1];
  const anno2 = fromParts[0];
  const dia3 = parseInt(toParts[2], 10);
  const mes3 = toParts[1];
  const anno3 = toParts[0];

  const url = `https://www.cmfchile.cl/institucional/estadisticas/fm.fm_bpr_dia.php?admins=0&ffmm=${foRun}&dia2_select=${dia2}&mes2=${mes2}&anno2=${anno2}&dia3_select=${dia3}&mes3=${mes3}&anno3=${anno3}&se=%25&out=excel&lang=es`;

  const buffer = await fetchBuffer(url);

  const text = buffer.toString("utf-8").substring(0, 200);
  if (text.includes("No se encuentran datos")) {
    return [];
  }

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    if (text.includes("No se encuentran datos") || text.includes("<p>")) {
      return [];
    }
    throw new Error(`Error al parsear respuesta CMF para foRun ${foRun}`);
  }

  const ws = wb.worksheets[0];
  if (!ws) return [];

  const seriesMap = new Map<string, ValorCuotaDay[]>();

  ws.eachRow((row) => {
    const cell0 = getCellRawValue(row.getCell(1));
    const cell4 = getCellRawValue(row.getCell(5));
    const cell8 = getCellRawValue(row.getCell(9));

    let dateStr: string | null = null;
    if (typeof cell0 === "string") {
      dateStr = cell0;
    } else if (cell0 instanceof Date) {
      const d = cell0;
      dateStr = `${d.getDate().toString().padStart(2, "0")}/${(d.getMonth() + 1).toString().padStart(2, "0")}/${d.getFullYear()}`;
    }

    if (!dateStr) return;

    const valorCuotaCell = typeof cell8 === "number" ? cell8 : null;
    if (valorCuotaCell === null || valorCuotaCell <= 0) return;

    const isoDate = parseDateDMY(dateStr);
    if (!isoDate) return;
    if (isoDate < fromDate || isoDate > toDate) return;

    const serieName = String(cell4 ?? "").trim();
    if (!seriesMap.has(serieName)) {
      seriesMap.set(serieName, []);
    }
    seriesMap.get(serieName)!.push({
      date: isoDate,
      price: valorCuotaCell,
    });
  });

  const results: ValorCuotaSeries[] = [];
  for (const [serieName, days] of seriesMap) {
    days.sort((a, b) => a.date.localeCompare(b.date));
    results.push({
      serieId: `${foRun}-${serieName}`,
      serieName,
      symbol: `FFMM-${foRun}-${serieName}`,
      days,
    });
  }

  return results;
}

export async function getValorCuota(
  foRun: number,
  serieName: string | null,
  fromDate: string,
  toDate: string
): Promise<ValorCuotaSeries[]> {
  const cacheKey = `${foRun}_${fromDate}_${toDate}`;
  const cached = cmfCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CMF_CACHE_TTL) {
    let series = cached.series;
    if (serieName) {
      series = filterBySerie(series, serieName);
    }
    return series;
  }

  console.log(`[ValorCuota-CMF] Fetching foRun=${foRun} from=${fromDate} to=${toDate}`);
  const allSeries = await fetchCMFValorCuota(foRun, fromDate, toDate);

  cmfCache.set(cacheKey, { series: allSeries, ts: Date.now() });

  if (serieName) {
    return filterBySerie(allSeries, serieName);
  }
  return allSeries;
}

function filterBySerie(series: ValorCuotaSeries[], serieName: string): ValorCuotaSeries[] {
  const normalized = serieName.toUpperCase().trim();
  const exact = series.filter(s => s.serieName.toUpperCase() === normalized);
  if (exact.length > 0) return exact;

  const partial = series.filter(s =>
    s.serieName.toUpperCase().includes(normalized) || normalized.includes(s.serieName.toUpperCase())
  );
  if (partial.length > 0) return partial;

  return series;
}

export function calculateReturn(startPrice: number, endPrice: number): number {
  if (startPrice <= 0) return 0;
  return Math.round(((endPrice - startPrice) / startPrice) * 10000) / 100;
}

export async function getCustomReturn(
  foRun: number,
  serieName: string,
  fromDate: string,
  toDate: string
): Promise<{ serie: string; fromDate: string; toDate: string; startPrice: number; endPrice: number; returnPct: number } | null> {
  const series = await getValorCuota(foRun, serieName, fromDate, toDate);
  if (series.length === 0) return null;

  const target = series[0];
  if (target.days.length < 2) return null;

  const startDay = target.days[0];
  const endDay = target.days[target.days.length - 1];

  return {
    serie: target.serieName,
    fromDate: startDay.date,
    toDate: endDay.date,
    startPrice: startDay.price,
    endPrice: endDay.price,
    returnPct: calculateReturn(startDay.price, endDay.price),
  };
}
