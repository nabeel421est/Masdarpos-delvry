import { useEffect } from "react";
import { useLocation } from "wouter";

/**
 * يزامن رابط ملف manifest مع البوابة الحالية حتى يكون start_url للتطبيق
 * المثبَّت هو صفحة البوابة نفسها (عميل/مندوب/إدارة) بدلاً من صفحة الهبوط.
 * يجب أن يتم التحديث قبل أن يلتقط المتصفح حدث beforeinstallprompt.
 */

// خريطة المسار → مفتاح البوابة في manifest (تشمل الصفحات الداخلية لكل بوابة)
function portalFromPath(path: string): string | null {
  if (path.startsWith("/customer")) return "customer";
  if (path.startsWith("/driver")) return "driver";
  if (path.startsWith("/masdar-pos")) return "masdarpos";
  if (
    path.startsWith("/admin") ||
    path.startsWith("/dashboard") ||
    path.startsWith("/orders") ||
    path.startsWith("/drivers") ||
    path.startsWith("/customers") ||
    path.startsWith("/reports") ||
    path.startsWith("/settings") ||
    path.startsWith("/supervisor")
  )
    return "admin";
  return null;
}

// أيقونة مميزة ولون ثيم لكل بوابة (مطابقة لما في server/pwaManifest.ts)
export const PORTAL_ICON_URLS: Record<string, string> = {
  customer: "/manus-storage/portal-icon-customer-v2_49646f91.png",
  driver: "/manus-storage/portal-icon-driver-v2_f6fc08dc.png",
  admin: "/manus-storage/portal-icon-admin-v2_1222e28f.png",
  masdarpos: "/manus-storage/portal-icon-admin-v2_1222e28f.png",
};

export const PORTAL_THEME_COLORS: Record<string, string> = {
  customer: "#7c3aed",
  driver: "#f97316",
  admin: "#0284c7",
  masdarpos: "#216596",
};

export default function ManifestPortalSync() {
  const [location] = useLocation();

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) return;
    const portal = portalFromPath(location);
    // مسار مستقل لكل بوابة: كروم يعتمد رابط الـ manifest كهوية للتطبيق المثبَّت،
    // فاستخدام query string وحده كان يجعله يعيد استخدام تطبيق الهبوط ويفتح "/"
    const desired = portal
      ? `/manifest-${portal}.webmanifest`
      : "/manifest.webmanifest";
    const current = link.getAttribute("href");
    if (current !== desired) {
      link.setAttribute("href", desired);
    }
    // أيقونة الاختصار على iOS + لون شريط الحالة يتبعان البوابة الحالية حتى لو
    // انتقل المستخدم بين البوابات دون إعادة تحميل كامل للصفحة
    const appleIcon = document.querySelector<HTMLLinkElement>(
      'link[rel="apple-touch-icon"]',
    );
    if (appleIcon) {
      appleIcon.setAttribute(
        "href",
        portal ? PORTAL_ICON_URLS[portal] : "/app-icon?s=192",
      );
    }
    const themeMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (themeMeta) {
      themeMeta.setAttribute(
        "content",
        portal ? PORTAL_THEME_COLORS[portal] : "#0ea5e9",
      );
    }
    // iOS يعتمد هذا الوسم لاسم الاختصار على الشاشة الرئيسية
    const titles: Record<string, string> = {
      customer: "مصدر سوبرماركت",
      driver: "مصدر مناديب",
      admin: "مصدر الادارة",
      masdarpos: "masdarPos",
    };
    const metaTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    if (metaTitle) {
      metaTitle.setAttribute("content", portal ? titles[portal] : "مصدر");
    }
  }, [location]);

  return null;
}
