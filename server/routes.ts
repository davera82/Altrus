import type { Express } from "express";
import { createServer, type Server } from "node:http";
import * as https from "https";
import bcrypt from "bcryptjs";
import { authRequired, authOptional, requireTier, generateToken, type AuthRequest } from "./auth-middleware";

function todayChile(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
}

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
import { getFFMMData, getAGFList, getCategoriaList, getCategoriaDetalleList, getFechaCierre } from "./ffmm-fetcher";
import { fetchCarteraForFund, getCachedCartera, fetchCarteraBatch, setFundNameMap, setFundCurrencyMap } from "./ffmm-cartera";
import { getFolletoUrl } from "./cmf-folleto-fetcher";
import { getMarketData } from "./market-data-fetcher";
import { getFinancialNews } from "./news-fetcher";
import { handleChatStream, invalidateSummaryCache } from "./chat-handler";
import { getValorCuota, getCustomReturn, calculateReturn } from "./ffmm-valor-cuota";
import { initFIFetcher, getFIFunds, isScanInProgress, getFIScanStatus, scanAllFIFunds } from "./fi-fetcher";
import { initFIReturns, getFIReturnsByRut, fetchReturnsForRut, fetchAllFIReturns, buildFIRanking } from "./fi-returns-calculator";
import { getDolarHistorico, getDolarForDates, findClosestDolar } from "./dolar-historico-fetcher";
import { calculateTWR, computePositionValues, computeDailyAttribution } from "./portfolio-engine";
import { storage } from "./storage";

function renderResultPage(title: string, message: string, success: boolean): string {
  const color = success ? "#22C55E" : "#EF4444";
  const icon = success ? "&#10004;" : "&#10006;";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Altrus</title></head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0A1628;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="text-align:center;max-width:400px;padding:40px 24px">
<div style="font-size:48px;color:${color};margin-bottom:16px">${icon}</div>
<h1 style="font-size:24px;color:#fff;margin:0 0 12px">${title}</h1>
<p style="font-size:15px;color:#94A3B8;line-height:1.6;margin:0">${message}</p>
</div></body></html>`;
}

function renderResetPasswordForm(token: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Restablecer Contraseña — Altrus</title></head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0A1628;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="max-width:400px;width:100%;padding:40px 24px">
<h1 style="font-size:24px;color:#1B3A4B;text-align:center;margin-bottom:8px">Altrus</h1>
<h2 style="font-size:20px;color:#fff;text-align:center;margin-bottom:24px">Nueva Contraseña</h2>
<div id="form-container">
<input type="password" id="password" placeholder="Nueva contraseña (mín. 6 caracteres)" style="width:100%;box-sizing:border-box;height:48px;background:#111B2E;border:1px solid #1E2D45;border-radius:12px;padding:0 16px;color:#fff;font-size:15px;margin-bottom:12px" />
<input type="password" id="confirm" placeholder="Confirmar contraseña" style="width:100%;box-sizing:border-box;height:48px;background:#111B2E;border:1px solid #1E2D45;border-radius:12px;padding:0 16px;color:#fff;font-size:15px;margin-bottom:16px" />
<div id="error" style="color:#EF4444;font-size:13px;margin-bottom:12px;display:none"></div>
<button onclick="submitReset()" style="width:100%;height:50px;background:#1B3A4B;border:none;border-radius:12px;color:#fff;font-size:16px;font-weight:600;cursor:pointer">Restablecer Contraseña</button>
</div>
<div id="result" style="display:none;text-align:center"></div>
</div>
<script>
async function submitReset(){
  var pw=document.getElementById('password').value;
  var cf=document.getElementById('confirm').value;
  var err=document.getElementById('error');
  if(!pw||pw.length<6){err.textContent='La contraseña debe tener al menos 6 caracteres';err.style.display='block';return}
  if(pw!==cf){err.textContent='Las contraseñas no coinciden';err.style.display='block';return}
  err.style.display='none';
  try{
    var r=await fetch('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:'${token}',password:pw})});
    var d=await r.json();
    if(r.ok){document.getElementById('form-container').style.display='none';document.getElementById('result').innerHTML='<div style="font-size:48px;color:#22C55E;margin-bottom:16px">&#10004;</div><h2>Contraseña Actualizada</h2><p style="color:#94A3B8">Tu contraseña ha sido restablecida exitosamente. Ya puedes iniciar sesión en la aplicación.</p>';document.getElementById('result').style.display='block'}
    else{err.textContent=d.error||'Error';err.style.display='block'}
  }catch(e){err.textContent='Error de conexión';err.style.display='block'}
}
</script>
</body></html>`;
}

const reglamentoCache = new Map<number, { url: string; ts: number }>();
const REGLAMENTO_CACHE_TTL = 12 * 60 * 60 * 1000;

function fetchReglamentoVigenteUrl(foRun: number): Promise<string | null> {
  return new Promise((resolve) => {
    const cached = reglamentoCache.get(foRun);
    if (cached && Date.now() - cached.ts < REGLAMENTO_CACHE_TTL) {
      return resolve(cached.url);
    }
    const pageUrl = `https://www.cmfchile.cl/institucional/mercados/entidad.php?mercado=V&rut=${foRun}&tipoentidad=RGFMU&vig=VI&control=svs&pestania=56`;
    const req = https.get(pageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "text/html",
      },
      timeout: 15000,
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const html = Buffer.concat(chunks).toString("utf-8");
        const vigIdx = html.indexOf("Vigentes");
        if (vigIdx < 0) return resolve(null);
        const section = html.substring(vigIdx, vigIdx + 1500);
        const linkMatch = section.match(/href="([^"]+ver_sgd[^"]+)"/);
        if (linkMatch) {
          const pdfUrl = "https://www.cmfchile.cl" + linkMatch[1].replace(/&amp;/g, "&");
          reglamentoCache.set(foRun, { url: pdfUrl, ts: Date.now() });
          resolve(pdfUrl);
        } else {
          resolve(null);
        }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

let fundMapsInitialized = false;
let fundMapsPromise: Promise<void> | null = null;

async function ensureFundMapsLoaded(): Promise<void> {
  if (fundMapsInitialized) return;
  if (!fundMapsPromise) {
    fundMapsPromise = (async () => {
      const data = await getFFMMData();
      const nameMap = new Map<number, string>();
      const currMap = new Map<number, string>();
      for (const f of data) {
        if (f.foRun && f.nombre && !nameMap.has(f.foRun)) {
          nameMap.set(f.foRun, f.nombre);
        }
        if (f.foRun && f.moneda && !currMap.has(f.foRun)) {
          currMap.set(f.foRun, f.moneda);
        }
      }
      setFundNameMap(nameMap);
      setFundCurrencyMap(currMap);
      fundMapsInitialized = true;
    })();
  }
  return fundMapsPromise;
}

function updateFundMaps(data: any[]): void {
  const nameMap = new Map<number, string>();
  const currMap = new Map<number, string>();
  for (const f of data) {
    if (f.foRun && f.nombre && !nameMap.has(f.foRun)) {
      nameMap.set(f.foRun, f.nombre);
    }
    if (f.foRun && f.moneda && !currMap.has(f.foRun)) {
      currMap.set(f.foRun, f.moneda);
    }
  }
  setFundNameMap(nameMap);
  setFundCurrencyMap(currMap);
  fundMapsInitialized = true;
}

export async function prefetchAllCarteras(): Promise<void> {
  try {
    console.log("[Cartera-Prefetch] Starting background cartera fetch for all funds...");
    const data = await getFFMMData();
    const allFoRuns = [...new Set(data.map(f => f.foRun).filter(Boolean))];
    console.log(`[Cartera-Prefetch] ${allFoRuns.length} unique foRuns to fetch`);

    await ensureFundMapsLoaded();

    const results = await fetchCarteraBatch(allFoRuns, 150);
    console.log(`[Cartera-Prefetch] Done! ${results.size}/${allFoRuns.length} funds have cartera data`);

    invalidateSummaryCache();
  } catch (err: any) {
    console.error("[Cartera-Prefetch] Error:", err.message);
  }
}

function selectApplicableReturn(fund: any, purchaseDate: string): { period: string; label: string; value: number | null } | null {
  const purchaseMs = new Date(purchaseDate).getTime();
  const ageDays = Math.floor((Date.now() - purchaseMs) / (1000 * 60 * 60 * 24));

  if (ageDays >= 1825 && fund.rentNominal5a != null) return { period: "5a", label: "5 Años", value: fund.rentNominal5a };
  if (ageDays >= 1095 && fund.rentNominal3a != null) return { period: "3a", label: "3 Años", value: fund.rentNominal3a };
  if (ageDays >= 365 && fund.rentNominal1a != null) return { period: "1a", label: "1 Año", value: fund.rentNominal1a };
  if (ageDays >= 180 && fund.rent6m != null) return { period: "6m", label: "6 Meses", value: fund.rent6m };
  if (ageDays >= 90 && fund.rent3m != null) return { period: "3m", label: "3 Meses", value: fund.rent3m };
  if (fund.rentMtd != null) return { period: "mtd", label: "MTD", value: fund.rentMtd };
  return null;
}

function getApplicableReturnPeriods(ageDays: number, oldestPurchaseDate?: string | null): { key: string; label: string }[] {
  const periods: { key: string; label: string }[] = [];
  const now = new Date();
  const purchase = oldestPurchaseDate ? new Date(oldestPurchaseDate + "T00:00:00") : null;

  const purchaseBeforeDate = (target: Date) => !purchase || purchase <= target;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  if (purchaseBeforeDate(monthStart)) {
    periods.push({ key: "rentMtd", label: "MTD" });
  }

  const d3m = new Date(now); d3m.setMonth(d3m.getMonth() - 3);
  if (ageDays >= 90 && purchaseBeforeDate(d3m)) periods.push({ key: "rent3m", label: "3M" });

  const d6m = new Date(now); d6m.setMonth(d6m.getMonth() - 6);
  if (ageDays >= 180 && purchaseBeforeDate(d6m)) periods.push({ key: "rent6m", label: "6M" });

  const yearStart = new Date(now.getFullYear(), 0, 1);
  if (purchaseBeforeDate(yearStart)) {
    periods.push({ key: "rentYtd", label: "YTD" });
  }

  const d1a = new Date(now); d1a.setFullYear(d1a.getFullYear() - 1);
  if (ageDays >= 365 && purchaseBeforeDate(d1a)) periods.push({ key: "rentNominal1a", label: "1 Año" });

  const d3a = new Date(now); d3a.setFullYear(d3a.getFullYear() - 3);
  if (ageDays >= 1095 && purchaseBeforeDate(d3a)) periods.push({ key: "rentNominal3a", label: "3 Años" });

  const d5a = new Date(now); d5a.setFullYear(d5a.getFullYear() - 5);
  if (ageDays >= 1825 && purchaseBeforeDate(d5a)) periods.push({ key: "rentNominal5a", label: "5 Años" });

  if (periods.length === 0) {
    periods.push({ key: "rentMtd", label: "MTD" });
  }

  return periods;
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/fondos", async (_req, res) => {
    try {
      const data = await getFFMMData();
      const source = "FI-API";
      updateFundMaps(data);

      const agfs = getAGFList(data);
      const categorias = getCategoriaList(data);
      const categoriasDetalle = getCategoriaDetalleList(data);
      const monedas = [...new Set(data.map((f) => f.moneda || "CLP"))].sort();

      const realDates = data
        .map((f) => f.fechaValorCuota)
        .filter((d): d is string => !!d);
      let fechaValorCuotaFormatted = "";
      if (realDates.length > 0) {
        const parseDateStr = (d: string): number => {
          if (d.includes("/")) {
            const p = d.split("/");
            return new Date(+p[2], +p[1] - 1, +p[0]).getTime();
          }
          if (d.includes("-")) {
            return new Date(d).getTime();
          }
          if (d.length === 8) {
            return new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)).getTime();
          }
          return 0;
        };
        const formatDateStr = (d: string): string => {
          if (d.includes("/")) return d;
          if (d.includes("-")) {
            const parts = d.split("-");
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
          }
          if (d.length === 8) {
            return `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;
          }
          return d;
        };
        const unique = [...new Set(realDates)];
        unique.sort((a, b) => parseDateStr(b) - parseDateStr(a));
        fechaValorCuotaFormatted = formatDateStr(unique[0]);
      }

      const fechaReporte = data.length > 0 ? data[0].fechaReporte : "";
      let fechaFormatted = "";
      let fechaCierreFormatted = "";
      if (fechaReporte.length === 8) {
        fechaFormatted = `${fechaReporte.slice(6, 8)}/${fechaReporte.slice(4, 6)}/${fechaReporte.slice(0, 4)}`;
        const y = parseInt(fechaReporte.slice(0, 4));
        const m = parseInt(fechaReporte.slice(4, 6)) - 1;
        const d = parseInt(fechaReporte.slice(6, 8));
        const cierre = new Date(y, m, d);
        cierre.setDate(cierre.getDate() - 1);
        fechaCierreFormatted = `${String(cierre.getDate()).padStart(2, "0")}/${String(cierre.getMonth() + 1).padStart(2, "0")}/${cierre.getFullYear()}`;
      } else if (fechaReporte.includes("-")) {
        const parts = fechaReporte.split("-");
        fechaFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
        const cierre = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        cierre.setDate(cierre.getDate() - 1);
        fechaCierreFormatted = `${String(cierre.getDate()).padStart(2, "0")}/${String(cierre.getMonth() + 1).padStart(2, "0")}/${cierre.getFullYear()}`;
      }

      const statsDateEntries = data.filter((f) => f.fechaStats).map((f) => f.fechaStats!);
      let fechaStatsFormatted = "";
      if (statsDateEntries.length > 0) {
        const oldest = statsDateEntries.sort()[0];
        if (oldest.length === 8) {
          fechaStatsFormatted = `${oldest.slice(6, 8)}/${oldest.slice(4, 6)}/${oldest.slice(0, 4)}`;
        }
      }

      // Override per-fund fechaValorCuota with sentinel date when it's more recent.
      // The bulk endpoint often lags behind individual CMF data; the sentinel ensures
      // the app always shows the freshest available date.
      const sentinelFecha = getFechaCierre();
      const parseDDMMYYYY = (d: string): number => {
        const p = d.split("/");
        return p.length === 3 ? new Date(+p[2], +p[1] - 1, +p[0]).getTime() : 0;
      };
      if (sentinelFecha) {
        const sentinelMs = parseDDMMYYYY(sentinelFecha);
        for (const f of data) {
          if (!f.fechaValorCuota || sentinelMs > parseDDMMYYYY(f.fechaValorCuota)) {
            f.fechaValorCuota = sentinelFecha;
          }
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
        fechaCierre: sentinelFecha || fechaValorCuotaFormatted || fechaCierreFormatted || fechaFormatted,
        fechaRaw: fechaReporte,
        fechaValorCuota: sentinelFecha || fechaValorCuotaFormatted || undefined,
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
      const data = await getFFMMData(true);
      res.json({ success: true, count: data.length, message: "Datos actualizados desde FI-API", source: "FI-API" });
    } catch (err: any) {
      res.status(500).json({ error: "Error al actualizar datos", message: err.message });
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

      await ensureFundMapsLoaded();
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

  app.get("/api/reglamento/:foRun", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      if (isNaN(foRun)) {
        return res.status(400).json({ error: "Invalid foRun" });
      }
      const pdfUrl = await fetchReglamentoVigenteUrl(foRun);
      if (pdfUrl) {
        return res.json({ url: pdfUrl });
      }
      return res.json({ url: null });
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener reglamento", message: err.message });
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

  // ── Auth endpoints ──

  app.post("/api/auth/register", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) return res.status(400).json({ error: "Email y contraseña son requeridos" });
      if (password.length < 6) return res.status(400).json({ error: "La contraseña debe tener al menos 6 caracteres" });
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) return res.status(400).json({ error: "Email inválido" });

      const existing = await storage.getUserByEmail(email);
      if (existing) return res.status(409).json({ error: "Ya existe una cuenta con este email" });

      const hashed = await bcrypt.hash(password, 10);
      const user = await storage.createUser({ email, password: hashed });

      const { generateToken: genEmailToken, hashToken, getTokenExpiry, sendVerificationEmail } = await import("./email-service");
      const rawVerificationToken = genEmailToken();
      await storage.updateUser(user.id, {
        verificationToken: hashToken(rawVerificationToken),
        verificationTokenExpires: getTokenExpiry(24),
      });
      const emailSent = await sendVerificationEmail(email, rawVerificationToken).catch((e) => { console.error("[Auth] Verification email error:", e); return false; });

      const token = generateToken(user.id);
      res.json({
        token,
        user: { id: user.id, email: user.email, subscriptionTier: user.subscriptionTier, emailVerified: false },
        emailVerificationSent: emailSent === true,
      });
    } catch (err: any) {
      res.status(500).json({ error: "Error al crear cuenta", message: err.message });
    }
  });

  app.get("/api/auth/verify-email", async (req, res) => {
    try {
      const { token } = req.query;
      if (!token || typeof token !== "string") return res.status(400).send("Token inválido");

      const { hashToken } = await import("./email-service");
      const user = await storage.getUserByVerificationToken(hashToken(token));
      if (!user) return res.status(400).send(renderResultPage("Error", "El enlace de verificación no es válido o ya fue utilizado.", false));

      if (user.verificationTokenExpires && new Date() > user.verificationTokenExpires) {
        return res.status(400).send(renderResultPage("Enlace Expirado", "El enlace de verificación ha expirado. Solicita uno nuevo desde la aplicación.", false));
      }

      await storage.updateUser(user.id, {
        emailVerified: true,
        verificationToken: null,
        verificationTokenExpires: null,
      });

      res.send(renderResultPage("Email Confirmado", "Tu correo electrónico ha sido verificado exitosamente. Ya puedes volver a la aplicación.", true));
    } catch (err: any) {
      res.status(500).send(renderResultPage("Error", "Ocurrió un error al verificar tu email. Intenta nuevamente.", false));
    }
  });

  app.post("/api/auth/resend-verification", authRequired, async (req: AuthRequest, res) => {
    try {
      const user = await storage.getUser(req.userId!);
      if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
      if (user.emailVerified) return res.json({ message: "El email ya está verificado" });

      const { generateToken: genEmailToken, hashToken, getTokenExpiry, sendVerificationEmail } = await import("./email-service");
      const rawVerificationToken = genEmailToken();
      await storage.updateUser(user.id, {
        verificationToken: hashToken(rawVerificationToken),
        verificationTokenExpires: getTokenExpiry(24),
      });

      const sent = await sendVerificationEmail(user.email, rawVerificationToken);
      res.json({ sent, message: sent ? "Email de verificación enviado" : "No se pudo enviar el email. Verifica la configuración." });
    } catch (err: any) {
      res.status(500).json({ error: "Error al reenviar verificación", message: err.message });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: "Email es requerido" });

      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.json({ message: "Si el email existe, recibirás un enlace para restablecer tu contraseña" });
      }

      const { generateToken: genEmailToken, hashToken, getTokenExpiry, sendPasswordResetEmail } = await import("./email-service");
      const rawResetToken = genEmailToken();
      await storage.updateUser(user.id, {
        resetToken: hashToken(rawResetToken),
        resetTokenExpires: getTokenExpiry(1),
      });

      sendPasswordResetEmail(user.email, rawResetToken).catch((e) => console.error("[Auth] Reset email error:", e));
      res.json({ message: "Si el email existe, recibirás un enlace para restablecer tu contraseña" });
    } catch (err: any) {
      res.status(500).json({ error: "Error al procesar solicitud", message: err.message });
    }
  });

  app.get("/api/auth/reset-password-page", async (req, res) => {
    try {
      const { token } = req.query;
      if (!token || typeof token !== "string") return res.status(400).send(renderResultPage("Error", "Token inválido.", false));

      const { hashToken } = await import("./email-service");
      const user = await storage.getUserByResetToken(hashToken(token));
      if (!user) return res.status(400).send(renderResultPage("Error", "El enlace de restablecimiento no es válido o ya fue utilizado.", false));

      if (user.resetTokenExpires && new Date() > user.resetTokenExpires) {
        return res.status(400).send(renderResultPage("Enlace Expirado", "El enlace ha expirado. Solicita uno nuevo desde la aplicación.", false));
      }

      res.send(renderResetPasswordForm(token));
    } catch (err: any) {
      res.status(500).send(renderResultPage("Error", "Ocurrió un error. Intenta nuevamente.", false));
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = req.body;
      if (!token || !password) return res.status(400).json({ error: "Token y nueva contraseña son requeridos" });
      if (password.length < 6) return res.status(400).json({ error: "La contraseña debe tener al menos 6 caracteres" });

      const { hashToken } = await import("./email-service");
      const user = await storage.getUserByResetToken(hashToken(token));
      if (!user) return res.status(400).json({ error: "Token inválido o ya utilizado" });

      if (user.resetTokenExpires && new Date() > user.resetTokenExpires) {
        return res.status(400).json({ error: "El enlace ha expirado. Solicita uno nuevo." });
      }

      const hashed = await bcrypt.hash(password, 10);
      await storage.updateUser(user.id, {
        password: hashed,
        resetToken: null,
        resetTokenExpires: null,
      });

      res.json({ message: "Contraseña actualizada exitosamente" });
    } catch (err: any) {
      res.status(500).json({ error: "Error al restablecer contraseña", message: err.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) return res.status(400).json({ error: "Email y contraseña son requeridos" });

      const user = await storage.getUserByEmail(email);
      if (!user) return res.status(401).json({ error: "Credenciales inválidas" });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ error: "Credenciales inválidas" });

      const token = generateToken(user.id);
      res.json({ token, user: { id: user.id, email: user.email, subscriptionTier: user.subscriptionTier, emailVerified: user.emailVerified } });
    } catch (err: any) {
      res.status(500).json({ error: "Error al iniciar sesión", message: err.message });
    }
  });

  app.get("/api/auth/me", authRequired, async (req: AuthRequest, res) => {
    try {
      const user = await storage.getUser(req.userId!);
      if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
      res.json({ id: user.id, email: user.email, subscriptionTier: user.subscriptionTier, emailVerified: user.emailVerified });
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener usuario", message: err.message });
    }
  });

  app.put("/api/auth/subscription", authRequired, async (req: AuthRequest, res) => {
    try {
      const { tier, revenuecatId } = req.body;
      if (!tier || !["basico", "pro", "asesor"].includes(tier)) {
        return res.status(400).json({ error: "Tier inválido" });
      }

      if (tier !== "basico" && revenuecatId) {
        try {
          const rcProjectId = process.env.REVENUECAT_PROJECT_ID;
          const rcApiKey = process.env.REVENUECAT_API_V2_KEY;
          if (rcProjectId && rcApiKey) {
            const rcRes = await fetch(
              `https://api.revenuecat.com/v2/projects/${rcProjectId}/customers/${revenuecatId}/active_entitlements`,
              { headers: { Authorization: `Bearer ${rcApiKey}`, "Content-Type": "application/json" } }
            );
            if (rcRes.ok) {
              const rcData = await rcRes.json() as { items?: Array<{ entitlement_id: string }> };
              const activeEntitlements = rcData.items?.map((e: any) => e.entitlement_id) || [];
              const hasAsesor = activeEntitlements.includes("asesor");
              const hasPro = activeEntitlements.includes("pro");
              const verifiedTier = hasAsesor ? "asesor" : hasPro ? "pro" : "basico";
              if (verifiedTier !== tier) {
                return res.status(403).json({ error: "Suscripción no verificada con la tienda" });
              }
            }
          }
        } catch (rcErr) {
          console.warn("[Auth] RevenueCat verification skipped:", rcErr);
        }
      }

      const updated = await storage.updateUserSubscription(req.userId!, tier, revenuecatId);
      if (!updated) return res.status(404).json({ error: "Usuario no encontrado" });
      res.json({ id: updated.id, email: updated.email, subscriptionTier: updated.subscriptionTier });
    } catch (err: any) {
      res.status(500).json({ error: "Error al actualizar suscripción", message: err.message });
    }
  });

  app.delete("/api/auth/account", authRequired, async (req: AuthRequest, res) => {
    try {
      await storage.deleteAllPortfolios(req.userId!);
      await storage.deleteUser(req.userId!);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: "Error al eliminar cuenta", message: err.message });
    }
  });

  // ── Portfolio endpoints (auth-protected) ──

  const TIER_PORTFOLIO_LIMITS: Record<string, number> = { basico: 0, pro: 2, asesor: 50 };

  app.get("/api/portfolios", authRequired, async (req: AuthRequest, res) => {
    try {
      const all = await storage.getPortfolios(req.userId!);
      const result = [];
      for (const p of all) {
        const holdings = await storage.getHoldings(p.id);
        result.push({ ...p, holdingsCount: holdings.length });
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener carteras", message: err.message });
    }
  });

  app.delete("/api/portfolios/all", authRequired, async (req: AuthRequest, res) => {
    try {
      const deleted = await storage.deleteAllPortfolios(req.userId!);
      res.json({ success: true, deleted });
    } catch (err: any) {
      res.status(500).json({ error: "Error al eliminar datos", message: err.message });
    }
  });

  app.post("/api/portfolios", authRequired, async (req: AuthRequest, res) => {
    try {
      const { name, description, inceptionDate, currency } = req.body;
      if (!name) return res.status(400).json({ error: "Nombre requerido" });

      const user = await storage.getUser(req.userId!);
      const tier = user?.subscriptionTier || "basico";
      const limit = TIER_PORTFOLIO_LIMITS[tier] ?? 0;
      const count = await storage.countPortfolios(req.userId!);
      if (count >= limit) {
        return res.status(403).json({
          error: "Límite de carteras alcanzado",
          limit,
          tier,
          message: tier === "basico"
            ? "Actualice a Pro para crear carteras"
            : tier === "pro"
            ? "Actualice a Asesor para crear más carteras (máximo 50)"
            : "Límite máximo alcanzado",
        });
      }

      const created = await storage.createPortfolio({
        name,
        description: description || null,
        inceptionDate: inceptionDate || null,
        currency: currency || "CLP",
        userId: req.userId!,
      });
      res.json(created);
    } catch (err: any) {
      res.status(500).json({ error: "Error al crear cartera", message: err.message });
    }
  });

  app.get("/api/portfolios/:id", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const holdings = await storage.getHoldings(portfolio.id);

      let data;
      data = await getFFMMData();

      const fundMap = new Map<string, any>();
      const foRunCurrencies = new Map<number, Set<string>>();
      for (const f of data) {
        fundMap.set(`${f.foRun}-${f.serie}`, f);
        if (!foRunCurrencies.has(f.foRun)) foRunCurrencies.set(f.foRun, new Set());
        foRunCurrencies.get(f.foRun)!.add(f.moneda || "CLP");
      }

      let dolarObservado: number | null = null;
      try {
        const mktPromise = getMarketData();
        const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
        const mkt = await Promise.race([mktPromise, timeoutPromise]);
        if (mkt && mkt.sections) {
          for (const sec of mkt.sections) {
            for (const q of (sec.items || sec.quotes || [])) {
              if (q.symbol === "DOLAR_OBS") { dolarObservado = q.price; break; }
            }
            if (dolarObservado) break;
          }
        }
      } catch {}

      const enrichedHoldings = [];
      let totalInvested = 0;
      let weightedTacSum = 0, weightedTacTotal = 0;
      let weightedVolSum = 0, weightedVolTotal = 0;
      let weightedRarSum = 0, weightedRarTotal = 0;
      let weightedSrriSum = 0, weightedSrriTotal = 0;
      const allocationRV: number[] = [];
      const allocationRF: number[] = [];
      const allocationOtros: number[] = [];
      const currencyAmounts = new Map<string, number>();
      const amounts: number[] = [];
      const allPaisSlices = new Map<string, number>();
      const categoryAmounts = new Map<string, number>();
      const agfAmounts = new Map<string, number>();
      const srriAmounts = new Map<string, number>();
      const allInstrumentSlices = new Map<string, number>();
      const allRiskSlices = new Map<string, number>();
      const allTopHoldings: { nombre: string; tipo: string; riesgo: string; moneda: string; pct: number; fundWeight: number; holdingKey: string }[] = [];

      const returnFields = ["rentMtd", "rent3m", "rent6m", "rentYtd", "rentNominal1a", "rentNominal3a", "rentNominal5a"] as const;

      const oldestPurchaseDate = holdings.length > 0
        ? holdings.reduce((oldest, h) => h.purchaseDate < oldest ? h.purchaseDate : oldest, holdings[0].purchaseDate)
        : null;

      const portfolioAgeDays = oldestPurchaseDate
        ? Math.floor((Date.now() - new Date(oldestPurchaseDate).getTime()) / (1000 * 60 * 60 * 24))
        : 0;

      for (const h of holdings) {
        const fundKey = `${h.foRun}-${h.serie}`;
        const fund = fundMap.get(fundKey);
        const amt = parseFloat(h.currentAmount || h.amountInvested);
        totalInvested += amt;
        amounts.push(amt);

        if (fund) {
          const serieMoneda = fund.moneda;
          const fundCurrencies = foRunCurrencies.get(h.foRun);
          const monedaFondo = serieMoneda;

          if (fund.tac != null) { weightedTacSum += fund.tac * amt; weightedTacTotal += amt; }
          if (fund.volatilidad != null) { weightedVolSum += fund.volatilidad * amt; weightedVolTotal += amt; }
          if (fund.indRarPond != null) { weightedRarSum += fund.indRarPond * amt; weightedRarTotal += amt; }
          if (fund.srri != null) { weightedSrriSum += fund.srri * amt; weightedSrriTotal += amt; }
          currencyAmounts.set(monedaFondo, (currencyAmounts.get(monedaFondo) || 0) + amt);
          categoryAmounts.set(fund.categoria, (categoryAmounts.get(fund.categoria) || 0) + amt);
          agfAmounts.set(fund.agf, (agfAmounts.get(fund.agf) || 0) + amt);
          if (fund.srri != null) {
            const srriKey = `SRRI ${fund.srri}`;
            srriAmounts.set(srriKey, (srriAmounts.get(srriKey) || 0) + amt);
          }

          const cartera = getCachedCartera(h.foRun);
          if (cartera) {
            allocationRV.push((cartera.pctRentaVariable || 0) / 100 * amt);
            allocationRF.push((cartera.pctRentaFija || 0) / 100 * amt);
            allocationOtros.push((cartera.pctOtros || 0) / 100 * amt);

            for (const s of (cartera.tipoInstrumentoBreakdown || [])) {
              allInstrumentSlices.set(s.label, (allInstrumentSlices.get(s.label) || 0) + (s.pct / 100) * amt);
            }
            for (const s of (cartera.riesgoBreakdown || [])) {
              allRiskSlices.set(s.label, (allRiskSlices.get(s.label) || 0) + (s.pct / 100) * amt);
            }
            for (const s of ((cartera as any).paisBreakdown || [])) {
              allPaisSlices.set(s.label, (allPaisSlices.get(s.label) || 0) + (s.pct / 100) * amt);
            }
            for (const th of (cartera.topHoldings || [])) {
              allTopHoldings.push({ ...th, fundWeight: amt, holdingKey: fundKey });
            }
          }

          const applicableReturn = selectApplicableReturn(fund, h.purchaseDate);

          let amountInCLP = amt;
          if (serieMoneda === "USD" && dolarObservado) {
            amountInCLP = amt * dolarObservado;
          }

          enrichedHoldings.push({
            ...h,
            nombre: fund.nombre,
            agf: fund.agf,
            categoria: fund.categoria,
            moneda: monedaFondo,
            monedaSerie: serieMoneda,
            tipoInversion: fund.tipoInversion,
            rentMtd: fund.rentMtd,
            rent3m: fund.rent3m,
            rent6m: fund.rent6m,
            rentYtd: fund.rentYtd,
            rentNominal1a: fund.rentNominal1a,
            rentNominal3a: fund.rentNominal3a,
            rentNominal5a: fund.rentNominal5a,
            tac: fund.tac,
            srri: fund.srri,
            volatilidad: fund.volatilidad,
            indRarPond: fund.indRarPond,
            patrimonio: fund.patrimonio,
            applicableReturn,
            amountInCLP,
          });
        } else {
          enrichedHoldings.push({
            ...h,
            nombre: `Fondo ${h.foRun}`, agf: "N/D", categoria: "N/D", moneda: "CLP",
            tipoInversion: "N/D",
            rentMtd: null, rent3m: null, rent6m: null, rentYtd: null,
            rentNominal1a: null, rentNominal3a: null, rentNominal5a: null,
            tac: null, srri: null, volatilidad: null, indRarPond: null,
            patrimonio: null, applicableReturn: null, amountInCLP: amt,
          });
        }
      }

      const totalInCLP = enrichedHoldings.reduce((s, eh: any) => s + (eh.amountInCLP || 0), 0);
      for (let i = 0; i < enrichedHoldings.length; i++) {
        const clpAmt = (enrichedHoldings[i] as any).amountInCLP || amounts[i];
        (enrichedHoldings[i] as any).weightPct = totalInCLP > 0 ? Math.round((clpAmt / totalInCLP) * 1000) / 10 : 0;
        (enrichedHoldings[i] as any).currentAmount = amounts[i];
      }

      const allTx = await storage.getTransactions(req.params.id);
      for (const eh of enrichedHoldings) {
        const holdingTxs = allTx.filter(t => t.holdingId === (eh as any).id);
        let unitBalance = 0;
        let hasUnits = false;
        for (const t of holdingTxs) {
          if (t.units != null) {
            hasUnits = true;
            const u = parseFloat(t.units);
            unitBalance += t.type === "buy" ? u : -u;
          }
        }
        (eh as any).availableUnits = hasUnits ? Math.max(0, unitBalance) : null;
        (eh as any).holdingUnits = (eh as any).units ? parseFloat((eh as any).units) : null;
        (eh as any).holdingValorCuota = (eh as any).valorCuota ? parseFloat((eh as any).valorCuota) : null;
      }

      let patrimonioActualizado: number | null = null;
      let posValueMap = new Map<string, number>();
      try {
        const todayStr = todayChile();
        const snap = await computePositionValues(req.params.id, todayStr, fundMap as any, true);
        if (snap.totalValue > 0) {
          patrimonioActualizado = Math.round(snap.totalValue * 100) / 100;
          for (const pos of snap.positions) {
            const key = `${pos.foRun}-${pos.serie}`;
            posValueMap.set(key, (posValueMap.get(key) || 0) + pos.valueInPortfolioCurrency);
          }
          for (let i = 0; i < enrichedHoldings.length; i++) {
            const fundKey = `${holdings[i].foRun}-${holdings[i].serie}`;
            const marketVal = posValueMap.get(fundKey) || 0;
            (enrichedHoldings[i] as any).weightPct = Math.round((marketVal / snap.totalValue) * 1000) / 10;
            (enrichedHoldings[i] as any).marketValue = Math.round(marketVal * 100) / 100;
          }
          for (const th of allTopHoldings) {
            const mktVal = posValueMap.get(th.holdingKey);
            if (mktVal != null) th.fundWeight = mktVal;
          }

          categoryAmounts.clear();
          agfAmounts.clear();
          srriAmounts.clear();
          currencyAmounts.clear();
          allInstrumentSlices.clear();
          allRiskSlices.clear();
          allPaisSlices.clear();
          weightedTacSum = 0; weightedTacTotal = 0;
          weightedVolSum = 0; weightedVolTotal = 0;
          weightedSrriSum = 0; weightedSrriTotal = 0;
          allocationRV.length = 0;
          allocationRF.length = 0;
          allocationOtros.length = 0;

          for (let i = 0; i < enrichedHoldings.length; i++) {
            const h = holdings[i];
            const fundKey = `${h.foRun}-${h.serie}`;
            const fund = fundMap.get(fundKey);
            const mv = posValueMap.get(fundKey) || 0;
            if (!fund || mv <= 0) continue;

            categoryAmounts.set(fund.categoria, (categoryAmounts.get(fund.categoria) || 0) + mv);
            agfAmounts.set(fund.agf, (agfAmounts.get(fund.agf) || 0) + mv);
            currencyAmounts.set(fund.moneda, (currencyAmounts.get(fund.moneda) || 0) + mv);
            if (fund.srri != null) {
              const srriKey = `SRRI ${fund.srri}`;
              srriAmounts.set(srriKey, (srriAmounts.get(srriKey) || 0) + mv);
            }
            if (fund.tac != null) { weightedTacSum += fund.tac * mv; weightedTacTotal += mv; }
            if (fund.volatilidad != null) { weightedVolSum += fund.volatilidad * mv; weightedVolTotal += mv; }
            if (fund.srri != null) { weightedSrriSum += fund.srri * mv; weightedSrriTotal += mv; }

            const cartera = getCachedCartera(h.foRun);
            if (cartera) {
              allocationRV.push((cartera.pctRentaVariable || 0) / 100 * mv);
              allocationRF.push((cartera.pctRentaFija || 0) / 100 * mv);
              allocationOtros.push((cartera.pctOtros || 0) / 100 * mv);
              for (const s of (cartera.tipoInstrumentoBreakdown || [])) {
                allInstrumentSlices.set(s.label, (allInstrumentSlices.get(s.label) || 0) + (s.pct / 100) * mv);
              }
              for (const s of (cartera.riesgoBreakdown || [])) {
                allRiskSlices.set(s.label, (allRiskSlices.get(s.label) || 0) + (s.pct / 100) * mv);
              }
              for (const s of ((cartera as any).paisBreakdown || [])) {
                allPaisSlices.set(s.label, (allPaisSlices.get(s.label) || 0) + (s.pct / 100) * mv);
              }
            }
          }
        }
      } catch {}

      const mvTotal = Array.from(posValueMap.values()).reduce((s, v) => s + v, 0);
      const distDenominator = mvTotal > 0 ? mvTotal : (patrimonioActualizado || totalInvested || 1);
      const weightedTac = weightedTacTotal > 0 ? Math.round((weightedTacSum / weightedTacTotal) * 100) / 100 : null;
      const consolidatedVol = weightedVolTotal > 0 ? Math.round((weightedVolSum / weightedVolTotal) * 100) / 100 : null;
      const weightedSrri = weightedSrriTotal > 0 ? Math.round((weightedSrriSum / weightedSrriTotal) * 10) / 10 : null;

      const rvSum = allocationRV.reduce((s, v) => s + v, 0);
      const rfSum = allocationRF.reduce((s, v) => s + v, 0);
      const otrosSum = allocationOtros.reduce((s, v) => s + v, 0);
      const allocSum = rvSum + rfSum + otrosSum || 1;
      const allocation = {
        rentaVariable: rvSum / allocSum,
        rentaFija: rfSum / allocSum,
        otros: otrosSum / allocSum,
      };

      const currDistTotal = Array.from(currencyAmounts.values()).reduce((s, v) => s + v, 0) || 1;
      const currencyDistribution = Array.from(currencyAmounts.entries()).map(([currency, amount]) => ({
        currency,
        amount,
        pct: Math.round((amount / currDistTotal) * 1000) / 10,
      })).sort((a, b) => b.amount - a.amount);

      const catTotal = Array.from(categoryAmounts.values()).reduce((s, v) => s + v, 0) || 1;
      const categoryDistribution = Array.from(categoryAmounts.entries()).map(([cat, amount]) => ({
        label: cat, value: amount,
        pct: Math.round((amount / catTotal) * 1000) / 10,
      })).sort((a, b) => b.value - a.value);

      const agfTotal = Array.from(agfAmounts.values()).reduce((s, v) => s + v, 0) || 1;
      const agfDistribution = Array.from(agfAmounts.entries()).map(([agf, amount]) => ({
        label: agf, value: amount,
        pct: Math.round((amount / agfTotal) * 1000) / 10,
      })).sort((a, b) => b.value - a.value);

      const srriTotal = Array.from(srriAmounts.values()).reduce((s, v) => s + v, 0) || 1;
      const srriDistribution = Array.from(srriAmounts.entries()).map(([label, amount]) => ({
        label, value: amount,
        pct: Math.round((amount / srriTotal) * 1000) / 10,
      })).sort((a, b) => {
        const aNum = parseInt(a.label.replace("SRRI ", ""));
        const bNum = parseInt(b.label.replace("SRRI ", ""));
        return aNum - bNum;
      });

      const instTotal = Array.from(allInstrumentSlices.values()).reduce((s, v) => s + v, 0) || 1;
      const instrumentDistribution = Array.from(allInstrumentSlices.entries()).map(([label, wAmt]) => ({
        label, value: wAmt,
        pct: Math.round((wAmt / instTotal) * 1000) / 10,
      })).sort((a, b) => b.value - a.value);

      const riskTotal = Array.from(allRiskSlices.values()).reduce((s, v) => s + v, 0) || 1;
      const riskDistribution = Array.from(allRiskSlices.entries()).map(([label, wAmt]) => ({
        label, value: wAmt,
        pct: Math.round((wAmt / riskTotal) * 1000) / 10,
      })).sort((a, b) => b.value - a.value);

      const paisTotal = Array.from(allPaisSlices.values()).reduce((s, v) => s + v, 0) || 1;
      const paisDistribution = Array.from(allPaisSlices.entries()).map(([label, wAmt]) => ({
        label, value: wAmt,
        pct: Math.round((wAmt / paisTotal) * 1000) / 10,
      })).sort((a, b) => b.value - a.value);

      const holdingsByName = new Map<string, { nombre: string; pct: number }>();
      for (const th of allTopHoldings) {
        const key = th.nombre;
        const weightedPct = th.pct * (th.fundWeight / distDenominator);
        if (holdingsByName.has(key)) {
          holdingsByName.get(key)!.pct += weightedPct;
        } else {
          holdingsByName.set(key, { nombre: th.nombre, pct: weightedPct });
        }
      }
      const consolidatedTopHoldings = Array.from(holdingsByName.values())
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 15)
        .map(h => ({ ...h, pct: Math.round(h.pct * 10) / 10 }));

      const weightedReturns: Record<string, number | null> = {};
      for (const period of returnFields) {
        let wSum = 0, wTotal = 0;
        for (let i = 0; i < enrichedHoldings.length; i++) {
          const val = (enrichedHoldings[i] as any)[period];
          if (val != null) { wSum += val * amounts[i]; wTotal += amounts[i]; }
        }
        weightedReturns[period] = wTotal > 0 ? Math.round((wSum / wTotal) * 100) / 100 : null;
      }

      let sinceInceptionReturn: number | null = null;
      let sinceInceptionReturnCLP: number | null = null;
      const today = todayChile();
      {
        const inceptionPromises = holdings.map(async (h, i) => {
          try {
            const result = await getCustomReturn(h.foRun, h.serie, h.purchaseDate, today);
            return result ? { returnPct: result.returnPct, amount: amounts[i], moneda: (enrichedHoldings[i] as any).moneda || "CLP", monedaSerie: (enrichedHoldings[i] as any).monedaSerie || (enrichedHoldings[i] as any).moneda || "CLP", purchaseDate: h.purchaseDate } : null;
          } catch { return null; }
        });
        const inceptionResults = await Promise.all(inceptionPromises);

        let wSum = 0, wTotal = 0;
        for (const r of inceptionResults) {
          if (r && r.returnPct != null) {
            wSum += r.returnPct * r.amount;
            wTotal += r.amount;
          }
        }
        sinceInceptionReturn = wTotal > 0 ? Math.round((wSum / wTotal) * 100) / 100 : null;

        if (dolarObservado && currencyAmounts.has("USD")) {
          const purchaseDates = inceptionResults
            .filter(r => r && r.monedaSerie === "USD")
            .map(r => r!.purchaseDate);
          let dolarMap = new Map<string, number>();
          if (purchaseDates.length > 0) {
            try { dolarMap = await getDolarForDates(purchaseDates); } catch {}
          }

          let wSumCLP = 0, wTotalCLP = 0;
          for (const r of inceptionResults) {
            if (r && r.returnPct != null) {
              if (r.monedaSerie === "USD" && dolarObservado) {
                const dolarStart = dolarMap.get(r.purchaseDate);
                if (dolarStart && dolarStart > 0) {
                  const clpReturn = ((1 + r.returnPct / 100) * (dolarObservado / dolarStart) - 1) * 100;
                  const clpAmt = r.amount * dolarObservado;
                  wSumCLP += clpReturn * clpAmt;
                  wTotalCLP += clpAmt;
                } else {
                  const clpAmt = r.amount * dolarObservado;
                  wSumCLP += r.returnPct * clpAmt;
                  wTotalCLP += clpAmt;
                }
              } else {
                wSumCLP += r.returnPct * r.amount;
                wTotalCLP += r.amount;
              }
            }
          }
          sinceInceptionReturnCLP = wTotalCLP > 0 ? Math.round((wSumCLP / wTotalCLP) * 100) / 100 : null;
        }
      }

      const applicableReturnPeriods = getApplicableReturnPeriods(portfolioAgeDays, oldestPurchaseDate);

      let totalInvestedCLP = 0;
      for (const eh of enrichedHoldings) {
        totalInvestedCLP += (eh as any).amountInCLP || 0;
      }

      const weightedReturnsCLP: Record<string, number | null> = {};
      if (dolarObservado && currencyAmounts.has("USD")) {
        const periodStartDates: Record<string, string> = {};
        const now = new Date(todayChile() + "T12:00:00");
        const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
        periodStartDates["rentMtd"] = localDateStr(lastDayPrevMonth);
        const d3m = new Date(now); d3m.setMonth(d3m.getMonth() - 3);
        periodStartDates["rent3m"] = localDateStr(d3m);
        const d6m = new Date(now); d6m.setMonth(d6m.getMonth() - 6);
        periodStartDates["rent6m"] = localDateStr(d6m);
        periodStartDates["rentYtd"] = `${now.getFullYear() - 1}-12-31`;
        const d1a = new Date(now); d1a.setFullYear(d1a.getFullYear() - 1);
        periodStartDates["rentNominal1a"] = localDateStr(d1a);
        const d3a = new Date(now); d3a.setFullYear(d3a.getFullYear() - 3);
        periodStartDates["rentNominal3a"] = localDateStr(d3a);
        const d5a = new Date(now); d5a.setFullYear(d5a.getFullYear() - 5);
        periodStartDates["rentNominal5a"] = localDateStr(d5a);

        const allDates = Object.values(periodStartDates);
        let dolarPeriodMap = new Map<string, number>();
        try { dolarPeriodMap = await getDolarForDates(allDates); } catch {}

        for (const period of returnFields) {
          let wSum = 0, wTotal = 0;
          const periodDate = periodStartDates[period];
          const dolarAtStart = periodDate ? dolarPeriodMap.get(periodDate) : null;

          for (let i = 0; i < enrichedHoldings.length; i++) {
            const eh = enrichedHoldings[i] as any;
            const val = eh[period];
            if (val == null) continue;

            if (eh.monedaSerie === "USD" && dolarAtStart && dolarAtStart > 0 && dolarObservado) {
              const clpReturn = ((1 + val / 100) * (dolarObservado / dolarAtStart) - 1) * 100;
              const clpAmt = amounts[i] * dolarObservado;
              wSum += clpReturn * clpAmt;
              wTotal += clpAmt;
            } else {
              wSum += val * amounts[i];
              wTotal += amounts[i];
            }
          }
          weightedReturnsCLP[period] = wTotal > 0 ? Math.round((wSum / wTotal) * 100) / 100 : null;
        }
      }

      let fxEffectYtd: number | null = null;
      if (dolarObservado && currencyAmounts.has("USD")) {
        try {
          const ytdStart = `${new Date(todayChile() + "T12:00:00").getFullYear() - 1}-12-31`;
          const dolarYtdMap = await getDolarForDates([ytdStart]);
          const dolarAtYtdStart = dolarYtdMap.get(ytdStart);
          if (dolarAtYtdStart && dolarAtYtdStart > 0) {
            const usdAmountCLP = currencyAmounts.get("USD") || 0;
            const usdWeight = totalInvestedCLP > 0 ? usdAmountCLP / totalInvestedCLP : 0;
            const dolarVariation = (dolarObservado / dolarAtYtdStart - 1) * 100;
            fxEffectYtd = Math.round(usdWeight * dolarVariation * 100) / 100;
          }
        } catch {}
      }

      if (dolarObservado) {
        const purchaseDatesUSD = holdings
          .filter((h, i) => (enrichedHoldings[i] as any).monedaSerie === "USD")
          .map(h => h.purchaseDate);
        if (purchaseDatesUSD.length > 0) {
          try {
            const dolarPurchaseMap = await getDolarForDates(purchaseDatesUSD);
            for (let i = 0; i < enrichedHoldings.length; i++) {
              const eh = enrichedHoldings[i] as any;
              if (eh.monedaSerie === "USD") {
                const dolarAtPurchase = dolarPurchaseMap.get(holdings[i].purchaseDate);
                if (dolarAtPurchase && dolarAtPurchase > 0) {
                  eh.fxEffect = Math.round(((dolarObservado / dolarAtPurchase) - 1) * 10000) / 100;
                }
              }
            }
          } catch {}
        }
      }

      let twr: any = null;
      try {
        twr = await calculateTWR(portfolio.id, fundMap, foRunCurrencies);
      } catch (twrErr: any) {
        console.error("TWR calculation failed in main endpoint:", twrErr.message);
      }

      let twrResponse: any = null;
      if (twr) {
        const maxChartPoints = 250;
        let chartValues = twr.dailyValues.map((d: any) => ({ date: d.date, cuota: d.cuota }));
        if (chartValues.length > maxChartPoints) {
          const step = chartValues.length / maxChartPoints;
          const sampled: typeof chartValues = [];
          for (let i = 0; i < maxChartPoints - 1; i++) {
            sampled.push(chartValues[Math.floor(i * step)]);
          }
          sampled.push(chartValues[chartValues.length - 1]);
          chartValues = sampled;
        }
        const lastDailyValue = twr.dailyValues[twr.dailyValues.length - 1];
        twrResponse = {
          available: true,
          currentCuota: twr.currentCuota,
          returns: {
            sinceInception: twr.sinceInception,
            mtd: twr.mtd,
            ytd: twr.ytd,
            m3: twr.m3,
            m6: twr.m6,
            y1: twr.y1,
            y3: twr.y3,
            y5: twr.y5,
          },
          portfolioVolatility: twr.portfolioVolatility,
          dataPoints: twr.dailyValues.length,
          lastDataDate: lastDailyValue?.date || null,
          chartValues,
        };
      }

      res.json({
        portfolio,
        holdings: enrichedHoldings,
        twr: twrResponse || { available: false },
        metrics: {
          totalInvested,
          totalInvestedCLP,
          patrimonioActualizado,
          holdingsCount: enrichedHoldings.length,
          sinceInceptionReturn,
          sinceInceptionReturnCLP,
          portfolioAgeDays,
          oldestPurchaseDate,
          consolidatedVol,
          weightedTac,
          weightedSrri,
          allocation,
          currencyDistribution,
          categoryDistribution,
          agfDistribution,
          srriDistribution,
          instrumentDistribution,
          riskDistribution,
          paisDistribution,
          consolidatedTopHoldings,
          weightedReturns,
          weightedReturnsCLP: Object.keys(weightedReturnsCLP).length > 0 ? weightedReturnsCLP : null,
          applicableReturnPeriods,
          dolarObservado,
          hasMixedCurrencies: currencyAmounts.size > 1,
          fxEffectYtd,
        },
      });
    } catch (err: any) {
      console.error("Error fetching portfolio:", err);
      res.status(500).json({ error: "Error al obtener cartera", message: err.message });
    }
  });

  app.get("/api/portfolios/:id/twr", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });

      let data;
      data = await getFFMMData();
      const fundMap = new Map<string, any>();
      const foRunCurrencies = new Map<number, Set<string>>();
      for (const f of data) {
        fundMap.set(`${f.foRun}-${f.serie}`, f);
        if (!foRunCurrencies.has(f.foRun)) foRunCurrencies.set(f.foRun, new Set());
        foRunCurrencies.get(f.foRun)!.add(f.moneda || "CLP");
      }

      const twr = await calculateTWR(req.params.id, fundMap, foRunCurrencies);
      if (!twr) return res.json({ available: false, message: "Datos insuficientes para calcular TWR" });

      const maxChartPoints = 250;
      let chartValues = twr.dailyValues.map(d => ({ date: d.date, cuota: d.cuota }));
      if (chartValues.length > maxChartPoints) {
        const step = chartValues.length / maxChartPoints;
        const sampled: typeof chartValues = [];
        for (let i = 0; i < maxChartPoints - 1; i++) {
          sampled.push(chartValues[Math.floor(i * step)]);
        }
        sampled.push(chartValues[chartValues.length - 1]);
        chartValues = sampled;
      }

      res.json({
        available: true,
        currentCuota: twr.currentCuota,
        returns: {
          sinceInception: twr.sinceInception,
          mtd: twr.mtd,
          ytd: twr.ytd,
          m3: twr.m3,
          m6: twr.m6,
          y1: twr.y1,
          y3: twr.y3,
          y5: twr.y5,
        },
        portfolioVolatility: twr.portfolioVolatility,
        dataPoints: twr.dailyValues.length,
        chartValues,
        auditLog: twr.auditLog,
      });
    } catch (err: any) {
      console.error("Error calculating TWR:", err);
      res.status(500).json({ error: "Error al calcular TWR", message: err.message });
    }
  });

  app.put("/api/portfolios/:id", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const { name, description, inceptionDate, currency } = req.body;
      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (inceptionDate !== undefined) updateData.inceptionDate = inceptionDate;
      if (currency !== undefined) updateData.currency = currency;
      const updated = await storage.updatePortfolio(req.params.id, updateData);
      if (!updated) return res.status(404).json({ error: "Cartera no encontrada" });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: "Error al actualizar cartera", message: err.message });
    }
  });

  app.delete("/api/portfolios/:id", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const deleted = await storage.deletePortfolio(req.params.id);
      if (!deleted) return res.status(404).json({ error: "Cartera no encontrada" });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: "Error al eliminar cartera", message: err.message });
    }
  });

  app.get("/api/valor-cuota/:foRun/day-price", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      const { serie, date } = req.query as { serie: string; date: string };
      if (!serie || !date) return res.status(400).json({ error: "serie y date son requeridos" });

      const extendedFrom = (() => {
        const d = new Date(date + "T12:00:00");
        d.setDate(d.getDate() - 10);
        return localDateStr(d);
      })();

      let series: Awaited<ReturnType<typeof getValorCuota>> = [];
      try {
        series = await getValorCuota(foRun, serie, date, date);
      } catch {
        series = [];
      }

      if (series.length === 0 || series[0].days.length === 0) {
        let extended: typeof series = [];
        try {
          extended = await getValorCuota(foRun, serie, extendedFrom, date);
        } catch {
          extended = [];
        }
        if (extended.length === 0 || extended[0].days.length === 0) {
          return res.status(404).json({ error: "No se encontró valor cuota para la fecha indicada. Si es fin de semana o feriado, intente con el día hábil anterior." });
        }
        const lastDay = extended[0].days[extended[0].days.length - 1];
        return res.json({ price: lastDay.price, date: lastDay.date, serie: extended[0].serieName });
      }
      const day = series[0].days[series[0].days.length - 1];
      res.json({ price: day.price, date: day.date, serie: series[0].serieName });
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener valor cuota", message: err.message });
    }
  });

  app.post("/api/portfolios/:id/holdings", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const { foRun, serie, purchaseDate, amountInvested, units, valorCuota, notes } = req.body;
      if (!foRun || !serie || !purchaseDate) {
        return res.status(400).json({ error: "foRun, serie y purchaseDate son requeridos" });
      }
      const parsedFoRun = parseInt(foRun, 10);

      let computedAmount: number;
      let computedUnits: string | null = null;
      let computedVC: string | null = null;

      if (units != null && valorCuota != null) {
        computedUnits = String(units);
        computedVC = String(valorCuota);
        computedAmount = parseFloat(computedUnits) * parseFloat(computedVC);
      } else if (amountInvested != null) {
        computedAmount = parseFloat(String(amountInvested));
      } else {
        return res.status(400).json({ error: "Se requiere units+valorCuota o amountInvested" });
      }

      let fundCurrency = "CLP";
      try {
        let data;
        data = await getFFMMData();
        const fundKey = `${parsedFoRun}-${serie}`;
        const fund = data.find((f: any) => `${f.foRun}-${f.serie}` === fundKey);
        if (fund) fundCurrency = fund.moneda || "CLP";
      } catch {}

      let exchangeRate: string | null = null;
      if (fundCurrency === "USD") {
        try {
          const dolarMap = await getDolarForDates([purchaseDate]);
          const dolarAtDate = dolarMap.get(purchaseDate);
          if (dolarAtDate && dolarAtDate > 0) {
            exchangeRate = String(dolarAtDate);
          }
        } catch {}
      }

      const holding = await storage.addHolding({
        portfolioId: req.params.id,
        foRun: parsedFoRun,
        serie,
        purchaseDate,
        amountInvested: String(computedAmount),
        units: computedUnits,
        valorCuota: computedVC,
        notes: notes || null,
      });
      await storage.addTransaction({
        portfolioId: req.params.id,
        holdingId: holding.id,
        type: "buy",
        foRun: parsedFoRun,
        serie,
        date: purchaseDate,
        amount: String(computedAmount),
        units: computedUnits,
        valorCuota: computedVC,
        currency: fundCurrency,
        exchangeRate,
        notes: notes || null,
      });
      res.json(holding);
    } catch (err: any) {
      res.status(500).json({ error: "Error al agregar fondo", message: err.message });
    }
  });

  app.delete("/api/portfolios/:id/holdings/:holdingId", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const deleted = await storage.removeHolding(req.params.holdingId);
      if (!deleted) return res.status(404).json({ error: "Fondo no encontrado en cartera" });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: "Error al eliminar fondo", message: err.message });
    }
  });

  app.post("/api/portfolios/:id/holdings/:holdingId/redeem", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });
      const { amount, units, valorCuota, date, notes } = req.body;
      if (!date) {
        return res.status(400).json({ error: "date es requerido" });
      }

      const holding = await storage.getHolding(req.params.holdingId);
      if (!holding) return res.status(404).json({ error: "Fondo no encontrado" });
      if (holding.portfolioId !== req.params.id) return res.status(400).json({ error: "Holding no pertenece a esta cartera" });

      let redeemAmount: number;
      let redeemUnits: string | null = null;
      let redeemVC: string | null = null;

      if (units != null && valorCuota != null) {
        redeemUnits = String(units);
        redeemVC = String(valorCuota);
        redeemAmount = parseFloat(redeemUnits) * parseFloat(redeemVC);
      } else if (amount != null) {
        redeemAmount = parseFloat(String(amount));
      } else {
        return res.status(400).json({ error: "Se requiere units+valorCuota o amount" });
      }

      const currentAmt = parseFloat(holding.currentAmount || holding.amountInvested);
      if (redeemAmount <= 0 || redeemAmount > currentAmt * 1.005) {
        return res.status(400).json({ error: `Monto inválido. Máximo rescatable: ${currentAmt}` });
      }

      const newAmount = Math.max(0, currentAmt - redeemAmount);

      let fundCurrency = "CLP";
      let exchangeRate: string | null = null;
      try {
        let fdata;
        fdata = await getFFMMData();
        const fund = fdata.find((f: any) => f.foRun === holding.foRun && f.serie === holding.serie);
        if (fund) fundCurrency = fund.moneda || "CLP";
        if (fundCurrency === "USD") {
          const dolarMap = await getDolarForDates([date]);
          const dolarAtDate = dolarMap.get(date);
          if (dolarAtDate && dolarAtDate > 0) exchangeRate = String(dolarAtDate);
        }
      } catch {}

      await storage.addTransaction({
        portfolioId: req.params.id,
        holdingId: holding.id,
        type: "sell",
        foRun: holding.foRun,
        serie: holding.serie,
        date,
        amount: String(redeemAmount),
        units: redeemUnits,
        valorCuota: redeemVC,
        currency: fundCurrency,
        exchangeRate,
        notes: notes || null,
      });

      if (newAmount <= 0.01) {
        await storage.removeHolding(holding.id);
        res.json({ success: true, fullRedemption: true, redeemed: redeemAmount });
      } else {
        await storage.updateHoldingAmount(holding.id, String(newAmount));
        res.json({ success: true, fullRedemption: false, redeemed: redeemAmount, remaining: newAmount });
      }
    } catch (err: any) {
      res.status(500).json({ error: "Error al rescatar fondo", message: err.message });
    }
  });

  app.get("/api/portfolios/:id/transactions", authRequired, async (req: AuthRequest, res) => {
    try {
      const portfolio = await storage.getPortfolio(req.params.id);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });
      if (portfolio.userId !== req.userId) return res.status(403).json({ error: "Sin acceso a esta cartera" });

      const fromDate = req.query.from as string | undefined;
      const toDate = req.query.to as string | undefined;
      const transactions = await storage.getTransactions(req.params.id, fromDate, toDate);

      let data;
      data = await getFFMMData();
      const fundMap = new Map<number, string>();
      const fundMonedaMap = new Map<string, string>();
      for (const f of data) {
        if (!fundMap.has(f.foRun)) fundMap.set(f.foRun, f.nombre);
        fundMonedaMap.set(`${f.foRun}-${f.serie}`, f.moneda || "CLP");
      }

      const portfolioCurrency = portfolio.currency || "CLP";
      const txDates = transactions.map(t => t.date);
      let dolarByDate = new Map<string, number>();
      if (portfolioCurrency !== "CLP" || txDates.length > 0) {
        try {
          dolarByDate = await getDolarForDates(txDates);
        } catch {}
      }

      const enriched = transactions.map(t => {
        const txAmt = parseFloat(t.amount);
        const txMoneda = t.currency || fundMonedaMap.get(`${t.foRun}-${t.serie}`) || "CLP";
        let amountInPortfolioCurrency = txAmt;

        if (txMoneda !== portfolioCurrency) {
          const fx = dolarByDate.get(t.date) || (t as any).exchangeRate;
          if (fx && fx > 0) {
            if (txMoneda === "CLP" && portfolioCurrency === "USD") amountInPortfolioCurrency = txAmt / fx;
            else if (txMoneda === "USD" && portfolioCurrency === "CLP") amountInPortfolioCurrency = txAmt * fx;
          }
        }

        return {
          ...t,
          nombre: fundMap.get(t.foRun) || `Fondo ${t.foRun}`,
          moneda: txMoneda,
          amountInPortfolioCurrency: Math.round(amountInPortfolioCurrency * 100) / 100,
          portfolioCurrency,
        };
      });

      res.json(enriched);
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener transacciones", message: err.message });
    }
  });

  app.get("/api/valor-cuota/:foRun", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      if (isNaN(foRun)) return res.status(400).json({ error: "foRun inválido" });

      const serie = (req.query.serie as string) || null;
      const fromDate = req.query.from as string;
      const toDate = req.query.to as string;

      if (!fromDate || !toDate) {
        return res.status(400).json({ error: "Parámetros 'from' y 'to' requeridos (YYYY-MM-DD)" });
      }

      const result = await getValorCuota(foRun, serie, fromDate, toDate);
      res.json({ foRun, serie, fromDate, toDate, series: result });
    } catch (err: any) {
      console.error("[API] Error valor cuota:", err.message);
      res.status(500).json({ error: "Error al obtener valor cuota", message: err.message });
    }
  });

  app.get("/api/valor-cuota/:foRun/return", async (req, res) => {
    try {
      const foRun = parseInt(req.params.foRun, 10);
      if (isNaN(foRun)) return res.status(400).json({ error: "foRun inválido" });

      const serie = req.query.serie as string;
      const fromDate = req.query.from as string;
      const toDate = req.query.to as string;

      if (!serie || !fromDate || !toDate) {
        return res.status(400).json({ error: "Parámetros 'serie', 'from' y 'to' requeridos" });
      }

      const result = await getCustomReturn(foRun, serie, fromDate, toDate);
      if (!result) {
        return res.status(404).json({ error: "No se encontraron datos para el rango solicitado" });
      }

      res.json(result);
    } catch (err: any) {
      console.error("[API] Error return calculation:", err.message);
      res.status(500).json({ error: "Error al calcular rentabilidad", message: err.message });
    }
  });

  app.get("/api/dolar-historico", async (req, res) => {
    try {
      const fromDate = req.query.from as string;
      const toDate = req.query.to as string;

      if (!fromDate || !toDate) {
        return res.status(400).json({ error: "Parámetros 'from' y 'to' requeridos (YYYY-MM-DD)" });
      }

      const data = await getDolarHistorico(fromDate, toDate);
      res.json({ fromDate, toDate, count: data.length, data });
    } catch (err: any) {
      console.error("[API] Error dólar histórico:", err.message);
      res.status(500).json({ error: "Error al obtener dólar histórico", message: err.message });
    }
  });

  app.post("/api/portfolio-custom-returns", async (req, res) => {
    try {
      const { portfolioId, fromDate, toDate } = req.body;

      if (!portfolioId || !fromDate || !toDate) {
        return res.status(400).json({ error: "portfolioId, fromDate y toDate requeridos" });
      }

      const portfolio = await storage.getPortfolio(portfolioId);
      if (!portfolio) return res.status(404).json({ error: "Cartera no encontrada" });

      const holdings = await storage.getHoldings(portfolio.id);
      if (holdings.length === 0) return res.json({ holdings: [], consolidated: null, periodSummary: null });

      const auditLog: string[] = [];
      auditLog.push(`=== CUSTOM RETURNS ${fromDate} → ${toDate} ===`);

      let data;
      data = await getFFMMData();
      const fundMap = new Map<string, any>();
      const foRunCurrencies2 = new Map<number, Set<string>>();
      const fundMonedaMap2 = new Map<string, string>();
      for (const f of data) {
        fundMap.set(`${f.foRun}-${f.serie}`, f);
        fundMonedaMap2.set(`${f.foRun}-${f.serie}`, f.moneda || "CLP");
        if (!foRunCurrencies2.has(f.foRun)) foRunCurrencies2.set(f.foRun, new Set());
        foRunCurrencies2.get(f.foRun)!.add(f.moneda || "CLP");
      }

      const needsTPlus1Route = (portfolio.currency || "CLP") === "CLP" && holdings.some(h => {
        const fund = fundMap.get(`${h.foRun}-${h.serie}`);
        return (fund?.moneda || "CLP") === "USD";
      });
      const fxEndDate = needsTPlus1Route
        ? new Date(new Date(toDate + "T12:00:00").getTime() + 7 * 86400000).toISOString().split("T")[0]
        : toDate;
      const dolarData = await getDolarHistorico(fromDate, fxEndDate);

      const transactions = await storage.getTransactions(portfolioId, fromDate, toDate);
      const portfolioCurrency = portfolio.currency || "CLP";
      const txDates2 = transactions.map(t => t.date);
      let dolarByTxDate = new Map<string, number>();
      if (txDates2.length > 0) {
        try { dolarByTxDate = await getDolarForDates(txDates2); } catch {}
      }

      let flujosAportes = 0;
      let flujosRescates = 0;
      for (const tx of transactions) {
        const txAmt = parseFloat(tx.amount);
        const txMoneda = tx.currency || fundMonedaMap2.get(`${tx.foRun}-${tx.serie}`) || "CLP";
        let converted = txAmt;
        if (txMoneda !== portfolioCurrency) {
          const fx = dolarByTxDate.get(tx.date) || (tx as any).exchangeRate;
          if (fx && fx > 0) {
            if (txMoneda === "CLP" && portfolioCurrency === "USD") converted = txAmt / fx;
            else if (txMoneda === "USD" && portfolioCurrency === "CLP") converted = txAmt * fx;
          }
        }
        if (tx.type === "buy") flujosAportes += converted;
        else if (tx.type === "sell") flujosRescates += converted;
      }
      const flujosNetos = flujosAportes - flujosRescates;
      auditLog.push(`Flows (${portfolioCurrency}): aportes=${flujosAportes.toFixed(2)} rescates=${flujosRescates.toFixed(2)} netos=${flujosNetos.toFixed(2)}`);
      const dolarStart = findClosestDolar(dolarData, fromDate);
      let dolarEnd = findClosestDolar(dolarData, toDate);
      if (needsTPlus1Route) {
        const fwdRates = dolarData
          .filter(d => d.fecha > toDate && d.valor > 0)
          .sort((a, b) => a.fecha.localeCompare(b.fecha));
        if (fwdRates.length > 0) {
          const diffMs = new Date(fwdRates[0].fecha).getTime() - new Date(toDate).getTime();
          if (diffMs <= 7 * 86400000) {
            dolarEnd = fwdRates[0];
            auditLog.push(`T+1 FX: using dólar ${fwdRates[0].fecha} = ${fwdRates[0].valor} (next biz day after ${toDate})`);
          }
        }
      }

      const [snapStart, snapEnd] = await Promise.all([
        computePositionValues(portfolioId, fromDate, fundMap, false),
        computePositionValues(portfolioId, toDate, fundMap, true),
      ]);

      const patrimonioInicial = snapStart.totalValue;
      const patrimonioFinal = snapEnd.totalValue;
      auditLog.push(`Patrimonio Inicial (market value ${fromDate}): ${patrimonioInicial.toFixed(2)}`);
      auditLog.push(`Patrimonio Final (market value ${toDate}): ${patrimonioFinal.toFixed(2)}`);
      for (const l of snapStart.auditLog) auditLog.push(`[PI] ${l}`);
      for (const l of snapEnd.auditLog) auditLog.push(`[PF] ${l}`);

      const rentabilidadNeta = patrimonioInicial > 0
        ? Math.round(((patrimonioFinal - patrimonioInicial - flujosNetos) / patrimonioInicial) * 10000) / 100
        : null;
      auditLog.push(`Rentabilidad neta = (${patrimonioFinal.toFixed(2)} - ${patrimonioInicial.toFixed(2)} - ${flujosNetos.toFixed(2)}) / ${patrimonioInicial.toFixed(2)} = ${rentabilidadNeta?.toFixed(2) ?? "N/A"}%`);

      const startValueByFund = new Map<string, number>();
      for (const pos of snapStart.positions) {
        const key = `${pos.foRun}-${pos.serie}`;
        startValueByFund.set(key, (startValueByFund.get(key) || 0) + pos.valueInPortfolioCurrency);
      }

      const holdingResults: any[] = [];

      const dailyAttr = await computeDailyAttribution(portfolioId, fromDate, toDate, fundMap);
      for (const l of dailyAttr.auditLog) auditLog.push(l);

      for (const h of holdings) {
        const fundKey = `${h.foRun}-${h.serie}`;
        const fund = fundMap.get(fundKey);
        const serieMoneda2 = fund?.moneda || "CLP";

        const posStartValue = startValueByFund.get(fundKey) || 0;
        const weightPct = patrimonioInicial > 0 ? posStartValue / patrimonioInicial : 0;
        const dailyContrib = dailyAttr.fundContributions.get(fundKey) || 0;

        try {
          const returnData = await getCustomReturn(h.foRun, h.serie, fromDate, toDate);

          if (returnData) {
            let returnCLP: number | null = null;
            let fxEffect: number | null = null;
            if (serieMoneda2 === "USD" && dolarStart && dolarEnd) {
              const startCLP = returnData.startPrice * dolarStart.valor;
              const endCLP = returnData.endPrice * dolarEnd.valor;
              returnCLP = calculateReturn(startCLP, endCLP);
              fxEffect = returnCLP - returnData.returnPct;
            }

            auditLog.push(`${fundKey}: w=${(weightPct * 100).toFixed(1)}% r_local=${returnData.returnPct.toFixed(2)}%` +
              (fxEffect != null ? ` r_clp=${returnCLP!.toFixed(2)}%` : "") +
              ` C_daily=${dailyContrib.toFixed(4)}pp`);

            holdingResults.push({
              holdingId: h.id,
              foRun: h.foRun,
              serie: h.serie,
              nombre: fund?.nombre || `Fondo ${h.foRun}`,
              moneda: serieMoneda2,
              amountInvested: Math.round(posStartValue * 100) / 100,
              fromDate: returnData.fromDate,
              toDate: returnData.toDate,
              startPrice: returnData.startPrice,
              endPrice: returnData.endPrice,
              returnPct: returnData.returnPct,
              returnCLP,
              fxEffect,
              weightPct: Math.round(weightPct * 1000) / 10,
              contribution: Math.round(dailyContrib * 10000) / 10000,
              contributionAsset: Math.round(dailyContrib * 10000) / 10000,
              fxContribution: 0,
            });
          } else {
            holdingResults.push({
              holdingId: h.id, foRun: h.foRun, serie: h.serie,
              nombre: fund?.nombre || `Fondo ${h.foRun}`,
              moneda: serieMoneda2,
              amountInvested: Math.round(posStartValue * 100) / 100,
              fromDate, toDate,
              startPrice: null, endPrice: null,
              returnPct: null, returnCLP: null,
              fxEffect: null,
              weightPct: Math.round(weightPct * 1000) / 10,
              contribution: 0, contributionAsset: 0, fxContribution: 0,
            });
          }
        } catch (err) {
          console.warn(`[CustomReturn] Error for ${fundKey}: ${(err as Error).message}`);
          holdingResults.push({
            holdingId: h.id, foRun: h.foRun, serie: h.serie,
            nombre: fund?.nombre || `Fondo ${h.foRun}`,
            moneda: serieMoneda2,
            amountInvested: Math.round(posStartValue * 100) / 100,
            fromDate, toDate,
            startPrice: null, endPrice: null,
            returnPct: null, returnCLP: null,
            fxEffect: null,
            weightPct: Math.round(weightPct * 1000) / 10,
            contribution: 0, contributionAsset: 0, fxContribution: 0,
          });
        }
      }

      const sumLocalContributionsRaw = Array.from(dailyAttr.fundContributions.values()).reduce((s, v) => s + v, 0);
      const fxContributionRaw = dailyAttr.fxContribution;
      const portfolioReturnRaw = dailyAttr.portfolioReturn;
      const portfolioReturn = Math.round(portfolioReturnRaw * 10000) / 10000;
      const assetContributionFinal = Math.round(sumLocalContributionsRaw * 10000) / 10000;
      const fxContributionDaily = Math.round((portfolioReturn - assetContributionFinal) * 10000) / 10000;

      let twrCustomReturn: number | null = null;
      try {
        const twr = await calculateTWR(portfolioId, fundMap, foRunCurrencies2);
        if (twr && twr.dailyValues.length > 0) {
          const baseEntry = [...twr.dailyValues].filter(d => d.date <= fromDate).pop();
          const baseCuota = baseEntry?.cuota ?? null;
          const endDay = [...twr.dailyValues].reverse().find(d => d.date <= toDate);
          if (baseCuota && baseCuota > 0 && endDay) {
            twrCustomReturn = Math.round(((endDay.cuota / baseCuota) - 1) * 10000) / 100;
          }
        }
      } catch {}

      auditLog.push(`--- VERIFICATION ---`);
      auditLog.push(`Σ C_local_i (raw) = ${sumLocalContributionsRaw.toFixed(8)}%`);
      auditLog.push(`FX_Contribution (raw) = ${fxContributionRaw.toFixed(8)}%`);
      auditLog.push(`Σ total (raw) = ${(sumLocalContributionsRaw + fxContributionRaw).toFixed(8)}%`);
      auditLog.push(`Portfolio return (raw) = ${portfolioReturnRaw.toFixed(8)}%`);
      auditLog.push(`Residual (raw) = ${(sumLocalContributionsRaw + fxContributionRaw - portfolioReturnRaw).toFixed(10)}%`);
      auditLog.push(`API: asset=${assetContributionFinal} fx=${fxContributionDaily} sum=${assetContributionFinal + fxContributionDaily} ret=${portfolioReturn}`);
      auditLog.push(`TWR custom return: ${twrCustomReturn?.toFixed(2) ?? "N/A"}%`);
      auditLog.push(`Rentabilidad neta (patrimonio-based) = ${rentabilidadNeta?.toFixed(2) ?? "N/A"}%`);

      res.json({
        portfolioId,
        fromDate,
        toDate,
        holdings: holdingResults,
        consolidated: {
          returnPct: portfolioReturn,
          returnCLPPct: portfolioReturn,
          twrReturnPct: twrCustomReturn,
          totalInvested: Math.round(patrimonioInicial * 100) / 100,
          holdingsWithData: holdingResults.filter((h: any) => h.returnPct != null).length,
          totalHoldings: holdingResults.length,
          fxContribution: fxContributionDaily,
          assetContribution: assetContributionFinal,
        },
        periodSummary: {
          patrimonioInicial: Math.round(patrimonioInicial * 100) / 100,
          patrimonioFinal: Math.round(patrimonioFinal * 100) / 100,
          flujosAportes: Math.round(flujosAportes * 100) / 100,
          flujosRescates: Math.round(flujosRescates * 100) / 100,
          flujosNetos: Math.round(flujosNetos * 100) / 100,
          rentabilidadNeta,
          transacciones: transactions.length,
        },
        dolar: {
          start: dolarStart,
          end: dolarEnd,
          variacion: dolarStart && dolarEnd ? calculateReturn(dolarStart.valor, dolarEnd.valor) : null,
        },
        auditLog,
      });
    } catch (err: any) {
      console.error("[API] Error custom returns:", err.message);
      res.status(500).json({ error: "Error al calcular rentabilidades personalizadas", message: err.message });
    }
  });

  const chatDailyUsage = new Map<string, { count: number; date: string }>();
  const CHAT_DAILY_LIMIT_PRO = 5;

  app.post("/api/chat", authRequired, requireTier("pro", "asesor"), async (req: AuthRequest, res, next) => {
    if (req.userTier === "pro") {
      const today = new Date().toISOString().slice(0, 10);
      const usage = chatDailyUsage.get(req.userId!);
      if (usage && usage.date === today) {
        if (usage.count >= CHAT_DAILY_LIMIT_PRO) {
          return res.status(429).json({
            error: "Límite diario alcanzado",
            message: `Ha alcanzado el límite de ${CHAT_DAILY_LIMIT_PRO} consultas diarias. Actualice a Asesor para consultas ilimitadas.`,
            limit: CHAT_DAILY_LIMIT_PRO,
            used: usage.count,
          });
        }
        usage.count++;
      } else {
        chatDailyUsage.set(req.userId!, { count: 1, date: today });
      }
    }
    handleChatStream(req, res, next);
  });

  app.get("/api/chat/usage", authRequired, async (req: AuthRequest, res) => {
    const { storage } = await import("./storage");
    const user = await storage.getUser(req.userId!);
    const tier = user?.subscriptionTier || "basico";
    const today = new Date().toISOString().slice(0, 10);
    const usage = chatDailyUsage.get(req.userId!);
    const used = (usage && usage.date === today) ? usage.count : 0;
    res.json({ used, limit: tier === "asesor" ? null : CHAT_DAILY_LIMIT_PRO });
  });

  const fiCache = new Map<string, { data: any; ts: number }>();
  const FI_CACHE_TTL = 60 * 60 * 1000;
  const FI_CACHE_MAX = 100;

  function fiCacheCleanup() {
    const now = Date.now();
    for (const [key, entry] of fiCache) {
      if (now - entry.ts > FI_CACHE_TTL) fiCache.delete(key);
    }
    if (fiCache.size > FI_CACHE_MAX) {
      const sorted = [...fiCache.entries()].sort((a, b) => a[1].ts - b[1].ts);
      const toRemove = sorted.slice(0, fiCache.size - FI_CACHE_MAX);
      for (const [key] of toRemove) fiCache.delete(key);
    }
  }

  app.get("/api/fi-portfolio/:rut", authRequired, requireTier("pro", "asesor"), async (req: AuthRequest, res) => {
    const rut = req.params.rut;
    try {
      fiCacheCleanup();
      const cached = fiCache.get(rut);
      if (cached && Date.now() - cached.ts < FI_CACHE_TTL) {
        return res.json(cached.data);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);

      const response = await fetch(`https://FI-API.replit.app/portfolio/${rut}`, {
        signal: controller.signal,
        headers: { "Accept": "application/json" },
      });
      clearTimeout(timeout);

      if (response.status === 404) {
        return res.status(404).json({ error: "Fondo no encontrado", rut });
      }
      if (!response.ok) {
        return res.status(502).json({ error: "Error en la API de FI", status: response.status });
      }

      const data = await response.json();
      fiCache.set(rut, { data, ts: Date.now() });
      res.json(data);
    } catch (err: any) {
      console.error(`[FI-API] Error fetching portfolio ${rut}:`, err.message);
      res.status(503).json({ error: "Datos no disponibles temporalmente", message: err.message });
    }
  });

  app.get("/api/fi-funds", async (_req, res) => {
    try {
      const funds = getFIFunds();
      const status = getFIScanStatus();

      const fundsWithVC = funds.filter((f: any) =>
        f.series && f.series.length > 0 && f.series.some((s: any) => s.valor_cuota != null && s.valor_cuota > 0)
      );

      res.json({
        funds: fundsWithVC,
        total: fundsWithVC.length,
        scanning: status.scanning,
        lastScan: status.lastScan ? new Date(status.lastScan).toISOString() : null,
      });
    } catch (err: any) {
      res.status(500).json({ error: "Error al obtener fondos de inversión", message: err.message });
    }
  });

  app.get("/api/fi-ranking", async (_req, res) => {
    try {
      const funds = getFIFunds();
      const fundsWithVC = funds.filter((f: any) =>
        f.series && f.series.length > 0 && f.series.some((s: any) => s.valor_cuota != null && s.valor_cuota > 0)
      );
      const returnsCount = await fetchAllFIReturns();
      const ranking = buildFIRanking(fundsWithVC);
      res.json({ funds: ranking, total: ranking.length, returnsLoaded: returnsCount });
    } catch (err: any) {
      console.error("[API] Error fi-ranking:", err.message);
      res.status(500).json({ error: "Error al obtener ranking FI", message: err.message });
    }
  });

  app.get("/api/fi-returns/:rut", authRequired, requireTier("pro", "asesor"), async (req: AuthRequest, res) => {
    const rut = req.params.rut;
    try {
      let ret = getFIReturnsByRut(rut);
      if (!ret) {
        ret = await fetchReturnsForRut(rut);
      }
      if (!ret) {
        return res.json({ rut, series: [], updatedAt: null });
      }
      res.json(ret);
    } catch (err: any) {
      console.error(`[FI-Returns] Error fetching returns for ${rut}:`, err.message);
      res.status(500).json({ error: "Error al obtener rentabilidades", message: err.message });
    }
  });

  app.post("/api/fi-funds/refresh", async (_req, res) => {
    if (isScanInProgress()) {
      return res.json({ status: "fetch_in_progress", message: "Actualización en curso" });
    }
    scanAllFIFunds().catch((err) => console.error("[FI-Fetch] Refresh failed:", err.message));
    res.json({ status: "started", message: "Actualización iniciada" });
  });

  app.get("/api/fi-dividendos/:rut", authRequired, requireTier("pro", "asesor"), async (req: AuthRequest, res) => {
    const rut = req.params.rut;
    const numericRut = rut.indexOf("-") > 0 ? rut.substring(0, rut.indexOf("-")) : rut;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      const response = await fetch(`https://FI-API.replit.app/dividendos?rut=${numericRut}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      clearTimeout(timeout);
      if (!response.ok) {
        return res.json({ rut, dividends: [] });
      }
      const data = await response.json();
      const fundData = data.funds?.[numericRut];
      res.json({
        rut,
        name: fundData?.name || "",
        dividends: fundData?.dividends || [],
      });
    } catch (err: any) {
      console.error(`[FI-API] Error fetching dividendos ${rut}:`, err.message);
      res.json({ rut, dividends: [] });
    }
  });

  app.get("/api/fi-health", async (_req, res) => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch("https://FI-API.replit.app/health", { signal: controller.signal });
      clearTimeout(timeout);
      const data = await response.json();
      res.json(data);
    } catch (err: any) {
      res.status(503).json({ error: "API FI no disponible", message: err.message });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
