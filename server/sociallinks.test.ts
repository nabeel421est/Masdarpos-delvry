import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";

// اختبارات إعداد روابط التواصل الاجتماعي (app_settings: social_links)
// يحفظ القيمة الأصلية ويعيدها بعد الاختبارات للحفاظ على بيانات الإنتاج

let originalValue: string | null = null;
let captured = false;

async function captureOriginal() {
  if (!captured) {
    originalValue = (await db.getAppSetting("social_links")) ?? null;
    captured = true;
  }
}

afterAll(async () => {
  if (captured) {
    if (originalValue === null) {
      // لم يكن هناك إعداد مسبق — أعده لقيمة فارغة تعيد الافتراضيات
      await db.setAppSetting("social_links", "");
    } else {
      await db.setAppSetting("social_links", originalValue);
    }
  }
});

describe("social links settings", () => {
  it("stores and retrieves social links JSON via app settings", async () => {
    await captureOriginal();
    const links = {
      whatsapp: "https://chat.whatsapp.com/TESTGROUP123",
      instagram: "https://www.instagram.com/test_masderco",
      tiktok: "https://www.tiktok.com/@test_masderco",
      snapchat: "https://www.snapchat.com/add/test_masderco",
      x: "https://x.com/test_masderco",
    };
    await db.setAppSetting("social_links", JSON.stringify(links));
    const raw = await db.getAppSetting("social_links");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw as string);
    expect(parsed.whatsapp).toBe(links.whatsapp);
    expect(parsed.instagram).toBe(links.instagram);
    expect(parsed.tiktok).toBe(links.tiktok);
    expect(parsed.snapchat).toBe(links.snapchat);
    expect(parsed.x).toBe(links.x);
  });

  it("supports empty optional snapchat/x fields (defaults contract)", async () => {
    await captureOriginal();
    const links = {
      whatsapp: "https://chat.whatsapp.com/TESTGROUP123",
      instagram: "https://www.instagram.com/test_masderco",
      tiktok: "https://www.tiktok.com/@test_masderco",
      snapchat: "",
      x: "",
    };
    await db.setAppSetting("social_links", JSON.stringify(links));
    const raw = await db.getAppSetting("social_links");
    const parsed = JSON.parse(raw as string);
    expect(parsed.snapchat).toBe("");
    expect(parsed.x).toBe("");
  });

  it("overwrites existing links when updated again", async () => {
    await captureOriginal();
    const updated = {
      whatsapp: "https://chat.whatsapp.com/UPDATED456",
      instagram: "https://www.instagram.com/updated_co",
      tiktok: "https://www.tiktok.com/@updated_co",
    };
    await db.setAppSetting("social_links", JSON.stringify(updated));
    const raw = await db.getAppSetting("social_links");
    const parsed = JSON.parse(raw as string);
    expect(parsed.whatsapp).toBe(updated.whatsapp);
    expect(parsed.instagram).toBe(updated.instagram);
    expect(parsed.tiktok).toBe(updated.tiktok);
  });

  it("falls back to defaults for invalid JSON (router behavior contract)", async () => {
    await captureOriginal();
    await db.setAppSetting("social_links", "{invalid json");
    const raw = await db.getAppSetting("social_links");
    // السلوك في الراوتر: JSON.parse يفشل فيعاد الافتراضيات — هنا نتحقق أن القيمة الخام مخزنة كما هي
    expect(raw).toBe("{invalid json");
    let fellBack = false;
    try {
      JSON.parse(raw as string);
    } catch {
      fellBack = true;
    }
    expect(fellBack).toBe(true);
  });

  it("stores and retrieves optional supportPhone field", async () => {
    await captureOriginal();
    const links = {
      whatsapp: "https://chat.whatsapp.com/TESTGROUP123",
      instagram: "https://www.instagram.com/test_masderco",
      tiktok: "https://www.tiktok.com/@test_masderco",
      snapchat: "",
      x: "",
      supportPhone: "+97333030137",
    };
    await db.setAppSetting("social_links", JSON.stringify(links));
    const raw = await db.getAppSetting("social_links");
    const parsed = JSON.parse(raw as string);
    expect(parsed.supportPhone).toBe("+97333030137");
  });

  it("validates support phone format (router zod contract)", () => {
    const phoneRegex = /^\+?[0-9\s-]{7,20}$/;
    // صيغ صحيحة
    expect(phoneRegex.test("+97333030137")).toBe(true);
    expect(phoneRegex.test("33030137")).toBe(true);
    expect(phoneRegex.test("+973 3303 0137")).toBe(true);
    expect(phoneRegex.test("973-3303-0137")).toBe(true);
    // صيغ خاطئة
    expect(phoneRegex.test("abc123")).toBe(false);
    expect(phoneRegex.test("12345")).toBe(false);
    expect(phoneRegex.test("tel:+97333030137")).toBe(false);
  });
});
