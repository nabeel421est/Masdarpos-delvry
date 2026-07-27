import { describe, it, expect, beforeAll } from "vitest";
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { appRouter } from "./routers";
import * as db from "./db";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

const suffix = Date.now().toString().slice(-6);

describe("حالة توفر المندوب (متاح / غير متاح)", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverId: number;
  let driverToken: string;
  let customerId: number;
  let orderId: number;

  beforeAll(async () => {
    // مدير + جلسة إدارة
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار التوفر",
      username: `avl_admin_${nanoid(6)}`,
      passwordHash,
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    // مندوب + جلسة مندوب
    const caller = appRouter.createCaller(adminCtx as any);
    const createdDriver = await caller.drivers.create({
      name: `مندوب توفر ${suffix}`,
      phone: `0795${suffix}7`,
      username: `avldrv${suffix}`,
      password: "driver123",
    });
    driverId = createdDriver.id as number;
    driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId);

    // عميل + طلب جديد متاح
    const custHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل توفر ${suffix}`,
      phone: `0796${suffix}9`,
      passwordHash: custHash,
    })) as number;
    orderId = (await db.createOrder({
      orderNumber: `TST-AVL-${suffix}`,
      customerId,
      products: "منتج اختبار التوفر",
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "عنوان استلام اختبار",
      status: "new",
    })) as number;
  }, 60000);

  it("المندوب الجديد متاح افتراضياً ويرى الطلبات المتاحة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const profile = await caller.drivers.myProfile({ token: driverToken });
    expect(profile?.isAvailable).toBe(true);
    const available = await caller.orders.available({ token: driverToken });
    expect(available.some((o: any) => o.id === orderId)).toBe(true);
  });

  it("تبديل التوفر يجعله غير متاح فيختفي عنه الطلب ويُمنع من القبول", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const toggled = await caller.drivers.toggleAvailability({ token: driverToken });
    expect(toggled.isAvailable).toBe(false);

    const available = await caller.orders.available({ token: driverToken });
    expect(available.length).toBe(0);

    await expect(
      caller.orders.driverAccept({ token: driverToken, orderId })
    ).rejects.toThrow();
  });

  it("إعادة التبديل تجعله متاحاً ويستطيع قبول الطلب", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const toggled = await caller.drivers.toggleAvailability({ token: driverToken });
    expect(toggled.isAvailable).toBe(true);

    const accepted = await caller.orders.driverAccept({ token: driverToken, orderId });
    expect(accepted.success).toBe(true);

    // تنظيف: إلغاء الطلب حتى لا يبقى نشطاً
    await db.updateOrderStatus(orderId, "cancelled");
  });

  it("toggleAvailability يرفض توكن غير صالح", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.drivers.toggleAvailability({ token: "bad-token" })
    ).rejects.toThrow();
  });
});
