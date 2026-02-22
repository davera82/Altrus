import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { getAAFMData } from "./aafm-fetcher";
import { getCMFData, getAGFList, getCategoriaList, getCategoriaDetalleList } from "./cmf-parser";
import { fetchCarteraForFund, getCachedCartera, setFundNameMap } from "./cmf-cartera-fetcher";
import { getFolletoUrl } from "./cmf-folleto-fetcher";
import { getMarketData } from "./market-data-fetcher";
import { getFinancialNews } from "./news-fetcher";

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

      const nameMap = new Map<number, string>();
      for (const f of data) {
        if (f.foRun && f.nombre && !nameMap.has(f.foRun)) {
          nameMap.set(f.foRun, f.nombre);
        }
      }
      setFundNameMap(nameMap);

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

      const statsDateEntries = data.filter((f) => f.fechaStats).map((f) => f.fechaStats!);
      let fechaStatsFormatted = "";
      if (statsDateEntries.length > 0) {
        const oldest = statsDateEntries.sort()[0];
        if (oldest.length === 8) {
          fechaStatsFormatted = `${oldest.slice(6, 8)}/${oldest.slice(4, 6)}/${oldest.slice(0, 4)}`;
        }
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
        fechaStats: fechaStatsFormatted || undefined,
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

  app.get("/api/cartera/:foRun", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      if (isNaN(foRun)) {
        return res.status(400).json({ error: "Invalid foRun" });
      }

      const cached = getCachedCartera(foRun);
      if (cached) {
        return res.json(cached);
      }

      const cartera = await fetchCarteraForFund(foRun);
      if (cartera) {
        return res.json(cartera);
      }
      return res.json(null);
    } catch (err: any) {
      console.error("Error fetching cartera:", err);
      res.status(500).json({ error: "Error al obtener cartera", message: err.message });
    }
  });

  app.get("/api/folleto/:foRun/:serie", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      const serie = req.params.serie;
      if (isNaN(foRun) || !serie) {
        return res.status(400).json({ error: "Invalid foRun or serie" });
      }

      const result = await getFolletoUrl(foRun, serie);
      if (result) {
        return res.json(result);
      }
      return res.status(404).json({ error: "Folleto no encontrado" });
    } catch (err: any) {
      console.error("Error fetching folleto URL:", err);
      res.status(500).json({ error: "Error al obtener folleto", message: err.message });
    }
  });

  app.get("/api/market", async (_req, res) => {
    try {
      const data = await getMarketData();
      res.json(data);
    } catch (err: any) {
      console.error("Error fetching market data:", err);
      res.status(500).json({ error: "Error al obtener datos de mercado", message: err.message });
    }
  });

  app.get("/api/news", async (_req, res) => {
    try {
      const data = await getFinancialNews();
      res.json(data);
    } catch (err: any) {
      console.error("Error fetching news:", err);
      res.status(500).json({ error: "Error al obtener noticias", message: err.message });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
