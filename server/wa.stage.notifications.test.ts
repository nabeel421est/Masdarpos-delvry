// اختبارات رسائل واتساب لمراحل الطلب: قبول المندوب، جاري التوصيل، تم التسليم
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const waCalls: { phone: string; message: string; type?: string }[] = [];
vi.mock("./whatsappService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./whatsappService")>();
  return {
    ...actual,
    trySendWhatsAppMessage: async (phone: string, message: string, type?: string) => {
      waCalls.push({ phone, message, type });
      return true;
    },
    sendWhatsAppMessage: async (phone: string, message: string, type?: string) => {
      waCalls.push({ phone, message, type });
      return { success: true } as any;
    },
  };
});

import * as db from "./db";
import { appRouter, WA_TEMPLATE_KEYS } from "./routers";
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
let customerPhone = "";
let adminId = 0;
let adminCtx: ReturnType<typeof makeCtx>;
let driverId = 0;
let driverToken = "";

const storeItems = [{ productId: 1, name: "صنف مراحل", qty: 1, price: 2, lineTotal: 2 }];

async function clearActiveOrder() {
  const active = await db.getActiveOrderByCustomer(customerId);
  if (!active) return;
  const database = await db.getDb();
  if (!database) return;
  const { orders } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  await database.update(orders).set({ status: "delivered" }).where(eq(orders.id, active.id));
}

/** طلب متجر نقدي (لا يحتاج موافقة إدارية) جاهز لتدفق المندوب */
async function createStoreCashOrder() {
  await clearActiveOrder();
  const caller = appRouter.createCaller(makeCtx() as any);
  const created = await caller.orders.create({
    token: customerToken,
    products: "طلب اختبار مراحل واتساب",
    fulfillmentType: "delivery",
    paymentMethod: "cash",
    deliveryOption: "local",
    storeItems,
  });
  createdOrderIds.push(created.id as number);
  return created.id as number;
}

beforeAll(async () => {
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  adminId = (await db.createAdmin({
    name: `مدير اختبار المراحل ${nanoid(4)}`,
    username: `stg_admin_${nanoid(6)}`,
    passwordHash,
  })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  customerPhone = `0797${suffix}`;
  const reg = await registerVerifiedCustomer(appRouter.createCaller(makeCtx() as any), {
    name: "عميل اختبار المراحل",
    phone: customerPhone,
    password: "test123456",
    country: "BH",
    city: "المحرق",
    flat: "3",
    building: "22",
    road: "1500",
    block: "115",
    area: "الحد",
    locationLat: 26.2445,
    locationLng: 50.6553,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;

  const driverHash = await bcrypt.hash("driverpass123", 10);
  driverId = (await db.createDriver({
    name: `مندوب اختبار المراحل ${nanoid(4)}`,
    phone: `0798${suffix}`,
    username: `stg_driver_${nanoid(6)}`,
    passwordHash: driverHash,
    isActive: true,
    isAvailable: true,
    isOnline: true,
  })) as number;
  driverToken = nanoid(64);
  await db.createSession(driverToken, "driver", driverId);

  // ضبط قوالب المراحل الثلاث بنصوص مميّزة
  const adminCaller = appRouter.createCaller(adminCtx as any);
  await adminCaller.delivery.setWaTemplates({
    kind: "accepted",
    template: "قبول-اختبار {{orderNumber}} بواسطة {{driverName}}",
    enabled: true,
  });
  await adminCaller.delivery.setWaTemplates({
    kind: "inDelivery",
    template: "توصيل-اختبار {{orderNumber}}",
    enabled: true,
  });
  await adminCaller.delivery.setWaTemplates({
    kind: "delivered",
    template: "تسليم-اختبار {{orderNumber}} بمبلغ {{total}}",
    enabled: true,
  });
}, 120000);

/** انتظار وصول رسالة تحتوي نصاً معيّناً (الإرسال غير متزامن) */
async function waitForWa(fragment: string, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = waCalls.find((c) => c.message.includes(fragment));
    if (found) return found;
    await new Promise((r) => setTimeout(r, 200));
  }
  return undefined;
}

afterAll(async () => {
  const database = await db.getDb();
  if (!database) return;
  const { orders, customers, admins, drivers, appSettings } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  for (const id of createdOrderIds) {
    await database.delete(orders).where(eq(orders.id, id));
  }
  if (customerId) await database.delete(customers).where(eq(customers.id, customerId));
  if (adminId) await database.delete(admins).where(eq(admins.id, adminId));
  if (driverId) await database.delete(drivers).where(eq(drivers.id, driverId));
  for (const key of [
    WA_TEMPLATE_KEYS.accepted,
    WA_TEMPLATE_KEYS.acceptedEnabled,
    WA_TEMPLATE_KEYS.inDelivery,
    WA_TEMPLATE_KEYS.inDeliveryEnabled,
    WA_TEMPLATE_KEYS.delivered,
    WA_TEMPLATE_KEYS.deliveredEnabled,
  ]) {
    await database.delete(appSettings).where(eq(appSettings.settingKey, key));
  }
}, 90000);

describe("رسائل واتساب لمراحل الطلب", () => {
  it("ترسل رسالة عند قبول المندوب للطلب", { timeout: 90000 }, async () => {
    const orderId = await createStoreCashOrder();
    const driverCaller = appRouter.createCaller(makeCtx() as any);
    waCalls.length = 0;
    await driverCaller.orders.driverAccept({ token: driverToken, orderId });

    const msg = await waitForWa("قبول-اختبار");
    expect(msg).toBeTruthy();
    expect(msg?.message).not.toContain("{{");
    expect(msg?.type).toBe("order_accepted");
  });

  it("ترسل رسالة جاري التوصيل ثم رسالة التسليم", { timeout: 120000 }, async () => {
    const orderId = await createStoreCashOrder();
    const driverCaller = appRouter.createCaller(makeCtx() as any);
    await driverCaller.orders.driverAccept({ token: driverToken, orderId });

    waCalls.length = 0;
    await driverCaller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery" });
    expect(await waitForWa("توصيل-اختبار")).toBeTruthy();

    waCalls.length = 0;
    await driverCaller.orders.updateStatus({ token: driverToken, orderId, status: "delivered" });
    const delivered = await waitForWa("تسليم-اختبار");
    expect(delivered).toBeTruthy();
    expect(delivered?.message).not.toContain("{{");
  });

  it("لا ترسل رسالة المرحلة عند تعطيل القالب", { timeout: 120000 }, async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.delivery.setWaTemplates({
      kind: "inDelivery",
      template: "معطّل-اختبار {{orderNumber}}",
      enabled: false,
    });

    const orderId = await createStoreCashOrder();
    const driverCaller = appRouter.createCaller(makeCtx() as any);
    await driverCaller.orders.driverAccept({ token: driverToken, orderId });

    waCalls.length = 0;
    await driverCaller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery" });
    expect(await waitForWa("معطّل-اختبار", 3000)).toBeFalsy();

    await adminCaller.delivery.setWaTemplates({
      kind: "inDelivery",
      template: "توصيل-اختبار {{orderNumber}}",
      enabled: true,
    });
  });
});
