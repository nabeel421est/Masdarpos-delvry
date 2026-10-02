import { describe, expect, it } from "vitest";
import {
  DEFAULT_MPOS_PRINT_BRANDING,
  mposPrintBrandingSchema,
  parseMposPrintBranding,
} from "./mposPrintBranding";

describe("MPos print branding settings", () => {
  it("uses safe defaults when no saved configuration exists", () => {
    expect(parseMposPrintBranding(null)).toEqual(DEFAULT_MPOS_PRINT_BRANDING);
    expect(parseMposPrintBranding("not-json")).toEqual(DEFAULT_MPOS_PRINT_BRANDING);
  });

  it("parses a valid saved size and position", () => {
    expect(parseMposPrintBranding(JSON.stringify({ size: 64, position: "center" }))).toEqual({
      size: 64,
      position: "center",
      invoiceFontSize: 8.5,
      invoiceLogo: "store",
      showTaxNumber: true,
      showContactInfo: true,
    });
  });

  it("rejects unsafe size and position values at the contract boundary", () => {
    expect(mposPrintBrandingSchema.safeParse({ size: 27, position: "left" }).success).toBe(false);
    expect(mposPrintBrandingSchema.safeParse({ size: 44, position: "bottom" }).success).toBe(false);
    expect(mposPrintBrandingSchema.safeParse({ size: 76, position: "right", invoiceFontSize: 12, invoiceLogo: "mpos", showTaxNumber: false, showContactInfo: false }).success).toBe(true);
  });
});
