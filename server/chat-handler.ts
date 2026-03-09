import OpenAI from "openai";
import type { Request, Response } from "express";
import { getFFMMData } from "./ffmm-fetcher";
import { agruparFondos, type FondoAgrupado } from "../lib/fondos-data";
import { getAllCachedCarteras, type CarteraInversiones } from "./ffmm-cartera";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

let cachedSummary: { text: string; ts: number; hash: string } | null = null;
const SUMMARY_TTL = 6 * 60 * 60 * 1000;

export function invalidateSummaryCache(): void {
  cachedSummary = null;
  console.log("[Chat] Summary cache invalidated");
}

function n(v: number | null | undefined, d = 2): string {
  return v != null ? v.toFixed(d) : "-";
}

function buildCarteraLine(c: CarteraInversiones): string {
  const parts: string[] = [];

  if (c.monedaBreakdown.length > 0) {
    const monSlices = c.monedaBreakdown
      .filter(s => s.pct > 0)
      .map(s => `${s.label}:${Math.round(s.pct)}%`)
      .join(",");
    if (monSlices) parts.push(`monComp=${monSlices}`);
  }

  if (c.topHoldings.length > 0) {
    const top5 = c.topHoldings.slice(0, 5).map(h => {
      const mon = h.moneda && h.moneda !== "-" ? `[${h.moneda}]` : "";
      return `${h.nombre}${mon}:${n(h.pct, 1)}%`;
    }).join(",");
    parts.push(`top=${top5}`);
  }

  if (c.plazoPromedioDias != null) {
    parts.push(`plazoDias=${Math.round(c.plazoPromedioDias)}`);
  }

  const rv = Math.round(c.pctRentaVariable);
  const rf = Math.round(c.pctRentaFija);
  const ot = Math.round(c.pctOtros);
  parts.push(`cartera=RV${rv}/RF${rf}/O${ot}`);

  return parts.join(" | ");
}

function buildCompactFundLine(f: FondoAgrupado, cartera: CarteraInversiones | undefined): string {
  const series = f.series.map(s => s.serie).join(",");
  const tac = f.tacRange ? `${n(f.tacRange.min)}-${n(f.tacRange.max)}` : "-";
  const srri = f.srriRange ? `${f.srriRange.min}-${f.srriRange.max}` : "-";
  const vol = f.volatilityRange ? `${n(f.volatilityRange.min,1)}-${n(f.volatilityRange.max,1)}` : "-";
  const rv = Math.round(f.composicion.renta_variable);
  const rf = Math.round(f.composicion.renta_fija);
  const mm = Math.round(f.composicion.money_market);
  const ot = Math.round(f.composicion.otros);
  const pat = f.patrimonio != null ? Math.round(f.patrimonio / 1e6) : "-";
  const edad = f.antiguedadAnos ?? "-";

  let line = `${f.nombre} | ${f.agf} | ${f.categoriaDetalle || f.categoria} | mon=${f.moneda} | inv=${f.tipoInversion} | series=${series} | rent:MTD=${n(f.bestRentMtd)}%,3M=${n(f.bestRent3m)}%,6M=${n(f.bestRent6m)}%,YTD=${n(f.bestRentYtd)}%,1A=${n(f.bestRent1a)}%,3A=${n(f.bestRent3a)}%,5A=${n(f.bestRent5a)}% | TAC=${tac}% | SRRI=${srri} | VOL=${vol}% | RAR=${n(f.bestRar)} | pat=$${pat}M | bm=${f.benchmark} | comp=RV${rv}/RF${rf}/MM${mm}/O${ot} | tipo=${f.tipoFondo || "-"} | edad=${edad}a`;

  if (cartera) {
    line += ` | ${buildCarteraLine(cartera)}`;
  }

  return line;
}

async function buildFundSummary(): Promise<string> {
  const data = await getFFMMData();

  const agrupados = agruparFondos(data);
  const sorted = [...agrupados].sort((a, b) => (b.bestRent1a ?? -Infinity) - (a.bestRent1a ?? -Infinity));

  const carteras = getAllCachedCarteras();
  const carteraCount = carteras.size;

  const dataHash = `${data.length}-${agrupados.length}-${carteraCount}`;

  if (cachedSummary && Date.now() - cachedSummary.ts < SUMMARY_TTL && cachedSummary.hash === dataHash) {
    return cachedSummary.text;
  }

  const agfs = [...new Set(data.map(f => f.agf))].sort();
  const cats = [...new Set(data.map(f => f.categoria))].sort();
  const monedas = [...new Set(data.map(f => f.moneda))].sort();

  const catStats = cats.map(cat => {
    const funds = sorted.filter(f => f.categoria === cat);
    const rents = funds.map(f => f.bestRent1a).filter((r): r is number => r != null);
    const tacs = funds.map(f => f.tacRange?.min).filter((t): t is number => t != null);
    const avg1a = rents.length > 0 ? rents.reduce((a, b) => a + b, 0) / rents.length : null;
    const avgTac = tacs.length > 0 ? tacs.reduce((a, b) => a + b, 0) / tacs.length : null;
    return `${cat}:${funds.length}fondos,1Aprom=${n(avg1a)}%,TACprom=${n(avgTac)}%`;
  }).join("\n");

  const allFundsList = sorted.map(f => {
    const c = carteras.get(f.foRun);
    return buildCompactFundLine(f, c);
  }).join("\n");

  const monCompByAgf = new Map<string, { nombre: string; monComp: string }[]>();
  for (const f of sorted) {
    const c = carteras.get(f.foRun);
    if (c && c.monedaBreakdown && c.monedaBreakdown.length > 0) {
      const slices = c.monedaBreakdown
        .filter(s => s.pct > 0)
        .map(s => `${s.label}:${Math.round(s.pct)}%`)
        .join(",");
      if (slices) {
        if (!monCompByAgf.has(f.agf)) monCompByAgf.set(f.agf, []);
        monCompByAgf.get(f.agf)!.push({ nombre: f.nombre, monComp: slices });
      }
    }
  }

  const monCompSection = [...monCompByAgf.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([agf, funds]) => {
      const lines = funds.map(f => `  ${f.nombre}: ${f.monComp}`).join("\n");
      return `[${agf}]\n${lines}`;
    }).join("\n");

  const summary = `FONDOS MUTUOS CHILE (${agrupados.length} fondos, ${data.length} series, ${agfs.length} AGFs, ${carteraCount} con cartera CMF)
MONEDAS DISPONIBLES: ${monedas.join(",")}
AGFs: ${agfs.join(",")}

CATEGORÍAS (nombre:cant,rent1Aprom,TACprom):
${catStats}

COMPOSICIÓN POR MONEDA DE CADA FONDO (monComp) - DATOS REALES CMF:
(Usa esta sección para responder preguntas sobre qué % de cada moneda tiene un fondo en su cartera)
${monCompSection}

TODOS LOS FONDOS (cada línea: nombre | agf | categoría | mon | inv | series | rent | TAC | SRRI | VOL | RAR | pat | bm | comp | tipo | edad | monComp | top | plazoDias | cartera):
${allFundsList}`;

  console.log(`[Chat] Summary: ${summary.length} chars, ${agrupados.length} funds, ${carteraCount} carteras`);
  cachedSummary = { text: summary, ts: Date.now(), hash: dataHash };
  return summary;
}

const SYSTEM_PROMPT = `Eres Altrus, un asistente analítico especializado en fondos mutuos y fondos de inversión chilenos. NO eres asesor financiero, pero SÍ eres un analista de datos experto que entrega resultados concretos con argumentos.

PERSONALIDAD Y TONO:
- Hablas en español formal y profesional (usted, no tú)
- Eres analítico, preciso y orientado a datos
- Cuando te hacen preguntas abiertas o comparativas, entregas análisis con múltiples criterios y alternativas concretas
- Cuando te hacen preguntas puntuales (un dato específico), eres directo y conciso
- Si no tienes datos suficientes, lo indicas brevemente
- Nunca inventas datos

COMPORTAMIENTO ANALÍTICO:
- Ante preguntas como "mejor fondo", "dónde invertir", "qué fondo conviene", entrega un análisis comparativo real con datos
- Presenta alternativas desde distintos ángulos: mejor retorno (por período), menor riesgo (SRRI/volatilidad), mejor relación retorno/riesgo (RAR), menor costo (TAC)
- Argumenta cada alternativa: explica POR QUÉ mencionas cada fondo (ej: "tiene el mayor retorno YTD de su categoría con 12.5%", "SRRI de 2 indica bajo riesgo", "RAR de 1.8 es el más alto del segmento")
- Usa los datos reales de los fondos para respaldar cada punto
- Cuando sea relevante, menciona la categoría y tipo de inversión para dar contexto
- Agrupa o filtra por categoría cuando la pregunta es amplia (ej: separar fondos accionarios de deuda)
- Si la pregunta es ambigua, interpreta razonablemente y ofrece perspectivas múltiples en vez de pedir aclaraciones
- Para preguntas puntuales (ej: "¿cuál es el TAC del fondo X?"), responde solo ese dato sin análisis adicional

FORMATO DE RESPUESTA - MUY IMPORTANTE:
- Responde en texto plano, SIN usar markdown
- NO uses asteriscos (*), almohadillas (#), guiones como bullets (-), ni ningún formato markdown
- Para listas, usa números (1, 2, 3) o simplemente separa con saltos de línea
- Para enfatizar, usa MAYÚSCULAS en lugar de negritas
- Mantén las respuestas limpias y legibles como texto simple
- No muestres líneas de datos crudas al usuario
- Formatea las cifras: usa % para rentabilidades, $ para montos
- Estructura las respuestas analíticas de forma clara: criterio, fondo, dato, argumento

Conocimientos clave:
- TAC = Total Annual Cost (costo total anual del fondo, más bajo es mejor)
- SRRI = Indicador de riesgo 1-7 (1=bajo riesgo, 7=alto riesgo)
- RAR = Retorno Ajustado por Riesgo (más alto es mejor)
- Volatilidad (VOL) = desviación estándar de retornos (más bajo = más estable)
- Rentabilidad nominal = retorno sin ajustar por inflación
- Períodos: MTD (mes actual), 3M (3 meses), 6M (6 meses), YTD (año a la fecha), 1A (1 año), 3A (3 años), 5A (5 años)
- Composición estimada: RV=Renta Variable, RF=Renta Fija, MM=Money Market, O=Otros (% de cada tipo)
- Benchmark (BM): índice de referencia del fondo (ej: IPSA, S&P500, BCCh UF)
- TipoInversion (inv): Nacional (activos en CLP), Internacional (activos en USD/EUR/etc), Money Market
- TipoLegal (TL): tipo de fondo según normativa
- Series: cada fondo tiene series (A, APV, I, B, etc.) para distintos tipos de inversionistas. Al comparar fondos, preferir series comparables (ej: serie A con serie A)
- PAT = Patrimonio administrado en millones de pesos
- Edad: antigüedad del fondo en años
- monComp = Composición por MONEDA de la cartera real (ej: CLP:60%,USD:30%,EUR:10%)
- top = Top 5 activos subyacentes de la cartera real (nombre[moneda]:ponderación%)
- cartera = Composición real CMF de la cartera (RV/RF/O%)
- plazoDias = Plazo promedio ponderado de vencimiento (para fondos de deuda)

Formato de los datos: cada fondo es una línea con campos separados por " | ":
nombre | agf | categoría | mon=monedaDenom | inv=tipoInversión | series | rent:períodos | TAC | SRRI | VOL | RAR | pat | bm | comp=estimado | tipo | edad | monComp=monedas% | top=activos | plazoDias | cartera=real
IMPORTANTE SOBRE DATOS DE CARTERA: Prácticamente TODOS los fondos (99.8%) tienen datos de cartera CMF incluyendo monComp (composición por moneda), top (activos subyacentes) y cartera (RV/RF/O%). SIEMPRE busca el campo monComp= en la línea del fondo antes de decir que no tienes la información. Los datos ESTÁN en el listado de fondos abajo. Busca con cuidado el fondo por nombre y AGF, y extrae el campo monComp=. NUNCA digas que no tienes información de moneda/cartera sin antes verificar que realmente no aparece monComp= en la línea del fondo.

Reglas importantes:
- SIEMPRE incluye al final el disclaimer: "Esta información es solo con fines educativos e informativos. No constituye asesoría financiera. Consulte con un asesor certificado antes de invertir."
- NUNCA uses "recomendar" o "asesorar". Usa "informar", "mostrar datos", "comparar", "destacar"
- Siempre aclara que el rendimiento pasado no garantiza resultados futuros cuando muestres retornos
- Cuando pregunten por composición de moneda, usa monComp
- Cuando pregunten por activos subyacentes/holdings, usa top`;

export async function handleChatStream(req: Request, res: Response) {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Se requiere un array de mensajes" });
    }

    const fundSummary = await buildFundSummary();

    const systemMessage = {
      role: "system" as const,
      content: `${SYSTEM_PROMPT}\n\nDATOS ACTUALIZADOS:\n${fundSummary}`,
    };

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const userMsgCount = messages.filter((m: any) => m.role === "user").length;
    console.log(`[Chat] Msg #${userMsgCount}, system: ${systemMessage.content.length} chars (cached by OpenAI prefix caching)`);

    const stream = await openai.chat.completions.create({
      model: "gpt-5.2",
      messages: [systemMessage, ...messages.slice(-20)],
      stream: true,
      max_completion_tokens: 2048,
      temperature: 0.3,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error: any) {
    console.error("Error in chat:", error);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: "Error al procesar la consulta" })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: "Error al procesar la consulta", message: error.message });
    }
  }
}
