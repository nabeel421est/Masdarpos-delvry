// اختبارات خيارات التوصيل الثلاثة، رسوم المناطق، إلزامية وسيلة الدفع، وإيصال البنفت مع الموافقة الإدارية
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
let adminId = 0;
let adminCtx: ReturnType<typeof makeCtx>;
let zoneId = 0;

const storeItems = [{ productId: 1, name: "صنف اختبار التوصيل", qty: 2, price: 1.5, lineTotal: 3 }];

/** إلغاء أي طلب نشط للعميل حتى لا يمنع قيد "طلب نشط واحد" إنشاء طلب جديد في الاختبار */
async function clearActiveOrder() {
  const active = await db.getActiveOrderByCustomer(customerId);
  if (!active) return;
  const database = await db.getDb();
  if (!database) return;
  const { orders } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  await database.update(orders).set({ status: "delivered" }).where(eq(orders.id, active.id));
}

beforeAll(async () => {
  const uname = `dp_admin_${nanoid(6)}`;
  const passwordHash = await bcrypt.hash("adminpass123", 10);
  adminId = (await db.createAdmin({
    name: "مدير اختبار التوصيل والدفع",
    username: uname,
    passwordHash,
  })) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  adminCtx = makeCtx();
  (adminCtx.req.headers as any).authorization = `AdminToken ${token}`;

  const reg = await registerVerifiedCustomer(appRouter.createCaller(makeCtx() as any), {
    name: "عميل اختبار التوصيل",
    phone: `0791${suffix}`,
    password: "test123456",
    country: "BH",
    city: "المحرق",
    flat: "5",
    building: "120",
    road: "1502",
    block: "115",
    area: "الحد",
    locationLat: 26.2445,
    locationLng: 50.6553,
  });
  customerId = reg.customer.id as number;
  customerToken = reg.token;

  // منطقة توصيل مدفوعة للاختبار
  zoneId = (await db.createDeliveryZone({
    name: `منطقة اختبار ${suffix}`,
    nameEn: "Test Zone",
    fee: "1.500",
    isActive: true,
    sortOrder: 99,
  })) as number;
}, 60000);

afterAll(async () => {
  const database = await db.getDb();
  if (!database) return;
  const { orders, customers, admins } = await import("../drizzle/schema");
  const { eq } = await import("drizzle-orm");
  for (const id of createdOrderIds) {
    await database.delete(orders).where(eq(orders.id, id));
  }
  if (zoneId) await db.deleteDeliveryZone(zoneId);
  if (customerId) await database.delete(customers).where(eq(customers.id, customerId));
  if (adminId) await database.delete(admins).where(eq(admins.id, adminId));
});

describe("خيارات التوصيل ورسوم المناطق", () => {
  it("يحسب رسوم المنطقة المختارة عند اختيار وسائل توصيل أخرى", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب متجر باختيار منطقة",
      fulfillmentType: "delivery",
      paymentMethod: "cash",
      deliveryOption: "paid_zone",
      deliveryZoneId: zoneId,
      storeItems,
    });
    createdOrderIds.push(created.id as number);
    const order = await db.getOrderById(created.id as number);
    expect(order?.deliveryOption).toBe("paid_zone");
    expect(order?.deliveryZoneId).toBe(zoneId);
    expect(Number(order?.deliveryFee)).toBeCloseTo(1.5, 3);
    // الإجمالي = 3 أصناف + 1.500 رسوم
    expect(Number(order?.grandTotal)).toBeCloseTo(4.5, 3);
    expect(order?.approvalStatus).toBe("not_required");
  });

  it("يرفض اختيار وسائل توصيل أخرى بدون تحديد منطقة", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.create({
        token: customerToken,
        products: "طلب بدون منطقة",
        fulfillmentType: "delivery",
        paymentMethod: "cash",
        deliveryOption: "paid_zone",
        storeItems,
      })
    ).rejects.toThrow();
  });

  it("لا يفرض رسوم منطقة على خيار الاستلام من المحل", { timeout: 30000 }, async () => {
    await clearActiveOrder();
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب استلام من المحل",
      fulfillmentType: "pickup",
      paymentMethod: "cash",
      deliveryOption: "pickup",
      storeItems,
    });
    createdOrderIds.push(created.id as number);
    const order = await db.getOrderById(created.id as number);
    expect(order?.deliveryOption).toBe("pickup");
    expect(Number(order?.deliveryFee)).toBeCloseTo(0, 3);
  });
});

describe("إلزامية وسيلة الدفع وإيصال البنفت والموافقة الإدارية", () => {
  it("يرفض طلب المتجر بدون وسيلة دفع", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.create({
        token: customerToken,
        products: "طلب بدون وسيلة دفع",
        fulfillmentType: "delivery",
        deliveryOption: "local",
        storeItems,
      })
    ).rejects.toThrow();
  });

  it("يرفض الدفع بالبنفت بدون إيصال", { timeout: 30000 }, async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.create({
        token: customerToken,
        products: "طلب بنفت بدون إيصال",
        fulfillmentType: "delivery",
        paymentMethod: "benefit",
        deliveryOption: "local",
        storeItems,
      })
    ).rejects.toThrow();
  });

  it(
    "يقبل طلب البنفت مع الإيصال ويجعله معلّقاً ومخفياً عن المناديب حتى الموافقة",
    { timeout: 60000 },
    async () => {
      await clearActiveOrder();
      const caller = appRouter.createCaller(makeCtx() as any);
      // صورة PNG صغيرة صالحة (1x1) بصيغة base64
      const pngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
      const created = await caller.orders.create({
        token: customerToken,
        products: "طلب بنفت مع إيصال",
        fulfillmentType: "delivery",
        paymentMethod: "benefit",
        deliveryOption: "local",
        paymentReceipt: { base64: pngBase64, mimeType: "image/png" },
        storeItems,
      });
      createdOrderIds.push(created.id as number);
      expect(created.needsApproval).toBe(true);

      const order = await db.getOrderById(created.id as number);
      expect(order?.approvalStatus).toBe("pending");
      expect(order?.paymentReceiptUrl).toBeTruthy();

      // الطلب المعلّق لا يظهر في قائمة الطلبات المتاحة للمناديب
      const available = await db.getAvailableOrders();
      expect(available.some((o) => o.id === created.id)).toBe(false);

      // يظهر في قائمة الطلبات المعلّقة للإدارة
      const adminCaller = appRouter.createCaller(adminCtx as any);
      const pendingList = await adminCaller.orders.pendingApprovals();
      expect(pendingList.some((o) => o.id === created.id)).toBe(true);
      const countRes = await adminCaller.orders.pendingApprovalsCount();
      expect(countRes.count).toBeGreaterThan(0);

      // بعد موافقة الإدارة يصبح متاحاً للمناديب
      await adminCaller.orders.approveOrder({ orderId: created.id as number });
      const afterApproval = await db.getOrderById(created.id as number);
      expect(afterApproval?.approvalStatus).toBe("approved");
      const availableAfter = await db.getAvailableOrders();
      expect(availableAfter.some((o) => o.id === created.id)).toBe(true);
    }
  );

  it("يبقي طلب البطاقة معلقاً ويمنع اعتماد الإدارة قبل Webhook موثّق من Tap", async () => {
    await clearActiveOrder();
    const orderId = Number(await db.createOrder({
      orderNumber: `ST-TAP-GUARD-${suffix}`,
      customerId,
      products: "طلب بطاقة تحت التحقق",
      storeItems: JSON.stringify(storeItems),
      deliveryAddress: "عنوان اختبار",
      pickupAddress: "المحل",
      status: "new",
      fulfillmentType: "delivery",
      paymentMethod: "card",
      grandTotal: "3.000",
      approvalStatus: "pending",
    }));
    createdOrderIds.push(orderId);

    const availableBefore = await db.getAvailableOrders();
    expect(availableBefore.some((order) => order.id === orderId)).toBe(false);

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await expect(adminCaller.orders.approveOrder({ orderId })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect((await db.getOrderById(orderId))?.approvalStatus).toBe("pending");
  });

  it("يرفض الطلب المعلّق مع تسجيل السبب وإلغاء الطلب", { timeout: 60000 }, async () => {
    await clearActiveOrder();
    const caller = appRouter.createCaller(makeCtx() as any);
    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب بنفت للرفض",
      fulfillmentType: "delivery",
      paymentMethod: "benefit",
      deliveryOption: "local",
      paymentReceipt: { base64: pngBase64, mimeType: "image/png" },
      storeItems,
    });
    createdOrderIds.push(created.id as number);
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.orders.rejectOrder({
      orderId: created.id as number,
      reason: "إيصال غير واضح",
    });
    const order = await db.getOrderById(created.id as number);
    expect(order?.approvalStatus).toBe("rejected");
    expect(order?.rejectionReason).toBe("إيصال غير واضح");
    expect(order?.status).toBe("cancelled");
  });
});

describe("إعدادات الإدارة لوسائل التوصيل والدفع", () => {
  it("يحفظ خيارات التوصيل ورسوم التوصيل المحلي ويقرأها العميل", { timeout: 30000 }, async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.delivery.setOptions({
      options: [
        { code: "local", nameAr: "توصيل إلى عنواني في الحد", nameEn: "Deliver to my address in Hidd", enabled: true },
        { code: "paid_zone", nameAr: "وسائل توصيل أخرى", nameEn: "Other delivery options", enabled: true },
        { code: "pickup", nameAr: "استلام من المحل", nameEn: "Pickup from store", enabled: true },
      ],
      localDeliveryFee: 0,
    });
    const admin = await adminCaller.delivery.optionsAdmin();
    expect(admin.options.find((o) => o.code === "paid_zone")?.enabled).toBe(true);
    expect(admin.localDeliveryFee).toBeCloseTo(0, 3);

    const customerCaller = appRouter.createCaller(makeCtx() as any);
    const checkout = await customerCaller.delivery.checkoutOptions({ token: customerToken });
    expect(checkout.deliveryOptions.length).toBeGreaterThanOrEqual(3);
    expect(checkout.zones.some((z) => z.id === zoneId)).toBe(true);
  });

  it("يحفظ وسائل الدفع ورقم حساب البنفت ويظهر للعميل", { timeout: 30000 }, async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await adminCaller.delivery.setPaymentMethods({
      methods: [
        { code: "cash", nameAr: "نقداً عند الاستلام", nameEn: "Cash on delivery", enabled: true, requiresReceipt: false, requiresApproval: false },
        { code: "card", nameAr: "بطاقة", nameEn: "Card", enabled: true, requiresReceipt: false, requiresApproval: false },
        { code: "benefit", nameAr: "بنفت (تحويل)", nameEn: "BenefitPay", enabled: true, requiresReceipt: true, requiresApproval: true },
        { code: "deferred", nameAr: "آجل", nameEn: "Deferred", enabled: false, requiresReceipt: false, requiresApproval: false },
      ],
      benefitAccount: "39000000",
      benefitNote: "يرجى كتابة رقم الطلب في التحويل",
    });
    const customerCaller = appRouter.createCaller(makeCtx() as any);
    const checkout = await customerCaller.delivery.checkoutOptions({ token: customerToken });
    expect(checkout.benefitAccount).toBe("39000000");
    expect(checkout.paymentMethods.some((m) => m.code === "deferred")).toBe(false);
    const benefit = checkout.paymentMethods.find((m) => m.code === "benefit");
    expect(benefit?.requiresReceipt).toBe(true);
    expect(benefit?.requiresApproval).toBe(true);
  });

  it("يعرض جاهزية Tap العامة من دون أسرار أو مراجع إعداد حساسة", { timeout: 30000 }, async () => {
    const customerCaller = appRouter.createCaller(makeCtx() as any);
    const checkout = await customerCaller.delivery.checkoutOptions({ token: customerToken });

    expect(checkout).toMatchObject({
      tapHostedCheckoutAvailable: expect.any(Boolean),
      tapHostedCheckoutMode: expect.stringMatching(/^(test|live)$/),
    });
    expect(Object.keys(checkout).join(" ").toLowerCase()).not.toMatch(/secret|merchant|callback|webhook|charge|reference/);
  });
});
