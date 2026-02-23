interface ReportData {
  portfolio: { id: string; name: string; description: string | null; createdAt: string };
  holdings: any[];
  metrics: {
    totalInvested: number;
    holdingsCount: number;
    consolidatedReturn1a: number | null;
    consolidatedVol: number | null;
    tacRange: { min: number; max: number } | null;
    srriRange: { min: number; max: number } | null;
    allocation: { rentaVariable: number; rentaFija: number; otros: number };
    currencyDistribution: { currency: string; amount: number; pct: number }[];
    weightedReturns: Record<string, number | null>;
  };
}

function fmtPct(val: number | null): string {
  if (val == null) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function fmtCurrency(val: number): string {
  return "$" + val.toLocaleString("es-CL", { maximumFractionDigits: 0 });
}

function pctColor(val: number | null): string {
  if (val == null) return "#94A3B8";
  return val >= 0 ? "#10B981" : "#EF4444";
}

function barSegment(label: string, pct: number, color: string): string {
  if (pct <= 0) return "";
  return `<div style="display:flex;align-items:center;margin-bottom:6px;">
    <div style="width:100px;font-size:11px;color:#64748B;">${label}</div>
    <div style="flex:1;background:#E2E8F0;border-radius:4px;height:16px;overflow:hidden;">
      <div style="width:${Math.min(pct, 100)}%;background:${color};height:100%;border-radius:4px;"></div>
    </div>
    <div style="width:50px;text-align:right;font-size:11px;font-weight:600;color:#1A1A2E;">${Math.round(pct)}%</div>
  </div>`;
}

export function generatePortfolioReportHTML(data: ReportData): string {
  const { portfolio, holdings, metrics } = data;
  const now = new Date().toLocaleDateString("es-CL", { day: "2-digit", month: "long", year: "numeric" });

  const returnPeriods = [
    { key: "rentMtd", label: "MTD" },
    { key: "rent3m", label: "3M" },
    { key: "rent6m", label: "6M" },
    { key: "rentYtd", label: "YTD" },
    { key: "rentNominal1a", label: "1 Año" },
    { key: "rentNominal3a", label: "3 Años" },
    { key: "rentNominal5a", label: "5 Años" },
  ];

  const holdingsRows = holdings.map((h: any) => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;font-weight:600;">${h.nombre}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;">${h.serie}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;">${h.agf}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;">${new Date(h.purchaseDate).toLocaleDateString("es-CL")}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;text-align:right;">${fmtCurrency(parseFloat(h.amountInvested))}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;text-align:right;color:${pctColor(h.rentNominal1a)};">${fmtPct(h.rentNominal1a)}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;text-align:right;color:#F59E0B;">${h.tac != null ? h.tac.toFixed(2) + "%" : "—"}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #E2E8F0;font-size:11px;text-align:center;">${h.srri != null ? h.srri + "/7" : "—"}</td>
    </tr>
  `).join("");

  const returnsHeaderCells = returnPeriods.map((p) =>
    `<th style="padding:6px 8px;text-align:center;font-size:10px;color:#64748B;font-weight:600;">${p.label}</th>`
  ).join("");

  const holdingsReturnRows = holdings.map((h: any) => {
    const cells = returnPeriods.map((p) => {
      const val = h[p.key];
      return `<td style="padding:6px 8px;text-align:center;font-size:11px;color:${pctColor(val)};">${fmtPct(val)}</td>`;
    }).join("");
    return `<tr><td style="padding:6px 8px;font-size:11px;font-weight:600;border-bottom:1px solid #E2E8F0;">${h.nombre} (${h.serie})</td>${cells}</tr>`;
  }).join("");

  const consolidatedReturnCells = returnPeriods.map((p) => {
    const val = metrics.weightedReturns[p.key];
    return `<td style="padding:6px 8px;text-align:center;font-size:11px;font-weight:700;color:${pctColor(val)};">${fmtPct(val)}</td>`;
  }).join("");

  const currencyRows = metrics.currencyDistribution.map((c) =>
    barSegment(c.currency, c.pct, "#3B82F6")
  ).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1A1A2E; background: #FFFFFF; padding: 32px; }
    .page-break { page-break-before: always; }
    h1 { font-size: 24px; color: #0A1628; }
    h2 { font-size: 16px; color: #0A1628; margin-top: 28px; margin-bottom: 12px; padding-bottom: 6px; border-bottom: 2px solid #10B981; }
    .subtitle { font-size: 13px; color: #64748B; margin-top: 4px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; padding-bottom: 16px; border-bottom: 1px solid #E2E8F0; }
    .logo-text { font-size: 12px; font-weight: 700; color: #10B981; letter-spacing: 2px; }
    .metrics-grid { display: flex; gap: 12px; margin-bottom: 20px; }
    .metric-box { flex: 1; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px; text-align: center; }
    .metric-label { font-size: 10px; color: #64748B; text-transform: uppercase; letter-spacing: 0.5px; }
    .metric-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; }
    th { padding: 8px 6px; text-align: left; font-size: 10px; color: #64748B; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 2px solid #E2E8F0; }
    .disclaimer { margin-top: 32px; padding: 14px; background: #FEF9C3; border: 1px solid #FDE68A; border-radius: 6px; font-size: 9px; color: #92400E; line-height: 1.4; }
    .footer { margin-top: 24px; text-align: center; font-size: 9px; color: #94A3B8; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${portfolio.name}</h1>
      <p class="subtitle">${portfolio.description || "Informe de Cartera de Inversiones"}</p>
      <p class="subtitle">Generado el ${now}</p>
    </div>
    <div class="logo-text">CLARITY</div>
  </div>

  <div class="metrics-grid">
    <div class="metric-box">
      <div class="metric-label">Total Invertido</div>
      <div class="metric-val">${fmtCurrency(metrics.totalInvested)}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Rentabilidad 1 Año</div>
      <div class="metric-val" style="color:${pctColor(metrics.consolidatedReturn1a)}">${fmtPct(metrics.consolidatedReturn1a)}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Fondos</div>
      <div class="metric-val">${metrics.holdingsCount}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Volatilidad</div>
      <div class="metric-val">${metrics.consolidatedVol != null ? metrics.consolidatedVol.toFixed(2) + "%" : "—"}</div>
    </div>
  </div>

  <h2>Rentabilidad Consolidada</h2>
  <table>
    <thead><tr><th>Fondo</th>${returnsHeaderCells}</tr></thead>
    <tbody>
      ${holdingsReturnRows}
      <tr style="background:#F0FDF4;border-top:2px solid #10B981;">
        <td style="padding:6px 8px;font-size:11px;font-weight:700;">Consolidado (ponderado)</td>
        ${consolidatedReturnCells}
      </tr>
    </tbody>
  </table>

  <h2>Indicadores de Riesgo</h2>
  <div class="metrics-grid">
    <div class="metric-box">
      <div class="metric-label">TAC</div>
      <div class="metric-val" style="font-size:16px;color:#F59E0B;">${metrics.tacRange ? metrics.tacRange.min.toFixed(2) + "% – " + metrics.tacRange.max.toFixed(2) + "%" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">SRRI</div>
      <div class="metric-val" style="font-size:16px;">${metrics.srriRange ? metrics.srriRange.min + "/7 – " + metrics.srriRange.max + "/7" : "—"}</div>
    </div>
    <div class="metric-box">
      <div class="metric-label">Volatilidad Pond.</div>
      <div class="metric-val" style="font-size:16px;">${metrics.consolidatedVol != null ? metrics.consolidatedVol.toFixed(2) + "%" : "—"}</div>
    </div>
  </div>

  <h2>Distribución por Tipo de Activo</h2>
  ${barSegment("Renta Variable", metrics.allocation.rentaVariable * 100, "#3B82F6")}
  ${barSegment("Renta Fija", metrics.allocation.rentaFija * 100, "#10B981")}
  ${barSegment("Otros", metrics.allocation.otros * 100, "#F59E0B")}

  <h2>Distribución por Moneda</h2>
  ${currencyRows || '<p style="font-size:12px;color:#94A3B8;">Sin datos de moneda disponibles</p>'}

  <h2>Detalle de Fondos</h2>
  <table>
    <thead>
      <tr>
        <th>Fondo</th><th>Serie</th><th>AGF</th><th>Compra</th><th style="text-align:right;">Monto</th><th style="text-align:right;">Rent. 1A</th><th style="text-align:right;">TAC</th><th style="text-align:center;">SRRI</th>
      </tr>
    </thead>
    <tbody>${holdingsRows}</tbody>
  </table>

  <div class="disclaimer">
    <strong>Aviso Legal:</strong> Este informe es generado con fines informativos y no constituye una recomendación de inversión.
    Los datos de rentabilidad son nominales y corresponden a información histórica, la cual no garantiza rendimientos futuros.
    Las rentabilidades mostradas no consideran comisiones de entrada/salida que pudieren aplicar.
    Fuentes: AAFM (Asociación de Administradoras de Fondos Mutuos de Chile), CMF (Comisión para el Mercado Financiero).
  </div>

  <div class="footer">
    Clarity Fondos Chile &mdash; ${now}
  </div>
</body>
</html>`;
}
