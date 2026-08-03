/**
 * خريطة تدرّجات الهوية البصرية لأقسام لوحة الإدارة.
 * القيم أسماء متغيّرات CSS معرّفة في `client/src/index.css` تحت `:root` و`.dark`،
 * ما يعني أن تغيير لوحة الألوان يحدث في مكان واحد فقط.
 */
export const SECTION_GRADIENTS: Record<string, string> = {
  "/dashboard": "var(--grad-dashboard)",
  "/orders": "var(--grad-orders)",
  "/drivers": "var(--grad-drivers)",
  "/customers": "var(--grad-customers)",
  "/map": "var(--grad-map)",
  "/store": "var(--grad-store)",
  "/delivery-payments": "var(--grad-payments)",
  "/supervision": "var(--grad-supervision)",
  "/stats": "var(--grad-stats)",
  "/archive": "var(--grad-archive)",
  "/push-devices": "var(--grad-notify)",
  "/push-logs": "var(--grad-notify)",
  "/whatsapp": "var(--grad-whatsapp)",
  "/settings": "var(--grad-settings)",
};

/** تدرّج القسم الموافق للمسار، مع ارتداد إلى تدرّج الهوية العام. */
export function gradientForPath(path: string): string {
  return SECTION_GRADIENTS[path] ?? "var(--grad-brand)";
}
