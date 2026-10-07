import { describe, expect, it } from "vitest";
import {
  DEFAULT_COUPON_CARD_THEME,
  couponCardThemeSchema,
  parseCouponCardTheme,
} from "./couponCardTheme";

describe("Coupon card default theme", () => {
  it("returns the safe luxury defaults when no template is saved", () => {
    expect(parseCouponCardTheme(null)).toEqual(DEFAULT_COUPON_CARD_THEME);
    expect(parseCouponCardTheme("not-json")).toEqual(DEFAULT_COUPON_CARD_THEME);
  });

  it("restores a saved valid template while rejecting unsafe colors", () => {
    const saved = {
      style: "modern" as const,
      primaryColor: "#123456",
      accentColor: "#abcdef",
      backgroundColor: "#001122",
      cardColor: "#fffefa",
    };
    expect(parseCouponCardTheme(JSON.stringify(saved))).toEqual(saved);
    expect(couponCardThemeSchema.safeParse({ ...saved, primaryColor: "red" }).success).toBe(false);
    expect(couponCardThemeSchema.safeParse({ ...saved, style: "poster" }).success).toBe(false);
  });
});
