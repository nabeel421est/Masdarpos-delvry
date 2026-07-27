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

export default function ManifestPortalSync() {
  const [location] = useLocation();

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) return;
    const portal = portalFromPath(location);
    const desired = portal
      ? `/manifest.webmanifest?portal=${portal}`
      : "/manifest.webmanifest";
    const current = link.getAttribute("href");
    if (current !== desired) {
      link.setAttribute("href", desired);
    }
  }, [location]);

  return null;
}
