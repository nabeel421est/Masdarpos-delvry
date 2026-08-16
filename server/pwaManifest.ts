import type { Express, Request, Response } from "express";
import * as db from "./db";
import { getPortalSplash, PORTAL_SPLASH_KEYS, type PortalSplashKey } from "./portalSplash";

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

// إعدادات كل بوابة: start_url + scope مخصصان حتى يفتح التطبيق المثبَّت على
// صفحة دخول البوابة مباشرة (العميل → /customer، المندوب → /driver،
// الإدارة → /admin) ولا يرتد إلى صفحة الهبوط.
// ملاحظة مهمة: يُقدَّم لكل بوابة manifest على *مسار مستقل* وليس عبر query
// string، لأن كروم يستخدم رابط الـ manifest نفسه كهوية للتطبيق القابل للتثبيت؛
// اختلاف الـ query وحده كان يجعل المتصفح يعيد استخدام تطبيق الهبوط المثبَّت
// مسبقاً ويفتح `/` بدل مسار البوابة.
export type PortalConfig = {
  key: string;
  startUrl: string;
  scope: string;
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  /** أيقونة مميزة لهذه البوابة (تُستخدم على الشاشة الرئيسية للتمييز البصري) */
  icon: string;
  /** اختصارات سريعة تظهر عند الضغط المطوّل على أيقونة التطبيق */
  shortcuts?: Array<{ name: string; shortName: string; description: string; url: string }>;
};

// أيقونات البوابات (مولّدة ومخزّنة في أصول المشروع — تبقى مع عمر المشروع)
export const PORTAL_ICONS = {
  customer: "/manus-storage/portal-icon-customer-v2_49646f91.png",
  driver: "/manus-storage/portal-icon-driver-v2_f6fc08dc.png",
  admin: "/manus-storage/portal-icon-admin-v2_1222e28f.png",
  masdarpos: "/manus-storage/portal-icon-admin-v2_1222e28f.png",
} as const;

export const PORTALS: Record<string, PortalConfig> = {
  customer: {
    key: "customer",
    startUrl: "/customer",
    scope: "/customer",
    name: "مصدر سوبرماركت",
    shortName: "مصدر سوبرماركت",
    description: "مصدر سوبرماركت — تسوّق واطلب توصيلك وتابع حالة طلبك",
    themeColor: "#7c3aed",
    backgroundColor: "#faf5ff",
    icon: PORTAL_ICONS.customer,
    shortcuts: [
      {
        name: "المتجر",
        shortName: "المتجر",
        description: "تصفّح أصناف المتجر وأضفها إلى السلة",
        url: "/customer?tab=store",
      },
      {
        name: "تتبع طلبي",
        shortName: "تتبع طلبي",
        description: "تابع حالة طلبك الحالي لحظة بلحظة",
        url: "/customer?tab=track",
      },
      {
        name: "طلب جديد",
        shortName: "طلب جديد",
        description: "أنشئ طلب توصيل جديد",
        url: "/customer?tab=new",
      },
    ],
  },
  driver: {
    key: "driver",
    startUrl: "/driver",
    scope: "/driver",
    name: "مصدر مناديب",
    shortName: "مصدر مناديب",
    description: "مصدر مناديب — استقبال الطلبات وتحديث مراحل التوصيل",
    themeColor: "#f97316",
    backgroundColor: "#fff7ed",
    icon: PORTAL_ICONS.driver,
  },
  admin: {
    key: "admin",
    startUrl: "/admin",
    scope: "/",
    name: "مصدر الادارة",
    shortName: "مصدر الادارة",
    description: "مصدر الادارة — إدارة الطلبات والمناديب والعملاء والتقارير",
    themeColor: "#0284c7",
    backgroundColor: "#f0f9ff",
    icon: PORTAL_ICONS.admin,
  },
  masdarpos: {
    key: "masdarpos",
    startUrl: "/masdar-pos",
    scope: "/masdar-pos",
    name: "masdarPos",
    shortName: "masdarPos",
    description: "masdarPos — بوابة جوال لتشغيل نقطة البيع وإدارة المبيعات",
    themeColor: "#216596",
    backgroundColor: "#f4f7f9",
    icon: PORTAL_ICONS.masdarpos,
    shortcuts: [
      {
        name: "تشغيل نقطة البيع",
        shortName: "نقطة البيع",
        description: "افتح شاشة تشغيل نقطة البيع",
        url: "/masdar-pos/register",
      },
      {
        name: "مبيعات نقطة البيع",
        shortName: "المبيعات",
        description: "راجع تقارير مبيعات نقطة البيع",
        url: "/masdar-pos/sales",
      },
    ],
  },
};

// مسار ملف manifest المستقل لكل بوابة
export function manifestPathForPortal(portalKey: string | null): string {
  return portalKey && PORTALS[portalKey]
    ? `/manifest-${portalKey}.webmanifest`
    : "/manifest.webmanifest";
}

// أيقونة التثبيت المناسبة لكل بوابة (تُستخدم أيضاً في وسم apple-touch-icon)
export function iconPathForPortal(portalKey: string | null): string {
  const portal = portalKey ? PORTALS[portalKey] : null;
  return portal ? portal.icon : "/app-icon?s=192";
}

export function registerPwaRoutes(app: Express) {
  // manifest ديناميكي — يجب تسجيله قبل static/Vite حتى يتقدّم على الملف الثابت.
  // يخدم مسار الهبوط `/manifest.webmanifest` ومسارات البوابات المستقلة
  // `/manifest-<portal>.webmanifest`.
  const serveManifest = async (req: Request, res: Response) => {
    const logoUrl = await getLogoUrl();
    // مصدر البوابة: مسار الملف المستقل أولاً، مع دعم query القديم للتوافق الخلفي
    const fromPath = /^\/manifest-([a-z0-9-]+)\.webmanifest$/.exec(req.path)?.[1] ?? "";
    const fromQuery = typeof req.query.portal === "string" ? req.query.portal : "";
    const portal = PORTALS[fromPath] ?? PORTALS[fromQuery] ?? null;
    // إعدادات شاشة البداية المخصّصة من لوحة الإدارة (لون + شعار) — إن وُجدت
    const splash =
      portal && (PORTAL_SPLASH_KEYS as readonly string[]).includes(portal.key)
        ? await getPortalSplash(portal.key as PortalSplashKey)
        : null;
    // أولوية الأيقونات:
    // 1) شعار مرفوع من الإعدادات (إن وُجد) — يبقى خياراً للعلامة التجارية
    // 2) أيقونة البوابة المميزة (عملاء/مناديب/إدارة) لتمييزها على الشاشة الرئيسية
    // 3) الأيقونة الافتراضية للنظام
    // شعار شاشة البداية المخصّص يتقدّم على أيقونة البوابة المولّدة
    const portalIcon = splash?.logoUrl || (portal ? portal.icon : null);
    const icons: Array<{ src: string; sizes: string; type: string; purpose: string }> = [];
    if (logoUrl) {
      icons.push(
        { src: "/app-icon?s=192", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/app-icon?s=512", sizes: "512x512", type: "image/png", purpose: "any" },
      );
    }
    if (portalIcon) {
      icons.push(
        { src: portalIcon, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: portalIcon, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: portalIcon, sizes: "512x512", type: "image/png", purpose: "maskable" },
      );
    }
    icons.push(
      { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    );
    res
      .set("Content-Type", "application/manifest+json")
      .set("Cache-Control", "no-cache")
      .json({
        // id مميز لكل بوابة حتى يعامل المتصفح كل بوابة كتطبيق مستقل قابل للتثبيت
        id: portal ? `${portal.startUrl}?app=${portal.key}` : "/",
        name: portal ? portal.name : "مصدر نظام التوصيل المتكامل",
        short_name: portal ? portal.shortName : "مصدر",
        description: portal
          ? portal.description
          : "مصدر نظام التوصيل المتكامل — إدارة الطلبات والتوصيل",
        start_url: portal ? portal.startUrl : "/",
        // scope يمنع ارتداد التطبيق المثبَّت إلى صفحة الهبوط
        scope: portal ? portal.scope : "/",
        display: "standalone",
        dir: "rtl",
        lang: "ar",
        background_color: splash?.backgroundColor ?? (portal ? portal.backgroundColor : "#f0f9ff"),
        theme_color: splash?.color ?? (portal ? portal.themeColor : "#0ea5e9"),
        icons,
        // اختصارات سريعة عند الضغط المطوّل على أيقونة التطبيق
        ...(portal?.shortcuts
          ? {
              shortcuts: portal.shortcuts.map((s) => ({
                name: s.name,
                short_name: s.shortName,
                description: s.description,
                url: s.url,
                icons: [
                  {
                    src: splash?.logoUrl || portal.icon,
                    sizes: "192x192",
                    type: "image/png",
                  },
                ],
              })),
            }
          : {}),
      });
  };

  app.get("/manifest.webmanifest", serveManifest);
  app.get("/manifest-:portal.webmanifest", serveManifest);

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
