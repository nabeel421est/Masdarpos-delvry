import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";
import { PORTALS, manifestPathForPortal, iconPathForPortal } from "../pwaManifest";

// حقن رابط manifest الخاص بالبوابة من الخادم مباشرة في HTML — هذا هو الإصلاح
// الجذري لمشكلة فتح الاختصار على صفحة الهبوط: المتصفح يقرأ manifest عند أول
// تحميل للصفحة قبل تنفيذ أي جافاسكريبت، لذا يجب أن يكون الرابط صحيحاً في
// الاستجابة الأولى من الخادم وليس عبر تحديث لاحق في الواجهة.
export function portalFromRequestPath(reqPath: string): string | null {
  if (reqPath === "/customer" || reqPath.startsWith("/customer/")) return "customer";
  if (reqPath === "/driver" || reqPath.startsWith("/driver/")) return "driver";
  const adminPrefixes = [
    "/admin",
    "/dashboard",
    "/orders",
    "/drivers",
    "/customers",
    "/reports",
    "/settings",
    "/supervisor",
  ];
  if (
    adminPrefixes.some((p) => reqPath === p || reqPath.startsWith(`${p}/`))
  )
    return "admin";
  return null;
}

export function injectPortalManifest(html: string, reqPath: string): string {
  const portal = portalFromRequestPath(reqPath);
  if (!portal) return html;
  const config = PORTALS[portal];
  let out = html.replace(
    'href="/manifest.webmanifest"',
    `href="${manifestPathForPortal(portal)}"`,
  );
  // iOS لا يقرأ manifest عند الإضافة للشاشة الرئيسية، بل يستخدم هذا الوسم للاسم
  if (config) {
    out = out.replace(
      /<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/,
      `<meta name="apple-mobile-web-app-title" content="${config.shortName}" />`,
    );
    out = out.replace(
      /<meta name="theme-color" content="[^"]*" \/>/,
      `<meta name="theme-color" content="${config.themeColor}" />`,
    );
    // iOS يستخدم apple-touch-icon كأيقونة الاختصار — نحقن أيقونة البوابة المميزة
    out = out.replace(
      /<link rel="apple-touch-icon" href="[^"]*" \/>/,
      `<link rel="apple-touch-icon" href="${iconPathForPortal(portal)}" />`,
    );
    // لون خلفية أوّلي يطابق شاشة بداية البوابة لتقليل الوميض الأبيض عند الإقلاع
    out = out.replace(
      /<meta name="portal-splash-color" content="[^"]*" \/>/,
      `<meta name="portal-splash-color" content="${config.themeColor}" />`,
    );
    out = out.replace(
      /<style id="portal-boot-bg">[\s\S]*?<\/style>/,
      `<style id="portal-boot-bg">html,body,#root{background:${config.backgroundColor};}</style>`,
    );
  }
  return out;
}

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      const reqPath = (req.originalUrl || "/").split("?")[0];
      const withManifest = injectPortalManifest(page, reqPath);
      res.status(200).set({ "Content-Type": "text/html" }).end(withManifest);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("*", (req, res) => {
    const indexPath = path.resolve(distPath, "index.html");
    fs.readFile(indexPath, "utf-8", (err, html) => {
      if (err) return res.sendFile(indexPath);
      const reqPath = (req.originalUrl || "/").split("?")[0];
      res
        .status(200)
        .set({ "Content-Type": "text/html" })
        .end(injectPortalManifest(html, reqPath));
    });
  });
}
