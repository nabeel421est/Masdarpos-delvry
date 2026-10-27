// يتحقق من دفعة "أيقونة مميزة لكل بوابة + اختصارات سريعة + شاشة بداية ملوّنة":
// 1) لكل بوابة أيقونة مختلفة تُدرج في manifest وفي وسم apple-touch-icon
// 2) بوابة العملاء تحتوي اختصارات المتجر/تتبع الطلب/طلب جديد بروابط ?tab=
// 3) الحقن من الخادم يضبط لون شاشة البداية وخلفية الإقلاع لكل بوابة
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  PORTALS,
  PORTAL_ICONS,
  iconPathForPortal,
} from "./pwaManifest";
import { injectPortalManifest } from "./_core/vite";

const SAMPLE_HTML = `<html><head><link rel="manifest" href="/manifest.webmanifest" /><meta name="theme-color" content="#0ea5e9" /><link rel="apple-touch-icon" href="/app-icon?s=192" /><meta name="apple-mobile-web-app-title" content="مصدر" /><meta name="portal-splash-color" content="#0ea5e9" /><style id="portal-boot-bg">html,body,#root{background:#f0f9ff;}</style></head><body></body></html>`;

describe("distinct portal icons", () => {
  it("defines a different icon for each portal", () => {
    const icons = ["customer", "driver", "admin"].map((k) => PORTAL_ICONS[k]);
    expect(icons.every((i) => typeof i === "string" && i.length > 0)).toBe(true);
    expect(new Set(icons).size).toBe(3);
  });

  it("wires each portal config to its own icon", () => {
    for (const key of Object.keys(PORTALS)) {
      expect(PORTALS[key].icon).toBe(PORTAL_ICONS[key]);
    }
  });

  it("resolves icon path per portal and falls back for landing", () => {
    expect(iconPathForPortal("customer")).toBe(PORTAL_ICONS.customer);
    expect(iconPathForPortal("driver")).toBe(PORTAL_ICONS.driver);
    expect(iconPathForPortal("admin")).toBe(PORTAL_ICONS.admin);
    expect(iconPathForPortal(null)).toBe("/app-icon?s=192");
    expect(iconPathForPortal("bogus")).toBe("/app-icon?s=192");
  });

  // الشعارات المعتمدة من العميل (سلّة مصدر / دراجة التوصيل / درع مصدر) مرفوعة
  // إلى تخزين المشروع بلاحقة v2؛ هذا الاختبار يمنع الرجوع إلى الأيقونات القديمة
  it("uses the approved brand logos stored in project storage", () => {
    for (const key of ["customer", "driver", "admin"] as const) {
      expect(PORTAL_ICONS[key]).toMatch(
        new RegExp(`^/manus-storage/portal-icon-${key}-v2_[0-9a-f]{8}\\.png$`),
      );
    }
  });

  // الواجهة تحمل نسخة من نفس المسارات لمزامنة apple-touch-icon أثناء التنقّل؛
  // أي تحديث للشعارات يجب أن يشمل الملفّين معاً
  it("keeps client-side icon map in sync with the server map", async () => {
    const { PORTAL_ICON_URLS } = await import(
      "../client/src/components/ManifestPortalSync"
    );
    for (const key of ["customer", "driver", "admin"] as const) {
      expect(PORTAL_ICON_URLS[key]).toBe(PORTAL_ICONS[key]);
    }
  });

  it("uses the admin shield as the browser favicon", () => {
    const html = readFileSync(
      new URL("../client/index.html", import.meta.url),
      "utf8",
    );
    expect(html).toContain(
      `<link rel="icon" type="image/png" href="${PORTAL_ICONS.admin}" />`,
    );
  });

  it("renders the three approved logos in the landing portal cards", () => {
    const landing = readFileSync(
      new URL("../client/src/pages/Landing.tsx", import.meta.url),
      "utf8",
    );
    expect(landing).toContain("PORTAL_ICON_URLS.customer");
    expect(landing).toContain("PORTAL_ICON_URLS.driver");
    expect(landing).toContain("PORTAL_ICON_URLS.admin");
    expect(landing).toContain("src={portal.iconUrl}");
  });
});

describe("customer quick shortcuts", () => {
  it("exposes store, track and new-order shortcuts", () => {
    const shortcuts = PORTALS.customer.shortcuts ?? [];
    expect(shortcuts.map((s) => s.url)).toEqual([
      "/customer?tab=store",
      "/customer?tab=track",
      "/customer?tab=new",
    ]);
    // كل اختصار يحمل اسماً ووصفاً عربياً غير فارغ
    for (const s of shortcuts) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.shortName.length).toBeGreaterThan(0);
      expect(s.description.length).toBeGreaterThan(0);
    }
  });

  it("keeps shortcut urls inside the customer scope", () => {
    for (const s of PORTALS.customer.shortcuts ?? []) {
      expect(s.url.startsWith(PORTALS.customer.scope)).toBe(true);
    }
  });
});

describe("splash + boot background injection", () => {
  it("injects the portal icon into apple-touch-icon", () => {
    expect(injectPortalManifest(SAMPLE_HTML, "/customer")).toContain(
      `<link rel="apple-touch-icon" href="${PORTAL_ICONS.customer}" />`,
    );
    expect(injectPortalManifest(SAMPLE_HTML, "/driver")).toContain(
      `<link rel="apple-touch-icon" href="${PORTAL_ICONS.driver}" />`,
    );
    expect(injectPortalManifest(SAMPLE_HTML, "/orders")).toContain(
      `<link rel="apple-touch-icon" href="${PORTAL_ICONS.admin}" />`,
    );
  });

  it("injects a distinct splash color and boot background per portal", () => {
    const pages = ["/customer", "/driver", "/admin"].map((p) =>
      injectPortalManifest(SAMPLE_HTML, p),
    );
    const splash = pages.map(
      (h) => /<meta name="portal-splash-color" content="([^"]+)" \/>/.exec(h)?.[1],
    );
    expect(new Set(splash).size).toBe(3);
    const boots = pages.map(
      (h) => /<style id="portal-boot-bg">html,body,#root\{background:([^;]+);\}<\/style>/.exec(h)?.[1],
    );
    expect(new Set(boots).size).toBe(3);
    expect(splash[0]).toBe(PORTALS.customer.themeColor);
    expect(boots[0]).toBe(PORTALS.customer.backgroundColor);
  });

  it("leaves landing page splash tags untouched", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/");
    expect(out).toContain('<meta name="portal-splash-color" content="#0ea5e9" />');
    expect(out).toContain('href="/app-icon?s=192"');
  });
});
