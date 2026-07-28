import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// اختبارات البنر المتحرك الموحد (جدول banner_slides) لجمهوري المندوب والعميل:
// شرائح + روابط + جدولة زمنية + إحصائيات مشاهدات/نقرات + شعارات النطاقات.
// تحفظ الشرائح الأصلية وتعيدها بعد الاختبارات للحفاظ على بيانات الإنتاج.

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { cookie: () => {}, clearCookie: () => {} } as unknown as TrpcContext["res"],
  };
}

type OriginalSlide = Awaited<ReturnType<typeof db.listBannerSlides>>[number];
const originals: Record<"driver" | "customer", OriginalSlide[] | null> = {
  driver: null,
  customer: null,
};

async function captureOriginal(audience: "driver" | "customer") {
  if (originals[audience] === null) {
    originals[audience] = await db.listBannerSlides(audience);
  }
}

afterAll(async () => {
  for (const audience of ["driver", "customer"] as const) {
    const orig = originals[audience];
    if (orig !== null) {
      await db.replaceBannerSlides(
        audience,
        orig.map((s) => ({
          id: undefined,
          imageUrl: s.imageUrl,
          title: s.title,
          text: s.text,
          linkUrl: s.linkUrl,
          enabled: s.enabled,
          startAt: s.startAt ? Number(s.startAt) : null,
          endAt: s.endAt ? Number(s.endAt) : null,
        })),
      );
    }
  }
});

describe("banner slides (unified driver/customer)", () => {
  it("returns disabled banner when no slides exist", async () => {
    await captureOriginal("driver");
    await db.replaceBannerSlides("driver", []);
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.banner({ audience: "driver" });
    expect(res.enabled).toBe(false);
    expect(res.slides).toEqual([]);
  });

  it("saves and returns active slides with link for driver audience", async () => {
    await captureOriginal("driver");
    await db.replaceBannerSlides("driver", [
      {
        imageUrl: "/manus-storage/banner-test.png",
        title: "عرض خاص",
        text: "خصم للمناديب",
        linkUrl: "https://example.com/offer",
        enabled: 1,
        startAt: null,
        endAt: null,
      },
      {
        imageUrl: "",
        title: "شريحة معطلة",
        text: "",
        linkUrl: "",
        enabled: 0,
        startAt: null,
        endAt: null,
      },
    ]);
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.banner({ audience: "driver" });
    expect(res.enabled).toBe(true);
    expect(res.slides.length).toBe(1);
    expect(res.slides[0].title).toBe("عرض خاص");
    expect(res.slides[0].linkUrl).toBe("https://example.com/offer");
  });

  it("keeps driver and customer audiences separate", async () => {
    await captureOriginal("driver");
    await captureOriginal("customer");
    await db.replaceBannerSlides("customer", [
      {
        imageUrl: "",
        title: "عرض للعملاء",
        text: "توصيل مجاني",
        linkUrl: "",
        enabled: 1,
        startAt: null,
        endAt: null,
      },
    ]);
    const caller = appRouter.createCaller(createPublicContext());
    const customerRes = await caller.settings.banner({ audience: "customer" });
    expect(customerRes.slides.some((s) => s.title === "عرض للعملاء")).toBe(true);
    const driverRes = await caller.settings.banner({ audience: "driver" });
    expect(driverRes.slides.some((s) => s.title === "عرض للعملاء")).toBe(false);
  });

  it("hides slides outside their schedule window", async () => {
    await captureOriginal("driver");
    const now = Date.now();
    await db.replaceBannerSlides("driver", [
      { imageUrl: "", title: "منتهي", text: "", linkUrl: "", enabled: 1, startAt: now - 2 * 86400_000, endAt: now - 86400_000 },
      { imageUrl: "", title: "مستقبلي", text: "", linkUrl: "", enabled: 1, startAt: now + 86400_000, endAt: null },
      { imageUrl: "", title: "نشط الآن", text: "", linkUrl: "", enabled: 1, startAt: now - 3600_000, endAt: now + 3600_000 },
    ]);
    const caller = appRouter.createCaller(createPublicContext());
    const res = await caller.settings.banner({ audience: "driver" });
    const titles = res.slides.map((s) => s.title);
    expect(titles).toContain("نشط الآن");
    expect(titles).not.toContain("منتهي");
    expect(titles).not.toContain("مستقبلي");
  });

  it("records views and clicks per slide", async () => {
    await captureOriginal("driver");
    await db.replaceBannerSlides("driver", [
      { imageUrl: "", title: "إحصائيات", text: "", linkUrl: "https://example.com", enabled: 1, startAt: null, endAt: null },
    ]);
    const rows = await db.listBannerSlides("driver");
    const slide = rows.find((s) => s.title === "إحصائيات");
    expect(slide).toBeDefined();
    const caller = appRouter.createCaller(createPublicContext());
    await caller.settings.bannerView({ slideIds: [slide!.id] });
    await caller.settings.bannerView({ slideIds: [slide!.id] });
    await caller.settings.bannerClick({ slideId: slide!.id });
    const after = await db.listBannerSlides("driver");
    const updated = after.find((s) => s.id === slide!.id);
    expect(Number(updated?.views ?? 0)).toBeGreaterThanOrEqual(2);
    expect(Number(updated?.clicks ?? 0)).toBeGreaterThanOrEqual(1);
  });
});

describe("logo scopes", () => {
  it("falls back to system logo for portal scopes and allows override", async () => {
    const origSystem = (await db.getAppSetting("app_logo_url")) ?? null;
    const origDriver = (await db.getAppSetting("app_logo_url_driver")) ?? null;
    try {
      await db.setAppSetting("app_logo_url", "https://example.com/sys-logo.png");
      await db.setAppSetting("app_logo_url_driver", "");
      const caller = appRouter.createCaller(createPublicContext());
      const driverLogo = await caller.settings.logo({ scope: "driver" });
      expect(driverLogo.url).toBe("https://example.com/sys-logo.png");
      // شعار خاص بالمندوب يتجاوز شعار النظام
      await db.setAppSetting("app_logo_url_driver", "https://example.com/driver-logo.png");
      const driverLogo2 = await caller.settings.logo({ scope: "driver" });
      expect(driverLogo2.url).toBe("https://example.com/driver-logo.png");
      const systemLogo = await caller.settings.logo({ scope: "system" });
      expect(systemLogo.url).toBe("https://example.com/sys-logo.png");
    } finally {
      await db.setAppSetting("app_logo_url", origSystem ?? "");
      await db.setAppSetting("app_logo_url_driver", origDriver ?? "");
    }
  });
});
