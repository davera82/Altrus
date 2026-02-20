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
  minAmount: number | null;
  hasDeferredCommission: boolean | null;
  tipoInversion: "Nacional" | "Internacional" | "Money Market" | "Otros";
}

export interface FondoAgrupado {
  foRun: number;
  nombre: string;
  agf: string;
  categoria: string;
  categoriaDetalle: string;
  moneda: string;
  series: CMFFondo[];
  bestRentMtd: number | null;
  bestRent3m: number | null;
  bestRent6m: number | null;
  bestRentYtd: number | null;
  bestRent1a: number | null;
  bestRent3a: number | null;
  bestRent5a: number | null;
  bestRar: number | null;
  seriesCount: number;
  tacRange: { min: number; max: number } | null;
  srriRange: { min: number; max: number } | null;
  volatilityRange: { min: number; max: number } | null;
  bestSrri: number | null;
}

export interface CMFResponse {
  fondos: CMFFondo[];
  agfs: string[];
  categorias: string[];
  categoriasDetalle: string[];
  monedas: string[];
  totalFondos: number;
  totalFondosUnicos: number;
  totalAGFs: number;
  fechaReporte: string;
  fechaRaw: string;
}

export function agruparFondos(fondos: CMFFondo[]): FondoAgrupado[] {
  const map = new Map<number, CMFFondo[]>();
  for (const f of fondos) {
    const existing = map.get(f.foRun);
    if (existing) {
      existing.push(f);
    } else {
      map.set(f.foRun, [f]);
    }
  }

  const bestOf = (arr: CMFFondo[], field: keyof CMFFondo): number | null => {
    const vals = arr.map((s) => s[field] as number | null).filter((v): v is number => v !== null);
    return vals.length > 0 ? Math.max(...vals) : null;
  };

  const result: FondoAgrupado[] = [];
  for (const [foRun, series] of map) {
    const first = series[0];
    const tacs = series.map((s) => s.tac).filter((t): t is number => t !== null);
    const srris = series.map((s) => s.srri).filter((s): s is number => s !== null);
    const vols = series.map((s) => s.volatilidad).filter((v): v is number => v !== null);
    result.push({
      foRun,
      nombre: first.nombre,
      agf: first.agf,
      categoria: first.categoria,
      categoriaDetalle: first.categoriaDetalle,
      moneda: first.moneda || "CLP",
      series: series.sort((a, b) => a.serie.localeCompare(b.serie)),
      bestRentMtd: bestOf(series, "rentMtd"),
      bestRent3m: bestOf(series, "rent3m"),
      bestRent6m: bestOf(series, "rent6m"),
      bestRentYtd: bestOf(series, "rentYtd"),
      bestRent1a: bestOf(series, "rentNominal1a"),
      bestRent3a: bestOf(series, "rentNominal3a"),
      bestRent5a: bestOf(series, "rentNominal5a"),
      bestRar: bestOf(series, "indRarPond"),
      seriesCount: series.length,
      tacRange: tacs.length > 0 ? { min: Math.min(...tacs), max: Math.max(...tacs) } : null,
      srriRange: srris.length > 0 ? { min: Math.min(...srris), max: Math.max(...srris) } : null,
      volatilityRange: vols.length > 0 ? { min: Math.min(...vols), max: Math.max(...vols) } : null,
      bestSrri: srris.length > 0 ? Math.max(...srris) : null,
    });
  }
  return result;
}

export function getSrriLabel(srri: number | null): string {
  if (srri === null) return "N/D";
  if (srri <= 2) return "Bajo";
  if (srri <= 4) return "Medio";
  if (srri <= 5) return "Alto";
  return "Muy Alto";
}

export function getRiskFromRent(fondo: CMFFondo | FondoAgrupado): string {
  if ("bestSrri" in fondo && fondo.bestSrri !== null) {
    return getSrriLabel(fondo.bestSrri);
  }
  if ("srri" in fondo && fondo.srri !== null) {
    return getSrriLabel(fondo.srri);
  }
  const cat = ("categoriaDetalle" in fondo ? fondo.categoriaDetalle : "").toLowerCase();
  if (cat.includes("accionario")) return "Alto";
  if (cat.includes("balanceado agresivo")) return "Alto";
  if (cat.includes("balanceado moderado")) return "Medio";
  if (cat.includes("balanceado conservador")) return "Bajo";
  if (cat.includes("deuda < 90")) return "Bajo";
  if (cat.includes("deuda < 365")) return "Medio";
  if (cat.includes("deuda > 365")) return "Medio";
  if (cat.includes("estructurado")) return "Alto";
  return "Medio";
}

export function formatVolatilidad(value: number | null): string {
  if (value === null || value === undefined) return "N/D";
  return `${value.toFixed(2)}%`;
}

export function formatSrri(value: number | null): string {
  if (value === null || value === undefined) return "N/D";
  return `${value}/7`;
}

export function getSrriColor(srri: number | null, isDark: boolean): string {
  if (srri === null) return isDark ? "#64748B" : "#94A3B8";
  if (srri <= 2) return isDark ? "#34D399" : "#059669";
  if (srri <= 3) return isDark ? "#A3E635" : "#65A30D";
  if (srri <= 4) return isDark ? "#FBBF24" : "#D97706";
  if (srri <= 5) return isDark ? "#FB923C" : "#EA580C";
  return isDark ? "#F87171" : "#DC2626";
}

export function getRiskColor(riesgo: string, isDark: boolean): string {
  switch (riesgo) {
    case "Bajo":
      return isDark ? "#34D399" : "#059669";
    case "Medio":
      return isDark ? "#FBBF24" : "#D97706";
    case "Alto":
      return isDark ? "#FB923C" : "#EA580C";
    case "Muy Alto":
      return isDark ? "#F87171" : "#DC2626";
    default:
      return isDark ? "#94A3B8" : "#64748B";
  }
}

export function formatTac(value: number | null): string {
  if (value === null || value === undefined) return "N/D";
  return `${value.toFixed(2)}%`;
}

export function formatRent(value: number | null): string {
  if (value === null || value === undefined) return "N/D";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function getRentColor(
  value: number | null,
  isDark: boolean
): string {
  if (value === null || value === undefined)
    return isDark ? "#64748B" : "#94A3B8";
  return value >= 0
    ? isDark
      ? "#34D399"
      : "#059669"
    : isDark
      ? "#F87171"
      : "#DC2626";
}
