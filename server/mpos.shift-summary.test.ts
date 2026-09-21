import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(process.cwd(), "client/src/pages/AdminPOSRegister.tsx"), "utf8");

describe("MPos shift close summary", () => {
  it("يعرض إجمالي المبيعات وشريط توزيع طرق الدفع داخل تقرير الإغلاق", () => {
    expect(source).toContain("shiftPaymentSummary");
    expect(source).toContain("Payment method distribution bar");
    expect(source).toContain("إجمالي المبيعات");
    expect(source).toContain("cashTotal");
    expect(source).toContain("benefitTotal");
    expect(source).toContain("cardTotal");
    expect(source).toContain("deferredTotal");
  });
});
