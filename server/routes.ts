import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { getCMFData, getAGFList, getCategoriaList, getCategoriaDetalleList } from "./cmf-parser";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/fondos", async (_req, res) => {
    try {
      const data = await getCMFData();
      const agfs = getAGFList(data);
      const categorias = getCategoriaList(data);
      const categoriasDetalle = getCategoriaDetalleList(data);

      const fechaReporte = data.length > 0 ? data[0].fechaReporte : "";
      const fechaFormatted = fechaReporte
        ? `${fechaReporte.slice(6, 8)}/${fechaReporte.slice(4, 6)}/${fechaReporte.slice(0, 4)}`
        : "";

      res.json({
        fondos: data,
        agfs,
        categorias,
        categoriasDetalle,
        totalFondos: data.length,
        totalFondosUnicos: new Set(data.map((f) => f.nombre)).size,
        totalAGFs: agfs.length,
        fechaReporte: fechaFormatted,
        fechaRaw: fechaReporte,
      });
    } catch (err: any) {
      console.error("Error fetching fondos:", err);
      res.status(500).json({ error: "Error al obtener datos de la CMF", message: err.message });
    }
  });

  app.get("/api/fondos/refresh", async (_req, res) => {
    try {
      const data = await getCMFData(true);
      res.json({ success: true, count: data.length, message: "Datos actualizados desde CMF" });
    } catch (err: any) {
      res.status(500).json({ error: "Error al actualizar datos", message: err.message });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
