import { z } from "zod";
import * as db from "./db";

export const MPOS_PRINT_BRANDING_SETTING_KEY = "mpos_print_branding";

export const mposPrintBrandingSchema = z.object({
  size: z.number().int().min(28).max(76),
  position: z.enum(["left", "center", "right"]),
  invoiceFontSize: z.number().min(7).max(12),
  invoiceLogo: z.enum(["store", "mpos"]),
  showTaxNumber: z.boolean(),
  showContactInfo: z.boolean(),
});

export type MposPrintBranding = z.infer<typeof mposPrintBrandingSchema>;

export const DEFAULT_MPOS_PRINT_BRANDING: MposPrintBranding = {
  size: 44,
  position: "left",
  invoiceFontSize: 8.5,
  invoiceLogo: "store",
  showTaxNumber: true,
  showContactInfo: true,
};

export function parseMposPrintBranding(raw: string | null | undefined): MposPrintBranding {
  if (!raw?.trim()) return DEFAULT_MPOS_PRINT_BRANDING;
  try {
    return { ...DEFAULT_MPOS_PRINT_BRANDING, ...mposPrintBrandingSchema.partial().parse(JSON.parse(raw)) };
  } catch {
    return DEFAULT_MPOS_PRINT_BRANDING;
  }
}

export async function getMposPrintBranding(): Promise<MposPrintBranding> {
  return parseMposPrintBranding(await db.getAppSetting(MPOS_PRINT_BRANDING_SETTING_KEY));
}
