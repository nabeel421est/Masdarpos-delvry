import { describe, it, expect } from "vitest";
import { SECTION_GRADIENTS, gradientForPath } from "../shared/sectionGradients";

/**
 * تدرّجات الهوية البصرية: كل قسم في لوحة الإدارة يحصل على تدرّج مُعرَّف
 * كمتغيّر CSS، والمسارات المجهولة ترتد إلى تدرّج الهوية العام.
 */
describe("تدرّجات أقسام لوحة الإدارة", () => {
  const expected: Array<[string, string]> = [
    ["/dashboard", "--grad-dashboard"],
    ["/orders", "--grad-orders"],
    ["/drivers", "--grad-drivers"],
    ["/customers", "--grad-customers"],
    ["/map", "--grad-map"],
    ["/store", "--grad-store"],
    ["/inventory", "--grad-inventory"],
    ["/admin/inventory", "--grad-inventory"],
    ["/delivery-payments", "--grad-payments"],
    ["/supervision", "--grad-supervision"],
    ["/stats", "--grad-stats"],
    ["/archive", "--grad-archive"],
    ["/push-devices", "--grad-notify"],
    ["/push-logs", "--grad-notify"],
    ["/whatsapp", "--grad-whatsapp"],
    ["/settings", "--grad-settings"],
  ];

  it.each(expected)("المسار %s يستخدم %s", (path, variable) => {
    expect(gradientForPath(path)).toBe(`var(${variable})`);
  });

  it("يرتد إلى تدرّج الهوية العام للمسارات غير المعروفة", () => {
    expect(gradientForPath("/unknown-section")).toBe("var(--grad-brand)");
    expect(gradientForPath("/")).toBe("var(--grad-brand)");
  });

  it("كل القيم بصيغة متغيّر CSS صحيحة", () => {
    for (const value of Object.values(SECTION_GRADIENTS)) {
      expect(value).toMatch(/^var\(--grad-[a-z-]+\)$/);
    }
  });

  it("تغطي الخريطة كل أقسام التنقّل الستة عشر", () => {
    expect(Object.keys(SECTION_GRADIENTS)).toHaveLength(16);
  });
});
