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
}

export interface FondoAgrupado {
  foRun: number;
  nombre: string;
  agf: string;
  categoria: string;
  categoriaDetalle: string;
  series: CMFFondo[];
  bestRent1a: number | null;
  seriesCount: number;
  tacRange: { min: number; max: number } | null;
}

export interface CMFResponse {
  fondos: CMFFondo[];
  agfs: string[];
  categorias: string[];
  categoriasDetalle: string[];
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

  const result: FondoAgrupado[] = [];
  for (const [foRun, series] of map) {
    const first = series[0];
    const rents = series
      .map((s) => s.rentNominal1a)
      .filter((r): r is number => r !== null);
    const tacs = series
      .map((s) => s.tac)
      .filter((t): t is number => t !== null);
    result.push({
      foRun,
      nombre: first.nombre,
      agf: first.agf,
      categoria: first.categoria,
      categoriaDetalle: first.categoriaDetalle,
      series: series.sort((a, b) => a.serie.localeCompare(b.serie)),
      bestRent1a: rents.length > 0 ? Math.max(...rents) : null,
      seriesCount: series.length,
      tacRange: tacs.length > 0 ? { min: Math.min(...tacs), max: Math.max(...tacs) } : null,
    });
  }
  return result;
}

export function getRiskFromRent(fondo: CMFFondo | FondoAgrupado): string {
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
