import express from "express";
import type { Request, Response, NextFunction } from "express";
import compression from "compression";
import { registerRoutes, prefetchAllCarteras } from "./routes";
import { startScheduler } from "./ffmm-fetcher";
import { initFIFetcher } from "./fi-fetcher";
import { initFIReturns } from "./fi-returns-calculator";
import http from "http";

import * as fs from "fs";
import * as path from "path";

const app = express();
const log = console.log;

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

function setupCors(app: express.Application) {
  app.use((req, res, next) => {
    const origins = new Set<string>();

    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}:5000`);
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}:8099`);
    }

    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }

    const origin = req.header("origin");

    // Allow localhost origins for Expo web development (any port)
    const isLocalhost =
      origin?.startsWith("http://localhost:") ||
      origin?.startsWith("http://127.0.0.1:");

    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
      res.header("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }

    next();
  });
}

function setupBodyParsing(app: express.Application) {
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );

  app.use(express.urlencoded({ extended: false }));
}

function setupRequestLogging(app: express.Application) {
  app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    let capturedJsonResponse: Record<string, unknown> | undefined = undefined;

    const originalResJson = res.json;
    res.json = function (bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };

    res.on("finish", () => {
      if (!path.startsWith("/api")) return;

      const duration = Date.now() - start;

      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    });

    next();
  });
}

function getAppName(): string {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}

function proxyToMetro(req: Request, res: Response) {
  const metroPort = process.env.METRO_PORT || "8099";
  const options: http.RequestOptions = {
    hostname: "127.0.0.1",
    port: parseInt(metroPort),
    path: req.originalUrl,
    method: req.method,
    headers: { ...req.headers, host: `127.0.0.1:${metroPort}` },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on("error", (err) => {
    log(`[Metro-Proxy] Error: ${err.message}`);
    res.status(502).json({ error: "Metro dev server not reachable" });
  });

  req.pipe(proxyReq, { end: true });
}

function proxyManifestWithRewrite(req: Request, res: Response) {
  const metroPort = process.env.METRO_PORT || "8099";
  const options: http.RequestOptions = {
    hostname: "127.0.0.1",
    port: parseInt(metroPort),
    path: req.originalUrl,
    method: req.method,
    headers: { ...req.headers, host: `127.0.0.1:${metroPort}` },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    const chunks: Buffer[] = [];
    proxyRes.on("data", (chunk: Buffer) => chunks.push(chunk));
    proxyRes.on("end", () => {
      let body = Buffer.concat(chunks).toString("utf-8");
      try {
        const manifest = JSON.parse(body);
        const replitDomain = process.env.REPLIT_DEV_DOMAIN;
        const backendPort = process.env.PORT || "5000";
        const publicHost = replitDomain ? `${replitDomain}:${backendPort}` : null;

        if (publicHost) {
          if (manifest.launchAsset?.url) {
            manifest.launchAsset.url = manifest.launchAsset.url
              .replace(`${replitDomain}/`, `${publicHost}/`)
              .replace(`${replitDomain}:${metroPort}/`, `${publicHost}/`);
          }
          if (manifest.extra?.expoClient) {
            manifest.extra.expoClient.hostUri = publicHost;
          }
          if (manifest.extra?.expoGo) {
            manifest.extra.expoGo.debuggerHost = publicHost;
          }
          const rewriteUrls = (obj: Record<string, unknown>) => {
            for (const key in obj) {
              if (typeof obj[key] === "string" && (obj[key] as string).includes(`${replitDomain}/`)) {
                obj[key] = (obj[key] as string)
                  .replace(`${replitDomain}/`, `${publicHost}/`)
                  .replace(`${replitDomain}:${metroPort}/`, `${publicHost}/`);
              } else if (typeof obj[key] === "object" && obj[key] !== null) {
                rewriteUrls(obj[key] as Record<string, unknown>);
              }
            }
          };
          rewriteUrls(manifest);
        }
        body = JSON.stringify(manifest);
      } catch {
      }

      const headers = { ...proxyRes.headers };
      delete headers["content-length"];
      headers["content-length"] = Buffer.byteLength(body).toString();
      res.writeHead(proxyRes.statusCode || 200, headers);
      res.end(body);
    });
  });

  proxyReq.on("error", (err) => {
    log(`[Metro-Proxy] Manifest error: ${err.message}`);
    res.status(502).json({ error: "Metro dev server not reachable" });
  });

  req.pipe(proxyReq, { end: true });
}

function serveExpoManifest(platform: string, req: Request, res: Response) {
  if (process.env.NODE_ENV === "development") {
    return proxyManifestWithRewrite(req, res);
  }

  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json",
  );

  if (!fs.existsSync(manifestPath)) {
    return res
      .status(404)
      .json({ error: `Manifest not found for platform: ${platform}` });
  }

  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");

  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}

function serveLandingPage({
  req,
  res,
  landingPageTemplate,
  appName,
}: {
  req: Request;
  res: Response;
  landingPageTemplate: string;
  appName: string;
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;

  log(`baseUrl`, baseUrl);
  log(`expsUrl`, expsUrl);

  const html = landingPageTemplate
    .replace(/BASE_URL_PLACEHOLDER/g, baseUrl)
    .replace(/EXPS_URL_PLACEHOLDER/g, expsUrl)
    .replace(/APP_NAME_PLACEHOLDER/g, appName);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}

function serveLegalPage(_req: Request, res: Response, page: "privacy" | "terms", appName: string) {
  const title = page === "privacy" ? "Política de Privacidad" : "Términos de Uso";
  const content = page === "privacy"
    ? `<p>Altrus respeta su privacidad. Esta aplicación requiere una cuenta con email y contraseña para personalizar la experiencia del usuario.</p>
<p><strong>Datos almacenados:</strong> Email de registro, carteras de inversión creadas voluntariamente (nombres de cartera, fondos seleccionados, montos y fechas de transacciones). Estos datos se guardan en un servidor seguro.</p>
<p><strong>Datos NO recopilados:</strong> No recopilamos nombre real, teléfono, ubicación, identificadores del dispositivo ni ningún otro dato personal más allá del email. No utilizamos cookies de seguimiento, analytics de terceros ni herramientas de perfilamiento.</p>
<p><strong>Asistente de IA:</strong> La aplicación incluye un asistente conversacional impulsado por OpenAI. Las consultas se envían a los servidores de OpenAI para generar respuestas. No se envían datos personales identificables; solo el texto de su consulta y el contexto financiero público necesario. OpenAI no utiliza estos datos para entrenar sus modelos.</p>
<p><strong>Compartición de datos:</strong> No compartimos, vendemos ni transferimos datos a terceros. Los datos financieros mostrados provienen de fuentes públicas oficiales.</p>
<p><strong>Seguridad:</strong> Los datos se transmiten mediante conexiones cifradas (HTTPS/TLS). Las contraseñas se almacenan con hash seguro (bcrypt). El almacenamiento en servidor utiliza bases de datos con acceso restringido.</p>
<p><strong>Eliminación de datos:</strong> Puede eliminar su cuenta y todos los datos asociados en cualquier momento desde la sección "Mi Cuenta" dentro de la aplicación.</p>
<p><strong>Suscripciones:</strong> Los pagos de suscripción se procesan a través de Apple App Store o Google Play. Altrus no almacena información de tarjetas de crédito ni datos de pago.</p>
<p>Ley N° 19.628 sobre Protección de la Vida Privada: Esta aplicación cumple con el marco regulatorio chileno de protección de datos.</p>
<p>Última actualización: 7 de marzo de 2026.</p>`
    : `<p>Altrus es una herramienta informativa y educativa. Al utilizar esta aplicación, usted acepta los siguientes términos:</p>
<p><strong>1. Propósito informativo:</strong> La información presentada es de carácter referencial. No constituye una oferta, solicitud, recomendación ni asesoría de inversión en los términos de la Ley N° 18.045 de Mercado de Valores ni de la Ley N° 20.712 de Fondos Mutuos.</p>
<p><strong>2. No somos entidad regulada:</strong> Altrus no es una administradora de fondos mutuos, corredora de bolsa, agente de valores ni entidad regulada por la Comisión para el Mercado Financiero (CMF).</p>
<p><strong>3. Riesgo de inversión:</strong> Las rentabilidades pasadas no garantizan rentabilidades futuras. Los fondos mutuos no son depósitos, no cuentan con garantía estatal, y su valor puede subir o bajar según condiciones de mercado.</p>
<p><strong>4. Responsabilidad del usuario:</strong> Las decisiones de inversión son responsabilidad exclusiva del usuario. Se recomienda consultar con un asesor financiero debidamente inscrito en el Registro de Asesores de la CMF antes de invertir.</p>
<p><strong>5. Precisión de datos:</strong> No garantizamos la exactitud, completitud ni oportunidad de los datos. Para información oficial, consulte directamente las fuentes primarias.</p>
<p><strong>6. Disponibilidad:</strong> No garantizamos la disponibilidad ininterrumpida del servicio.</p>
<p><strong>7. Suscripciones:</strong> Las suscripciones se facturan mensualmente a través de Apple App Store o Google Play. La suscripción se renueva automáticamente a menos que se desactive al menos 24 horas antes del fin del período actual. Puede gestionar sus suscripciones desde la configuración de su tienda de aplicaciones.</p>
<p>Normativa aplicable: Ley N° 18.045, Ley N° 20.712, DL N° 3.538, NCG N° 311 CMF, Ley N° 19.628.</p>`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title} - ${appName}</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin:0;padding:32px 20px;background:#fff;color:#222;line-height:1.7}
.wrap{max-width:640px;margin:0 auto}
h1{font-size:24px;font-weight:600;margin:0 0 8px;color:#0A1628}
.back{display:inline-block;margin-bottom:16px;color:#1B3A4B;text-decoration:none;font-size:14px}
.back:hover{text-decoration:underline}
p{font-size:14px;margin:0 0 12px;color:#334155}
strong{color:#1E293B}
.footer{margin-top:32px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#94A3B8;text-align:center}
@media(prefers-color-scheme:dark){body{background:#0A1628;color:#E2E8F0}h1{color:#F8FAFC}p{color:#CBD5E1}strong{color:#F1F5F9}.footer{border-color:#1E2D45;color:#475569}.back{color:#1B3A4B}}
</style>
</head>
<body>
<div class="wrap">
<a href="/" class="back">&larr; ${appName}</a>
<h1>${title}</h1>
${content}
<div class="footer">&copy; ${new Date().getFullYear()} ${appName}. Todos los derechos reservados.</div>
</div>
</body>
</html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}

function configureExpoAndLanding(app: express.Application) {
  const templatePath = path.resolve(
    process.cwd(),
    "server",
    "templates",
    "landing-page.html",
  );
  const landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
  const appName = getAppName();

  log("Serving static Expo files with dynamic manifest routing");

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      return next();
    }

    if (req.path === "/privacy" || req.path === "/terms") {
      return serveLegalPage(req, res, req.path === "/privacy" ? "privacy" : "terms", appName);
    }

    if (req.path === "/landing") {
      return serveLandingPage({
        req,
        res,
        landingPageTemplate,
        appName,
      });
    }

    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, req, res);
    }

    if (process.env.NODE_ENV === "development") {
      return proxyToMetro(req, res);
    }

    if (req.path === "/") {
      return serveLandingPage({
        req,
        res,
        landingPageTemplate,
        appName,
      });
    }

    next();
  });

  app.use("/assets", express.static(path.resolve(process.cwd(), "assets")));
  app.use(express.static(path.resolve(process.cwd(), "static-build")));

  log("Expo routing: Checking expo-platform header on / and /manifest");
}

function setupErrorHandler(app: express.Application) {
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const error = err as {
      status?: number;
      statusCode?: number;
      message?: string;
    };

    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });
}

(async () => {
  setupCors(app);
  app.use(compression());
  setupBodyParsing(app);
  setupRequestLogging(app);

  configureExpoAndLanding(app);

  const server = await registerRoutes(app);

  setupErrorHandler(app);

  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`express server serving on port ${port}`);

      if (process.env.NODE_ENV !== "production" && port !== 3000) {
        const server2 = http.createServer(app);
        server2.on("error", (err: any) => {
          if (err.code === "EADDRINUSE") {
            log(`port 3000 already in use, skipping preview alias`);
          }
        });
        server2.listen({ port: 3000, host: "0.0.0.0" }, () => {
          log(`express server also serving on port 3000 (preview)`);
        });
      }

      setImmediate(() => {
        startScheduler();
        setTimeout(() => {
          prefetchAllCarteras().catch(err => {
            console.error("[Startup] Background cartera prefetch error:", err.message);
          });
        }, 5000);
        setTimeout(() => {
          initFIFetcher();
          initFIReturns();
        }, 8000);
      });
    },
  );
})();
