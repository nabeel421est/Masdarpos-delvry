import { describe, expect, it } from "vitest";
import { calculateClassifiedTax, calculateTax, normalizeTaxRate } from "./services/taxEngine";

describe("tax engine", () => {
  it("يفكك السعر الشامل إلى صافي وضريبة", () => {
    expect(calculateTax(110, { enabled: true, rate: 10, pricesInclusive: true })).toEqual({ baseAmount: 100, taxAmount: 10, grossAmount: 110 });
  });

  it("يضيف الضريبة إلى السعر غير الشامل", () => {
    expect(calculateTax(100, { enabled: true, rate: 10, pricesInclusive: false })).toEqual({ baseAmount: 100, taxAmount: 10, grossAmount: 110 });
  });

  it("لا يحسب ضريبة عند تعطيل النظام أو النسبة الصفرية", () => {
    expect(calculateTax(100, { enabled: false, rate: 10, pricesInclusive: false }).taxAmount).toBe(0);
    expect(calculateTax(100, { enabled: true, rate: 0, pricesInclusive: true }).taxAmount).toBe(0);
  });

  it("يقيد النسبة ضمن المجال الآمن", () => {
    expect(normalizeTaxRate(-4)).toBe(0);
    expect(normalizeTaxRate(150)).toBe(100);
  });

  it("يفصل بين VAT والانتقائية ويتجاهل الصنف المعفى", () => {
    const result = calculateClassifiedTax([
      { amount: 110, taxCategory: "vat", taxType: "inclusive" },
      { amount: 100, taxCategory: "excise", taxType: "exclusive" },
      { amount: 50, taxCategory: "exempt", taxType: "exempt" },
    ], {
      vat: { enabled: true, rate: 10, pricesInclusive: true },
      excise: { enabled: true, rate: 20, pricesInclusive: true },
    });
    expect(result.vat.taxAmount).toBe(10);
    expect(result.excise.taxAmount).toBe(20);
  });

  it("يُدخل الضريبة غير الشاملة في الإجمالي ويُبقي الشاملة ضمن سعر الصنف", () => {
    const result = calculateClassifiedTax([
      { amount: 100, taxCategory: "vat", taxType: "exclusive" },
      { amount: 110, taxCategory: "vat", taxType: "inclusive" },
    ], { vat: { enabled: true, rate: 10, pricesInclusive: true }, excise: { enabled: false, rate: 0, pricesInclusive: true } });
    expect(result.vat.taxAmount).toBe(20);
    expect(result.vat.grossAmount).toBe(220);
  });
});
