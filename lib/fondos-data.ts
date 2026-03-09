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
  fechaValorCuota?: string;
  valorCuotaActual?: number | null;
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
  fechaValorCuota: string | null;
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
  fechaCierre: string;
  fechaRaw: string;
  fechaValorCuota?: string;
  fechaStats?: string;
}

export function inferBenchmark(composicion: ComposicionCartera, categoriaDetalle: string, moneda: string, nombre?: string): string {
  const { renta_variable, renta_fija, money_market, otros } = composicion;
  const c = categoriaDetalle.toLowerCase();
  const n = (nombre || "").toLowerCase();

  if (money_market >= 50) {
    return moneda === "USD" ? "SOFR O/N" : "Tasa Interbancaria CLP";
  }

  if (otros >= 25) {
    return "Estrategia Estructurada";
  }

  if (renta_variable >= 70) {
    return inferEquityBenchmark(c, moneda, n);
  }

  if (renta_fija >= 70) {
    return inferFixedIncomeBenchmark(c, moneda, n);
  }

  if (renta_variable >= 50) {
    return inferEquityBenchmark(c, moneda, n);
  }

  if (renta_fija >= 50) {
    return inferFixedIncomeBenchmark(c, moneda, n);
  }

  const rvRatio = renta_variable / Math.max(renta_variable + renta_fija, 1);
  if (rvRatio >= 0.6) return "60/40 Global";
  if (rvRatio >= 0.45) return "50/50 Global";
  if (rvRatio >= 0.3) return "40/60 Global";
  return "25/75 Global";
}

function inferEquityBenchmark(categoriaLower: string, moneda: string, nombreLower: string): string {
  const c = categoriaLower + " " + nombreLower;
  if (c.includes("mid cap") && (c.includes("chile") || c.includes("nac") || moneda === "CLP")) return "S&P IPSA Mid Cap (CL)";
  if (c.includes("small cap") && c.includes("latam")) return "MSCI EM Latin America Small Cap";
  if (c.includes("nac") || c.includes("chile") || c.includes("top pick") || c.includes("accion") && moneda === "CLP" && !c.includes("int") && !c.includes("global") && !c.includes("eeuu") && !c.includes("europa") && !c.includes("asia") && !c.includes("emergente") && !c.includes("brasil") && !c.includes("latam")) return "S&P IPSA (CL)";
  if (c.includes("eeuu") || c.includes("ee.uu") || c.includes("usa") || c.includes("estados unidos")) return "S&P 500 (USD)";
  if (c.includes("europa") && c.includes("emergente")) return "MSCI EM Europe";
  if (c.includes("europa") && c.includes("desarrollado") || c.includes("europe")) return "STOXX Europe 600";
  if (c.includes("asia") && c.includes("emergente")) return "MSCI EM Asia";
  if (c.includes("america latina") || c.includes("latam")) return "MSCI EM Latin America";
  if (c.includes("brasil")) return "Bovespa (IBOV)";
  if (c.includes("real estate")) return "FTSE EPRA/NAREIT Global";
  if (c.includes("litio") || c.includes("sectorial")) return "MSCI World Sector";
  if (c.includes("emergente")) return "MSCI Emerging Markets";
  if (c.includes("desarrollado") || c.includes("global")) return "MSCI World";
  if (c.includes("jugado")) return "S&P IPSA (CL)";
  if (moneda === "CLP" && !c.includes("int") && !c.includes("global") && !c.includes("dólar") && !c.includes("dolar") && !c.includes("usd")) return "S&P IPSA (CL)";
  return moneda === "USD" ? "MSCI World" : "MSCI World";
}

function inferFixedIncomeBenchmark(categoriaLower: string, moneda: string, nombreLower: string): string {
  const c = categoriaLower + " " + nombreLower;
  if (c.includes("< 365") && c.includes("uf")) return "Depósitos UF BCCh";
  if (c.includes("< 365") && c.includes("pesos")) return "Depósitos CLP BCCh";
  if (c.includes("> 365") && c.includes("uf") && c.includes("> 5")) return "Bonos UF Largo BCCh";
  if (c.includes("> 365") && c.includes("uf")) return "Bonos UF Medio BCCh";
  if (c.includes("> 365") && c.includes("pesos")) return "Bonos CLP BCCh";
  if (c.includes("flex")) return "Indice Bonos BCCh";
  if (c.includes("int") && c.includes("emergente")) return "JPM EMBI Global";
  if (c.includes("int") || c.includes("global")) return "Bloomberg Global Agg";
  if (c.includes("corto plazo") || c.includes("liquidez") || c.includes("ahorro") || c.includes("money") || c.includes("< 90")) return moneda === "USD" ? "SOFR O/N" : "Tasa Interbancaria CLP";
  if (c.includes("dólar") || c.includes("dolar") || c.includes("usd") || moneda === "USD") return "Bloomberg US Agg";
  if (c.includes("mediano plazo") || c.includes("mid term")) return "Indice Bonos BCCh";
  if (c.includes("deuda") && c.includes("chile")) return "Indice Bonos BCCh";
  return moneda === "USD" ? "Bloomberg Global Agg" : "Indice Bonos BCCh";
}

export function inferComposicion(categoriaDetalle: string, nombre?: string): ComposicionCartera {
  const c = categoriaDetalle.toLowerCase();
  const n = (nombre || "").toLowerCase();
  if (c.includes("money market") || c.includes("mercado monetario") || c.includes("< 90") || c.includes("corto plazo")) return { renta_variable: 0, renta_fija: 10, money_market: 85, otros: 5 };
  if (c.includes("estructurado")) return { renta_variable: 30, renta_fija: 30, money_market: 10, otros: 30 };
  if (c.includes("accionario")) return { renta_variable: 90, renta_fija: 5, money_market: 5, otros: 0 };
  if (c.includes("balanceado") && c.includes("agresivo")) return { renta_variable: 65, renta_fija: 25, money_market: 5, otros: 5 };
  if (c.includes("balanceado") && c.includes("moderado")) return { renta_variable: 45, renta_fija: 40, money_market: 10, otros: 5 };
  if (c.includes("balanceado") && c.includes("conservador")) return { renta_variable: 25, renta_fija: 55, money_market: 15, otros: 5 };
  if (c.includes("balanceado")) return { renta_variable: 50, renta_fija: 35, money_market: 10, otros: 5 };
  if (c.includes("deuda") || c.includes("rf")) return { renta_variable: 0, renta_fija: 85, money_market: 10, otros: 5 };

  if (c.includes("sin categoria") || c === "" || c === "otros") {
    if (n.includes("accion") || n.includes("top pick") || n.includes("jugado") || n.includes("equity") || n.includes("mid cap") || n.includes("small cap")) return { renta_variable: 90, renta_fija: 5, money_market: 5, otros: 0 };
    if (n.includes("brasil") || n.includes("latam") || n.includes("emerging") || n.includes("europe") || n.includes("litio")) return { renta_variable: 90, renta_fija: 5, money_market: 5, otros: 0 };
    if (n.includes("real estate")) return { renta_variable: 80, renta_fija: 10, money_market: 5, otros: 5 };
    if (n.includes("liquidez") || n.includes("ahorro") || n.includes("corto plazo") || n.includes("money")) return { renta_variable: 0, renta_fija: 10, money_market: 85, otros: 5 };
    if (n.includes("deuda") || n.includes("renta") && n.includes("fija") || n.includes("bonos")) return { renta_variable: 0, renta_fija: 85, money_market: 10, otros: 5 };
    if (n.includes("mediano plazo") || n.includes("mid term") || n.includes("cartera")) return { renta_variable: 10, renta_fija: 70, money_market: 15, otros: 5 };
    if (n.includes("conservador")) return { renta_variable: 25, renta_fija: 55, money_market: 15, otros: 5 };
    if (n.includes("moderado")) return { renta_variable: 45, renta_fija: 40, money_market: 10, otros: 5 };
    if (n.includes("patrimonial")) return { renta_variable: 35, renta_fija: 45, money_market: 15, otros: 5 };
    if (n.includes("estructurado") || n.includes("nominal 20")) return { renta_variable: 30, renta_fija: 30, money_market: 10, otros: 30 };
    if (n.includes("wallet") || n.includes("holdo") || n.includes("focus")) return { renta_variable: 40, renta_fija: 40, money_market: 15, otros: 5 };
  }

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
  if (anos < 2) return `${anos.toFixed(1).replace(".", ",")} año`;
  return `${anos.toFixed(1).replace(".", ",")} años`;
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
    const composicion = inferComposicion(first.categoriaDetalle, first.nombre);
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
      fechaValorCuota: series.reduce<string | null>((best, s) => {
        if (!s.fechaValorCuota) return best;
        if (!best) return s.fechaValorCuota;
        const parseDate = (d: string): number => {
          if (d.includes("/")) {
            const p = d.split("/");
            return new Date(+p[2], +p[1] - 1, +p[0]).getTime();
          }
          if (d.includes("-")) {
            return new Date(d).getTime();
          }
          if (d.length === 8) {
            return new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getTime();
          }
          return 0;
        };
        return parseDate(s.fechaValorCuota) > parseDate(best) ? s.fechaValorCuota : best;
      }, null),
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
      benchmark: inferBenchmark(composicion, first.categoriaDetalle, first.moneda, first.nombre),
      composicion,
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
  return `${value.toFixed(2).replace(".", ",")}%`;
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
      return isDark ? "#66BB6A" : "#4CAF50";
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
  return `${value.toFixed(2).replace(".", ",")}%`;
}

export function formatRent(value: number | null): string {
  if (value === null || value === undefined) return "N/D";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2).replace(".", ",")}%`;
}

export function getRentColor(
  value: number | null,
  isDark: boolean
): string {
  if (value === null || value === undefined)
    return isDark ? "#64748B" : "#94A3B8";
  return value >= 0
    ? isDark
      ? "#4ADE80"
      : "#22C55E"
    : isDark
      ? "#F87171"
      : "#DC2626";
}

export function formatPatrimonio(value: number | null, moneda?: string): string {
  if (value === null || value === undefined) return "N/D";
  const prefix = moneda === "USD" ? "USD " : "$";
  if (value >= 1e12) return `${prefix}${(value / 1e12).toFixed(1).replace(".", ",")}T`;
  if (value >= 1e9) return `${prefix}${(value / 1e9).toFixed(1).replace(".", ",")}B`;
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
  if (rating >= 4) return isDark ? "#4ADE80" : "#22C55E";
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
