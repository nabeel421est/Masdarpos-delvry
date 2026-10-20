import { describe, expect, it } from "vitest";
import { buildRewardPointsNotification, calculateCumulativeRewardPointDelta, calculateRewardPoints, resolveRewardTier, resolveRewardEarningMultiplier } from "./rewards";

describe("customer rewards", () => {
  it("calculates fixed points from the sale amount", () => {
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "2" }, 12.75)).toBe(25);
  });
  it("calculates percentage points deterministically", () => {
    expect(calculateRewardPoints({ earningType: "percent", earningValue: "10" }, 99.99)).toBe(9);
  });
  it("calculates invoice-total points using the configured points per currency", () => {
    expect(calculateRewardPoints({ earningType: "invoice_total", earningValue: "5" }, 42.4)).toBe(212);
  });
  it("calculates points by the configured base amount", () => {
    expect(calculateRewardPoints({ earningType: "invoice_total", earningValue: "5", earningUnitAmount: "10" }, 42.4)).toBe(21);
  });
  it("awards only the new points earned after cumulative purchases increase", () => {
    expect(calculateCumulativeRewardPointDelta({ earningType: "fixed", earningValue: "1" }, 29, 35, 1, 1, 30)).toBe(35);
    expect(calculateCumulativeRewardPointDelta({ earningType: "fixed", earningValue: "1" }, 35, 42, 1, 1, 30)).toBe(7);
  });
  it("does not award cumulative points before the minimum spend is reached", () => {
    expect(calculateCumulativeRewardPointDelta({ earningType: "fixed", earningValue: "1" }, 0, 29.99, 1, 1, 30)).toBe(0);
  });
  it("selects the highest eligible earning multiplier", () => {
    expect(resolveRewardEarningMultiplier([{ minAmount: 0, pointsMultiplier: 1 }, { minAmount: 50, pointsMultiplier: 2 }, { minAmount: 100, pointsMultiplier: 3 }], 125)).toBe(3);
    expect(resolveRewardEarningMultiplier([{ minAmount: 0, pointsMultiplier: 1 }, { minAmount: 50, pointsMultiplier: 2 }], 49.99)).toBe(1);
  });
  it("does not award points for zero or negative amounts", () => {
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "10" }, 0)).toBe(0);
    expect(calculateRewardPoints({ earningType: "fixed", earningValue: "10" }, -5)).toBe(0);
  });
  it("resolves the highest eligible tier from lifetime earned points", () => {
    const tiers = [
      { name: "فضي", minEarnedPoints: 0 },
      { name: "ذهبي", minEarnedPoints: 500 },
      { name: "ماسي", minEarnedPoints: 2000 },
    ];
    expect(resolveRewardTier(tiers, 499)?.name).toBe("فضي");
    expect(resolveRewardTier(tiers, 500)?.name).toBe("ذهبي");
    expect(resolveRewardTier(tiers, 2400)?.name).toBe("ماسي");
  });
  it("builds an immediate earned-points notification with the updated balance", () => {
    const notification = buildRewardPointsNotification("earned", 25, 125, "INV-25");
    expect(notification.title).toContain("إضافة");
    expect(notification.body).toContain("25");
    expect(notification.body).toContain("125");
  });
  it("builds an immediate redeemed-points notification", () => {
    const notification = buildRewardPointsNotification("redeemed", 50, 75);
    expect(notification.title).toContain("خصم");
    expect(notification.body).toContain("50");
    expect(notification.body).toContain("75");
  });
});
