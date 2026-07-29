// اختبارات نوع الاستلام (توصيل/استلام من المحل) والعنوان التلقائي وسجل طلبات العميل للإدارة
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import { registerVerifiedCustomer } from "./test-helpers";

function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

const suffix = Date.now().toString().slice(-6);
const createdOrderIds: number[] = [];
let customerId = 0;
let customerToken = "";
let incompleteCustomerId = 0;
let adminCtx: ReturnType<typeof makeCtx>;

beforeAll(async () => {
  // جلسة إدارة مؤقتة
  const uname = `ff_admin_${nanoid(6)}`;
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  const adminId = await db.createAdmin({ name: "مدير اختبار الاستلام", username: uname, passwordHash });
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId as number);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  // عميل بعنوان كامل
  const pubCaller = appRouter.createCaller(makeCtx() as any);
  const reg = await registerVerifiedCustomer(pubCaller, {
    name: "عميل نوع الاستلام",
    phone: `0790${suffix}`,
    password: "test123456",
    country: "BH",
    city: "المنامة",
    flat: "12",
    building: "77",
    road: "1802",
    block: "318",
    area: "الحورة",
    locationLat: 26.2285,
    locationLng: 50.586,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;
}, 60000);

afterAll(async () => {
  const database = await db.getDb();
  if (!database) return;
  const { orders, customers } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  for (const id of createdOrderIds) {
    await database.delete(orders).where(eq(orders.id, id));
  }
  if (customerId) await database.delete(customers).where(eq(customers.id, customerId));
  if (incompleteCustomerId) await database.delete(customers).where(eq(customers.id, incompleteCustomerId));
});

describe("نوع الاستلام والعنوان التلقائي", () => {
  it("ينشئ طلب توصيل بعنوان مبني تلقائياً من بيانات العميل", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب توصيل تجريبي",
      fulfillmentType: "delivery",
    });
    createdOrderIds.push(created.id as number);

    const order = await db.getOrderById(created.id as number);
    expect(order?.fulfillmentType).toBe("delivery");
    expect(order?.deliveryAddress).toContain("شقة 12");
    expect(order?.deliveryAddress).toContain("الحورة");
    expect(order?.deliveryLat).toBeTruthy();
    expect(order?.deliveryLng).toBeTruthy();

    await caller.orders.customerCancel({ token: customerToken, orderId: created.id as number });
  });

  it("ينشئ طلب استلام من المحل دون عنوان توصيل", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب استلام من المحل",
      fulfillmentType: "pickup",
    });
    createdOrderIds.push(created.id as number);

    const order = await db.getOrderById(created.id as number);
    expect(order?.fulfillmentType).toBe("pickup");
    expect(order?.deliveryAddress).toBe("استلام من المحل");

    await caller.orders.customerCancel({ token: customerToken, orderId: created.id as number });
  });

  it("يرفض طلب توصيل لعميل بدون عنوان مكتمل", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    incompleteCustomerId = (await db.createCustomer({
      name: `ناقص_${nanoid(4)}`,
      phone: `0791${suffix}`,
      passwordHash: "x",
    })) as number;
    const incompleteToken = nanoid(64);
    await db.createSession(incompleteToken, "customer", incompleteCustomerId);

    await expect(
      caller.orders.create({
        token: incompleteToken,
        products: "طلب توصيل بلا عنوان",
        fulfillmentType: "delivery",
      })
    ).rejects.toThrow();

    // لكن يمكنه طلب استلام من المحل
    const pickup = await caller.orders.create({
      token: incompleteToken,
      products: "استلام بلا عنوان",
      fulfillmentType: "pickup",
    });
    createdOrderIds.push(pickup.id as number);
    await caller.orders.customerCancel({ token: incompleteToken, orderId: pickup.id as number });
  });
});

describe("سجل طلبات العميل للإدارة", () => {
  it("customers.orders يرجع سجل الطلبات بالتفصيل لجلسة الإدارة", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const rows = await caller.customers.orders({ customerId });
    expect(Array.isArray(rows)).toBe(true);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]).toHaveProperty("fulfillmentType");
    expect(rows[0]).toHaveProperty("invoiceNumber");
    expect(rows[0]).toHaveProperty("paymentMethod");
    expect(rows[0]).toHaveProperty("driverName");
  });

  it("يرفض جلسة غير إدارية", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(caller.customers.orders({ customerId })).rejects.toThrow();
  });
});
