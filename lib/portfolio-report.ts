interface ReportData {
  portfolio: { id: string; name: string; description: string | null; createdAt: string };
  holdings: any[];
  metrics: {
    totalInvested: number;
    totalInvestedCLP: number;
    holdingsCount: number;
    sinceInceptionReturn: number | null;
    portfolioAgeDays: number;
    oldestPurchaseDate: string | null;
    consolidatedVol: number | null;
    consolidatedRar: number | null;
    weightedTac: number | null;
    tacRange: { min: number; max: number } | null;
    srriRange: { min: number; max: number } | null;
    allocation: { rentaVariable: number; rentaFija: number; otros: number };
    currencyDistribution: { currency: string; amount: number; pct: number }[];
    categoryDistribution: { label: string; value: number; pct: number }[];
    agfDistribution: { label: string; value: number; pct: number }[];
    instrumentDistribution: { label: string; value: number; pct: number }[];
    riskDistribution: { label: string; value: number; pct: number }[];
    consolidatedTopHoldings: { nombre: string; pct: number }[];
    weightedReturns: Record<string, number | null>;
    weightedReturnsCLP: Record<string, number | null> | null;
    applicableReturnPeriods: { key: string; label: string }[];
    dolarObservado: number | null;
    hasMixedCurrencies: boolean;
  };
}

function fmtPct(val: number | null): string {
  if (val == null) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function fmtCurrency(val: number): string {
  return "$" + Math.round(val).toLocaleString("es-CL");
}

function pctColor(val: number | null): string {
  if (val == null) return "#94A3B8";
  return val >= 0 ? "#10B981" : "#EF4444";
}

function ageDaysLabel(days: number): string {
  if (days < 30) return `${days} días`;
  if (days < 365) return `${Math.floor(days / 30)} meses`;
  const y = Math.floor(days / 365);
  const m = Math.floor((days % 365) / 30);
  return m > 0 ? `${y} año${y > 1 ? "s" : ""} ${m} mes${m > 1 ? "es" : ""}` : `${y} año${y > 1 ? "s" : ""}`;
}

function barHTML(label: string, pct: number, color: string): string {
  if (pct <= 0) return "";
  return `<div style="display:flex;align-items:center;margin-bottom:5px;">
    <div style="width:120px;font-size:10px;color:#64748B;">${label}</div>
    <div style="flex:1;background:#E2E8F0;border-radius:3px;height:14px;overflow:hidden;">
      <div style="width:${Math.min(pct, 100)}%;background:${color};height:100%;border-radius:3px;"></div>
    </div>
    <div style="width:45px;text-align:right;font-size:10px;font-weight:600;color:#1A1A2E;">${pct.toFixed(1)}%</div>
  </div>`;
}

const COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#84CC16"];

export function generatePortfolioReportHTML(data: ReportData): string {
  const { portfolio, holdings, metrics } = data;
  const now = new Date().toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });

  const returnsHeaderCells = metrics.applicableReturnPeriods.map((p) =>
    `<th style="padding:5px 6px;text-align:center;font-size:9px;color:#64748B;font-weight:600;">${p.label}</th>`
  ).join("");

  const holdingsReturnRows = holdings.map((h: any) => {
    const cells = metrics.applicableReturnPeriods.map((p) => {
      const val = h[p.key];
      return `<td style="padding:5px 6px;text-align:center;font-size:10px;color:${pctColor(val)};">${fmtPct(val)}</td>`;
    }).join("");
    return `<tr>
      <td style="padding:5px 6px;font-size:10px;font-weight:600;border-bottom:1px solid #E2E8F0;">${h.nombre}</td>
      <td style="padding:5px 6px;font-size:10px;border-bottom:1px solid #E2E8F0;">${h.serie}</td>
      <td style="padding:5px 6px;font-size:10px;border-bottom:1px solid #E2E8F0;">${h.moneda}</td>
      ${cells}
    </tr>`;
  }).join("");

  const consolidatedReturnCells = metrics.applicableReturnPeriods.map((p) => {
    const val = metrics.weightedReturns[p.key];
    return `<td style="padding:5px 6px;text-align:center;font-size:10px;font-weight:700;color:${pctColor(val)};">${fmtPct(val)}</td>`;
  }).join("");

  let clpReturnsSection = "";
  if (metrics.weightedReturnsCLP && metrics.hasMixedCurrencies) {
    const clpCells = metrics.applicableReturnPeriods.map((p) => {
      const val = metrics.weightedReturnsCLP![p.key];
      return `<td style="padding:5px 6px;text-align:center;font-size:10px;font-weight:700;color:${pctColor(val)};">${fmtPct(val)}</td>`;
    }).join("");
    clpReturnsSection = `<tr style="background:#EFF6FF;">
      <td style="padding:5px 6px;font-size:10px;font-weight:700;color:#3B82F6;" colspan="2">Consolidado (CLP)</td>
      <td style="padding:5px 6px;font-size:10px;color:#64748B;">CLP</td>
      ${clpCells}
    </tr>`;
  }

  const holdingsDetailRows = holdings.map((h: any) => `
    <tr>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;font-weight:600;">${h.nombre}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;">${h.serie}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;">${h.agf}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;">${h.moneda}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;">${new Date(h.purchaseDate).toLocaleDateString("es-CL")}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;text-align:right;">${fmtCurrency(parseFloat(h.amountInvested))}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;text-align:right;color:${pctColor(h.applicableReturn?.value)};">${h.applicableReturn ? fmtPct(h.applicableReturn.value) : "—"}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;text-align:right;color:#F59E0B;">${h.tac != null ? h.tac.toFixed(2) + "%" : "—"}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;text-align:center;">${h.srri != null ? h.srri + "/7" : "—"}</td>
      <td style="padding:6px;border-bottom:1px solid #E2E8F0;font-size:10px;text-align:right;">${h.volatilidad != null ? h.volatilidad.toFixed(1) + "%" : "—"}</td>
    </tr>
  `).join("");

  const categoryBars = metrics.categoryDistribution.map((c, i) =>
    barHTML(c.label, c.pct, COLORS[i % COLORS.length])
  ).join("");

  const agfBars = metrics.agfDistribution.map((a, i) =>
    barHTML(a.label, a.pct, COLORS[i % COLORS.length])
  ).join("");

  const instrumentBars = metrics.instrumentDistribution.map((inst, i) =>
    barHTML(inst.label, inst.pct, COLORS[i % COLORS.length])
  ).join("");

  const riskBars = metrics.riskDistribution.map((r, i) =>
    barHTML(r.label, r.pct, ["#10B981", "#34D399", "#3B82F6", "#F59E0B", "#EF4444", "#94A3B8"][i % 6])
  ).join("");

  const currencyBars = metrics.currencyDistribution.map((c) =>
    barHTML(c.currency, c.pct, "#3B82F6")
  ).join("");

  const topHoldingsRows = metrics.consolidatedTopHoldings.map((th, i) =>
    `<tr><td style="padding:4px 6px;font-size:10px;border-bottom:1px solid #E2E8F0;color:#64748B;">${i + 1}</td>
    <td style="padding:4px 6px;font-size:10px;border-bottom:1px solid #E2E8F0;">${th.nombre}</td>
    <td style="padding:4px 6px;font-size:10px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:600;">${th.pct.toFixed(1)}%</td></tr>`
  ).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1A1A2E; background: #FFF; padding: 28px; font-size: 11px; }
    .page-break { page-break-before: always; }
    h1 { font-size: 22px; color: #0A1628; }
    h2 { font-size: 14px; color: #0A1628; margin-top: 22px; margin-bottom: 10px; padding-bottom: 4px; border-bottom: 2px solid #10B981; }
    .subtitle { font-size: 12px; color: #64748B; margin-top: 3px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 1px solid #E2E8F0; }
    .logo-text { font-size: 11px; font-weight: 700; color: #10B981; letter-spacing: 2px; }
    .metrics-grid { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
    .metric-box { flex: 1; min-width: 100px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 6px; padding: 10px; text-align: center; }
    .metric-label { font-size: 9px; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; }
    .metric-val { font-size: 16px; font-weight: 700; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; }
    th { padding: 6px; text-align: left; font-size: 9px; color: #64748B; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 2px solid #E2E8F0; }
    .two-col { display: flex; gap: 20px; }
    .two-col > div { flex: 1; }
    .disclaimer { margin-top: 28px; padding: 12px; background: #FEF9C3; border: 1px solid #FDE68A; border-radius: 5px; font-size: 8px; color: #92400E; line-height: 1.4; }
    .footer { margin-top: 18px; text-align: center; font-size: 8px; color: #94A3B8; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${portfolio.name}</h1>
      <p class="subtitle">${portfolio.description || "Informe de Cartera de Inversiones"}</p>
      <p class="subtitle">Generado el ${now} · Antigüedad: ${ageDaysLabel(metrics.portfolioAgeDays)}</p>
    </div>
    <div class="logo-text">CLARITY</div>
  </div>

  <div class="metrics-grid">
    <div class="metric-box">
      <div class="metric-label">Total Invertido</div>
      <div class="metric-val">${fmtCurrency(metrics.totalInvested)}</div>
    </div>
    ${metrics.hasMixedCurrencies && metrics.dolarObservado ? `<div class="metric-box">
      <div class="metric-label">Total en CLP</div>
      <div class="metric-val">${fmtCurrency(metrics.totalInvestedCLP)}</div>
    </div>` : ""}
    <div class="metric-box">
      <div class="metric-label">Rent. Desde Inicio</div>
      <div class="metric-val" style="color:${pctColor(metrics.sinceInceptionReturn)}">${fmtPct(metrics.sinceInceptionReturn)}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Fondos</div>
      <div class="metric-val">${metrics.holdingsCount}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">TAC Ponderado</div>
      <div class="metric-val" style="color:#F59E0B;">${metrics.weightedTac != null ? metrics.weightedTac.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Volatilidad Pond.</div>
      <div class="metric-val">${metrics.consolidatedVol != null ? metrics.consolidatedVol.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">RAR Ponderado</div>
      <div class="metric-val">${metrics.consolidatedRar != null ? metrics.consolidatedRar.toFixed(2) : "—"}</div>
    </div>
  </div>

  <h2>Rentabilidad Consolidada</h2>
  <table>
    <thead><tr><th>Fondo</th><th>Serie</th><th>Moneda</th>${returnsHeaderCells}</tr></thead>
    <tbody>
      ${holdingsReturnRows}
      <tr style="background:#F0FDF4;border-top:2px solid #10B981;">
        <td style="padding:5px 6px;font-size:10px;font-weight:700;color:#10B981;" colspan="2">Consolidado (ponderado)</td>
        <td style="padding:5px 6px;font-size:10px;color:#64748B;">—</td>
        ${consolidatedReturnCells}
      </tr>
      ${clpReturnsSection}
    </tbody>
  </table>

  <h2>Indicadores de Riesgo</h2>
  <div class="metrics-grid">
    <div class="metric-box">
      <div class="metric-label">TAC Ponderado</div>
      <div class="metric-val" style="font-size:14px;color:#F59E0B;">${metrics.weightedTac != null ? metrics.weightedTac.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">TAC Rango</div>
      <div class="metric-val" style="font-size:14px;">${metrics.tacRange ? metrics.tacRange.min.toFixed(2) + "% – " + metrics.tacRange.max.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">SRRI</div>
      <div class="metric-val" style="font-size:14px;">${metrics.srriRange ? metrics.srriRange.min + "/7 – " + metrics.srriRange.max + "/7" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Volatilidad Pond.</div>
      <div class="metric-val" style="font-size:14px;">${metrics.consolidatedVol != null ? metrics.consolidatedVol.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">RAR Ponderado</div>
      <div class="metric-val" style="font-size:14px;">${metrics.consolidatedRar != null ? metrics.consolidatedRar.toFixed(2) : "—"}</div>
    </div>
    ${metrics.dolarObservado ? `<div class="metric-box">
      <div class="metric-label">Dólar Observado</div>
      <div class="metric-val" style="font-size:14px;">$${metrics.dolarObservado.toFixed(2)}</div>
    </div>` : ""}
  </div>

  <div class="page-break"></div>

  <div class="two-col">
    <div>
      <h2>Distribución por Tipo de Activo</h2>
      ${barHTML("Renta Variable", metrics.allocation.rentaVariable * 100, "#3B82F6")}
      ${barHTML("Renta Fija", metrics.allocation.rentaFija * 100, "#10B981")}
      ${barHTML("Otros", metrics.allocation.otros * 100, "#F59E0B")}
    </div>
    <div>
      <h2>Distribución por Moneda</h2>
      ${currencyBars || '<p style="font-size:10px;color:#94A3B8;">Sin datos</p>'}
    </div>
  </div>

  ${metrics.categoryDistribution.length > 1 ? `
  <h2>Distribución por Categoría</h2>
  ${categoryBars}
  ` : ""}

  ${metrics.agfDistribution.length > 1 ? `
  <h2>Distribución por Administradora (AGF)</h2>
  ${agfBars}
  ` : ""}

  ${metrics.instrumentDistribution.length > 0 ? `
  <h2>Tipo de Instrumento</h2>
  ${instrumentBars}
  ` : ""}

  ${metrics.riskDistribution.length > 0 ? `
  <h2>Clasificación de Riesgo</h2>
  ${riskBars}
  ` : ""}

  ${metrics.consolidatedTopHoldings.length > 0 ? `
  <h2>Principales Instrumentos del Portafolio</h2>
  <table>
    <thead><tr><th style="width:30px;">#</th><th>Instrumento</th><th style="text-align:right;">% Pond.</th></tr></thead>
    <tbody>${topHoldingsRows}</tbody>
  </table>
  ` : ""}

  <div class="page-break"></div>

  <h2>Detalle de Fondos</h2>
  <table>
    <thead>
      <tr>
        <th>Fondo</th><th>Serie</th><th>AGF</th><th>Moneda</th><th>Compra</th><th style="text-align:right;">Monto</th><th style="text-align:right;">Rent. Aprox.</th><th style="text-align:right;">TAC</th><th style="text-align:center;">SRRI</th><th style="text-align:right;">Vol</th>
      </tr>
    </thead>
    <tbody>${holdingsDetailRows}</tbody>
  </table>

  <div class="disclaimer">
    <strong>Aviso Legal:</strong> Este informe es generado con fines informativos y no constituye una recomendación de inversión.
    Los datos de rentabilidad son nominales y corresponden a información histórica, la cual no garantiza rendimientos futuros.
    Las rentabilidades mostradas no consideran comisiones de entrada/salida que pudieren aplicar.
    La rentabilidad "Desde Inicio" corresponde al período aplicable más cercano a la fecha de compra más antigua del portafolio, y no a un cálculo exacto día a día.
    ${metrics.hasMixedCurrencies ? 'Para fondos en USD, la conversión a CLP utiliza el tipo de cambio observado del día de generación del informe y no refleja variaciones históricas del tipo de cambio.' : ''}
    Fuentes: AAFM (Asociación de Administradoras de Fondos Mutuos de Chile), CMF (Comisión para el Mercado Financiero), Mindicador.cl (BCCh).
  </div>

  <div class="footer">
    Clarity Fondos Chile &mdash; ${now}
  </div>
</body>
</html>`;
}
