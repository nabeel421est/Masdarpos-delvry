import { describe, expect, it, vi, beforeEach } from "vitest";

// نعزل قاعدة البيانات: نحاكي db.ts للتحكم في عدد استخدامات العميل
vi.mock("./db", () => ({
  getCouponUsageCountByCustomer: vi.fn(async () => 0),
  getAppSetting: vi.fn(async () => null),
}));

// نتجنب تحميل تبعيات ثقيلة يجرها routers.ts
vi.mock("./invoicePdf", () => ({
  generateInvoicePdf: vi.fn(async () => Buffer.from("pdf")),
  uploadInvoicePdf: vi.fn(async () => ({ url: "https://example.com/i.pdf" })),
}));
vi.mock("./whatsappService", () => ({
  isWhatsAppConfigured: () => false,
  trySendWhatsAppDocument: vi.fn(async () => true),
  trySendWhatsAppMessage: vi.fn(async () => true),
  sendWhatsAppMessage: vi.fn(async () => ({ ok: true })),
  getWhatsAppStatus: vi.fn(async () => ({ status: "disconnected" })),
  getWhatsAppHealth: vi.fn(async () => null),
}));

import { validateCouponForCustomer } from "./routers";
import * as db from "./db";

type CouponArg = Parameters<typeof validateCouponForCustomer>[0];

const baseCoupon = {
  id: 1,
  code: "SAVE10",
  description: null,
  discountType: "percent",
  discountValue: "10",
  maxDiscount: null,
  minOrderTotal: null,
  maxUses: null,
  maxUsesPerCustomer: null,
  usedCount: 0,
  expiresAt: null,
  isActive: true,
  createdAt: new Date(),
} as unknown as NonNullable<CouponArg>;

const mk = (patch: Record<string, unknown>) =>
  ({ ...baseCoupon, ...patch }) as unknown as NonNullable<CouponArg>;

describe("validateCouponForCustomer — التحقق من كوبونات الخصم", () => {
  beforeEach(() => {
    vi.mocked(db.getCouponUsageCountByCustomer).mockReset();
    vi.mocked(db.getCouponUsageCountByCustomer).mockResolvedValue(0);
  });

  it("يرفض كوبوناً غير موجود (null)", async () => {
    const r = await validateCouponForCustomer(null, 1, 10);
    expect(r.ok).toBe(false);
  });

  it("يقبل كوبون نسبة مئوية ويحسب الخصم بدقة 3 منازل", async () => {
    const r = await validateCouponForCustomer(baseCoupon, 1, 12.5);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.discount).toBeCloseTo(1.25, 3);
  });

  it("يحترم الحد الأقصى للخصم في الكوبون النسبي", async () => {
    const r = await validateCouponForCustomer(mk({ maxDiscount: "1.000" }), 1, 50);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.discount).toBe(1);
  });

  it("يقبل كوبون مبلغ ثابت ولا يتجاوز الخصم قيمة الطلب", async () => {
    const r = await validateCouponForCustomer(
      mk({ discountType: "fixed", discountValue: "5.000" }),
      1,
      3
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.discount).toBe(3);
  });

  it("يرفض الكوبون الموقوف", async () => {
    const r = await validateCouponForCustomer(mk({ isActive: false }), 1, 10);
    expect(r.ok).toBe(false);
  });

  it("يرفض الكوبون المنتهي", async () => {
    const r = await validateCouponForCustomer(
      mk({ expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) }),
      1,
      10
    );
    expect(r.ok).toBe(false);
  });

  it("يرفض عند عدم بلوغ الحد الأدنى للطلب", async () => {
    const r = await validateCouponForCustomer(mk({ minOrderTotal: "20.000" }), 1, 10);
    expect(r.ok).toBe(false);
  });

  it("يرفض عند استنفاد الحد الأقصى للاستخدامات الكلي", async () => {
    const r = await validateCouponForCustomer(mk({ maxUses: 5, usedCount: 5 }), 1, 10);
    expect(r.ok).toBe(false);
  });

  it("يرفض عند بلوغ حد الاستخدام لكل عميل", async () => {
    vi.mocked(db.getCouponUsageCountByCustomer).mockResolvedValue(1);
    const r = await validateCouponForCustomer(mk({ maxUsesPerCustomer: 1 }), 1, 10);
    expect(r.ok).toBe(false);
  });
});
