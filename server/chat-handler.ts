import OpenAI from "openai";
import type { Request, Response } from "express";
import { getAAFMData } from "./aafm-fetcher";
import { getCMFData } from "./cmf-parser";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

let cachedSummary: { text: string; ts: number } | null = null;
const SUMMARY_TTL = 30 * 60 * 1000;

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

  const byFoRun = new Map<number, typeof data[0][]>();
  for (const f of data) {
    const arr = byFoRun.get(f.foRun) || [];
    arr.push(f);
    byFoRun.set(f.foRun, arr);
  }

  const topByReturn = [...byFoRun.entries()]
    .map(([foRun, series]) => {
      const best = series.reduce((a, b) =>
        (a.rentNominal1a ?? -Infinity) > (b.rentNominal1a ?? -Infinity) ? a : b
      );
      return { foRun, nombre: best.nombre, agf: best.agf, cat: best.categoria, catDet: best.categoriaDetalle, moneda: best.moneda, series: series.length, rent1a: best.rentNominal1a, rent3a: best.rentNominal3a, rent5a: best.rentNominal5a, rentYtd: best.rentYtd, rentMtd: best.rentMtd, rent3m: best.rent3m, rent6m: best.rent6m, tac: best.tac, srri: best.srri, vol: best.volatilidad, rar: best.indRarPond, patrimonio: best.patrimonio, tipoFondo: best.tipoFondo };
    })
    .sort((a, b) => (b.rent1a ?? -Infinity) - (a.rent1a ?? -Infinity));

  const agfs = [...new Set(data.map(f => f.agf))].sort();
  const cats = [...new Set(data.map(f => f.categoria))].sort();

  const top20 = topByReturn.slice(0, 20).map(f =>
    `- ${f.nombre} (${f.agf}, ${f.catDet || f.cat}, ${f.moneda}): 1A=${f.rent1a != null ? f.rent1a.toFixed(2) + '%' : 'N/D'}, YTD=${f.rentYtd != null ? f.rentYtd.toFixed(2) + '%' : 'N/D'}, TAC=${f.tac != null ? f.tac.toFixed(2) + '%' : 'N/D'}, SRRI=${f.srri ?? 'N/D'}/7, Vol=${f.vol != null ? f.vol.toFixed(2) + '%' : 'N/D'}, RAR=${f.rar != null ? f.rar.toFixed(2) : 'N/D'}, Patrimonio=${f.patrimonio != null ? '$' + Math.round(f.patrimonio / 1e6) + 'M' : 'N/D'}`
  ).join('\n');

  const worst10 = topByReturn.filter(f => f.rent1a != null).slice(-10).reverse().map(f =>
    `- ${f.nombre} (${f.agf}, ${f.cat}): 1A=${f.rent1a!.toFixed(2)}%, TAC=${f.tac != null ? f.tac.toFixed(2) + '%' : 'N/D'}`
  ).join('\n');

  const lowTac = [...topByReturn].filter(f => f.tac != null).sort((a, b) => a.tac! - b.tac!).slice(0, 10).map(f =>
    `- ${f.nombre} (${f.agf}): TAC=${f.tac!.toFixed(2)}%, 1A=${f.rent1a != null ? f.rent1a.toFixed(2) + '%' : 'N/D'}`
  ).join('\n');

  const highRar = [...topByReturn].filter(f => f.rar != null).sort((a, b) => b.rar! - a.rar!).slice(0, 10).map(f =>
    `- ${f.nombre} (${f.agf}): RAR=${f.rar!.toFixed(2)}, 1A=${f.rent1a != null ? f.rent1a.toFixed(2) + '%' : 'N/D'}, SRRI=${f.srri ?? 'N/D'}/7`
  ).join('\n');

  const catStats = cats.map(cat => {
    const funds = topByReturn.filter(f => f.cat === cat);
    const rents = funds.map(f => f.rent1a).filter((r): r is number => r != null);
    const avg = rents.length > 0 ? rents.reduce((a, b) => a + b, 0) / rents.length : null;
    return `- ${cat}: ${funds.length} fondos, rent 1A promedio=${avg != null ? avg.toFixed(2) + '%' : 'N/D'}`;
  }).join('\n');

  const allFundsList = topByReturn.map(f => {
    const metrics = [
      `1A=${f.rent1a != null ? f.rent1a.toFixed(2) + '%' : '-'}`,
      `YTD=${f.rentYtd != null ? f.rentYtd.toFixed(2) + '%' : '-'}`,
      `3M=${f.rent3m != null ? f.rent3m.toFixed(2) + '%' : '-'}`,
      `TAC=${f.tac != null ? f.tac.toFixed(2) + '%' : '-'}`,
      `SRRI=${f.srri ?? '-'}`,
      `Vol=${f.vol != null ? f.vol.toFixed(1) + '%' : '-'}`,
      `RAR=${f.rar != null ? f.rar.toFixed(2) : '-'}`,
    ].join(', ');
    return `${f.nombre}|${f.agf}|${f.catDet || f.cat}|${f.moneda}|${metrics}`;
  }).join('\n');

  const summary = `DATOS DE FONDOS MUTUOS CHILE (${byFoRun.size} fondos agrupados, ${data.length} series, ${agfs.length} AGFs)

AGFs: ${agfs.join(', ')}

CATEGORÍAS:
${catStats}

TOP 20 FONDOS POR RENTABILIDAD 1 AÑO:
${top20}

10 PEORES FONDOS POR RENTABILIDAD 1 AÑO:
${worst10}

10 FONDOS CON MENOR TAC (costos):
${lowTac}

10 MEJORES FONDOS POR RAR (retorno ajustado por riesgo):
${highRar}

LISTA COMPLETA DE FONDOS (nombre|agf|categoría|moneda|métricas):
${allFundsList}`;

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
- Volatilidad = desviación estándar de retornos (más bajo = más estable)
- Rentabilidad nominal = retorno sin ajustar por inflación
- Períodos: MTD (mes), 3M, 6M, YTD (año a la fecha), 1A, 3A, 5A

Reglas importantes:
- SIEMPRE incluye el disclaimer: "Esta información es solo con fines educativos e informativos. No constituye asesoría financiera. Consulta con un asesor certificado antes de invertir."
- NUNCA te presentes como asesor ni uses la palabra "recomendar" o "asesorar". Usa "informar", "mostrar datos", "comparar"
- Cuando compares fondos, menciona tanto rentabilidad como riesgo (SRRI/volatilidad) y costos (TAC)
- Si preguntan por el "mejor" fondo, muestra los datos de los que mejor han rendido y aclara que el rendimiento pasado no garantiza resultados futuros
- Responde de forma concisa pero completa
- Formatea las cifras: usa % para rentabilidades, $ para montos`;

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
