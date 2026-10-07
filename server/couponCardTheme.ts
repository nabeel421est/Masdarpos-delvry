import { z } from "zod";
import * as db from "./db";

export const COUPON_CARD_THEME_SETTING_KEY = "coupon_card_theme";

export const couponCardThemeSchema = z.object({
  style: z.enum(["luxury", "modern", "minimal"]),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  cardColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type CouponCardTheme = z.infer<typeof couponCardThemeSchema>;

export const DEFAULT_COUPON_CARD_THEME: CouponCardTheme = {
  style: "luxury",
  primaryColor: "#102a43",
  accentColor: "#f8d889",
  backgroundColor: "#102a43",
  cardColor: "#fffdf5",
};

export function parseCouponCardTheme(raw: string | null | undefined): CouponCardTheme {
  if (!raw?.trim()) return DEFAULT_COUPON_CARD_THEME;
  try {
    return couponCardThemeSchema.parse(JSON.parse(raw));
  } catch {
    return DEFAULT_COUPON_CARD_THEME;
  }
}

export async function getCouponCardTheme(): Promise<CouponCardTheme> {
  return parseCouponCardTheme(await db.getAppSetting(COUPON_CARD_THEME_SETTING_KEY));
}

export async function setCouponCardTheme(theme: CouponCardTheme): Promise<CouponCardTheme> {
  const parsed = couponCardThemeSchema.parse(theme);
  await db.setAppSetting(COUPON_CARD_THEME_SETTING_KEY, JSON.stringify(parsed));
  return parsed;
}
