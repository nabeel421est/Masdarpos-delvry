import { describe, expect, it } from "vitest";
import {
  injectPortalManifest,
  portalFromRequestPath,
} from "./_core/vite";

const SAMPLE_HTML = `<html><head><link rel="manifest" href="/manifest.webmanifest" /><meta name="theme-color" content="#0ea5e9" /><meta name="apple-mobile-web-app-title" content="مصدر" /></head><body></body></html>`;

describe("server-side manifest injection (root fix for installed app start_url)", () => {
  it("maps portal paths to portal keys", () => {
    expect(portalFromRequestPath("/customer")).toBe("customer");
    expect(portalFromRequestPath("/customer/orders")).toBe("customer");
    expect(portalFromRequestPath("/driver")).toBe("driver");
    expect(portalFromRequestPath("/masdar-pos")).toBe("masdarpos");
    expect(portalFromRequestPath("/admin")).toBe("admin");
    expect(portalFromRequestPath("/dashboard")).toBe("admin");
    expect(portalFromRequestPath("/orders")).toBe("admin");
    expect(portalFromRequestPath("/settings")).toBe("admin");
    expect(portalFromRequestPath("/supervisor")).toBe("admin");
  });

  it("keeps admin pages apart from the customer and driver portals", () => {
    for (const page of ["/customers", "/drivers", "/store", "/point-of-sale/sales", "/map"]) {
      expect(portalFromRequestPath(page)).toBe("admin");
    }
  });

  it("returns null for landing and unknown paths", () => {
    expect(portalFromRequestPath("/")).toBeNull();
    expect(portalFromRequestPath("/track/abc")).toBeNull();
    // لا يجب أن يطابق بادئات مشابهة خاطئة
    expect(portalFromRequestPath("/customersomething")).toBeNull();
  });

  it("injects per-portal manifest path into manifest link href", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/customer");
    expect(out).toContain('href="/manifest-customer.webmanifest"');
    const driver = injectPortalManifest(SAMPLE_HTML, "/driver");
    expect(driver).toContain('href="/manifest-driver.webmanifest"');
    const admin = injectPortalManifest(SAMPLE_HTML, "/dashboard");
    expect(admin).toContain('href="/manifest-admin.webmanifest"');
    const pos = injectPortalManifest(SAMPLE_HTML, "/masdar-pos");
    expect(pos).toContain('href="/manifest-masdarpos.webmanifest"');
  });

  it("injects iOS home-screen title and theme color per portal", () => {
    const customer = injectPortalManifest(SAMPLE_HTML, "/customer");
    expect(customer).toContain(
      '<meta name="apple-mobile-web-app-title" content="مصدر سوبرماركت" />',
    );
    const driver = injectPortalManifest(SAMPLE_HTML, "/driver");
    expect(driver).toContain(
      '<meta name="apple-mobile-web-app-title" content="مصدر مناديب" />',
    );
    const admin = injectPortalManifest(SAMPLE_HTML, "/orders");
    expect(admin).toContain(
      '<meta name="apple-mobile-web-app-title" content="مصدر الادارة" />',
    );
    const pos = injectPortalManifest(SAMPLE_HTML, "/masdar-pos");
    expect(pos).toContain(
      '<meta name="apple-mobile-web-app-title" content="masdarPos" />',
    );
    // لكل بوابة لون شريط حالة مختلف
    const colors = [customer, driver, admin, pos].map(
      (h) => /<meta name="theme-color" content="([^"]+)" \/>/.exec(h)?.[1],
    );
    expect(new Set(colors).size).toBe(4);
  });

  it("keeps default manifest link for landing page", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/");
    expect(out).toContain('href="/manifest.webmanifest"');
    expect(out).not.toContain("manifest-");
    expect(out).toContain('content="مصدر"');
  });
});
