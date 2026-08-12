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
  "/inventory": "var(--grad-inventory)",
  "/admin/inventory": "var(--grad-inventory)",
  "/delivery-payments": "var(--grad-payments)",
  "/supervision": "var(--grad-supervision)",
  "/stats": "var(--grad-stats)",
  "/archive": "var(--grad-archive)",
  "/push-devices": "var(--grad-notify)",
  "/push-logs": "var(--grad-notify)",
  "/whatsapp": "var(--grad-whatsapp)",
  "/settings": "var(--grad-settings)",
};

/**
 * تدرّجات البوابات الثلاث — تُستخدم في رؤوس صفحات بوابتي العميل والمندوب
 * وخلفياتهما، بحيث تتطابق مع ألوان أيقونات البوابات وشاشات البداية.
 */
export const PORTAL_GRADIENTS = {
  customer: "var(--grad-portal-customer)",
  driver: "var(--grad-portal-driver)",
  admin: "var(--grad-portal-admin)",
} as const;

export type PortalKey = keyof typeof PORTAL_GRADIENTS;

/** تدرّج البوابة، مع ارتداد إلى تدرّج الهوية العام عند مفتاح غير معروف. */
export function gradientForPortal(portal: string): string {
  return PORTAL_GRADIENTS[portal as PortalKey] ?? "var(--grad-brand)";
}

/**
 * هالات ضوئية خفيفة لخلفية كل بوابة (RGBA لتوافق `radial-gradient`).
 * تُمرّر إلى `--portal-glow` و`--portal-glow-2` في صنف `.portal-surface`.
 */
export const PORTAL_GLOWS = {
  customer: ["rgb(139 92 246 / 0.18)", "rgb(217 70 239 / 0.12)"],
  driver: ["rgb(249 115 22 / 0.18)", "rgb(245 158 11 / 0.12)"],
  admin: ["rgb(37 99 235 / 0.16)", "rgb(14 165 233 / 0.12)"],
} as const;

/** زوج الهالات الضوئية لخلفية البوابة. */
export function glowsForPortal(portal: string): readonly [string, string] {
  return (PORTAL_GLOWS[portal as PortalKey] ?? PORTAL_GLOWS.admin) as readonly [string, string];
}

/**
 * تدرّجات حالات الطلب — تُوحّد ألوان بطاقات التتبع ومراحل التوصيل
 * بين بوابة العميل وبوابة المندوب.
 */
export const STATE_GRADIENTS = {
  pending: "var(--grad-state-pending)",
  active: "var(--grad-state-active)",
  done: "var(--grad-state-done)",
  canceled: "var(--grad-state-canceled)",
} as const;

export type StateKey = keyof typeof STATE_GRADIENTS;

/** تدرّج حالة الطلب، مع ارتداد إلى حالة "قيد الانتظار". */
export function gradientForState(state: string): string {
  return STATE_GRADIENTS[state as StateKey] ?? STATE_GRADIENTS.pending;
}

/** تدرّج القسم الموافق للمسار، مع ارتداد إلى تدرّج الهوية العام. */
export function gradientForPath(path: string): string {
  return SECTION_GRADIENTS[path] ?? "var(--grad-brand)";
}
