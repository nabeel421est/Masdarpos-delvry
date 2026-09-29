import { describe, expect, it } from "vitest";
import { calculateRewardPoints } from "./rewards";

describe("customer rewards", () => {
  it("calculates fixed points from the sale amount", () => {
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "2" }, 12.75)).toBe(25);
  });
  it("calculates percentage points deterministically", () => {
    expect(calculateRewardPoints({ earningType: "percent", earningValue: "10" }, 99.99)).toBe(9);
  });
  it("does not award points for zero or negative amounts", () => {
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "10" }, 0)).toBe(0);
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "10" }, -5)).toBe(0);
  });
});
