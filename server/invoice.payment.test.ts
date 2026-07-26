import { describe, expect, it, beforeAll } from "vitest";
import { appRouter } from "./routers";
import * as db from "./db";
import bcrypt from "bcryptjs";

function makeCtx() {
  return { user: null, req: {} as any, res: {} as any };
}

const suffix = Date.now().toString().slice(-6);

describe("تدفق رقم الفاتورة وطريقة الدفع", () => {
  let driverToken: string;
  let orderId: number;

  beforeAll(async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    // إنشاء مندوب اختبار
    const passwordHash = await bcrypt.hash("driver123", 10);
    await db.createDriver({
      name: `مندوب فاتورة ${suffix}`,
      username: `invdrv${suffix}`,
      phone: `0791${suffix}9`,
      passwordHash,
    } as any);
    const login = await caller.auth.driverLogin({
      username: `invdrv${suffix}`,
      password: "driver123",
    });
    driverToken = login.token;

    // تسجيل عميل وإنشاء طلب
    const reg = await caller.auth.customerRegister({
      name: "عميل فاتورة",
      phone: `0781${suffix}7`,
      password: "test123456",
      country: "البحرين",
      city: "المنامة",
      flat: "22",
      building: "900",
      road: "1010",
      block: "115",
      area: "السيف",
      locationLat: 26.2361,
      locationLng: 50.5433,
    });
    const created = await caller.orders.create({
      token: reg.token,
      products: "طلب اختبار فاتورة",
      pickupAddress: "مطعم الاختبار",
      deliveryAddress: "السيف، المنامة",
    });
    orderId = created.id as number;
    // قبول الطلب من المندوب
    await caller.orders.driverAccept({ token: driverToken, orderId });
  }, 60000);

  it("يرفض بدء التوصيل بدون رقم فاتورة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery" })
    ).rejects.toThrow(/فاتورة/);
  }, 30000);

  it("يقبل بدء التوصيل مع رقم فاتورة ويحفظه", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await caller.orders.updateStatus({
      token: driverToken,
      orderId,
      status: "in_delivery",
      invoiceNumber: `INV-${suffix}`,
    });
    const order = await db.getOrderById(orderId);
    expect(order?.status).toBe("in_delivery");
    expect(order?.invoiceNumber).toBe(`INV-${suffix}`);
  }, 30000);

  it("يرفض إتمام التسليم بدون طريقة دفع", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.updateStatus({ token: driverToken, orderId, status: "delivered" })
    ).rejects.toThrow(/الدفع/);
  }, 30000);

  it("يقبل التسليم مع طريقة دفع (بنفت) ويحفظها", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await caller.orders.updateStatus({
      token: driverToken,
      orderId,
      status: "delivered",
      paymentMethod: "benefit",
    });
    const order = await db.getOrderById(orderId);
    expect(order?.status).toBe("delivered");
    expect(order?.paymentMethod).toBe("benefit");
  }, 30000);

  it("يرفض التسجيل بدون الحقول الإجبارية الجديدة", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.customerRegister({
        name: "ناقص",
        phone: `0771${suffix}3`,
        password: "test123456",
      } as any)
    ).rejects.toThrow();
  }, 30000);
});
