export type PortalPathKey = "customer" | "driver" | "admin" | "masdarpos";

// كل صفحات الإدارة المعرّفة في client/src/App.tsx.
const ADMIN_PREFIXES = [
  "/admin",
  "/dashboard",
  "/orders",
  "/drivers",
  "/customers",
  "/reports",
  "/settings",
  "/supervisor",
  "/map",
  "/store",
  "/discount-coupons",
  "/inventory",
  "/purchases",
  "/barcode-labels",
  "/accounting",
  "/point-of-sale",
  "/delivery-payments",
  "/electronic-payments",
  "/subscriptions",
  "/taxes",
  "/rewards",
  "/supervision",
  "/delivery-monitor",
  "/stats",
  "/archive",
  "/whatsapp",
  "/push-devices",
  "/push-logs",
];

/** البوابة التي ينتمي إليها المسار، أو null لصفحة الهبوط والمسارات المجهولة. */
export function portalFromPath(path: string): PortalPathKey | null {
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  if (under("/customer")) return "customer";
  if (under("/driver")) return "driver";
  if (under("/masdar-pos")) return "masdarpos";
  return ADMIN_PREFIXES.some(under) ? "admin" : null;
}
