// اختبارات صفحة الإشراف في لوحة الإدارة: adminOverview + فلترة المنطقة + adminSendInstruction + setSupervisorArea
import { describe, expect, it } from "vitest";
import { areaMatchesForTest } from "./routers";

describe("areaMatches — مطابقة منطقة الإشراف", () => {
  it("يطابق النص الكامل بغض النظر عن حالة الأحرف", () => {
    expect(areaMatchesForTest("Riyadh", "riyadh")).toBe(true);
    expect(areaMatchesForTest("المنامة", "المنامة")).toBe(true);
  });
  it("يطابق التضمين الجزئي في الاتجاهين", () => {
    expect(areaMatchesForTest("الرياض", "حي النزهة، الرياض")).toBe(true);
    expect(areaMatchesForTest("حي النزهة، الرياض", "الرياض")).toBe(true);
  });
  it("لا يطابق مناطق مختلفة", () => {
    expect(areaMatchesForTest("جدة", "الرياض")).toBe(false);
  });
  it("يتجاهل الحقول الفارغة ويطابق أي حقل من الحقول الممررة", () => {
    expect(areaMatchesForTest("المنامة", null, undefined, "المنامة")).toBe(true);
    expect(areaMatchesForTest("المنامة", null, undefined)).toBe(false);
  });
});
