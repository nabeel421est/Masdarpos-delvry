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
});
