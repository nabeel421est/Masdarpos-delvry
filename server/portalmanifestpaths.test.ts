// يتحقق أن مسار manifest المستقل لكل بوابة (وهو أساس معالجة مشكلة فتح الاختصار
// على صفحة الهبوط) مُشتق بشكل صحيح، وأن نطاق كل بوابة لا يسمح بارتداد التطبيق
// المثبَّت إلى صفحة الهبوط.
import { describe, expect, it } from "vitest";
import { PORTALS, manifestPathForPortal } from "./pwaManifest";
import { portalFromRequestPath } from "./_core/vite";

describe("per-portal manifest paths", () => {
  it("derives an independent manifest path for each portal", () => {
    expect(manifestPathForPortal("customer")).toBe("/manifest-customer.webmanifest");
    expect(manifestPathForPortal("driver")).toBe("/manifest-driver.webmanifest");
    expect(manifestPathForPortal("admin")).toBe("/manifest-admin.webmanifest");
  });

  it("falls back to the landing manifest for unknown portals", () => {
    expect(manifestPathForPortal(null)).toBe("/manifest.webmanifest");
    expect(manifestPathForPortal("bogus")).toBe("/manifest.webmanifest");
  });

  it("uses the required Arabic install names", () => {
    expect(PORTALS.customer.name).toBe("مصدر سوبرماركت");
    expect(PORTALS.driver.name).toBe("مصدر مناديب");
    expect(PORTALS.admin.name).toBe("مصدر الادارة");
    // الاسم المختصر (الظاهر تحت الأيقونة) مطابق للاسم المطلوب
    for (const key of Object.keys(PORTALS)) {
      expect(PORTALS[key].shortName).toBe(PORTALS[key].name);
    }
  });

  it("keeps start_url inside the declared scope for every portal", () => {
    for (const key of Object.keys(PORTALS)) {
      const { startUrl, scope } = PORTALS[key];
      expect(startUrl.startsWith(scope)).toBe(true);
    }
  });

  it("maps every portal start_url back to the same portal key", () => {
    for (const key of Object.keys(PORTALS)) {
      expect(portalFromRequestPath(PORTALS[key].startUrl)).toBe(key);
    }
  });
});
