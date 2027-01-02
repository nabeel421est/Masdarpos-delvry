import "dotenv/config";
import { startInternalScheduler } from "../internalScheduler";
import { startSmartlifeSync } from "../smartlife/sync";
import { startDriverAlerts } from "../driverOrderAlerts";
import compression from "compression";
import express from "express";
import { createServer } from "http";
import { monitorEventLoopDelay } from "node:perf_hooks";
import fs from "node:fs";
import net from "net";
import path from "node:path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerGithubLoginRoutes } from "../githubLogin";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import {
  archiveOldOrdersHandler,
  sendDueBroadcastsHandler,
  whatsappHealthCheckHandler,
} from "../scheduledHandlers";
import { registerPwaRoutes } from "../pwaManifest";
import { registerSplashRoutes } from "../portalSplash";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { tapWebhookHandler } from "../tapWebhook";
import { stripeWebhookHandler } from "../stripeWebhook";
import * as db from "../db";
import { registerUpdateManifestRoute } from "../updateManifest";
import { registerExternalApiRoutes } from "../externalApi";
import { registerMcpRoutes } from "../mcpServer";
import { registerUpdateCheckRoute } from "../updateCheck";
import { startWhatsAppConnectionSupervisor } from "../whatsappService";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Defensive HTTP headers: avoid framework fingerprinting and common browser-side attacks.
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=(self)"
    );
    if (process.env.NODE_ENV === "production") {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains"
      );
    }
    next();
  });

  // The cashier loads the whole catalogue (about 5 MB of JSON for 5,000 products).
  app.use(compression());

  // Unauthenticated readiness endpoint. The version is the commit that the
  // package was built from, read at startup, so an updater can tell whether
  // the new code is the one that is running.
  const versionFile = path.resolve(import.meta.dirname, "..", "version.txt");
  const version = fs.existsSync(versionFile)
    ? fs.readFileSync(versionFile, "utf8").trim()
    : undefined;
  // Longest time that other work, or the host, held up every request in the last minute.
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  let lastMinuteMs = 0;
  setInterval(() => {
    lastMinuteMs = Math.round(delay.max / 1e6);
    delay.reset();
  }, 60_000).unref();
  app.get("/healthz", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    // Uptime and memory show whether the host keeps restarting the program.
    res.status(200).json({ ok: true, version, pid: process.pid, uptime: Math.round(process.uptime()), memoryMb: Math.round(process.memoryUsage().rss / 1048576), cpuSeconds: Math.round(process.cpuUsage().user / 1e6 + process.cpuUsage().system / 1e6), slowestMs: { thisMinute: Math.round(delay.max / 1e6), lastMinute: lastMinuteMs } });
  });

  registerUpdateCheckRoute(app);

  // Tap must receive a limited raw JSON body before the broader application parser.
  app.post(
    "/api/tap/webhook",
    express.raw({ type: "application/json", limit: "32kb" }),
    tapWebhookHandler
  );
  // Stripe requires the untouched request body for signature verification.
  app.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    stripeWebhookHandler
  );
  // Apple Pay domain association is supplied by Tap and kept outside source control.
  app.get(
    "/.well-known/apple-developer-merchantid-domain-association",
    async (_req, res) => {
      const association = (
        (await db
          .getAppSetting("tap_apple_pay_domain_association")
          .catch(() => null)) ||
        process.env.TAP_APPLE_PAY_DOMAIN_ASSOCIATION ||
        ""
      ).trim();
      if (!association) {
        res
          .status(404)
          .type("text/plain")
          .send("Apple Pay domain association is not configured");
        return;
      }
      res.status(200).type("text/plain").send(association);
    }
  );
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerGithubLoginRoutes(app);
  // manifest وأيقونة تثبيت ديناميكية (الشعار المخصص) — قبل Vite/static
  registerPwaRoutes(app);
  // صور شاشة البداية لأجهزة iOS (apple-touch-startup-image) — قبل Vite/static
  registerSplashRoutes(app);
  registerUpdateManifestRoute(app);
  registerExternalApiRoutes(app);
  registerMcpRoutes(app);
  // معالجات المهام المجدولة (Heartbeat) — يجب تسجيلها قبل Vite/static fallthrough
  app.post("/api/scheduled/archiveOldOrders", archiveOldOrdersHandler);
  app.post("/api/scheduled/sendDueBroadcasts", sendDueBroadcastsHandler);
  app.post("/api/scheduled/whatsappHealthCheck", whatsappHealthCheckHandler);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  // في الإنتاج يحدد المستضيف المنفذ، فلا ننتقل إلى منفذ آخر بصمت.
  const port =
    process.env.NODE_ENV === "production"
      ? preferredPort
      : await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    // Reserved Hosting process is persistent; keep the WhatsApp session
    // self-healing even when no administrator page is open.
    startWhatsAppConnectionSupervisor();
    startInternalScheduler();
    startSmartlifeSync();
    startDriverAlerts();
  });
}

startServer().catch(console.error);
