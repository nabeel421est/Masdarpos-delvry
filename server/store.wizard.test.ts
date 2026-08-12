import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../client/src/pages/AdminStore.tsx", import.meta.url), "utf8");
const translations = readFileSync(new URL("../client/src/i18n/translations.ts", import.meta.url), "utf8");

describe("معالج إضافة الصنف", () => {
  it("يعرض المراحل الخمس المتفق عليها مع مؤشرات تقدم قابلة للوصول", () => {
    expect(source).toContain("storeWizardStepBasics");
    expect(source).toContain("storeWizardStepPricing");
    expect(source).toContain("storeWizardStepOffers");
    expect(source).toContain("storeWizardStepStock");
    expect(source).toContain("storeWizardStepAdditional");
    expect(source).toContain('aria-current={active ? "step" : undefined}');
    expect(source).toContain("wizardStep + 1}/5");
  });

  it("يبقي حقول العرض اليومية ظاهرة ومعطلة إلى أن يتوفر سعر عرض", () => {
    expect(source).toContain('const hasSalePrice = form.salePrice.trim() !== "" && Number(form.salePrice) > 0;');
    expect(source).toContain('disabled={!hasSalePrice} value={form.saleQuantity}');
    expect(source).toContain('disabled={!hasSalePrice} checked={form.saleOncePerDay}');
    expect(source).toContain('disabled={!hasSalePrice} value={form.saleEndsAt}');
  });

  it("يحافظ على الحقول التجارية المطلوبة والتحقق قبل الانتقال أو الحفظ", () => {
    [
      "form.name",
      "form.price",
      "form.tiers",
      "form.salePrice",
      "form.saleQuantity",
      "form.stockQuantity",
      "form.maxPerOrder",
      "form.outOfStockBehavior",
      "form.barcode",
      "form.sortOrder",
      "form.isActive",
    ].forEach((field) => expect(source).toContain(field));
    expect(source).toContain("const validateWizardStep");
    expect(source).toContain("const goToNextWizardStep");
    expect(source).toContain("onClick={handleSubmit}");
  });

  it("يوفر ترجمات عربية وإنجليزية لتسميات المراحل والتنقل", () => {
    ["storeWizardTitle", "storeWizardNext", "storeWizardPrevious", "storeWizardFinish"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });
});
