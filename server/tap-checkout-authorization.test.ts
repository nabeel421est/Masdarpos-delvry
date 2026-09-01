import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import { makeCtx } from "./test-helpers";

const suffix = randomUUID().slice(0, 8);
const ownerToken = `tap-owner-${randomUUID()}`;
const otherToken = `tap-other-${randomUUID()}`;
let ownerId = 0;
let otherId = 0;
let orderId = 0;

describe("تصريح إنشاء Checkout عبر Tap", () => {
  beforeAll(async () => {
    ownerId = Number(await db.createCustomer({
      name: "مالك طلب Tap للاختبار",
      phone: `0791${suffix}`,
      passwordHash: "test-only-no-login",
    }));
    otherId = Number(await db.createCustomer({
      name: "عميل آخر لاختبار Tap",
      phone: `0792${suffix}`,
      passwordHash: "test-only-no-login",
    }));
    await db.createSession(ownerToken, "customer", ownerId);
    await db.createSession(otherToken, "customer", otherId);
    orderId = Number(await db.createOrder({
      orderNumber: `ST-TAP-${suffix}`,
      customerId: ownerId,
      products: "طلب اختبار تصريح Tap",
      storeItems: JSON.stringify([{ productId: 1, name: "صنف تجريبي", qty: 1, price: 1.25, lineTotal: 1.25 }]),
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
      fulfillmentType: "delivery",
      paymentMethod: "card",
      grandTotal: "1.250",
      approvalStatus: "not_required",
    }));
  });

  afterAll(async () => {
    const database = await db.getDb();
    if (!database) return;
    const { customers, orders, sessions } = await import("../drizzle/schema");
    const { eq, inArray } = await import("drizzle-orm");
    await database.delete(sessions).where(inArray(sessions.token, [ownerToken, otherToken]));
    if (orderId) await database.delete(orders).where(eq(orders.id, orderId));
    await database.delete(customers).where(inArray(customers.id, [ownerId, otherId].filter(Boolean)));
  });

  it("يرفض طلب عميل آخر قبل قراءة الإعدادات أو الاتصال بـ Tap، حتى مع حقول عميل إضافية", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const caller = appRouter.createCaller(makeCtx() as any);

    await expect(
      caller.delivery.tapCreateCheckout({ token: otherToken, orderId, amount: "0.001" } as any)
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("يرفض الجلسة المنتهية قبل الوصول إلى الطلب أو Tap", async () => {
    const database = await db.getDb();
    const { sessions } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    await database!.update(sessions).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(sessions.token, ownerToken));

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.delivery.tapCreateCheckout({ token: ownerToken, orderId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
