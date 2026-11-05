import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("customer and driver portal visual contract", () => {
  it("keeps shared portal surfaces, footer, splash, and glass auth cards wired", () => {
    const css = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
    const portalHero = readFileSync(resolve(process.cwd(), "client/src/components/PortalHero.tsx"), "utf8");
    const footer = readFileSync(resolve(process.cwd(), "client/src/components/SiteFooter.tsx"), "utf8");
    const splash = readFileSync(resolve(process.cwd(), "client/src/components/PortalSplashScreen.tsx"), "utf8");
    const customer = readFileSync(resolve(process.cwd(), "client/src/pages/CustomerPortal.tsx"), "utf8");
    const driver = readFileSync(resolve(process.cwd(), "client/src/pages/DriverPortal.tsx"), "utf8");

    expect(css).toContain(".portal-surface-modern");
    expect(css).toContain(".portal-glass-card");
    expect(css).toContain(".portal-footer");
    expect(portalHero).toContain("portal-surface-modern");
    expect(footer).toContain("portal-footer");
    expect(splash).toContain("portal-splash");
    expect(splash).toContain("portal-splash-mark");
    expect(customer).toContain("portal-auth-shell");
    expect(customer).toContain("portal-glass-card");
    expect(driver).toContain("portal-auth-shell");
    expect(driver).toContain("portal-glass-card");
  });
});
