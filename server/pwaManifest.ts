import type { Express, Request, Response } from "express";
import * as db from "./db";

/**
 * manifest ديناميكي + أيقونة تثبيت ديناميكية:
 * عند رفع شعار مخصص من الإعدادات (app_logo_url) يُستخدم كأيقونة التثبيت على
 * الشاشة الرئيسية (أندرويد عبر manifest، وiOS عبر apple-touch-icon)،
 * مع السقوط إلى الأيقونات الافتراضية عند عدم وجود شعار.
 */

async function getLogoUrl(): Promise<string | null> {
  try {
    const raw = await db.getAppSetting("app_logo_url");
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

// إعدادات كل بوابة: start_url مخصص حتى يفتح التطبيق المثبَّت على بوابة المستخدم
// مباشرة (العميل → /customer، المندوب → /driver، الإدارة → /admin)
const PORTALS: Record<
  string,
  { startUrl: string; name: string; shortName: string }
> = {
  customer: {
    startUrl: "/customer",
    name: "مصدر — بوابة العملاء",
    shortName: "مصدر عملاء",
  },
  driver: {
    startUrl: "/driver",
    name: "مصدر — بوابة المندوب",
    shortName: "مصدر مندوب",
  },
  admin: {
    startUrl: "/admin",
    name: "مصدر — لوحة الإدارة",
    shortName: "مصدر إدارة",
  },
};

export function registerPwaRoutes(app: Express) {
  // manifest ديناميكي — يجب تسجيله قبل static/Vite حتى يتقدّم على الملف الثابت
  app.get("/manifest.webmanifest", async (req: Request, res: Response) => {
    const logoUrl = await getLogoUrl();
    const portalKey = typeof req.query.portal === "string" ? req.query.portal : "";
    const portal = PORTALS[portalKey] ?? null;
    const icons = logoUrl
      ? [
          { src: "/app-icon?s=192", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/app-icon?s=512", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ]
      : [
          { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ];
    res
      .set("Content-Type", "application/manifest+json")
      .set("Cache-Control", "no-cache")
      .json({
        // id مميز لكل بوابة حتى يعامل المتصفح كل بوابة كتطبيق مستقل قابل للتثبيت
        id: portal ? portal.startUrl : "/",
        name: portal ? portal.name : "مصدر نظام التوصيل المتكامل",
        short_name: portal ? portal.shortName : "مصدر",
        description: "مصدر نظام التوصيل المتكامل — إدارة الطلبات والتوصيل",
        start_url: portal ? portal.startUrl : "/",
        display: "standalone",
        dir: "rtl",
        lang: "ar",
        background_color: "#f0f9ff",
        theme_color: "#0ea5e9",
        icons,
      });
  });

  // أيقونة التطبيق: تعيد الشعار المرفوع (بأي صيغة) أو الأيقونة الافتراضية
  app.get("/app-icon", async (req: Request, res: Response) => {
    const logoUrl = await getLogoUrl();
    if (!logoUrl) {
      const size = req.query.s === "512" ? "512" : "192";
      return res.redirect(302, `/pwa-icon-${size}.png`);
    }
    try {
      const upstream = await fetch(logoUrl);
      if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
      const contentType = upstream.headers.get("content-type") || "image/png";
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res
        .set("Content-Type", contentType)
        .set("Cache-Control", "public, max-age=300")
        .send(buffer);
    } catch {
      const size = req.query.s === "512" ? "512" : "192";
      res.redirect(302, `/pwa-icon-${size}.png`);
    }
  });
}
