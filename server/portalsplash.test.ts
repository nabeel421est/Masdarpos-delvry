import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";
import {
  IOS_SPLASH_SIZES,
  PORTAL_SPLASH_KEYS,
  buildSplashSvg,
  colorLuminance,
  defaultSplashSettings,
  getPortalSplash,
  hexToRgb,
  isAllowedSplashSize,
  isHexColor,
  resetPortalSplash,
  setPortalSplash,
  settingKeyForSplash,
  shiftColor,
  splashImagePath,
  splashMediaQuery,
  statusBarStyleForColor,
} from "./portalSplash";
import { buildAppleSplashLinks, injectPortalManifest } from "./_core/vite";

// نظّف أي قيم كتبتها الاختبارات على إعدادات الإنتاج
afterAll(async () => {
  for (const portal of PORTAL_SPLASH_KEYS) {
    const raw = await db.getAppSetting(settingKeyForSplash(portal));
    if (raw && raw.includes("#123456")) {
      await db.setAppSetting(settingKeyForSplash(portal), "");
    }
  }
});

describe("hex color helpers", () => {
  it("validates hex colors in both short and long form", () => {
    expect(isHexColor("#7c3aed")).toBe(true);
    expect(isHexColor("#abc")).toBe(true);
    expect(isHexColor("7c3aed")).toBe(false);
    expect(isHexColor("#12345")).toBe(false);
    expect(isHexColor("red")).toBe(false);
  });

  it("expands short hex correctly when converting to rgb", () => {
    expect(hexToRgb("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb("#000000")).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb("#7c3aed")).toEqual({ r: 124, g: 58, b: 237 });
  });

  it("lightens and darkens colors within bounds", () => {
    expect(shiftColor("#000000", 1)).toBe("#ffffff");
    expect(shiftColor("#ffffff", -1)).toBe("#000000");
    // التفتيح يجب أن يرفع السطوع والتعتيم يخفضه
    expect(colorLuminance(shiftColor("#7c3aed", 0.4))).toBeGreaterThan(
      colorLuminance("#7c3aed"),
    );
    expect(colorLuminance(shiftColor("#7c3aed", -0.4))).toBeLessThan(
      colorLuminance("#7c3aed"),
    );
  });

  it("picks a light status bar for dark colors and default for light ones", () => {
    expect(statusBarStyleForColor("#0f172a")).toBe("black-translucent");
    expect(statusBarStyleForColor("#fefce8")).toBe("default");
  });
});

describe("iOS splash sizes", () => {
  it("covers common iPhone and iPad devices in both orientations", () => {
    // 17 جهازاً × اتجاهين
    expect(IOS_SPLASH_SIZES).toHaveLength(34);
    const portrait = IOS_SPLASH_SIZES.filter((s) => s.orientation === "portrait");
    const landscape = IOS_SPLASH_SIZES.filter((s) => s.orientation === "landscape");
    expect(portrait).toHaveLength(17);
    expect(landscape).toHaveLength(17);
    // مقاسات معروفة يجب أن تكون موجودة: iPhone 14 Pro (393×852@3) و iPhone 13 (390×844@3)
    expect(
      portrait.some((s) => s.width === 1179 && s.height === 2556),
    ).toBe(true);
    expect(
      portrait.some((s) => s.width === 1170 && s.height === 2532),
    ).toBe(true);
    // كل صورة عرضية هي مقلوب نظيرتها الطولية
    for (const p of portrait) {
      expect(
        landscape.some((l) => l.width === p.height && l.height === p.width),
      ).toBe(true);
    }
  });

  it("builds a media query that iOS can match", () => {
    const size = IOS_SPLASH_SIZES.find(
      (s) => s.deviceWidth === 390 && s.orientation === "portrait",
    )!;
    const q = splashMediaQuery(size);
    expect(q).toContain("(device-width: 390px)");
    expect(q).toContain("(device-height: 844px)");
    expect(q).toContain("(-webkit-device-pixel-ratio: 3)");
    expect(q).toContain("(orientation: portrait)");
  });

  it("only allows generating known device sizes", () => {
    const known = IOS_SPLASH_SIZES[0];
    expect(isAllowedSplashSize(known.width, known.height)).toBe(true);
    // مقاسات عشوائية ترفض لتفادي إساءة استخدام مسار التوليد
    expect(isAllowedSplashSize(999, 999)).toBe(false);
    expect(isAllowedSplashSize(5000, 5000)).toBe(false);
  });

  it("derives a stable image path per portal and size", () => {
    const size = IOS_SPLASH_SIZES[0];
    expect(splashImagePath("customer", size)).toBe(
      `/splash-customer-${size.width}x${size.height}.png`,
    );
    expect(splashImagePath("driver", size)).toContain("/splash-driver-");
  });
});

describe("splash svg composition", () => {
  it("includes the portal title, gradient and logo when provided", () => {
    const svg = buildSplashSvg({
      width: 1170,
      height: 2532,
      color: "#7c3aed",
      title: "مصدر سوبرماركت",
      logoDataUri: "data:image/png;base64,AAAA",
    });
    expect(svg).toContain('width="1170"');
    expect(svg).toContain('height="2532"');
    expect(svg).toContain("مصدر سوبرماركت");
    expect(svg).toContain("linearGradient");
    expect(svg).toContain('href="data:image/png;base64,AAAA"');
  });

  it("omits the image node when no logo is available", () => {
    const svg = buildSplashSvg({
      width: 640,
      height: 1136,
      color: "#0284c7",
      title: "مصدر الادارة",
      logoDataUri: null,
    });
    expect(svg).not.toContain("<image");
    // البطاقة البيضاء تبقى موجودة كإطار للشعار
    expect(svg).toContain('fill="#ffffff"');
  });
});

describe("portal splash settings persistence", () => {
  it("returns portal defaults when nothing is stored", async () => {
    await resetPortalSplash("admin");
    const settings = await getPortalSplash("admin");
    const defaults = defaultSplashSettings("admin");
    expect(settings.color).toBe(defaults.color);
    expect(settings.backgroundColor).toBe(defaults.backgroundColor);
    expect(settings.logoUrl).toBe("");
    expect(settings.custom).toBe(false);
  });

  it("stores and reads back a custom color and logo per portal", async () => {
    await setPortalSplash("admin", {
      color: "#123456",
      backgroundColor: "#123456",
      logoUrl: "/manus-storage/branding/splash-logo-admin-1.png",
    });
    const stored = await getPortalSplash("admin");
    expect(stored.color).toBe("#123456");
    expect(stored.logoUrl).toBe("/manus-storage/branding/splash-logo-admin-1.png");
    expect(stored.custom).toBe(true);
    // البوابات الأخرى لا تتأثر — التخصيص مستقل لكل بوابة
    const customer = await getPortalSplash("customer");
    expect(customer.color).not.toBe("#123456");
  });

  it("falls back to defaults on malformed stored json", async () => {
    await db.setAppSetting(settingKeyForSplash("admin"), "{not-json");
    const settings = await getPortalSplash("admin");
    expect(settings.color).toBe(defaultSplashSettings("admin").color);
    expect(settings.custom).toBe(false);
  });

  it("reset clears the customization", async () => {
    await setPortalSplash("admin", {
      color: "#123456",
      backgroundColor: "#123456",
      logoUrl: "",
    });
    await resetPortalSplash("admin");
    const settings = await getPortalSplash("admin");
    expect(settings.custom).toBe(false);
  });
});

describe("apple-touch-startup-image injection", () => {
  const SAMPLE_HTML = `<html><head><link rel="manifest" href="/manifest.webmanifest" /><meta name="theme-color" content="#0ea5e9" /><meta name="apple-mobile-web-app-title" content="مصدر" /><link rel="apple-touch-icon" href="/app-icon?s=192" /><meta name="apple-mobile-web-app-status-bar-style" content="default" /><meta name="portal-splash-color" content="#0ea5e9" /><style id="portal-boot-bg">html,body,#root{background:#f0f9ff;}</style></head><body></body></html>`;

  it("builds one startup-image link per device size", () => {
    const links = buildAppleSplashLinks("customer");
    const count = links.split("apple-touch-startup-image").length - 1;
    expect(count).toBe(IOS_SPLASH_SIZES.length);
    expect(links).toContain("/splash-customer-");
    expect(links).toContain("-webkit-device-pixel-ratio");
  });

  it("injects startup images and status bar style for portal pages", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/customer");
    const count = out.split("apple-touch-startup-image").length - 1;
    expect(count).toBe(IOS_SPLASH_SIZES.length);
    expect(out).toContain('href="/splash-customer-1170x2532.png"');
    // شريط الحالة يتبع سطوع اللون البنفسجي الداكن
    expect(out).toContain(
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    );
  });

  it("uses the admin-configured color and logo when provided", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/driver", {
      color: "#fefce8",
      backgroundColor: "#ffffff",
      logoUrl: "/manus-storage/branding/splash-logo-driver-9.png",
      custom: true,
    });
    expect(out).toContain('<meta name="theme-color" content="#fefce8" />');
    expect(out).toContain(
      '<link rel="apple-touch-icon" href="/manus-storage/branding/splash-logo-driver-9.png" />',
    );
    expect(out).toContain("html,body,#root{background:#ffffff;}");
    // لون فاتح ⇒ شريط حالة افتراضي (نص داكن)
    expect(out).toContain(
      '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
    );
  });

  it("does not add startup images to the landing page", () => {
    const out = injectPortalManifest(SAMPLE_HTML, "/");
    expect(out).not.toContain("apple-touch-startup-image");
  });
});
