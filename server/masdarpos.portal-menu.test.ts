import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("قائمة بوابة MPos للجوال", () => {
  const portalSource = readFileSync(
    resolve(process.cwd(), "client/src/pages/MasdarPosPortal.tsx"),
    "utf8"
  );
  const translationsSource = readFileSync(
    resolve(process.cwd(), "client/src/i18n/translations.ts"),
    "utf8"
  );

  it("تعرض عناصر القائمة المرجعية كاملة بالعربية والإنجليزية", () => {
    const menuKeys = [
      "posMenuDashboard",
      "posMenuRegister",
      "posMenuProducts",
      "posMenuReimportAll",
      "posMenuReimportRecent",
      "posMenuSales",
      "posMenuReturns",
      "posMenuRegisterReports",
      "posMenuCustomers",
      "posMenuSystemInterface",
      "posMenuFullScreen",
      "posMenuDisplaySettings",
      "posMenuSettings",
      "posMenuRefreshSettings",
      "posMenuImportTemplates",
      "posMenuSyncAll",
      "posMenuLogout",
    ];

    for (const key of menuKeys) {
      expect(portalSource).toContain(`t("${key}")`);
      expect(translationsSource).toContain(`${key}:`);
    }
  });

  it("يربط العناصر المتاحة بمسارات MPos والنظام، ويحافظ على حالات العناصر غير المنفذة", () => {
    expect(portalSource).toContain('navigate("/masdar-pos/register")');
    expect(portalSource).toContain('navigate("/masdar-pos/sales")');
    expect(portalSource).toContain('navigate("/store")');
    expect(portalSource).toContain('navigate("/customers")');
    expect(portalSource).toContain('navigate("/settings")');
    expect(portalSource).toContain('disabled={unavailable}');
    expect(portalSource).toContain('t("posMenuComingSoon")');
  });

  it("يدعم ملء الشاشة وتسجيل الخروج من القائمة ذاتها", () => {
    expect(portalSource).toContain("document.documentElement.requestFullscreen");
    expect(portalSource).toContain("document.exitFullscreen");
    expect(portalSource).toContain("await logout()");
    expect(portalSource).toContain('navigate("/masdar-pos/login")');
  });

  it("يربط شعار MPos بشاشة نقد الصندوق ويعرض بنر شرائح متحركاً دون نص نطاق التشغيل", () => {
    const cashDrawerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosCashDrawer.tsx"),
      "utf8"
    );
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");

    expect(portalSource).toContain('navigate("/masdar-pos/cash-drawer")');
    expect(portalSource).toContain("setActiveSlide");
    expect(portalSource).not.toContain("نطاق تشغيلك:");
    expect(appSource).toContain('path="/masdar-pos/cash-drawer"');
    expect(cashDrawerSource).toContain("trpc.pos.openCashRegister.useMutation");
    expect(cashDrawerSource).toContain('navigate(`/masdar-pos/register?terminalId=${terminalId}`)');
    expect(cashDrawerSource).toContain('inputMode="decimal"');
  });

  it("يعرض شاشة البيع بهوية MPos المرجعية بعد فتح السجل", () => {
    const registerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"),
      "utf8"
    );

    expect(registerSource).toContain('const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png"');
    expect(registerSource).toContain('navigate(isMasdarPosRoute ? "/masdar-pos" : "/point-of-sale/terminals")');
    expect(registerSource).toContain('bg-gradient-to-r from-[#081d35] via-[#10436e] to-[#176797]');
    expect(registerSource).toContain('grid-cols-[98px_78px_104px_86px_72px_minmax(0,1fr)]');
    expect(registerSource).toContain('tr("المنتج", "Product")');
    expect(registerSource).toContain('tr("الوحدة", "Unit")');
    expect(registerSource).toContain('tr("الكمية", "Qty")');
    expect(registerSource).toContain('tr("السعر", "Price")');
    expect(registerSource).toContain('tr("الخصم", "Saving")');
    expect(registerSource).toContain('tr("المجموع", "Total")');
    expect(registerSource).toContain('tr("رسوم توصيل", "Delivery fee")');
    expect(registerSource).toContain('tr("النظام الضريبي", "Tax")');
    expect(registerSource).toContain('tr("كوبون", "Coupon")');
    expect(registerSource).toContain('tr("إلغاء F4", "Cancel F4")');
    expect(registerSource).toContain('tr("وقف التنفيذ F7", "Hold F7")');
    expect(registerSource).toContain('tr("دفع Shift", "Pay Shift")');
    expect(registerSource).toContain('bg-[#1f9a64]');
  });

  it("يبرز الفرع والمحطة الحاليين في رأس البيع مع معالجة الفرع غير المعيّن", () => {
    const registerSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"),
      "utf8"
    );

    expect(registerSource).toContain("trpc.branches.list.useQuery");
    expect(registerSource).toContain('tr("الفرع الحالي", "Current branch")');
    expect(registerSource).toContain('tr("المحطة الحالية", "Current terminal")');
    expect(registerSource).toContain('tr("غير معيّن", "Unassigned")');
    expect(registerSource).toContain("const currentBranchName");
    expect(registerSource).toContain("const currentTerminalName");
    expect(registerSource).toContain("Building2");
    expect(registerSource).toContain("MonitorSmartphone");
  });
});
