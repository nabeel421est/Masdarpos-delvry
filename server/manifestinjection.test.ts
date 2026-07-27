import { describe, expect, it } from "vitest";
import {
  injectPortalManifest,
  portalFromRequestPath,
} from "./_core/vite";

const SAMPLE_HTML = `<html><head><link rel="manifest" href="/manifest.webmanifest" /></head><body></body></html>`;

describe("server-side manifest injection (root fix for installed app start_url)", () => {
  it("maps portal paths to portal keys", () => {
    expect(portalFromRequestPath("/customer")).toBe("customer");
    expect(portalFromRequestPath("/customer/orders")).toBe("customer");
    expect(portalFromRequestPath("/driver")).toBe("driver");
    expect(portalFromRequestPath("/admin")).toBe("admin");
    expect(portalFromRequestPath("/dashboard")).toBe("admin");
    expect(portalFromRequestPath("/orders")).toBe("admin");
    expect(portalFromRequestPath("/settings")).toBe("admin");
    expect(portalFromRequestPath("/supervisor")).toBe("admin");
  });

  it("returns null for landing and unknown paths", () => {
    expect(portalFromRequestPath("/")).toBeNull();
    expect(portalFromRequestPath("/track/abc")).toBeNull();
    // لا يجب أن يطابق بادئات مشابهة خاطئة
    expect(portalFromRequestPath("/customersomething")).toBeNull();
  });

  it("injects portal query into manifest link href", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/customer");
    expect(out).toContain('href="/manifest.webmanifest?portal=customer"');
    const driver = injectPortalManifest(SAMPLE_HTML, "/driver");
    expect(driver).toContain('href="/manifest.webmanifest?portal=driver"');
    const admin = injectPortalManifest(SAMPLE_HTML, "/dashboard");
    expect(admin).toContain('href="/manifest.webmanifest?portal=admin"');
  });

  it("keeps default manifest link for landing page", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/");
    expect(out).toContain('href="/manifest.webmanifest"');
    expect(out).not.toContain("portal=");
  });
});
