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
  minAmount: number | null;
  minAmountMoneda: string;
  tipoInversion: "Nacional" | "Internacional" | "Money Market" | "Otros";
  fechaStats?: string;
  fechaInicio: string | null;
  tipoFondo: string | null;
  registroCMF: string | null;
}

export interface ComposicionCartera {
  renta_variable: number;
  renta_fija: number;
  money_market: number;
  otros: number;
}

export interface FondoAgrupado {
  foRun: number;
  nombre: string;
  agf: string;
  categoria: string;
  categoriaDetalle: string;
  moneda: string;
  tipoInversion: string;
  fechaInicio: string | null;
  tipoFondo: string | null;
  antiguedadAnos: number | null;
  reglamentoCMFUrl: string | null;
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
  patrimonio: number | null;
  bestPerformanceRating: number | null;
  benchmark: string;
  composicion: ComposicionCartera;
  consistencia: { sharpe: number | null; returnsPositive: number; totalPeriods: number };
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
  fechaStats?: string;
}

export function inferBenchmark(categoriaDetalle: string, moneda: string, nombreFondo?: string): string {
  const c = categoriaDetalle.toLowerCase();

  if (c.includes("money market") || c.includes("mercado monetario") || c.includes("< 90") || c.includes("corto plazo")) {
    return moneda === "USD" ? "SOFR O/N" : "Tasa Interbancaria CLP";
  }

  if (c.includes("estructurado")) return "Estrategia Estructurada";

  if (c.includes("inversionistas calificados")) {
    if (c.includes("deuda")) {
      if (moneda === "USD") return "Bloomberg Global Agg";
      return "Indice Bonos BCCh";
    }
    return "Benchmark Mixto";
  }

  if (c.includes("sin categoria") && nombreFondo) {
    return inferBenchmarkFromName(nombreFondo, moneda);
  }

  if (c.includes("accionario")) {
    if (c.includes("nac") || c.includes("chile")) return "S&P IPSA (CL)";
    if (c.includes("eeuu") || c.includes("ee.uu")) return "S&P 500 (USD)";
    if (c.includes("europa") && c.includes("emergente")) return "MSCI EM Europe";
    if (c.includes("europa") && c.includes("desarrollado")) return "STOXX Europe 600";
    if (c.includes("asia") && c.includes("emergente")) return "MSCI EM Asia";
    if (c.includes("america latina") || c.includes("latam")) return "MSCI EM Latin America";
    if (c.includes("brasil")) return "Bovespa (IBOV)";
    if (c.includes("emergente")) return "MSCI Emerging Markets";
    if (c.includes("desarrollado") || c.includes("global")) return "MSCI World";
    if (c.includes("sectorial")) return "MSCI World Sector";
    return moneda === "USD" ? "MSCI World" : "S&P IPSA (CL)";
  }

  if (c.includes("balanceado")) {
    if (c.includes("agresivo")) return "60/40 Global";
    if (c.includes("moderado")) return "40/60 Global";
    if (c.includes("conservador")) return "25/75 Global";
    return "50/50 Global";
  }

  if (c.includes("deuda") || c.includes("rf")) {
    if (c.includes("< 365") && c.includes("uf")) return "Depósitos UF BCCh";
    if (c.includes("< 365") && c.includes("pesos")) return "Depósitos CLP BCCh";
    if (c.includes("> 365") && c.includes("uf") && c.includes("> 5")) return "Bonos UF Largo BCCh";
    if (c.includes("> 365") && c.includes("uf")) return "Bonos UF Medio BCCh";
    if (c.includes("> 365") && c.includes("pesos")) return "Bonos CLP BCCh";
    if (c.includes("flex")) return "Indice Bonos BCCh";
    if (c.includes("int") && c.includes("emergente")) return "JPM EMBI Global";
    if (c.includes("int")) return "Bloomberg Global Agg";
    return "Indice Bonos BCCh";
  }

  return "Benchmark Mixto";
}

function inferBenchmarkFromName(nombre: string, moneda: string): string {
  const n = nombre.toLowerCase();

  if (/liquidez|money\s*market|disponible/.test(n)) {
    return moneda === "USD" ? "SOFR O/N" : "Tasa Interbancaria CLP";
  }

  if (/renta\s*corto\s*plazo|ahorro.*corto|corto\s*plazo/.test(n)) {
    return moneda === "USD" ? "SOFR O/N" : "Tasa Interbancaria CLP";
  }

  if (/estructurado/.test(n)) return "Estrategia Estructurada";

  if (/acciones?\s*(chile|nac)|chile.*mid\s*cap|chile.*small|chile.*large/.test(n)) return "S&P IPSA (CL)";
  if (/acciones?\s*(eeuu|usa|us\b|norteamerica)/.test(n)) return "S&P 500 (USD)";
  if (/brasil|ibov/.test(n)) return "Bovespa (IBOV)";
  if (/europa|europe/.test(n)) return "STOXX Europe 600";
  if (/asia/.test(n)) return "MSCI EM Asia";
  if (/lat(in)?am|america\s*latina/.test(n)) return "MSCI EM Latin America";
  if (/emergen|emerging/.test(n)) return "MSCI Emerging Markets";
  if (/small\s*cap.*lat/.test(n)) return "MSCI EM Latin America";
  if (/equity|accion/.test(n)) return moneda === "USD" ? "MSCI World" : "S&P IPSA (CL)";
  if (/top\s*picks|jugado/.test(n)) return moneda === "USD" ? "MSCI World" : "S&P IPSA (CL)";
  if (/real\s*estate/.test(n)) return "FTSE EPRA/NAREIT Global";

  if (/deuda.*chilen|deuda\s*nac|renta.*mediano|mediano\s*plazo/.test(n)) return "Indice Bonos BCCh";
  if (/deuda.*global|deuda.*dolar|mid\s*term\s*global/.test(n)) return "Bloomberg Global Agg";
  if (/deuda|renta\b|bonos?|ahorro/.test(n)) {
    return moneda === "USD" ? "Bloomberg Global Agg" : "Indice Bonos BCCh";
  }

  if (/conservador/.test(n)) return "25/75 Global";
  if (/moderado/.test(n)) return "40/60 Global";
  if (/agresivo/.test(n)) return "60/40 Global";
  if (/patrimonial|cartera|portafolio|wallet/.test(n)) return "50/50 Global";

  if (/litio|commodit|oro\b|gold|copper|cobre/.test(n)) return "Índice Sectorial";

  return "Benchmark Mixto";
}

export function inferComposicion(categoriaDetalle: string): ComposicionCartera {
  const c = categoriaDetalle.toLowerCase();
  if (c.includes("money market") || c.includes("mercado monetario") || c.includes("< 90") || c.includes("corto plazo")) return { renta_variable: 0, renta_fija: 10, money_market: 85, otros: 5 };
  if (c.includes("estructurado")) return { renta_variable: 30, renta_fija: 30, money_market: 10, otros: 30 };
  if (c.includes("accionario")) return { renta_variable: 90, renta_fija: 5, money_market: 5, otros: 0 };
  if (c.includes("balanceado") && c.includes("agresivo")) return { renta_variable: 65, renta_fija: 25, money_market: 5, otros: 5 };
  if (c.includes("balanceado") && c.includes("moderado")) return { renta_variable: 45, renta_fija: 40, money_market: 10, otros: 5 };
  if (c.includes("balanceado") && c.includes("conservador")) return { renta_variable: 25, renta_fija: 55, money_market: 15, otros: 5 };
  if (c.includes("balanceado")) return { renta_variable: 50, renta_fija: 35, money_market: 10, otros: 5 };
  if (c.includes("deuda") || c.includes("rf")) return { renta_variable: 0, renta_fija: 85, money_market: 10, otros: 5 };
  return { renta_variable: 40, renta_fija: 30, money_market: 15, otros: 15 };
}

function calcConsistencia(series: CMFFondo[]): { sharpe: number | null; returnsPositive: number; totalPeriods: number } {
  const best = series[0];
  const fields: (keyof CMFFondo)[] = ["rentMtd", "rent3m", "rent6m", "rentYtd", "rentNominal1a", "rentNominal3a", "rentNominal5a"];
  let positive = 0;
  let total = 0;
  for (const f of fields) {
    const val = best[f] as number | null;
    if (val !== null) {
      total++;
      if (val > 0) positive++;
    }
  }

  let sharpe: number | null = null;
  if (best.rentNominal1a !== null && best.volatilidad !== null && best.volatilidad > 0) {
    const riskFree = 5.0;
    sharpe = Math.round(((best.rentNominal1a - riskFree) / best.volatilidad) * 100) / 100;
  }

  return { sharpe, returnsPositive: positive, totalPeriods: total };
}

function calcAntiguedad(fechaInicio: string): number {
  const start = new Date(fechaInicio);
  const now = new Date();
  const diffMs = now.getTime() - start.getTime();
  return Math.round((diffMs / (365.25 * 24 * 60 * 60 * 1000)) * 10) / 10;
}

export function formatAntiguedad(anos: number | null): string {
  if (anos === null) return "N/D";
  if (anos < 1) return `${Math.round(anos * 12)} meses`;
  if (anos < 2) return `${anos.toFixed(1)} año`;
  return `${anos.toFixed(1)} años`;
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
    const perfRatings = series.map((s) => s.performanceRating).filter((p): p is number => p !== null);
    result.push({
      foRun,
      nombre: first.nombre,
      agf: first.agf,
      categoria: first.categoria,
      categoriaDetalle: first.categoriaDetalle,
      moneda: first.moneda || "CLP",
      tipoInversion: first.tipoInversion,
      fechaInicio: first.fechaInicio,
      tipoFondo: first.tipoFondo,
      antiguedadAnos: first.fechaInicio ? calcAntiguedad(first.fechaInicio) : null,
      reglamentoCMFUrl: `https://www.cmfchile.cl/institucional/inc/reglamento/reg_int_ffmm.php?run_ffmm=${foRun}`,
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
      patrimonio: first.patrimonio,
      bestPerformanceRating: perfRatings.length > 0 ? Math.max(...perfRatings) : null,
      benchmark: inferBenchmark(first.categoriaDetalle, first.moneda, first.nombre),
      composicion: inferComposicion(first.categoriaDetalle),
      consistencia: calcConsistencia(series),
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

export function formatPatrimonio(value: number | null, moneda?: string): string {
  if (value === null || value === undefined) return "N/D";
  const prefix = moneda === "USD" ? "USD " : "$";
  if (value >= 1e12) return `${prefix}${(value / 1e12).toFixed(1)}T`;
  if (value >= 1e9) return `${prefix}${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${prefix}${(value / 1e6).toFixed(0)}M`;
  if (value >= 1e3) return `${prefix}${(value / 1e3).toFixed(0)}K`;
  return `${prefix}${value.toFixed(0)}`;
}

export function getPerformanceLabel(rating: number | null): string {
  if (rating === null) return "N/D";
  if (rating >= 5) return "Excelente";
  if (rating >= 4) return "Muy Bueno";
  if (rating >= 3) return "Bueno";
  if (rating >= 2) return "Regular";
  return "Bajo";
}

export function getPerformanceColor(rating: number | null, isDark: boolean): string {
  if (rating === null) return isDark ? "#64748B" : "#94A3B8";
  if (rating >= 4) return isDark ? "#34D399" : "#059669";
  if (rating >= 3) return isDark ? "#A3E635" : "#65A30D";
  if (rating >= 2) return isDark ? "#FBBF24" : "#D97706";
  return isDark ? "#F87171" : "#DC2626";
}

export function getSharpeLabel(sharpe: number | null): string {
  if (sharpe === null) return "N/D";
  if (sharpe >= 1) return "Excelente";
  if (sharpe >= 0.5) return "Bueno";
  if (sharpe >= 0) return "Aceptable";
  return "Negativo";
}

export function getSharpeColor(sharpe: number | null, isDark: boolean): string {
  if (sharpe === null) return isDark ? "#64748B" : "#94A3B8";
  if (sharpe >= 1) return isDark ? "#34D399" : "#059669";
  if (sharpe >= 0.5) return isDark ? "#A3E635" : "#65A30D";
  if (sharpe >= 0) return isDark ? "#FBBF24" : "#D97706";
  return isDark ? "#F87171" : "#DC2626";
}
