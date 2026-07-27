import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// اختبارات بنر بوابة المندوب (app_settings: driver_banner_slides)
// يحفظ القيمة الأصلية ويعيدها بعد الاختبارات للحفاظ على بيانات الإنتاج

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { cookie: () => {}, clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

let originalValue: string | null = null;
let captured = false;
async function captureOriginal() {
  if (!captured) {
    originalValue = (await db.getAppSetting("driver_banner_slides")) ?? null;
    captured = true;
  }
}

afterAll(async () => {
  if (captured) {
    await db.setAppSetting("driver_banner_slides", originalValue ?? "");
  }
});

describe("driver banner settings", () => {
  it("returns disabled banner when no setting exists", async () => {
    await captureOriginal();
    await db.setAppSetting("driver_banner_slides", "");
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.driverBanner();
    expect(res.enabled).toBe(false);
    expect(res.slides).toEqual([]);
  });

  it("stores slides and public query returns them when enabled", async () => {
    await captureOriginal();
    await db.setAppSetting(
      "driver_banner_slides",
      JSON.stringify({
        enabled: true,
        slides: [
          { imageUrl: "", title: "عرض خاص", text: "خصم على التوصيل هذا الأسبوع" },
          { imageUrl: "https://example.com/banner2.jpg", title: "", text: "" },
        ],
      }),
    );
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.driverBanner();
    expect(res.enabled).toBe(true);
    expect(res.slides.length).toBe(2);
    expect(res.slides[0].title).toBe("عرض خاص");
    expect(res.slides[1].imageUrl).toBe("https://example.com/banner2.jpg");
  });

  it("reports disabled when enabled=false even with slides", async () => {
    await captureOriginal();
    await db.setAppSetting(
      "driver_banner_slides",
      JSON.stringify({ enabled: false, slides: [{ imageUrl: "", title: "مخفي", text: "" }] }),
    );
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.driverBanner();
    expect(res.enabled).toBe(false);
  });

  it("filters out empty slides and caps at 5", async () => {
    await captureOriginal();
    const manySlides = Array.from({ length: 7 }, (_, i) => ({
      imageUrl: "",
      title: i === 0 ? "" : `شريحة ${i}`,
      text: "",
    }));
    await db.setAppSetting(
      "driver_banner_slides",
      JSON.stringify({ enabled: true, slides: manySlides }),
    );
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.driverBanner();
    expect(res.slides.length).toBeLessThanOrEqual(5);
    expect(res.slides.every((s) => s.title || s.text || s.imageUrl)).toBe(true);
  });

  it("returns disabled on corrupted JSON", async () => {
    await captureOriginal();
    await db.setAppSetting("driver_banner_slides", "{not-json");
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.driverBanner();
    expect(res.enabled).toBe(false);
    expect(res.slides).toEqual([]);
  });

  it("rejects setDriverBanner without admin session", async () => {
    const caller = appRouter.createCaller(createPublicContext());
    await expect(
      caller.settings.setDriverBanner({ enabled: true, slides: [] }),
    ).rejects.toThrowError();
  });
});
