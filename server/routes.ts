import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { getAAFMData } from "./aafm-fetcher";
import { getCMFData, getAGFList, getCategoriaList, getCategoriaDetalleList } from "./cmf-parser";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/fondos", async (_req, res) => {
    try {
      let data;
      let source = "AAFM";
      try {
        data = await getAAFMData();
      } catch (aafmErr) {
        console.warn("[API] AAFM fetch failed, falling back to CMF:", (aafmErr as Error).message);
        data = await getCMFData();
        source = "CMF";
      }

      const agfs = getAGFList(data);
      const categorias = getCategoriaList(data);
      const categoriasDetalle = getCategoriaDetalleList(data);
      const monedas = [...new Set(data.map((f) => f.moneda || "CLP"))].sort();

      const fechaReporte = data.length > 0 ? data[0].fechaReporte : "";
      let fechaFormatted = "";
      if (fechaReporte.length === 8) {
        fechaFormatted = `${fechaReporte.slice(6, 8)}/${fechaReporte.slice(4, 6)}/${fechaReporte.slice(0, 4)}`;
      } else if (fechaReporte.includes("-")) {
        const parts = fechaReporte.split("-");
        fechaFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
      }

      res.json({
        fondos: data,
        agfs,
        categorias,
        categoriasDetalle,
        monedas,
        totalFondos: data.length,
        totalFondosUnicos: new Set(data.map((f) => f.foRun)).size,
        totalAGFs: agfs.length,
        fechaReporte: fechaFormatted,
        fechaRaw: fechaReporte,
        source,
      });
    } catch (err: any) {
      console.error("Error fetching fondos:", err);
      res.status(500).json({ error: "Error al obtener datos", message: err.message });
    }
  });

  app.get("/api/fondos/refresh", async (_req, res) => {
    try {
      const data = await getAAFMData(true);
      res.json({ success: true, count: data.length, message: "Datos actualizados desde AAFM", source: "AAFM" });
    } catch (err: any) {
      try {
        const data = await getCMFData(true);
        res.json({ success: true, count: data.length, message: "Datos actualizados desde CMF (fallback)", source: "CMF" });
      } catch (err2: any) {
        res.status(500).json({ error: "Error al actualizar datos", message: err2.message });
      }
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
