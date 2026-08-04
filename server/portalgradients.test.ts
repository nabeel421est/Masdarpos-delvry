import { describe, it, expect } from "vitest";
import {
  PORTAL_GRADIENTS,
  PORTAL_GLOWS,
  STATE_GRADIENTS,
  gradientForPortal,
  glowsForPortal,
  gradientForState,
} from "@shared/sectionGradients";

describe("تدرّجات البوابات", () => {
  it("يعرّف تدرّجاً لكل بوابة من البوابات الثلاث", () => {
    expect(Object.keys(PORTAL_GRADIENTS).sort()).toEqual(["admin", "customer", "driver"]);
  });

  it("يعيد متغيّر CSS الصحيح لكل بوابة", () => {
    expect(gradientForPortal("customer")).toBe("var(--grad-portal-customer)");
    expect(gradientForPortal("driver")).toBe("var(--grad-portal-driver)");
    expect(gradientForPortal("admin")).toBe("var(--grad-portal-admin)");
  });

  it("يرتد إلى تدرّج الهوية العام عند مفتاح غير معروف", () => {
    expect(gradientForPortal("unknown")).toBe("var(--grad-brand)");
    expect(gradientForPortal("")).toBe("var(--grad-brand)");
  });

  it("كل قيم التدرّجات على هيئة متغيّر CSS", () => {
    for (const value of Object.values(PORTAL_GRADIENTS)) {
      expect(value).toMatch(/^var\(--grad-portal-[a-z]+\)$/);
    }
  });
});

describe("هالات خلفية البوابات", () => {
  it("يعرّف زوج هالات لكل بوابة", () => {
    for (const glows of Object.values(PORTAL_GLOWS)) {
      expect(glows).toHaveLength(2);
    }
  });

  it("يعيد زوج الهالات الخاص بالبوابة", () => {
    expect(glowsForPortal("customer")).toEqual(PORTAL_GLOWS.customer);
    expect(glowsForPortal("driver")).toEqual(PORTAL_GLOWS.driver);
  });

  it("يرتد إلى هالات الإدارة عند مفتاح غير معروف", () => {
    expect(glowsForPortal("nope")).toEqual(PORTAL_GLOWS.admin);
  });

  it("الهالات بصيغة rgb مع شفافية صالحة لـ radial-gradient", () => {
    for (const [a, b] of Object.values(PORTAL_GLOWS)) {
      expect(a).toMatch(/^rgb\(\d+ \d+ \d+ \/ 0\.\d+\)$/);
      expect(b).toMatch(/^rgb\(\d+ \d+ \d+ \/ 0\.\d+\)$/);
    }
  });
});

describe("تدرّجات حالات الطلب", () => {
  it("يعرّف الحالات الأربع المتوقعة", () => {
    expect(Object.keys(STATE_GRADIENTS).sort()).toEqual([
      "active",
      "canceled",
      "done",
      "pending",
    ]);
  });

  it("يعيد متغيّر CSS الصحيح لكل حالة", () => {
    expect(gradientForState("pending")).toBe("var(--grad-state-pending)");
    expect(gradientForState("active")).toBe("var(--grad-state-active)");
    expect(gradientForState("done")).toBe("var(--grad-state-done)");
    expect(gradientForState("canceled")).toBe("var(--grad-state-canceled)");
  });

  it("يرتد إلى حالة الانتظار عند حالة غير معروفة", () => {
    expect(gradientForState("whatever")).toBe(STATE_GRADIENTS.pending);
  });
});
