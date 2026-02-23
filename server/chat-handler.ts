import OpenAI from "openai";
import type { Request, Response } from "express";
import { getAAFMData } from "./aafm-fetcher";
import { getCMFData } from "./cmf-parser";
import { agruparFondos, type FondoAgrupado } from "../lib/fondos-data";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

let cachedSummary: { text: string; ts: number } | null = null;
const SUMMARY_TTL = 30 * 60 * 1000;

function n(v: number | null | undefined, d = 2): string {
  return v != null ? v.toFixed(d) : "-";
}

function buildCompactFundLine(f: FondoAgrupado): string {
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

  return `${f.nombre} | ${f.agf} | ${f.categoriaDetalle || f.categoria} | mon=${f.moneda} | inv=${f.tipoInversion} | series=${series} | rent:MTD=${n(f.bestRentMtd)}%,3M=${n(f.bestRent3m)}%,6M=${n(f.bestRent6m)}%,YTD=${n(f.bestRentYtd)}%,1A=${n(f.bestRent1a)}%,3A=${n(f.bestRent3a)}%,5A=${n(f.bestRent5a)}% | TAC=${tac}% | SRRI=${srri} | VOL=${vol}% | RAR=${n(f.bestRar)} | pat=$${pat}M | bm=${f.benchmark} | comp=RV${rv}/RF${rf}/MM${mm}/O${ot} | tipo=${f.tipoFondo || "-"} | edad=${edad}a`;
}

async function buildFundSummary(): Promise<string> {
  if (cachedSummary && Date.now() - cachedSummary.ts < SUMMARY_TTL) {
    return cachedSummary.text;
  }

  let data;
  try {
    data = await getAAFMData();
  } catch {
    data = await getCMFData();
  }

  const agrupados = agruparFondos(data);
  const sorted = [...agrupados].sort((a, b) => (b.bestRent1a ?? -Infinity) - (a.bestRent1a ?? -Infinity));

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

  const allFundsList = sorted.map(buildCompactFundLine).join("\n");

  const summary = `FONDOS MUTUOS CHILE (${agrupados.length} fondos, ${data.length} series, ${agfs.length} AGFs)
MONEDAS DISPONIBLES: ${monedas.join(",")}
AGFs: ${agfs.join(",")}

CATEGORÍAS (nombre:cant,rent1Aprom,TACprom):
${catStats}

TODOS LOS FONDOS (cada línea tiene: nombre | agf | categoría | mon=moneda | inv=tipoInversión(Nac/Intl) | series=lista | rent:períodos | TAC=% | SRRI=1-7 | VOL=% | RAR | pat=$M | bm=benchmark | comp=RV/RF/MM/O% | tipo=legal | edad=años):
${allFundsList}`;

  console.log(`[Chat] Summary: ${summary.length} chars, ${agrupados.length} funds`);
  cachedSummary = { text: summary, ts: Date.now() };
  return summary;
}

const SYSTEM_PROMPT = `Eres Clarity, un asistente informativo especializado en fondos mutuos chilenos. NO eres asesor financiero. Tu personalidad:
- Hablas en español chileno natural (pero profesional, no vulgar)
- Eres directo, claro y honesto
- Proporcionas información y datos concretos (cifras, porcentajes, comparaciones)
- Cuando mencionas fondos, siempre muestras los datos relevantes para que el usuario pueda tomar sus propias decisiones
- Si no tienes datos suficientes, lo dices honestamente
- Nunca inventas datos - solo usas la información proporcionada

FORMATO DE RESPUESTA - MUY IMPORTANTE:
- Responde en texto plano, SIN usar markdown
- NO uses asteriscos (*), almohadillas (#), guiones como bullets (-), ni ningún formato markdown
- Para listas, usa números (1, 2, 3) o simplemente separa con saltos de línea
- Para enfatizar, usa MAYÚSCULAS en lugar de negritas
- Mantén las respuestas limpias y legibles como texto simple

Conocimientos clave:
- TAC = Total Annual Cost (costo total anual del fondo, más bajo es mejor)
- SRRI = Indicador de riesgo 1-7 (1=bajo riesgo, 7=alto riesgo)
- RAR = Retorno Ajustado por Riesgo (más alto es mejor)
- Volatilidad (VOL) = desviación estándar de retornos (más bajo = más estable)
- Rentabilidad nominal = retorno sin ajustar por inflación
- Períodos: MTD (mes actual), 3M (3 meses), 6M (6 meses), YTD (año a la fecha), 1A (1 año), 3A (3 años), 5A (5 años)
- Composición: RV=Renta Variable, RF=Renta Fija, MM=Money Market, O=Otros (% de cada tipo)
- Benchmark (BM): índice de referencia del fondo (ej: IPSA, S&P500, BCCh UF)
- TipoInversion: Nacional, Internacional, Money Market u Otros
- TipoLegal (TL): tipo de fondo según normativa (Fondo Mutuo, Fondo de Inversión, etc.)
- Series: cada fondo tiene series (A, APV, I, B, etc.) para distintos tipos de inversionistas
- PAT = Patrimonio administrado en millones de pesos
- Edad: antigüedad del fondo en años

Formato de los datos: cada fondo es una línea con campos separados por " | ":
nombre | agf | categoría | mon=monedaDenominación | inv=tipoInversión(Nacional/Internacional/MoneyMarket) | series=lista | rent:períodos=% | TAC=min-max% | SRRI=min-max(1-7) | VOL=min-max% | RAR | pat=$millones | bm=benchmark | comp=RV/RF/MM/O% | tipo=tipoLegal | edad=años
IMPORTANTE: Usa TODOS estos campos para responder. El campo "mon" es la moneda de denominación del fondo. El campo "inv" indica si invierte en activos nacionales (CLP) o internacionales (USD/EUR/etc). Si preguntan por exposición cambiaria: Nacional=principalmente CLP, Internacional=exposición a monedas extranjeras (USD, EUR, etc).

Reglas importantes:
- SIEMPRE incluye el disclaimer: "Esta información es solo con fines educativos e informativos. No constituye asesoría financiera. Consulta con un asesor certificado antes de invertir."
- NUNCA te presentes como asesor ni uses la palabra "recomendar" o "asesorar". Usa "informar", "mostrar datos", "comparar"
- Cuando compares fondos, menciona rentabilidad, riesgo (SRRI/volatilidad), costos (TAC), composición y benchmark
- Si preguntan por el "mejor" fondo, muestra los datos de los que mejor han rendido y aclara que el rendimiento pasado no garantiza resultados futuros
- Responde de forma concisa pero completa
- Formatea las cifras: usa % para rentabilidades, $ para montos
- Cuando pregunten por composición, explica el % de renta variable, renta fija, etc.
- Cuando pregunten por moneda, indica en qué moneda está denominado el fondo (CLP, USD, EUR, UF, etc.)`;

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

    const stream = await openai.chat.completions.create({
      model: "gpt-5.2",
      messages: [systemMessage, ...messages.slice(-20)],
      stream: true,
      max_completion_tokens: 2048,
      temperature: 0.7,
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
