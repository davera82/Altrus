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
    srriDistribution: { label: string; value: number; pct: number }[];
    instrumentDistribution: { label: string; value: number; pct: number }[];
    riskDistribution: { label: string; value: number; pct: number }[];
    consolidatedTopHoldings: { nombre: string; pct: number }[];
    weightedReturns: Record<string, number | null>;
    weightedReturnsCLP: Record<string, number | null> | null;
    applicableReturnPeriods: { key: string; label: string }[];
    dolarObservado: number | null;
    hasMixedCurrencies: boolean;
    fxEffectYtd: number | null;
    twr?: {
      available: boolean;
      currentCuota: number | null;
      returns: Record<string, number | null>;
      portfolioVolatility: number | null;
      dataPoints: number;
    };
  };
}

function fP(val: number | null): string {
  if (val == null) return "—";
  return val.toFixed(2).replace(".", ",") + "%";
}

function fPSigned(val: number | null): string {
  if (val == null) return "—";
  const sign = val > 0 ? "+" : "";
  return sign + val.toFixed(2).replace(".", ",") + "%";
}

function fC(val: number): string {
  return "$ " + Math.round(val).toLocaleString("es-CL");
}

function pColor(val: number | null): string {
  if (val == null) return "#94A3B8";
  return val >= 0 ? "#10B981" : "#EF4444";
}

function ageLabel(days: number): string {
  if (days < 30) return `${days} días`;
  if (days < 365) return `${Math.floor(days / 30)} meses`;
  const y = Math.floor(days / 365);
  const m = Math.floor((days % 365) / 30);
  return m > 0 ? `${y} año${y > 1 ? "s" : ""} ${m} mes${m > 1 ? "es" : ""}` : `${y} año${y > 1 ? "s" : ""}`;
}

function donutCSS(slices: { label: string; pct: number; color: string }[], size: number): string {
  if (slices.length === 0) return "";
  let gradientParts: string[] = [];
  let cumPct = 0;
  for (const s of slices) {
    const start = cumPct;
    cumPct += s.pct;
    gradientParts.push(`${s.color} ${start}% ${cumPct}%`);
  }
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:conic-gradient(${gradientParts.join(", ")});display:flex;align-items:center;justify-content:center;">
    <div style="width:${size * 0.55}px;height:${size * 0.55}px;border-radius:50%;background:#FFFFFF;"></div>
  </div>`;
}

const COLORS = ["#0D47A1", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#84CC16", "#FF7043", "#78909C"];

export function generatePortfolioReportHTML(data: ReportData): string {
  const { portfolio, holdings, metrics } = data;
  const now = new Date();
  const dateStr = now.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });
  const longDate = now.toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });

  const rvPct = Math.round(metrics.allocation.rentaVariable * 1000) / 10;
  const rfPct = Math.round(metrics.allocation.rentaFija * 1000) / 10;
  const otrosPct = Math.round(metrics.allocation.otros * 1000) / 10;

  const allocSlices = [
    { label: "Renta Fija", pct: rfPct, color: "#0D47A1" },
    { label: "Renta Variable", pct: rvPct, color: "#10B981" },
    { label: "Otros / Caja", pct: otrosPct, color: "#F59E0B" },
  ].filter(s => s.pct > 0);

  const currSlices = metrics.currencyDistribution.map((c, i) => ({
    label: c.currency, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const catSlices = metrics.categoryDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const instSlices = metrics.instrumentDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const srriColors = ["#10B981", "#34D399", "#3B82F6", "#60A5FA", "#F59E0B", "#EF4444", "#94A3B8"];
  const srriSlices = metrics.srriDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: srriColors[i % 7],
  }));

  const riskSlices = metrics.riskDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: srriColors[i % 7],
  }));

  const allocLegend = allocSlices.map(s =>
    `<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
      <div style="width:10px;height:10px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
      <span style="font-size:9px;color:#475569;">${s.label}: ${s.pct.toFixed(1)} %</span>
    </div>`
  ).join("");

  const currLegend = currSlices.map(s =>
    `<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
      <div style="width:10px;height:10px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
      <span style="font-size:9px;color:#475569;">${s.label}: ${s.pct.toFixed(1)}%</span>
    </div>`
  ).join("");

  const returnsHeaderCells = metrics.applicableReturnPeriods.map(p =>
    `<th>${p.label}</th>`
  ).join("");

  const holdingRows = holdings.map((h: any) => {
    const cells = metrics.applicableReturnPeriods.map(p => {
      const v = h[p.key];
      return `<td style="color:${pColor(v)};font-weight:600;">${fPSigned(v)}</td>`;
    }).join("");
    return `<tr>
      <td class="fund-name">${h.nombre}</td>
      <td>${h.serie}</td>
      <td>${h.moneda}</td>
      ${cells}
    </tr>`;
  }).join("");

  const consolidatedCells = metrics.applicableReturnPeriods.map(p => {
    const v = metrics.weightedReturns[p.key];
    return `<td style="color:${pColor(v)};font-weight:700;">${fPSigned(v)}</td>`;
  }).join("");

  let clpRow = "";
  if (metrics.weightedReturnsCLP && metrics.hasMixedCurrencies) {
    const clpCells = metrics.applicableReturnPeriods.map(p => {
      const v = metrics.weightedReturnsCLP![p.key];
      return `<td style="color:${pColor(v)};font-weight:700;">${fPSigned(v)}</td>`;
    }).join("");
    clpRow = `<tr class="consolidated-row" style="background:#EFF6FF;">
      <td class="fund-name" style="color:#0D47A1;">Consolidado (CLP)</td>
      <td>—</td><td>CLP</td>${clpCells}
    </tr>`;
  }

  const holdingsDetailRows = holdings.map((h: any) => `
    <tr>
      <td class="fund-name">${h.nombre}</td>
      <td>${h.serie}</td>
      <td>${h.agf}</td>
      <td>${h.moneda}</td>
      <td>${new Date(h.purchaseDate).toLocaleDateString("es-CL")}</td>
      <td style="text-align:right;">${fC(parseFloat(h.amountInvested))}</td>
      <td style="text-align:right;color:${pColor(h.applicableReturn?.value)};font-weight:600;">${h.applicableReturn ? fPSigned(h.applicableReturn.value) : "—"}</td>
      <td style="text-align:right;color:#F59E0B;">${h.tac != null ? fP(h.tac) : "—"}</td>
      <td style="text-align:center;">${h.srri != null ? h.srri + "/7" : "—"}</td>
    </tr>
  `).join("");

  const topHoldingsRows = metrics.consolidatedTopHoldings.map((th, i) => `
    <tr>
      <td style="text-align:center;font-weight:600;color:${i < 3 ? "#10B981" : "#64748B"};">${i + 1}</td>
      <td>${th.nombre}</td>
      <td style="text-align:right;font-weight:600;">${th.pct.toFixed(1)}%</td>
    </tr>
  `).join("");

  const catDistRows = metrics.categoryDistribution.map((c, i) =>
    `<tr><td><span class="dot" style="background:${COLORS[i % COLORS.length]};"></span>${c.label}</td><td style="text-align:right;font-weight:600;">${c.pct.toFixed(1)}</td></tr>`
  ).join("");

  const agfDistRows = metrics.agfDistribution.map((a, i) =>
    `<tr><td><span class="dot" style="background:${COLORS[i % COLORS.length]};"></span>${a.label}</td><td style="text-align:right;font-weight:600;">${a.pct.toFixed(1)}</td></tr>`
  ).join("");

  const instDistRows = metrics.instrumentDistribution.map((inst, i) =>
    `<tr><td><span class="dot" style="background:${COLORS[i % COLORS.length]};"></span>${inst.label}</td><td style="text-align:right;font-weight:600;">${inst.pct.toFixed(1)}</td></tr>`
  ).join("");

  const riskDistRows = metrics.riskDistribution.map((r, i) =>
    `<tr><td><span class="dot" style="background:${["#10B981","#34D399","#3B82F6","#60A5FA","#F59E0B","#EF4444","#94A3B8"][i % 7]};"></span>${r.label}</td><td style="text-align:right;font-weight:600;">${r.pct.toFixed(1)}</td></tr>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<style>
@page { margin: 18mm 14mm; size: A4; }
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color:#1E293B; font-size:10px; line-height:1.45; }

.page { page-break-after: always; }
.page:last-child { page-break-after: auto; }

.header { display:flex; justify-content:space-between; align-items:flex-start; padding-bottom:10px; border-bottom:3px solid #10B981; margin-bottom:18px; }
.logo { font-size:28px; font-weight:800; color:#10B981; letter-spacing:3px; }
.logo-sub { font-size:9px; color:#64748B; letter-spacing:1px; font-weight:400; margin-top:2px; }
.header-right { text-align:right; }
.header-name { font-size:18px; font-weight:700; color:#0A1628; }
.header-date { font-size:10px; color:#64748B; margin-top:2px; }

.section-title { font-size:11px; font-weight:700; color:#FFFFFF; background:#0A1628; padding:6px 12px; margin:16px 0 10px 0; letter-spacing:0.5px; text-transform:uppercase; }

.balance-row { display:flex; gap:10px; margin-bottom:16px; }
.balance-box { flex:1; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:4px; padding:12px 10px; text-align:center; }
.balance-val { font-size:16px; font-weight:700; color:#0A1628; }
.balance-label { font-size:8px; color:#64748B; margin-top:4px; text-transform:uppercase; letter-spacing:0.3px; }

.returns-row { display:flex; gap:8px; margin-bottom:10px; }
.return-box { flex:1; border:2px solid #10B981; border-radius:6px; padding:14px 8px; text-align:center; }
.return-val { font-size:20px; font-weight:800; }
.return-label { font-size:8px; color:#64748B; margin-top:4px; text-transform:uppercase; letter-spacing:0.3px; }
.return-note { font-size:7px; color:#94A3B8; margin-top:4px; font-style:italic; }

.risk-grid { display:flex; gap:8px; margin-bottom:14px; }
.risk-box { flex:1; background:#F1F5F9; border-radius:4px; padding:10px 8px; text-align:center; }
.risk-val { font-size:14px; font-weight:700; }
.risk-label { font-size:8px; color:#64748B; margin-top:3px; text-transform:uppercase; }

.two-col { display:flex; gap:24px; margin-bottom:14px; }
.two-col > div { flex:1; }
.three-col { display:flex; gap:16px; margin-bottom:14px; }
.three-col > div { flex:1; }

.chart-block { display:flex; align-items:center; gap:14px; }
.chart-legend { flex:1; }

.dist-table { width:100%; border-collapse:collapse; font-size:9px; }
.dist-table td { padding:3px 6px; border-bottom:1px solid #F1F5F9; }
.dist-table .dot { display:inline-block; width:8px; height:8px; border-radius:2px; margin-right:5px; vertical-align:middle; }
.dist-table tr:last-child td { border-bottom:none; font-weight:700; }

.data-table { width:100%; border-collapse:collapse; font-size:9px; }
.data-table th { padding:5px 6px; text-align:left; font-size:8px; color:#64748B; text-transform:uppercase; letter-spacing:0.3px; border-bottom:2px solid #CBD5E1; font-weight:600; background:#F8FAFC; }
.data-table td { padding:5px 6px; border-bottom:1px solid #E2E8F0; font-size:9px; }
.data-table .fund-name { font-weight:600; max-width:130px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.consolidated-row { background:#F0FDF4; }
.consolidated-row td { border-top:2px solid #10B981; font-weight:700; }
.consolidated-row .fund-name { color:#10B981; }

.bar-row { display:flex; align-items:center; margin-bottom:4px; gap:4px; }
.bar-label { width:110px; font-size:8px; color:#475569; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.bar-track { flex:1; background:#E2E8F0; border-radius:3px; height:12px; overflow:hidden; }
.bar-fill { height:100%; border-radius:3px; }
.bar-pct { width:36px; text-align:right; font-size:8px; font-weight:600; color:#1E293B; }

.disclaimer { margin-top:18px; padding:10px 12px; background:#FFFBEB; border:1px solid #FDE68A; border-radius:4px; font-size:7px; color:#92400E; line-height:1.5; }
.footer { margin-top:14px; text-align:center; font-size:7px; color:#94A3B8; padding-top:8px; border-top:1px solid #E2E8F0; }
</style>
</head>
<body>

<!-- PAGE 1 -->
<div class="page">
  <div class="header">
    <div>
      <div class="logo">CLARITY</div>
      <div class="logo-sub">FONDOS CHILE</div>
    </div>
    <div class="header-right">
      <div class="header-name">${portfolio.name}</div>
      <div class="header-date">Fecha: ${dateStr}</div>
    </div>
  </div>

  <div class="section-title">Balance Patrimonial</div>
  <div class="balance-row">
    <div class="balance-box">
      <div class="balance-val">${fC(metrics.totalInvested)}</div>
      <div class="balance-label">Total Invertido</div>
    </div>
    <div class="balance-box">
      <div class="balance-val">${metrics.holdingsCount}</div>
      <div class="balance-label">Fondos en Cartera</div>
    </div>
    <div class="balance-box">
      <div class="balance-val">${ageLabel(metrics.portfolioAgeDays)}</div>
      <div class="balance-label">Antigüedad</div>
    </div>
    ${metrics.hasMixedCurrencies && metrics.dolarObservado ? `<div class="balance-box">
      <div class="balance-val">${fC(metrics.totalInvestedCLP)}</div>
      <div class="balance-label">Total en CLP</div>
    </div>` : ""}
  </div>

  <div class="section-title">Rentabilidades Nominales Acumuladas</div>
  <div class="returns-row">
    ${metrics.applicableReturnPeriods.map(p => {
      const v = metrics.weightedReturns[p.key];
      return `<div class="return-box">
        <div class="return-val" style="color:${pColor(v)}">${fPSigned(v)}</div>
        <div class="return-label">${p.label}</div>
      </div>`;
    }).join("")}
  </div>
  <div class="return-note">Las rentabilidades señaladas corresponden al retorno ponderado consolidado de la cartera al ${longDate}.</div>

  ${metrics.hasMixedCurrencies && metrics.weightedReturnsCLP ? `
  <div style="margin-top:8px;font-size:8px;color:#0D47A1;font-weight:600;">Rentabilidades en CLP (conversión al dólar observado del día):</div>
  <div class="returns-row" style="margin-top:4px;">
    ${metrics.applicableReturnPeriods.map(p => {
      const v = metrics.weightedReturnsCLP![p.key];
      return `<div class="return-box" style="border-color:#0D47A1;">
        <div class="return-val" style="color:${pColor(v)};font-size:16px;">${fPSigned(v)}</div>
        <div class="return-label">${p.label} (CLP)</div>
      </div>`;
    }).join("")}
  </div>
  ` : ""}

  <div class="section-title">Indicadores de Riesgo</div>
  <div class="risk-grid">
    <div class="risk-box">
      <div class="risk-val" style="color:#F59E0B;">${metrics.weightedTac != null ? fP(metrics.weightedTac) : "—"}</div>
      <div class="risk-label">TAC Ponderado</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.consolidatedVol != null ? fP(metrics.consolidatedVol) : "—"}</div>
      <div class="risk-label">Volatilidad Pond.</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.consolidatedRar != null ? metrics.consolidatedRar.toFixed(2) : "—"}</div>
      <div class="risk-label">RAR Ponderado</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.srriRange ? (metrics.srriRange.min === metrics.srriRange.max ? metrics.srriRange.min + "/7" : metrics.srriRange.min + " – " + metrics.srriRange.max + "/7") : "—"}</div>
      <div class="risk-label">SRRI</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.tacRange ? fP(metrics.tacRange.min) + " – " + fP(metrics.tacRange.max) : "—"}</div>
      <div class="risk-label">Rango TAC</div>
    </div>
    ${metrics.dolarObservado ? `<div class="risk-box">
      <div class="risk-val">$ ${metrics.dolarObservado.toFixed(2).replace(".", ",")}</div>
      <div class="risk-label">Dólar Observado</div>
    </div>` : ""}
  </div>

  ${metrics.fxEffectYtd != null ? `
  <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:4px;margin-bottom:14px;">
    <span style="font-size:9px;color:#1E40AF;font-weight:600;">⇄ Efecto FX YTD (Dólar Obs.):</span>
    <span style="font-size:11px;font-weight:700;color:${metrics.fxEffectYtd >= 0 ? "#10B981" : "#EF4444"};">${fPSigned(metrics.fxEffectYtd)}</span>
  </div>
  ` : ""}

  ${metrics.twr?.available ? `
  <div class="section-title">Rentabilidad TWR (Time-Weighted Return)</div>
  <div class="returns-row">
    ${[
      { key: "mtd", label: "MTD" },
      { key: "m3", label: "3M" },
      { key: "m6", label: "6M" },
      { key: "ytd", label: "YTD" },
      { key: "y1", label: "1A" },
      { key: "sinceInception", label: "Inicio" },
    ].filter(p => metrics.twr!.returns[p.key] != null).map(p => {
      const v = metrics.twr!.returns[p.key];
      return `<div class="return-box" style="border-color:#0D9488;">
        <div class="return-val" style="color:${pColor(v)};font-size:16px;">${fPSigned(v)}</div>
        <div class="return-label">${p.label}</div>
      </div>`;
    }).join("")}
  </div>
  <div class="risk-grid" style="margin-top:6px;">
    ${metrics.twr.currentCuota != null ? `<div class="risk-box" style="border:1px solid #D1FAE5;">
      <div class="risk-val" style="color:#10B981;">${metrics.twr.currentCuota.toFixed(2)}</div>
      <div class="risk-label">Valor Cuota TWR</div>
    </div>` : ""}
    ${metrics.twr.portfolioVolatility != null ? `<div class="risk-box" style="border:1px solid #FDE68A;">
      <div class="risk-val" style="color:#F59E0B;">${fP(metrics.twr.portfolioVolatility)}</div>
      <div class="risk-label">Vol. Real (anualizada)</div>
    </div>` : ""}
    <div class="risk-box">
      <div class="risk-val" style="color:#64748B;">${metrics.twr.dataPoints}</div>
      <div class="risk-label">Observaciones</div>
    </div>
  </div>
  <div class="return-note">Retornos calculados mediante metodología TWR (Time-Weighted Return), ajustados por flujos de caja (aportes y rescates).</div>
  ` : ""}
</div>

<!-- PAGE 2 -->
<div class="page">
  <div class="header">
    <div>
      <div class="logo">CLARITY</div>
      <div class="logo-sub">FONDOS CHILE</div>
    </div>
    <div class="header-right">
      <div class="header-name">${portfolio.name}</div>
      <div class="header-date">Fecha: ${dateStr}</div>
    </div>
  </div>

  <div class="section-title">¿Cuál es la Composición de la Cartera?</div>
  <div style="font-size:8px;color:#64748B;margin-bottom:10px;">Al ${longDate}</div>

  <div class="two-col">
    <div>
      <div style="font-size:9px;font-weight:700;color:#0A1628;margin-bottom:8px;">% RENTA VARIABLE Y % DEUDA</div>
      <div class="chart-block">
        ${donutCSS(allocSlices, 120)}
        <div class="chart-legend">${allocLegend}</div>
      </div>
    </div>
    <div>
      <div style="font-size:9px;font-weight:700;color:#0A1628;margin-bottom:8px;">% POR MONEDA</div>
      <div class="chart-block">
        ${donutCSS(currSlices, 120)}
        <div class="chart-legend">${currLegend}</div>
      </div>
    </div>
  </div>

  ${metrics.categoryDistribution.length > 0 ? `
  <div class="two-col">
    <div>
      <div class="section-title" style="margin-top:8px;">Asignación por Categoría</div>
      <table class="dist-table">
        <tbody>
          ${catDistRows}
          <tr><td style="font-weight:700;">TOTAL</td><td style="text-align:right;font-weight:700;">100,0</td></tr>
        </tbody>
      </table>
    </div>
    ${metrics.agfDistribution.length > 0 ? `<div>
      <div class="section-title" style="margin-top:8px;">Asignación por Administradora</div>
      <table class="dist-table">
        <tbody>
          ${agfDistRows}
          <tr><td style="font-weight:700;">TOTAL</td><td style="text-align:right;font-weight:700;">100,0</td></tr>
        </tbody>
      </table>
    </div>` : "<div></div>"}
  </div>
  ` : ""}

  ${metrics.instrumentDistribution.length > 0 || metrics.riskDistribution.length > 0 ? `
  <div class="two-col">
    ${metrics.instrumentDistribution.length > 0 ? `<div>
      <div style="font-size:9px;font-weight:700;color:#0A1628;margin-bottom:8px;">% CLASE DE ACTIVO</div>
      <div class="chart-block">
        ${donutCSS(instSlices.slice(0, 8), 100)}
        <div class="chart-legend">
          ${instSlices.slice(0, 8).map(s => `<div style="display:flex;align-items:center;gap:4px;margin-bottom:2px;">
            <div style="width:8px;height:8px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
            <span style="font-size:8px;color:#475569;">${s.label}: ${s.pct.toFixed(1)}%</span>
          </div>`).join("")}
        </div>
      </div>
    </div>` : "<div></div>"}
    ${metrics.riskDistribution.length > 0 ? `<div>
      <div style="font-size:9px;font-weight:700;color:#0A1628;margin-bottom:8px;">% CLASIFICACIÓN DE RIESGO</div>
      <div class="chart-block">
        ${donutCSS(riskSlices.slice(0, 7), 100)}
        <div class="chart-legend">
          ${riskSlices.slice(0, 7).map(s => `<div style="display:flex;align-items:center;gap:4px;margin-bottom:2px;">
            <div style="width:8px;height:8px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
            <span style="font-size:8px;color:#475569;">${s.label}: ${s.pct.toFixed(1)}%</span>
          </div>`).join("")}
        </div>
      </div>
    </div>` : "<div></div>"}
  </div>
  ` : ""}

  ${srriSlices.length > 0 ? `
  <div class="two-col">
    <div>
      <div style="font-size:9px;font-weight:700;color:#0A1628;margin-bottom:8px;">% DISTRIBUCIÓN SRRI</div>
      <div class="chart-block">
        ${donutCSS(srriSlices, 100)}
        <div class="chart-legend">
          ${srriSlices.map(s => `<div style="display:flex;align-items:center;gap:4px;margin-bottom:2px;">
            <div style="width:8px;height:8px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
            <span style="font-size:8px;color:#475569;">${s.label}: ${s.pct.toFixed(1)}%</span>
          </div>`).join("")}
        </div>
      </div>
    </div>
    <div></div>
  </div>
  ` : ""}
</div>

<!-- PAGE 3 -->
<div class="page">
  <div class="header">
    <div>
      <div class="logo">CLARITY</div>
      <div class="logo-sub">FONDOS CHILE</div>
    </div>
    <div class="header-right">
      <div class="header-name">${portfolio.name}</div>
      <div class="header-date">Fecha: ${dateStr}</div>
    </div>
  </div>

  <div class="section-title">Rentabilidades</div>
  <table class="data-table">
    <thead><tr><th>Fondo</th><th>Serie</th><th>Moneda</th>${returnsHeaderCells}</tr></thead>
    <tbody>
      ${holdingRows}
      <tr class="consolidated-row">
        <td class="fund-name">Consolidado (ponderado)</td>
        <td>—</td><td>—</td>${consolidatedCells}
      </tr>
      ${clpRow}
    </tbody>
  </table>

  ${metrics.consolidatedTopHoldings.length > 0 ? `
  <div class="section-title">Principales Instrumentos del Portafolio</div>
  <table class="data-table">
    <thead><tr><th style="width:30px;text-align:center;">#</th><th>Instrumento</th><th style="text-align:right;">% Pond.</th></tr></thead>
    <tbody>${topHoldingsRows}</tbody>
  </table>
  ` : ""}

  <div class="section-title">Detalle de Fondos en Cartera</div>
  <table class="data-table">
    <thead>
      <tr><th>Fondo</th><th>Serie</th><th>AGF</th><th>Moneda</th><th>Compra</th><th style="text-align:right;">Monto</th><th style="text-align:right;">Rent.</th><th style="text-align:right;">TAC</th><th style="text-align:center;">SRRI</th></tr>
    </thead>
    <tbody>${holdingsDetailRows}</tbody>
  </table>

  <div class="disclaimer">
    <strong>Aviso Legal:</strong><br>
    Datos al ${longDate}.<br>
    UF: Unidad de Fomento. CLP: Peso Chileno.${metrics.dolarObservado ? ` Dólar Observado: $${metrics.dolarObservado.toFixed(2).replace(".", ",")}.` : ""}<br><br>
    Este informe ha sido preparado por Clarity Fondos Chile con el objeto de brindar información al inversionista. No es una solicitud ni una oferta para comprar y vender ninguno de los instrumentos financieros que en él se mencionan. Esta información y aquélla en la que está basado, ha sido obtenida en base a información pública de fuentes que estimamos confiables (AAFM, CMF, BCCh). Sin embargo, esto no garantiza que ella sea exacta ni completa.<br><br>
    Infórmese de las características esenciales de la inversión en cuotas de fondos mutuos, las que se encuentran contenidas en su reglamento interno. La rentabilidad o ganancia obtenida en el pasado por los fondos mutuos no garantiza que ella se repita en el futuro. Los valores de las cuotas de los fondos mutuos son variables.<br><br>
    Las rentabilidades señaladas son nominales y corresponden a retornos ponderados por monto invertido. La rentabilidad "Desde Inicio" corresponde al período aplicable más cercano a la fecha de compra más antigua del portafolio, y no a un cálculo exacto día a día. Las rentabilidades no consideran comisiones de entrada/salida que pudieren aplicar.
    ${metrics.hasMixedCurrencies ? '<br><br>Para fondos en USD, la conversión a CLP utiliza el tipo de cambio dólar observado del día de generación del informe y no refleja variaciones históricas del tipo de cambio.' : ''}
    <br><br>La suma de los cuadros que clasifican los activos del fondo no necesariamente suman 100% debido a que los instrumentos que componen la cartera del fondo pueden incluir o excluir cierto tipo de instrumentos, afectando el cálculo señalado.
  </div>

  <div class="footer">
    Clarity Fondos Chile &mdash; ${longDate} &mdash; Fuentes: AAFM · CMF · Mindicador.cl (BCCh)
  </div>
</div>

</body>
</html>`;
}
