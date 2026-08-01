// اختبارات إشعار واتساب التلقائي للعميل عند الموافقة على الطلب أو رفضه مع السبب
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// اعتراض خدمة واتساب لتسجيل الرسائل بدل إرسالها فعلياً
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
let customerPhone = "";
let adminId = 0;
let adminCtx: ReturnType<typeof makeCtx>;
const storeItems = [{ productId: 1, name: "صنف اختبار واتساب", qty: 1, price: 2, lineTotal: 2 }];
const receipt = {
  base64: Buffer.from("fake-receipt").toString("base64"),
  mimeType: "image/png" as const,
};

/** إلغاء الطلب النشط حتى لا يمنع قيد "طلب نشط واحد" إنشاء طلب جديد */
async function clearActiveOrder() {
  const active = await db.getActiveOrderByCustomer(customerId);
  if (!active) return;
  const database = await db.getDb();
  if (!database) return;
  const { orders } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  await database.update(orders).set({ status: "delivered" }).where(eq(orders.id, active.id));
}

/** إنشاء طلب بنفت معلّق بانتظار الموافقة */
async function createPendingOrder() {
  await clearActiveOrder();
  const caller = appRouter.createCaller(makeCtx() as any);
  const created = await caller.orders.create({
    token: customerToken,
    products: "طلب اختبار إشعار واتساب",
    fulfillmentType: "delivery",
    paymentMethod: "benefit",
    deliveryOption: "local",
    paymentReceipt: receipt,
    storeItems,
  });
  createdOrderIds.push(created.id as number);
  return created.id as number;
}

beforeAll(async () => {
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  adminId = (await db.createAdmin({
    name: "مدير اختبار واتساب الموافقة",
    username: `wa_admin_${nanoid(6)}`,
    passwordHash,
  })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  customerPhone = `0793${suffix}`;
  const reg = await registerVerifiedCustomer(appRouter.createCaller(makeCtx() as any), {
    name: "عميل اختبار واتساب",
    phone: customerPhone,
    password: "test123456",
    country: "BH",
    city: "المحرق",
    flat: "3",
    building: "88",
    road: "1502",
    block: "115",
    area: "الحد",
    locationLat: 26.2445,
    locationLng: 50.6553,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;
}, 60000);

beforeEach(() => {
  waCalls.length = 0;
});

afterAll(async () => {
  const database = await db.getDb();
  if (!database) return;
  const { orders, customers, admins } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  for (const id of createdOrderIds) {
    await database.delete(orders).where(eq(orders.id, id));
  }
  if (customerId) await database.delete(customers).where(eq(customers.id, customerId));
  if (adminId) await database.delete(admins).where(eq(admins.id, adminId));
});

describe("إشعار واتساب عند الموافقة على الطلب", () => {
  it("يرسل رسالة موافقة للعميل تحتوي رقم الطلب", { timeout: 60000 }, async () => {
    const orderId = await createPendingOrder();
    const order = await db.getOrderById(orderId);
    expect(order?.approvalStatus).toBe("pending");

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.orders.approveOrder({ orderId });
    // إتاحة تنفيذ الوعود غير المنتظرة (fire-and-forget)
    await new Promise((r) => setTimeout(r, 300));

    const approvalMsg = waCalls.find((c) => c.type === "order_approved");
    expect(approvalMsg).toBeTruthy();
    expect(approvalMsg?.phone).toBe(customerPhone);
    expect(approvalMsg?.message).toContain(String(order?.orderNumber));
    expect(approvalMsg?.message).toContain("تمت الموافقة");
  });
});

describe("إشعار واتساب عند رفض الطلب", () => {
  it("يرسل رسالة رفض تحتوي سبب الرفض", { timeout: 60000 }, async () => {
    const orderId = await createPendingOrder();
    const order = await db.getOrderById(orderId);
    const reason = "إيصال التحويل غير واضح";

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.orders.rejectOrder({ orderId, reason });
    await new Promise((r) => setTimeout(r, 300));

    const rejectMsg = waCalls.find((c) => c.type === "order_rejected");
    expect(rejectMsg).toBeTruthy();
    expect(rejectMsg?.phone).toBe(customerPhone);
    expect(rejectMsg?.message).toContain(reason);
    expect(rejectMsg?.message).toContain(String(order?.orderNumber));

    const updated = await db.getOrderById(orderId);
    expect(updated?.approvalStatus).toBe("rejected");
  });
});
