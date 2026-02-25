interface ReportData {
  portfolio: { id: string; name: string; description: string | null; createdAt: string; currency?: string; inceptionDate?: string };
  holdings: any[];
  transactions?: any[];
  customReturns?: any;
  metrics: {
    totalInvested: number;
    totalInvestedCLP: number;
    patrimonioActualizado: number | null;
    holdingsCount: number;
    sinceInceptionReturn: number | null;
    portfolioAgeDays: number;
    oldestPurchaseDate: string | null;
    consolidatedVol: number | null;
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
  if (val == null) return "\u2014";
  return val.toFixed(2).replace(".", ",") + "%";
}

function fPSigned(val: number | null): string {
  if (val == null) return "\u2014";
  const sign = val > 0 ? "+" : "";
  return sign + val.toFixed(2).replace(".", ",") + "%";
}

function fC(val: number, currency: string = "CLP"): string {
  if (currency === "USD") {
    return "US$ " + val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return "$ " + Math.round(val).toLocaleString("es-CL");
}

function pColor(val: number | null): string {
  if (val == null) return "#94A3B8";
  return val >= 0 ? "#16A34A" : "#DC2626";
}

function ageLabel(days: number): string {
  if (days < 30) return `${days} d\u00edas`;
  if (days < 365) return `${Math.floor(days / 30)} meses`;
  const y = Math.floor(days / 365);
  const m = Math.floor((days % 365) / 30);
  return m > 0 ? `${y} a\u00f1o${y > 1 ? "s" : ""} ${m} mes${m > 1 ? "es" : ""}` : `${y} a\u00f1o${y > 1 ? "s" : ""}`;
}

function donutSVG(slices: { label: string; pct: number; color: string }[], size: number): string {
  if (slices.length === 0) return "";
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 1;
  const innerR = outerR * 0.52;
  const labelR = (outerR + innerR) / 2;
  let cumAngle = -90;
  const paths: string[] = [];
  const labels: string[] = [];

  for (const s of slices) {
    if (s.pct <= 0) continue;
    const sweepAngle = (s.pct / 100) * 360;
    const startRad = (cumAngle * Math.PI) / 180;
    const endRad = ((cumAngle + sweepAngle) * Math.PI) / 180;

    const x1o = cx + outerR * Math.cos(startRad);
    const y1o = cy + outerR * Math.sin(startRad);
    const x2o = cx + outerR * Math.cos(endRad);
    const y2o = cy + outerR * Math.sin(endRad);
    const x1i = cx + innerR * Math.cos(endRad);
    const y1i = cy + innerR * Math.sin(endRad);
    const x2i = cx + innerR * Math.cos(startRad);
    const y2i = cy + innerR * Math.sin(startRad);

    const largeArc = sweepAngle > 180 ? 1 : 0;

    if (s.pct >= 99.9) {
      paths.push(
        `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${s.color}" />` +
        `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="#FFFFFF" />`
      );
    } else {
      paths.push(
        `<path d="M ${x1o} ${y1o} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2o} ${y2o} L ${x1i} ${y1i} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x2i} ${y2i} Z" fill="${s.color}" />`
      );
    }

    if (s.pct >= 5) {
      const midRad = ((cumAngle + sweepAngle / 2) * Math.PI) / 180;
      const lx = cx + labelR * Math.cos(midRad);
      const ly = cy + labelR * Math.sin(midRad);
      const fontSize = size <= 100 ? 7 : 8;
      labels.push(
        `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="#FFFFFF" font-size="${fontSize}px" font-weight="600" font-family="Inter, sans-serif">${s.pct.toFixed(0)}%</text>`
      );
    }

    cumAngle += sweepAngle;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="flex-shrink:0;">${paths.join("")}${labels.join("")}</svg>`;
}

function legendHTML(slices: { label: string; pct: number; color: string }[]): string {
  return slices.map(s =>
    `<div style="display:flex;align-items:center;gap:5px;margin-bottom:3px;">
      <div style="width:9px;height:9px;border-radius:2px;background:${s.color};flex-shrink:0;"></div>
      <span style="font-size:8px;color:#475569;line-height:1.2;">${s.label}: ${s.pct.toFixed(1)}%</span>
    </div>`
  ).join("");
}

const COLORS = ["#1E40AF", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#0891B2", "#65A30D", "#EA580C", "#64748B"];
const SRRI_COLORS = ["#16A34A", "#22C55E", "#3B82F6", "#60A5FA", "#EAB308", "#F97316", "#DC2626"];

export function generatePortfolioReportHTML(data: ReportData): string {
  const { portfolio, holdings, metrics } = data;
  const pCurr = portfolio.currency || "CLP";
  const fc = (val: number) => fC(val, pCurr);
  const now = new Date();
  const dateStr = now.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });
  const longDate = now.toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });

  const rvPct = Math.round(metrics.allocation.rentaVariable * 1000) / 10;
  const rfPct = Math.round(metrics.allocation.rentaFija * 1000) / 10;
  const otrosPct = Math.round(metrics.allocation.otros * 1000) / 10;

  const allocSlices = [
    { label: "Renta Fija", pct: rfPct, color: "#1E40AF" },
    { label: "Renta Variable", pct: rvPct, color: "#10B981" },
    { label: "Otros / Caja", pct: otrosPct, color: "#F59E0B" },
  ].filter(s => s.pct > 0);

  const currSlices = metrics.currencyDistribution.map((c, i) => ({
    label: c.currency, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const catSlices = metrics.categoryDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const agfSlices = metrics.agfDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const instSlices = metrics.instrumentDistribution.map((c, i) => ({
    label: c.label, pct: c.pct, color: COLORS[i % COLORS.length],
  }));

  const riskSlices = metrics.riskDistribution.map((r, i) => ({
    label: r.label, pct: r.pct, color: SRRI_COLORS[i % 7],
  }));

  const returnsHeaderCells = metrics.applicableReturnPeriods.map(p =>
    `<th style="text-align:right;">${p.label}</th>`
  ).join("");

  const holdingRows = holdings.map((h: any, idx: number) => {
    const cells = metrics.applicableReturnPeriods.map(p => {
      const v = h[p.key];
      return `<td style="text-align:right;color:${pColor(v)};font-weight:600;">${fPSigned(v)}</td>`;
    }).join("");
    const bg = idx % 2 === 1 ? ' style="background:#F8FAFC;"' : '';
    return `<tr${bg}>
      <td class="fund-name">${h.nombre}</td>
      <td style="text-align:center;">${h.serie}</td>
      <td style="text-align:center;">${h.moneda}</td>
      ${cells}
    </tr>`;
  }).join("");

  const consolidatedCells = metrics.applicableReturnPeriods.map(p => {
    const v = metrics.weightedReturns[p.key];
    return `<td style="text-align:right;color:${pColor(v)};font-weight:700;">${fPSigned(v)}</td>`;
  }).join("");

  let clpRow = "";
  if (metrics.weightedReturnsCLP && metrics.hasMixedCurrencies) {
    const clpCells = metrics.applicableReturnPeriods.map(p => {
      const v = metrics.weightedReturnsCLP![p.key];
      return `<td style="text-align:right;color:${pColor(v)};font-weight:700;">${fPSigned(v)}</td>`;
    }).join("");
    clpRow = `<tr class="consolidated-row" style="background:#EFF6FF;">
      <td class="fund-name" style="color:#1E40AF;">Consolidado (CLP)</td>
      <td style="text-align:center;">\u2014</td><td style="text-align:center;">CLP</td>${clpCells}
    </tr>`;
  }

  const holdingsDetailRows = holdings.map((h: any, idx: number) => {
    const bg = idx % 2 === 1 ? ' style="background:#F8FAFC;"' : '';
    return `<tr${bg}>
      <td class="fund-name">${h.nombre}</td>
      <td style="text-align:center;">${h.serie}</td>
      <td>${h.agf}</td>
      <td style="text-align:center;">${h.moneda}</td>
      <td style="text-align:center;">${new Date(h.purchaseDate + "T12:00:00").toLocaleDateString("es-CL")}</td>
      <td style="text-align:right;font-variant-numeric:tabular-nums;">${fc(h.marketValue ?? parseFloat(h.amountInvested))}</td>
      <td style="text-align:right;color:${pColor(h.applicableReturn?.value)};font-weight:600;">${h.applicableReturn ? fPSigned(h.applicableReturn.value) : "\u2014"}</td>
      <td style="text-align:right;color:#D97706;">${h.tac != null ? fP(h.tac) : "\u2014"}</td>
      <td style="text-align:center;">${h.srri != null ? h.srri + "/7" : "\u2014"}</td>
    </tr>`;
  }).join("");

  const topHoldingsRows = metrics.consolidatedTopHoldings.slice(0, 10).map((th, i) => {
    const bg = i % 2 === 1 ? ' style="background:#F8FAFC;"' : '';
    return `<tr${bg}>
      <td style="text-align:center;font-weight:600;color:${i < 3 ? "#16A34A" : "#64748B"};width:30px;">${i + 1}</td>
      <td>${th.nombre}</td>
      <td style="text-align:right;font-weight:600;font-variant-numeric:tabular-nums;">${th.pct.toFixed(1)}%</td>
    </tr>`;
  }).join("");

  let contributionSection = "";
  if (data.customReturns?.consolidated) {
    const cr = data.customReturns;
    const assetC = cr.consolidated.assetContribution ?? 0;
    const fxC = cr.consolidated.fxContribution ?? 0;
    const totalC = assetC + fxC;
    const fundBars = (cr.holdings || [])
      .filter((h: any) => h.returnPct != null && h.contribution != null)
      .map((h: any) => ({ label: h.nombre as string, value: h.contribution as number }));
    const allBars = [...fundBars, { label: "FX Contribution", value: fxC }];
    const maxAbs = Math.max(...allBars.map(b => Math.abs(b.value)), 0.01);
    const barRows = allBars.map((bar, idx) => {
      const isFx = idx === allBars.length - 1;
      const isPos = bar.value >= 0;
      const barWidth = (Math.abs(bar.value) / maxAbs) * 40;
      const barColor = isPos ? "#16A34A" : "#DC2626";
      const separator = isFx ? '<div style="border-top:1px solid #CBD5E1;margin:4px 0;"></div>' : '';
      return `${separator}<div style="display:flex;align-items:center;margin-bottom:3px;gap:4px;">
        <div style="width:130px;font-size:8px;color:${isFx ? '#1E293B' : '#475569'};font-weight:${isFx ? '600' : '400'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${bar.label}</div>
        <div style="flex:1;height:14px;position:relative;">
          <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#CBD5E1;"></div>
          <div style="position:absolute;${isPos ? 'left:50%' : `right:50%`};top:1px;height:12px;width:${barWidth}%;background:${barColor};border-radius:2px;"></div>
        </div>
        <div style="width:55px;text-align:right;font-size:8px;font-weight:600;color:${barColor};font-variant-numeric:tabular-nums;">${bar.value >= 0 ? '+' : ''}${bar.value.toFixed(2)}%</div>
      </div>`;
    }).join("");
    const fromLabel = cr.fromDate ? new Date(cr.fromDate + "T12:00:00").toLocaleDateString("es-CL") : "";
    const toLabel = cr.toDate ? new Date(cr.toDate + "T12:00:00").toLocaleDateString("es-CL") : "";
    contributionSection = `
    <div class="section-title">An\u00e1lisis de Contribuci\u00f3n${fromLabel ? ` (${fromLabel} \u2013 ${toLabel})` : ''}</div>
    <div style="margin-bottom:12px;">
      ${barRows}
      <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:6px;border-top:2px solid #0F172A;">
        <div style="font-size:8px;color:#64748B;">\u03A3 Fondos: <strong style="color:${assetC >= 0 ? '#16A34A' : '#DC2626'}">${assetC >= 0 ? '+' : ''}${assetC.toFixed(2)}%</strong></div>
        <div style="font-size:8px;color:#64748B;">FX: <strong style="color:${fxC >= 0 ? '#16A34A' : '#DC2626'}">${fxC >= 0 ? '+' : ''}${fxC.toFixed(2)}%</strong></div>
        <div style="font-size:9px;font-weight:700;color:#0F172A;">= Rent. Total: <span style="color:${totalC >= 0 ? '#16A34A' : '#DC2626'}">${totalC >= 0 ? '+' : ''}${totalC.toFixed(2)}%</span></div>
      </div>
    </div>`;
  }

  let transactionsSection = "";
  if (data.transactions && data.transactions.length > 0) {
    const txRows = data.transactions.slice(0, 30).map((tx: any, idx: number) => {
      const bg = idx % 2 === 1 ? ' style="background:#F8FAFC;"' : '';
      const isBuy = tx.type === "buy";
      return `<tr${bg}>
        <td style="text-align:center;">${new Date(tx.date + "T12:00:00").toLocaleDateString("es-CL")}</td>
        <td style="text-align:center;"><span style="display:inline-block;padding:1px 6px;border-radius:3px;font-size:7px;font-weight:700;color:#FFF;background:${isBuy ? '#16A34A' : '#DC2626'};text-transform:uppercase;">${isBuy ? 'Compra' : 'Venta'}</span></td>
        <td class="fund-name">${tx.nombre || tx.fundName || `Fondo ${tx.foRun}`}</td>
        <td style="text-align:center;">${tx.serie}</td>
        <td style="text-align:right;font-variant-numeric:tabular-nums;">${fC(parseFloat(tx.amount), tx.currency || pCurr)}</td>
        <td style="text-align:center;">${tx.currency || pCurr}</td>
      </tr>`;
    }).join("");
    transactionsSection = `
    <div class="section-title">Historial de Transacciones</div>
    <table class="data-table">
      <thead><tr>
        <th style="text-align:center;width:70px;">Fecha</th>
        <th style="text-align:center;width:60px;">Tipo</th>
        <th>Fondo</th>
        <th style="text-align:center;width:50px;">Serie</th>
        <th style="text-align:right;">Monto</th>
        <th style="text-align:center;width:40px;">Mon.</th>
      </tr></thead>
      <tbody>${txRows}</tbody>
    </table>
    ${data.transactions.length > 30 ? `<div style="font-size:7px;color:#94A3B8;margin-top:4px;text-align:center;">Mostrando las primeras 30 de ${data.transactions.length} transacciones.</div>` : ''}`;
  }

  const headerBlock = `<div class="header">
    <div style="display:flex;align-items:center;gap:12px;">
      <div class="logo-icon">A</div>
      <div>
        <div class="logo">ALTRUS</div>
        <div class="logo-sub">FONDOS MUTUOS CHILE</div>
      </div>
    </div>
    <div class="header-right">
      <div class="header-name">${portfolio.name}</div>
      <div class="header-date">${longDate}</div>
    </div>
  </div>`;

  const twrPeriods = [
    { key: "mtd", label: "MTD" },
    { key: "m3", label: "3M" },
    { key: "m6", label: "6M" },
    { key: "ytd", label: "YTD" },
    { key: "y1", label: "1A" },
    { key: "sinceInception", label: "Inicio" },
  ];

  const useTWR = metrics.twr?.available && metrics.twr.returns;
  const returnPeriods = useTWR
    ? twrPeriods.filter(p => metrics.twr!.returns[p.key] != null)
    : metrics.applicableReturnPeriods;
  const returnValues = useTWR ? metrics.twr!.returns : metrics.weightedReturns;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<style>
@page { margin: 20mm; size: A4; }
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color:#1E293B; font-size:9.5px; line-height:1.45; -webkit-print-color-adjust:exact; print-color-adjust:exact; }

.page { page-break-after: always; padding:0; }
.page:last-child { page-break-after: auto; }

.header { display:flex; justify-content:space-between; align-items:center; padding-bottom:12px; border-bottom:2.5px solid #10B981; margin-bottom:20px; }
.logo-icon { width:36px; height:36px; border-radius:8px; background:linear-gradient(135deg, #10B981, #059669); color:#FFF; font-size:20px; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.logo { font-size:22px; font-weight:800; color:#0F172A; letter-spacing:2px; }
.logo-sub { font-size:7.5px; color:#64748B; letter-spacing:1.5px; font-weight:500; margin-top:1px; }
.header-right { text-align:right; }
.header-name { font-size:16px; font-weight:700; color:#0F172A; }
.header-date { font-size:9px; color:#64748B; margin-top:2px; }

.section-title { font-size:10px; font-weight:700; color:#FFFFFF; background:linear-gradient(90deg, #0F172A, #1E293B); padding:5px 12px; margin:14px 0 8px 0; letter-spacing:0.5px; text-transform:uppercase; border-radius:2px; }
.sub-title { font-size:9px; font-weight:700; color:#0F172A; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.3px; }

.summary-cards { display:flex; gap:10px; margin-bottom:16px; }
.summary-card { flex:1; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:6px; padding:14px 10px; text-align:center; }
.summary-card-val { font-size:15px; font-weight:700; color:#0F172A; font-variant-numeric:tabular-nums; }
.summary-card-label { font-size:7.5px; color:#64748B; margin-top:4px; text-transform:uppercase; letter-spacing:0.4px; font-weight:500; }

.returns-row { display:flex; gap:8px; margin-bottom:8px; }
.return-box { flex:1; border:1.5px solid #D1FAE5; border-radius:6px; padding:10px 6px; text-align:center; background:#F0FDF4; }
.return-val { font-size:16px; font-weight:800; font-variant-numeric:tabular-nums; }
.return-label { font-size:7.5px; color:#64748B; margin-top:3px; text-transform:uppercase; letter-spacing:0.3px; font-weight:600; }
.return-note { font-size:7.5px; color:#94A3B8; margin-top:2px; margin-bottom:10px; font-style:italic; }

.risk-grid { display:flex; gap:8px; margin-bottom:12px; }
.risk-box { flex:1; background:#F1F5F9; border-radius:5px; padding:10px 6px; text-align:center; border:1px solid #E2E8F0; }
.risk-val { font-size:13px; font-weight:700; font-variant-numeric:tabular-nums; }
.risk-label { font-size:7px; color:#64748B; margin-top:3px; text-transform:uppercase; letter-spacing:0.2px; font-weight:500; }

.two-col { display:flex; gap:20px; margin-bottom:12px; }
.two-col > div { flex:1; }
.three-col { display:flex; gap:14px; margin-bottom:12px; }
.three-col > div { flex:1; }

.chart-block { display:flex; align-items:center; gap:12px; }
.chart-legend { flex:1; }

.dist-table { width:100%; border-collapse:collapse; font-size:8.5px; }
.dist-table td { padding:3px 6px; border-bottom:1px solid #F1F5F9; }
.dist-table .dot { display:inline-block; width:8px; height:8px; border-radius:2px; margin-right:5px; vertical-align:middle; }
.dist-table tr:last-child td { border-bottom:none; font-weight:700; }

.data-table { width:100%; border-collapse:collapse; font-size:8.5px; margin-bottom:10px; }
.data-table th { padding:5px 6px; text-align:left; font-size:7.5px; color:#475569; text-transform:uppercase; letter-spacing:0.3px; border-bottom:2px solid #94A3B8; font-weight:700; background:#F1F5F9; }
.data-table td { padding:4px 6px; border-bottom:1px solid #E2E8F0; font-size:8.5px; font-variant-numeric:tabular-nums; }
.data-table .fund-name { font-weight:600; max-width:140px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.consolidated-row { background:#F0FDF4; }
.consolidated-row td { border-top:2px solid #10B981; font-weight:700; }
.consolidated-row .fund-name { color:#10B981; }

.disclaimer { margin-top:14px; padding:10px 14px; background:#FFFBEB; border:1px solid #FDE68A; border-radius:4px; font-size:6.5px; color:#92400E; line-height:1.5; }
.footer { margin-top:10px; text-align:center; font-size:7px; color:#94A3B8; padding-top:8px; border-top:1px solid #E2E8F0; }
</style>
</head>
<body>

<!-- PAGE 1: EXECUTIVE SUMMARY -->
<div class="page">
  ${headerBlock}

  <div class="section-title">Resumen Ejecutivo</div>
  <div class="summary-cards">
    <div class="summary-card">
      <div class="summary-card-val">${fc(metrics.patrimonioActualizado || metrics.totalInvested)}</div>
      <div class="summary-card-label">Patrimonio Actual (${pCurr})</div>
    </div>
    <div class="summary-card">
      <div class="summary-card-val" style="color:${pColor(useTWR ? metrics.twr!.returns.sinceInception ?? metrics.sinceInceptionReturn : metrics.sinceInceptionReturn)};">${fPSigned(useTWR ? metrics.twr!.returns.sinceInception ?? metrics.sinceInceptionReturn : metrics.sinceInceptionReturn)}</div>
      <div class="summary-card-label">Retorno Total</div>
    </div>
    <div class="summary-card">
      <div class="summary-card-val">${metrics.holdingsCount}</div>
      <div class="summary-card-label">N\u00b0 de Fondos</div>
    </div>
    <div class="summary-card">
      <div class="summary-card-val">${portfolio.inceptionDate ? new Date(portfolio.inceptionDate + "T12:00:00").toLocaleDateString("es-CL") : (metrics.oldestPurchaseDate ? new Date(metrics.oldestPurchaseDate + "T12:00:00").toLocaleDateString("es-CL") : "\u2014")}</div>
      <div class="summary-card-label">Fecha de Inicio</div>
    </div>
  </div>

  <div class="section-title">Rentabilidad ${useTWR ? 'Consolidada (TWR)' : 'Nominal Ponderada'}</div>
  <div class="returns-row">
    ${returnPeriods.map(p => {
      const v = returnValues[p.key];
      return `<div class="return-box">
        <div class="return-val" style="color:${pColor(v)}">${fPSigned(v)}</div>
        <div class="return-label">${p.label}</div>
      </div>`;
    }).join("")}
  </div>
  <div class="return-note">${useTWR ? 'Retornos calculados mediante metodolog\u00eda TWR (Time-Weighted Return), ajustados por flujos de caja.' : 'Rentabilidades nominales ponderadas por patrimonio.'} Datos al ${longDate}.</div>

  <div class="section-title">Indicadores de Riesgo</div>
  <div class="risk-grid">
    <div class="risk-box">
      <div class="risk-val" style="color:#D97706;">${metrics.weightedTac != null ? fP(metrics.weightedTac) : "\u2014"}</div>
      <div class="risk-label">TAC Ponderado</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.twr?.portfolioVolatility != null ? fP(metrics.twr.portfolioVolatility) : (metrics.consolidatedVol != null ? fP(metrics.consolidatedVol) : "\u2014")}</div>
      <div class="risk-label">Volatilidad Anualizada</div>
    </div>
    <div class="risk-box">
      <div class="risk-val">${metrics.srriRange ? (metrics.srriRange.min === metrics.srriRange.max ? metrics.srriRange.min + "/7" : metrics.srriRange.min + " \u2013 " + metrics.srriRange.max + "/7") : "\u2014"}</div>
      <div class="risk-label">SRRI</div>
    </div>
    ${metrics.twr?.currentCuota != null ? `<div class="risk-box" style="border-color:#D1FAE5;">
      <div class="risk-val" style="color:#16A34A;">${metrics.twr.currentCuota.toFixed(2)}</div>
      <div class="risk-label">Valor Cuota</div>
    </div>` : ""}
    ${metrics.dolarObservado ? `<div class="risk-box">
      <div class="risk-val">$${metrics.dolarObservado.toFixed(2).replace(".", ",")}</div>
      <div class="risk-label">D\u00f3lar Observado</div>
    </div>` : ""}
  </div>

  ${contributionSection}

  <div class="section-title">Rentabilidades por Fondo</div>
  <table class="data-table">
    <thead><tr><th>Fondo</th><th style="text-align:center;">Serie</th><th style="text-align:center;">Mon.</th>${returnsHeaderCells}</tr></thead>
    <tbody>
      ${holdingRows}
      <tr class="consolidated-row">
        <td class="fund-name">Consolidado (ponderado)</td>
        <td style="text-align:center;">\u2014</td><td style="text-align:center;">\u2014</td>${consolidatedCells}
      </tr>
      ${clpRow}
    </tbody>
  </table>
</div>

<!-- PAGE 2: COMPOSITION -->
<div class="page">
  ${headerBlock}

  <div class="section-title">Composici\u00f3n de la Cartera</div>
  <div style="font-size:7.5px;color:#64748B;margin-bottom:10px;">Distribuci\u00f3n por valor de mercado al ${longDate}</div>

  <div class="two-col">
    <div>
      <div class="sub-title">Renta Variable vs Deuda</div>
      <div class="chart-block">
        ${donutSVG(allocSlices, 110)}
        <div class="chart-legend">${legendHTML(allocSlices)}</div>
      </div>
    </div>
    <div>
      <div class="sub-title">Moneda de los Fondos</div>
      <div class="chart-block">
        ${donutSVG(currSlices, 110)}
        <div class="chart-legend">${legendHTML(currSlices)}</div>
      </div>
    </div>
  </div>

  ${catSlices.length > 0 || agfSlices.length > 0 ? `
  <div class="two-col" style="margin-top:8px;">
    ${catSlices.length > 0 ? `<div>
      <div class="sub-title">Categor\u00eda</div>
      <div class="chart-block">
        ${donutSVG(catSlices.slice(0, 8), 100)}
        <div class="chart-legend">${legendHTML(catSlices.slice(0, 8))}</div>
      </div>
    </div>` : '<div></div>'}
    ${agfSlices.length > 0 ? `<div>
      <div class="sub-title">Administradora (AGF)</div>
      <div class="chart-block">
        ${donutSVG(agfSlices.slice(0, 8), 100)}
        <div class="chart-legend">${legendHTML(agfSlices.slice(0, 8))}</div>
      </div>
    </div>` : '<div></div>'}
  </div>` : ''}

  ${instSlices.length > 0 || riskSlices.length > 0 ? `
  <div class="two-col" style="margin-top:8px;">
    ${instSlices.length > 0 ? `<div>
      <div class="sub-title">Clase de Activo</div>
      <div class="chart-block">
        ${donutSVG(instSlices.slice(0, 8), 100)}
        <div class="chart-legend">${legendHTML(instSlices.slice(0, 8))}</div>
      </div>
    </div>` : '<div></div>'}
    ${riskSlices.length > 0 ? `<div>
      <div class="sub-title">Clasificaci\u00f3n de Riesgo</div>
      <div class="chart-block">
        ${donutSVG(riskSlices.slice(0, 7), 100)}
        <div class="chart-legend">${legendHTML(riskSlices.slice(0, 7))}</div>
      </div>
    </div>` : '<div></div>'}
  </div>` : ''}

  ${metrics.consolidatedTopHoldings.length > 0 ? `
  <div class="section-title">Principales Instrumentos del Portafolio</div>
  <table class="data-table">
    <thead><tr><th style="width:30px;text-align:center;">#</th><th>Instrumento</th><th style="text-align:right;">% Pond.</th></tr></thead>
    <tbody>${topHoldingsRows}</tbody>
  </table>` : ''}
</div>

<!-- PAGE 3: DETAIL & TRANSACTIONS -->
<div class="page">
  ${headerBlock}

  <div class="section-title">Detalle de Fondos en Cartera</div>
  <table class="data-table">
    <thead>
      <tr><th>Fondo</th><th style="text-align:center;">Serie</th><th>AGF</th><th style="text-align:center;">Mon.</th><th style="text-align:center;">Compra</th><th style="text-align:right;">Valor Mercado</th><th style="text-align:right;">Rent.</th><th style="text-align:right;">TAC</th><th style="text-align:center;">SRRI</th></tr>
    </thead>
    <tbody>${holdingsDetailRows}</tbody>
  </table>

  ${transactionsSection}

  <div class="disclaimer">
    <strong>Aviso Legal:</strong><br>
    Datos al ${longDate}.${metrics.dolarObservado ? ` D\u00f3lar Observado: $${metrics.dolarObservado.toFixed(2).replace(".", ",")}.` : ""}<br><br>
    Este informe ha sido preparado por Altrus con el objeto de brindar informaci\u00f3n al inversionista. No es una solicitud ni una oferta para comprar y vender ninguno de los instrumentos financieros que en \u00e9l se mencionan. Esta informaci\u00f3n y aqu\u00e9lla en la que est\u00e1 basado, ha sido obtenida en base a informaci\u00f3n p\u00fablica de fuentes que estimamos confiables (AAFM, CMF, BCCh). Sin embargo, esto no garantiza que ella sea exacta ni completa.<br><br>
    Inf\u00f3rmese de las caracter\u00edsticas esenciales de la inversi\u00f3n en cuotas de fondos mutuos, las que se encuentran contenidas en su reglamento interno. La rentabilidad o ganancia obtenida en el pasado por los fondos mutuos no garantiza que ella se repita en el futuro. Los valores de las cuotas de los fondos mutuos son variables.<br><br>
    Las rentabilidades se\u00f1aladas son nominales y corresponden a retornos ponderados por patrimonio${useTWR ? ', calculados mediante metodolog\u00eda TWR (Time-Weighted Return) ajustada por flujos de caja' : ''}. Las rentabilidades no consideran comisiones de entrada/salida que pudieren aplicar.
    ${metrics.hasMixedCurrencies ? '<br><br>Para fondos en USD, la conversi\u00f3n a CLP utiliza el tipo de cambio d\u00f3lar observado publicado por el Banco Central de Chile.' : ''}
  </div>

  <div class="footer">
    Altrus &mdash; ${longDate} &mdash; Fuentes: AAFM &middot; CMF &middot; Mindicador.cl (BCCh)
  </div>
</div>

</body>
</html>`;
}
