import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { PORTALS, manifestPathForPortal, iconPathForPortal } from "../pwaManifest";
import {
  IOS_SPLASH_SIZES,
  PORTAL_SPLASH_KEYS,
  getPortalSplash,
  splashImagePath,
  splashMediaQuery,
  statusBarStyleForColor,
  type PortalSplashKey,
  type PortalSplashSettings,
} from "../portalSplash";

// حقن رابط manifest الخاص بالبوابة من الخادم مباشرة في HTML — هذا هو الإصلاح
// الجذري لمشكلة فتح الاختصار على صفحة الهبوط: المتصفح يقرأ manifest عند أول
// تحميل للصفحة قبل تنفيذ أي جافاسكريبت، لذا يجب أن يكون الرابط صحيحاً في
// الاستجابة الأولى من الخادم وليس عبر تحديث لاحق في الواجهة.
export function portalFromRequestPath(reqPath: string): string | null {
  if (reqPath === "/customer" || reqPath.startsWith("/customer/")) return "customer";
  if (reqPath === "/driver" || reqPath.startsWith("/driver/")) return "driver";
  if (reqPath === "/masdar-pos" || reqPath.startsWith("/masdar-pos/")) return "masdarpos";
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

/**
 * وسوم شاشة بداية iOS: صورة مطابقة لمقاس كل جهاز (طولي/عرضي).
 * iOS لا يقرأ manifest عند الإضافة للشاشة الرئيسية، فبدون هذه الوسوم يظهر
 * وميض أبيض عند إقلاع التطبيق بدل شاشة بداية شبيهة بالتطبيقات الأصلية.
 */
export function buildAppleSplashLinks(portal: PortalSplashKey): string {
  return IOS_SPLASH_SIZES.map(
    (size) =>
      `<link rel="apple-touch-startup-image" media="${splashMediaQuery(size)}" href="${splashImagePath(portal, size)}" />`,
  ).join("");
}

export function injectPortalManifest(
  html: string,
  reqPath: string,
  splash?: PortalSplashSettings | null,
): string {
  const portal = portalFromRequestPath(reqPath);
  if (!portal) return html;
  const config = PORTALS[portal];
  let out = html.replace(
    'href="/manifest.webmanifest"',
    `href="${manifestPathForPortal(portal)}"`,
  );
  // iOS لا يقرأ manifest عند الإضافة للشاشة الرئيسية، بل يستخدم هذا الوسم للاسم
  if (config) {
    // لون شاشة البداية: إعداد الإدارة المخصص إن وُجد، وإلا لون البوابة الافتراضي
    const splashColor = splash?.color ?? config.themeColor;
    const splashBg = splash?.backgroundColor ?? config.backgroundColor;
    out = out.replace(
      /<meta name="apple-mobile-web-app-title" content="[^"]*" \/>/,
      `<meta name="apple-mobile-web-app-title" content="${config.shortName}" />`,
    );
    out = out.replace(
      /<meta name="theme-color" content="[^"]*" \/>/,
      `<meta name="theme-color" content="${splashColor}" />`,
    );
    // iOS يستخدم apple-touch-icon كأيقونة الاختصار — نحقن أيقونة البوابة المميزة
    out = out.replace(
      /<link rel="apple-touch-icon" href="[^"]*" \/>/,
      `<link rel="apple-touch-icon" href="${splash?.logoUrl || iconPathForPortal(portal)}" />`,
    );
    // لون خلفية أوّلي يطابق شاشة بداية البوابة لتقليل الوميض الأبيض عند الإقلاع
    out = out.replace(
      /<meta name="portal-splash-color" content="[^"]*" \/>/,
      `<meta name="portal-splash-color" content="${splashColor}" />`,
    );
    out = out.replace(
      /<style id="portal-boot-bg">[\s\S]*?<\/style>/,
      `<style id="portal-boot-bg">html,body,#root{background:${splashBg};}</style>`,
    );
    // شريط الحالة: فاتح على الألوان الداكنة والعكس
    out = out.replace(
      /<meta name="apple-mobile-web-app-status-bar-style" content="[^"]*" \/>/,
      `<meta name="apple-mobile-web-app-status-bar-style" content="${statusBarStyleForColor(splashColor)}" />`,
    );
    // صور شاشة البداية لأجهزة iOS
    if ((PORTAL_SPLASH_KEYS as readonly string[]).includes(portal)) {
      out = out.replace(
        '<style id="portal-boot-bg">',
        `${buildAppleSplashLinks(portal as PortalSplashKey)}<style id="portal-boot-bg">`,
      );
    }
  }
  return out;
}

/** نسخة غير متزامنة تقرأ إعدادات شاشة البداية المخصّصة من قاعدة البيانات */
export async function injectPortalManifestAsync(
  html: string,
  reqPath: string,
): Promise<string> {
  const portal = portalFromRequestPath(reqPath);
  if (!portal) return html;
  let splash: PortalSplashSettings | null = null;
  if ((PORTAL_SPLASH_KEYS as readonly string[]).includes(portal)) {
    try {
      splash = await getPortalSplash(portal as PortalSplashKey);
    } catch {
      splash = null;
    }
  }
  return injectPortalManifest(html, reqPath, splash);
}

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  // vite أداة تطوير؛ لا نحمّلها في الإنتاج حتى لا يحتاجها خادم التشغيل.
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configFile: path.resolve(import.meta.dirname, "../..", "vite.config.ts"),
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
      const withManifest = await injectPortalManifestAsync(page, reqPath);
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
  app.use("*", async (req, res) => {
    const indexPath = path.resolve(distPath, "index.html");
    let html: string;
    try {
      html = await fs.promises.readFile(indexPath, "utf-8");
    } catch {
      return res.sendFile(indexPath);
    }
    const reqPath = (req.originalUrl || "/").split("?")[0];
    const injected = await injectPortalManifestAsync(html, reqPath);
    res.status(200).set({ "Content-Type": "text/html" }).end(injected);
  });
}
