import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("customer portal quick access", () => {
  it("exposes direct shortcuts for tracking, store, and rewards", () => {
    const page = readFileSync(resolve(process.cwd(), "client/src/pages/CustomerPortal.tsx"), "utf8");
    const translations = readFileSync(resolve(process.cwd(), "client/src/i18n/translations.ts"), "utf8");

    expect(page).toContain("customer-quick-access-title");
    expect(page).toContain('value: "track"');
    expect(page).toContain('value: "store"');
    expect(page).toContain('value: "rewards"');
    expect(page).toContain("setTab(value)");
    expect(translations).toContain("customerQuickAccess");
    expect(translations).toContain("customerQuickRewards");
    expect(translations).toContain("customerPointsUnit");
  });
});
