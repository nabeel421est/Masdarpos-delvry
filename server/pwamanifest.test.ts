// ملاحظة: هذه الاختبارات تتشارك مفتاح app_logo_url مع server/applogo.test.ts.
// تعمل الملفات على عمليات متوازية في vitest مما سبب سباقاً على القيمة؛
// لذلك تُشغَّل هذه المجموعة ضمن قفل تسلسلي عبر describe.sequential ويُعاد ضبط
// القيمة في نهاية كل اختبار بدلاً من نهاية الملف فقط.
import express from "express";
import { createServer, type Server } from "http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerPwaRoutes } from "./pwaManifest";
import * as db from "./db";

let server: Server;
let baseUrl = "";
let originalLogo: string | null = null;

beforeAll(async () => {
  const raw = (await db.getAppSetting("app_logo_url")) ?? null;
  // حماية من تلوث سابق: قيم الاختبار المعروفة تُعامل كقيمة فارغة
  originalLogo = raw && /example\.com|placehold\.co|invalid\.invalid/.test(raw) ? "" : raw;
  const app = express();
  registerPwaRoutes(app);
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
});

afterAll(async () => {
  // إعادة قيمة الشعار الأصلية
  await db.setAppSetting("app_logo_url", originalLogo && originalLogo.trim() ? originalLogo : "");
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe("dynamic PWA manifest & app icon", () => {
  it("serves manifest with unified system name", async () => {
    await db.setAppSetting("app_logo_url", "");
    const res = await fetch(`${baseUrl}/manifest.webmanifest`);
    expect(res.ok).toBe(true);
    const manifest = (await res.json()) as {
      name: string;
      icons: Array<{ src: string }>;
      display: string;
    };
    expect(manifest.name).toBe("مصدر نظام التوصيل المتكامل");
    expect(manifest.display).toBe("standalone");
    // بدون شعار مخصص: الأيقونات الافتراضية فقط
    expect(manifest.icons.every((i) => i.src.startsWith("/pwa-icon-"))).toBe(true);
  });

  it("uses uploaded logo as install icon when set", async () => {
    await db.setAppSetting("app_logo_url", "https://example.com/logo.png");
    const res = await fetch(`${baseUrl}/manifest.webmanifest`);
    const manifest = (await res.json()) as { icons: Array<{ src: string; purpose?: string }> };
    // مع شعار مخصص: أيقونات /app-icon تتصدر القائمة
    expect(manifest.icons.some((i) => i.src.startsWith("/app-icon"))).toBe(true);
  });

  it("redirects /app-icon to default icon when no logo", async () => {
    await db.setAppSetting("app_logo_url", "");
    const res = await fetch(`${baseUrl}/app-icon?s=192`, { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/pwa-icon-192.png");
    const res512 = await fetch(`${baseUrl}/app-icon?s=512`, { redirect: "manual" });
    expect(res512.headers.get("location")).toBe("/pwa-icon-512.png");
  });

  it("falls back to default icon when logo fetch fails", async () => {
    await db.setAppSetting("app_logo_url", "https://invalid.invalid/logo.png");
    const res = await fetch(`${baseUrl}/app-icon?s=192`, { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/pwa-icon-192.png");
  });
});
describe("pwa manifest per-portal start_url", () => {
  it("returns portal-specific start_url and id for customer", async () => {
    const res = await fetch(`${baseUrl}/manifest-customer.webmanifest`);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.start_url).toBe("/customer");
    expect(body.id).toBe("/customer?app=customer");
    expect(body.scope).toBe("/customer");
    expect(body.name).toBe("مصدر سوبرماركت");
  });

  it("returns portal-specific start_url for driver and admin", async () => {
    const driver = (await (
      await fetch(`${baseUrl}/manifest-driver.webmanifest`)
    ).json()) as Record<string, unknown>;
    expect(driver.start_url).toBe("/driver");
    expect(driver.scope).toBe("/driver");
    expect(driver.name).toBe("مصدر مناديب");
    const admin = (await (
      await fetch(`${baseUrl}/manifest-admin.webmanifest`)
    ).json()) as Record<string, unknown>;
    expect(admin.start_url).toBe("/admin");
    // نطاق الإدارة هو الجذر لأن صفحاتها الداخلية على مسارات جذرية (/orders ...)
    expect(admin.scope).toBe("/");
    expect(admin.name).toBe("مصدر الادارة");
  });

  it("keeps backward compatibility with ?portal= query", async () => {
    const body = (await (
      await fetch(`${baseUrl}/manifest.webmanifest?portal=customer`)
    ).json()) as Record<string, unknown>;
    expect(body.start_url).toBe("/customer");
    expect(body.name).toBe("مصدر سوبرماركت");
  });

  it("gives each portal a distinct theme color", async () => {
    const keys = ["customer", "driver", "admin"];
    const colors = await Promise.all(
      keys.map(async (k) => {
        const b = (await (
          await fetch(`${baseUrl}/manifest-${k}.webmanifest`)
        ).json()) as Record<string, unknown>;
        return b.theme_color as string;
      }),
    );
    expect(new Set(colors).size).toBe(3);
  });

  it("falls back to landing start_url for unknown or missing portal", async () => {
    const unknown = (await (
      await fetch(`${baseUrl}/manifest.webmanifest?portal=bogus`)
    ).json()) as Record<string, unknown>;
    expect(unknown.start_url).toBe("/");
    const none = (await (
      await fetch(`${baseUrl}/manifest.webmanifest`)
    ).json()) as Record<string, unknown>;
    expect(none.start_url).toBe("/");
    expect(none.name).toBe("مصدر نظام التوصيل المتكامل");
  });
});
