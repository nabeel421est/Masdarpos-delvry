import { describe, expect, it } from "vitest";
import {
  DEFAULT_COUPON_CARD_THEME,
  DEFAULT_COUPON_CARD_THEME as _defaultTheme,
  couponCardTemplateSchema,
  couponCardThemeSchema,
  parseCouponCardTemplates,
} from "./couponCardTheme";

describe("Coupon card default theme", () => {
  it("returns the safe luxury defaults when no template is saved", () => {
    const state = parseCouponCardTemplates(null);
    expect(state.templates[0]).toMatchObject({ name: "القالب الفاخر", ...DEFAULT_COUPON_CARD_THEME });
    expect(parseCouponCardTemplates("not-json").templates[0]).toMatchObject({ ..._defaultTheme });
  });

  it("restores a saved valid template while rejecting unsafe colors", () => {
    const saved = {
      style: "modern" as const,
      primaryColor: "#123456",
      accentColor: "#abcdef",
      backgroundColor: "#001122",
      cardColor: "#fffefa",
    };
    const state = parseCouponCardTemplates(JSON.stringify({ activeId: "saved", templates: [{ id: "saved", name: "عصري", ...saved }] }));
    expect(state.activeId).toBe("saved");
    expect(state.templates[0]).toMatchObject(saved);
    expect(couponCardTemplateSchema.safeParse({ id: "saved", name: "عصري", ...saved }).success).toBe(true);
    expect(couponCardThemeSchema.safeParse({ ...saved, primaryColor: "red" }).success).toBe(false);
    expect(couponCardThemeSchema.safeParse({ ...saved, style: "poster" }).success).toBe(false);
  });
});
