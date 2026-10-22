// اختبارات: قوالب رسائل واتساب القابلة للتخصيص، سجل تدقيق الموافقة/الرفض،
// وتدفق المندوب لطلبات المتجر (رقم طلب تلقائي + بدون اختيار وسيلة دفع)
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
import { appRouter, notifyNewCustomerWelcome, notifyPosRewardWhatsApp, renderWaTemplate, WA_TEMPLATE_KEYS } from "./routers";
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
let adminName = "";
let adminCtx: ReturnType<typeof makeCtx>;
let driverId = 0;
let driverToken = "";

const storeItems = [{ productId: 1, name: "صنف اختبار القوالب", qty: 2, price: 1.5, lineTotal: 3 }];
const receipt = {
  base64: Buffer.from("fake-receipt-tpl").toString("base64"),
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

/** إنشاء طلب متجر بنفت معلّق بانتظار الموافقة */
async function createPendingStoreOrder() {
  await clearActiveOrder();
  const caller = appRouter.createCaller(makeCtx() as any);
  const created = await caller.orders.create({
    token: customerToken,
    products: "طلب اختبار قوالب واتساب",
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
  adminName = `مدير اختبار القوالب ${nanoid(4)}`;
  adminId = (await db.createAdmin({
    name: adminName,
    username: `tpl_admin_${nanoid(6)}`,
    passwordHash,
  })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  customerPhone = `0795${suffix}`;
  const reg = await registerVerifiedCustomer(appRouter.createCaller(makeCtx() as any), {
    name: "عميل اختبار القوالب",
    phone: customerPhone,
    password: "test123456",
    country: "BH",
    city: "المحرق",
    flat: "5",
    building: "12",
    road: "1500",
    block: "115",
    area: "الحد",
    locationLat: 26.2445,
    locationLng: 50.6553,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;

  // مندوب للاختبار مع جلسة
  const driverHash = await bcrypt.hash("driverpass123", 10);
  driverId = (await db.createDriver({
    name: `مندوب اختبار القوالب ${nanoid(4)}`,
    phone: `0796${suffix}`,
    username: `tpl_driver_${nanoid(6)}`,
    passwordHash: driverHash,
    isActive: true,
    isAvailable: true,
    isOnline: true,
  })) as number;
  driverToken = nanoid(64);
  await db.createSession(driverToken, "driver", driverId);
}, 90000);

beforeEach(() => {
  waCalls.length = 0;
});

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
  // تنظيف قوالب الاختبار حتى لا تبقى مخصّصة
  await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.approved));
  await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.rejected));
  await database
    .delete(appSettings)
    .where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.approvedEnabled));
  await database
    .delete(appSettings)
    .where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.rejectedEnabled));
});

describe("دالة عرض قوالب واتساب", () => {
  it("تستبدل جميع المتغيّرات المدعومة", () => {
    const out = renderWaTemplate(
      "{{customerName}} | {{orderNumber}} | {{total}} | {{reason}} | {{zone}} | {{paymentMethod}} | {{earnedPoints}} | {{pointsBalance}}",
      {
        customerName: "سالم",
        orderNumber: "ORD-1",
        total: "3.000 د.ب",
        reason: "سبب",
        zone: "المحرق",
        paymentMethod: "بنفت",
        earnedPoints: 25,
        pointsBalance: 180,
      }
    );
    expect(out).toBe("سالم | ORD-1 | 3.000 د.ب | سبب | المحرق | بنفت | 25 | 180");
  });

  it("تستبدل المتغيّرات المفقودة بنص فارغ ولا تترك أقواساً", () => {
    const out = renderWaTemplate("مرحباً {{customerName}}{{reason}}", { customerName: "علي" });
    expect(out).toBe("مرحباً علي");
    expect(out).not.toContain("{{");
  });

  it("ترسل رسالة الترحيب باسم العميل وتدعم صيغة الاسم ذات المسافة", async () => {
    await db.setAppSetting(WA_TEMPLATE_KEYS.welcome, "عزيزي {{customer name}}، أهلاً بك");
    await db.setAppSetting(WA_TEMPLATE_KEYS.welcomeEnabled, "1");
    const result = await notifyNewCustomerWelcome({ name: "عميل جديد", phone: "97333030137" });
    expect(result.sent).toBe(true);
    expect(waCalls.at(-1)?.type).toBe("customer_welcome");
    expect(waCalls.at(-1)?.message).toBe("عزيزي عميل جديد، أهلاً بك");
    const database = await db.getDb();
    if (database) {
      const { appSettings } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.welcome));
      await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.welcomeEnabled));
    }
  });

  it("ترسل رسالة الفاتورة بالنقاط المكتسبة والرصيد الإجمالي", async () => {
    const result = await notifyPosRewardWhatsApp({
      customer: { name: "عميل المكافآت", phone: "97333030137", preferredLanguage: "ar" },
      invoiceNumber: "INV-REWARD-1",
      earnedPoints: 12,
      pointsBalance: 87,
    });
    expect(result.sent).toBe(true);
    expect(waCalls.at(-1)).toMatchObject({
      phone: "97333030137",
      type: "pos_reward_points",
    });
    expect(waCalls.at(-1)?.message).toContain("12");
    expect(waCalls.at(-1)?.message).toContain("87");
  });

  it("ترسل قالب الترحيب الإنجليزي للعميل الذي يفضّل الإنجليزية", async () => {
    await db.setAppSetting(WA_TEMPLATE_KEYS.welcomeEn, "Dear {{customerName}}, welcome to Masdar Rewards");
    await db.setAppSetting(WA_TEMPLATE_KEYS.welcomeEnEnabled, "1");
    const result = await notifyNewCustomerWelcome({ name: "John Smith", phone: "97333030138", preferredLanguage: "en" });
    expect(result.sent).toBe(true);
    expect(waCalls.at(-1)?.message).toBe("Dear John Smith, welcome to Masdar Rewards");
    const database = await db.getDb();
    if (database) {
      const { appSettings } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.welcomeEn));
      await database.delete(appSettings).where(eq(appSettings.settingKey, WA_TEMPLATE_KEYS.welcomeEnEnabled));
    }
  });
});

describe("قوالب واتساب من لوحة الإدارة", () => {
  it("تُعيد القوالب الافتراضية قبل أي تخصيص", { timeout: 60000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const res = await caller.delivery.waTemplates();
    expect(res.approvedTemplate).toContain("{{orderNumber}}");
    expect(res.rejectedTemplate).toContain("{{reason}}");
    expect(res.variables.length).toBeGreaterThanOrEqual(6);
    // قالب الترحيب وقوالب مراحل الطلب موجودة مع قوالب افتراضية غير فارغة
    expect(res.kinds).toEqual(["welcome", "welcomeEn", "reward", "rewardEn", "approved", "rejected", "accepted", "inDelivery", "delivered"]);
    for (const kind of res.kinds) {
      expect(res.templates[kind].template.trim().length).toBeGreaterThan(0);
      expect(res.templates[kind].defaultTemplate).toContain(
        kind === "welcome" || kind === "welcomeEn"
          ? "{{customerName}}"
          : kind === "reward" || kind === "rewardEn"
            ? "{{earnedPoints}}"
            : "{{orderNumber}}"
      );
    }
  });

  it("تُحفظ القوالب المخصّصة وتُستخدم في رسالة الموافقة", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.delivery.setWaTemplates({
      kind: "approved",
      template: "موافقة مخصّصة {{orderNumber}} لـ {{customerName}} بمبلغ {{total}}",
      enabled: true,
    });
    await caller.delivery.setWaTemplates({
      kind: "rejected",
      template: "رفض مخصّص {{orderNumber}} — السبب: {{reason}}",
      enabled: true,
    });

    const orderId = await createPendingStoreOrder();
    const order = await db.getOrderById(orderId);
    await caller.orders.approveOrder({ orderId });
    await new Promise((r) => setTimeout(r, 400));

    const msg = waCalls.find((c) => c.type === "order_approved");
    expect(msg).toBeTruthy();
    expect(msg?.message).toContain("موافقة مخصّصة");
    expect(msg?.message).toContain(String(order?.orderNumber));
    expect(msg?.message).not.toContain("{{");
  });

  it("تُستخدم القوالب المخصّصة في رسالة الرفض مع السبب", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const orderId = await createPendingStoreOrder();
    const reason = "الإيصال مقطوع";
    await caller.orders.rejectOrder({ orderId, reason });
    await new Promise((r) => setTimeout(r, 400));

    const msg = waCalls.find((c) => c.type === "order_rejected");
    expect(msg?.message).toContain("رفض مخصّص");
    expect(msg?.message).toContain(reason);
  });

  it("لا تُرسل رسالة عند تعطيل الإرسال التلقائي", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.delivery.setWaTemplates({
      kind: "approved",
      template: "موافقة معطّلة {{orderNumber}}",
      enabled: false,
    });

    const orderId = await createPendingStoreOrder();
    await caller.orders.approveOrder({ orderId });
    await new Promise((r) => setTimeout(r, 400));
    expect(waCalls.find((c) => c.type === "order_approved")).toBeFalsy();

    // إعادة التفعيل لبقية الاختبارات
    await caller.delivery.setWaTemplates({
      kind: "approved",
      template: "موافقة مخصّصة {{orderNumber}}",
      enabled: true,
    });
  });

  it("تحفظ قوالب مراحل الطلب الثلاث وتعيدها كما هي", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.delivery.setWaTemplates({
      kind: "accepted",
      template: "استلم المندوب {{driverName}} طلبك {{orderNumber}}",
      enabled: true,
    });
    await caller.delivery.setWaTemplates({
      kind: "inDelivery",
      template: "طلبك {{orderNumber}} جاري التوصيل — فاتورة {{invoiceNumber}}",
      enabled: true,
    });
    await caller.delivery.setWaTemplates({
      kind: "delivered",
      template: "تم تسليم {{orderNumber}} بمبلغ {{total}} — {{paymentMethod}}",
      enabled: true,
    });

    const res = await caller.delivery.waTemplates();
    expect(res.templates.accepted.template).toContain("{{driverName}}");
    expect(res.templates.inDelivery.template).toContain("{{invoiceNumber}}");
    expect(res.templates.delivered.template).toContain("{{paymentMethod}}");
    expect(res.templates.accepted.enabled).toBe(true);
  });

  it("القالب الفارغ يعود إلى الافتراضي عند الحفظ", { timeout: 60000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    await caller.delivery.setWaTemplates({ kind: "accepted", template: "   ", enabled: true });
    const res = await caller.delivery.waTemplates();
    expect(res.templates.accepted.template).toBe(res.templates.accepted.defaultTemplate);
  });
});

describe("سجل تدقيق الموافقة والرفض", () => {
  it("يسجّل اسم المدير ووقت الإجراء للطلب الموافق عليه", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const orderId = await createPendingStoreOrder();
    await caller.orders.approveOrder({ orderId });

    const res = await caller.delivery.approvalAuditLog({ decision: "approved", limit: 200 });
    const row = res.rows.find((r) => r.id === orderId);
    expect(row).toBeTruthy();
    expect(row?.approvalStatus).toBe("approved");
    expect(row?.adminName).toBe(adminName);
    expect(row?.approvedAt).toBeTruthy();
    expect(res.stats.approved).toBeGreaterThan(0);
  });

  it("يسجّل سبب الرفض ويفلتر حسب القرار", { timeout: 90000 }, async () => {
    const caller = appRouter.createCaller(adminCtx as any);
    const orderId = await createPendingStoreOrder();
    const reason = "بيانات التحويل ناقصة";
    await caller.orders.rejectOrder({ orderId, reason });

    const rejected = await caller.delivery.approvalAuditLog({ decision: "rejected", limit: 200 });
    const row = rejected.rows.find((r) => r.id === orderId);
    expect(row?.rejectionReason).toBe(reason);
    expect(row?.adminName).toBe(adminName);
    // الفلترة: لا تظهر الطلبات المرفوضة في قائمة الموافق عليها
    const approvedOnly = await caller.delivery.approvalAuditLog({ decision: "approved", limit: 200 });
    expect(approvedOnly.rows.find((r) => r.id === orderId)).toBeFalsy();
  });
});

describe("تدفق المندوب لطلبات المتجر", () => {
  it(
    "يقبل تأكيد التسليم بدون رقم فاتورة ولا وسيلة دفع لطلب المتجر",
    { timeout: 90000 },
    async () => {
      const adminCaller = appRouter.createCaller(adminCtx as any);
      const orderId = await createPendingStoreOrder();
      await adminCaller.orders.approveOrder({ orderId });

      const driverCaller = appRouter.createCaller(makeCtx() as any);
      await driverCaller.orders.driverAccept({ token: driverToken, orderId });
      // بدء التوصيل بدون رقم فاتورة: يُشتق تلقائياً من رقم الطلب لطلبات المتجر
      await driverCaller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery" });
      const inDelivery = await db.getOrderById(orderId);
      expect(inDelivery?.invoiceNumber).toBeTruthy();
      // تأكيد التسليم بدون paymentMethod
      await driverCaller.orders.updateStatus({ token: driverToken, orderId, status: "delivered" });

      const updated = await db.getOrderById(orderId);
      expect(updated?.status).toBe("delivered");
      // وسيلة الدفع تبقى كما اختارها العميل في المتجر
      expect(updated?.paymentMethod).toBe("benefit");
    }
  );

  it(
    "يرفض بدء التوصيل بدون رقم فاتورة للطلبات اليدوية (غير المتجر)",
    { timeout: 90000 },
    async () => {
      const adminCaller = appRouter.createCaller(adminCtx as any);
      // طلب يدوي من لوحة الإدارة بدون أصناف سلة
      const manual = await adminCaller.orders.adminCreate({
        customerId,
        products: "طلب يدوي بدون أصناف",
        fulfillmentType: "delivery",
      });
      const manualId = (manual as any).id as number;
      createdOrderIds.push(manualId);

      const driverCaller = appRouter.createCaller(makeCtx() as any);
      await driverCaller.orders.driverAccept({ token: driverToken, orderId: manualId });
      await expect(
        driverCaller.orders.updateStatus({ token: driverToken, orderId: manualId, status: "in_delivery" })
      ).rejects.toThrow();
    }
  );
});
