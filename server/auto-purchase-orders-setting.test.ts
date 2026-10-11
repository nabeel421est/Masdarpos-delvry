import { describe, expect, it } from "vitest";
import { parseAutoPurchaseOrdersEnabled } from "./db";

describe("automatic purchase order setting", () => {
  it("defaults to enabled when no store value exists", () => {
    expect(parseAutoPurchaseOrdersEnabled(null)).toBe(true);
    expect(parseAutoPurchaseOrdersEnabled(undefined)).toBe(true);
    expect(parseAutoPurchaseOrdersEnabled("")).toBe(true);
  });

  it("recognizes explicit disabled values", () => {
    for (const value of ["0", "false", "off", "disabled", "no", " FALSE "]) {
      expect(parseAutoPurchaseOrdersEnabled(value)).toBe(false);
    }
  });

  it("keeps enabled for true and unknown values", () => {
    expect(parseAutoPurchaseOrdersEnabled("true")).toBe(true);
    expect(parseAutoPurchaseOrdersEnabled("on")).toBe(true);
    expect(parseAutoPurchaseOrdersEnabled("1")).toBe(true);
  });
});
