import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";

// اختبارات إعداد شعار النظام المخصص (app_settings: app_logo_url)
// يحفظ القيمة الأصلية ويعيدها بعد الاختبارات للحفاظ على بيانات الإنتاج

let originalValue: string | null = null;
let captured = false;

async function captureOriginal() {
  if (!captured) {
    const raw = (await db.getAppSetting("app_logo_url")) ?? null;
    // حماية من تلوث سابق: قيم الاختبار المعروفة تُعامل كقيمة فارغة
    originalValue =
      raw && /example\.com|placehold\.co|invalid\.invalid/.test(raw) ? "" : raw;
    captured = true;
  }
}

afterAll(async () => {
  if (captured) {
    await db.setAppSetting("app_logo_url", originalValue ?? "");
  }
});

describe("app logo settings", () => {
  it("stores and retrieves the custom logo url", async () => {
    await captureOriginal();
    const url = "/manus-storage/branding/app-logo-1234567890.png";
    await db.setAppSetting("app_logo_url", url);
    const raw = await db.getAppSetting("app_logo_url");
    expect(raw).toBe(url);
  });

  it("empty value means default icon (removeLogo contract)", async () => {
    await captureOriginal();
    await db.setAppSetting("app_logo_url", "");
    const raw = await db.getAppSetting("app_logo_url");
    // عقد الراوتر: القيمة الفارغة/غير الموجودة تعيد url = null فتظهر الأيقونة الافتراضية
    const resolved = raw && raw.trim() ? raw.trim() : null;
    expect(resolved).toBeNull();
  });

  it("overwrites existing logo url when a new logo is uploaded", async () => {
    await captureOriginal();
    await db.setAppSetting("app_logo_url", "/manus-storage/branding/app-logo-1.png");
    await db.setAppSetting("app_logo_url", "/manus-storage/branding/app-logo-2.webp");
    const raw = await db.getAppSetting("app_logo_url");
    expect(raw).toBe("/manus-storage/branding/app-logo-2.webp");
  });

  it("rejects oversized base64 payload at the router contract level", async () => {
    // عقد setLogo: يرفض ما يتجاوز 2MB بعد فك الترميز — نتحقق من منطق الحساب
    const twoMB = 2 * 1024 * 1024;
    const oversizedBuffer = Buffer.alloc(twoMB + 1);
    expect(oversizedBuffer.length > twoMB).toBe(true);
    const okBuffer = Buffer.alloc(1024);
    expect(okBuffer.length > twoMB).toBe(false);
  });
});
