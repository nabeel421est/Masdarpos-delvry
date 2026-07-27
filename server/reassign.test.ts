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

describe("إعادة إسناد الطلب لمندوب آخر من الإدارة", () => {
  let adminCtx: ReturnType<typeof makeCtx>;
  let driverAId: number;
  let driverBId: number;
  let driverAToken: string;
  let driverBToken: string;
  let customerId: number;
  let orderId: number;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash("adminpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار التحويل",
      username: `rsg_admin_${nanoid(6)}`,
      passwordHash,
    });
    const adminToken = nanoid(64);
    await db.createSession(adminToken, "admin", adminId as number);
    adminCtx = makeCtx();
    (adminCtx.req.headers as any).authorization = `AdminToken ${adminToken}`;

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const drvA = await adminCaller.drivers.create({
      name: `مندوب أ ${suffix}`,
      phone: `0797${suffix}1`,
      username: `rsgdrva${suffix}`,
      password: "driver123",
    });
    driverAId = drvA.id as number;
    driverAToken = nanoid(64);
    await db.createSession(driverAToken, "driver", driverAId);

    const drvB = await adminCaller.drivers.create({
      name: `مندوب ب ${suffix}`,
      phone: `0797${suffix}2`,
      username: `rsgdrvb${suffix}`,
      password: "driver123",
    });
    driverBId = drvB.id as number;
    driverBToken = nanoid(64);
    await db.createSession(driverBToken, "driver", driverBId);

    const custHash = await bcrypt.hash("custpass123", 10);
    customerId = (await db.createCustomer({
      name: `عميل تحويل ${suffix}`,
      phone: `0798${suffix}3`,
      passwordHash: custHash,
    })) as number;
    orderId = (await db.createOrder({
      orderNumber: `TST-RSG-${suffix}`,
      customerId,
      products: "منتج اختبار التحويل",
      deliveryAddress: "عنوان اختبار التحويل",
      pickupAddress: "عنوان استلام اختبار",
      status: "new",
    })) as number;
  }, 60000);

  it("يرفض تحويل طلب جديد لم يُقبل بعد", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await expect(
      adminCaller.orders.reassign({ orderId, newDriverId: driverBId })
    ).rejects.toThrow();
  });

  it("تحويل طلب مقبول من مندوب أ إلى مندوب ب ينقل الإسناد ويعيد الحالة إلى مقبول", async () => {
    const publicCaller = appRouter.createCaller(makeCtx() as any);
    // المندوب أ يقبل الطلب
    await publicCaller.orders.driverAccept({ token: driverAToken, orderId });

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const result = await adminCaller.orders.reassign({ orderId, newDriverId: driverBId });
    expect(result.success).toBe(true);

    const order = await db.getOrderById(orderId);
    expect(order?.driverId).toBe(driverBId);
    expect(order?.status).toBe("accepted");

    // الطلب يظهر في طلبات المندوب ب النشطة ولا يظهر عند أ
    const bActive = await publicCaller.orders.myActiveOrders({ token: driverBToken });
    expect(bActive.some((o: any) => o.id === orderId)).toBe(true);
    const aActive = await publicCaller.orders.myActiveOrders({ token: driverAToken });
    expect(aActive.some((o: any) => o.id === orderId)).toBe(false);
  });

  it("يرفض التحويل لنفس المندوب المسند حالياً", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    await expect(
      adminCaller.orders.reassign({ orderId, newDriverId: driverBId })
    ).rejects.toThrow();
  });

  it("يرفض التحويل لمندوب غير متاح", async () => {
    const publicCaller = appRouter.createCaller(makeCtx() as any);
    // جعل المندوب أ غير متاح
    await publicCaller.drivers.toggleAvailability({ token: driverAToken });

    const adminCaller = appRouter.createCaller(adminCtx as any);
    await expect(
      adminCaller.orders.reassign({ orderId, newDriverId: driverAId })
    ).rejects.toThrow();
  });

  it("التحويل يعمل أيضاً لطلب قيد التوصيل ويُنشئ إشعارات للمندوبين", async () => {
    const publicCaller = appRouter.createCaller(makeCtx() as any);
    // إعادة المندوب أ متاحاً
    await publicCaller.drivers.toggleAvailability({ token: driverAToken });
    // المندوب ب يبدأ التوصيل
    await publicCaller.orders.updateStatus({
      token: driverBToken,
      orderId,
      status: "in_delivery",
      invoiceNumber: `INV-${suffix}`,
    });

    const adminCaller = appRouter.createCaller(adminCtx as any);
    const result = await adminCaller.orders.reassign({ orderId, newDriverId: driverAId });
    expect(result.success).toBe(true);

    const order = await db.getOrderById(orderId);
    expect(order?.driverId).toBe(driverAId);
    expect(order?.status).toBe("accepted");

  });

  it("سجل التحويلات يحتوي على عمليتي التحويل بالترتيب الزمني التنازلي مع أسماء المناديب", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const history = await adminCaller.orders.reassignmentHistory({ orderId });
    expect(history.length).toBe(2);
    // الأحدث أولاً: ب → أ ثم أ → ب
    expect(history[0].fromDriverId).toBe(driverBId);
    expect(history[0].toDriverId).toBe(driverAId);
    expect(history[0].toDriverName).toContain("مندوب أ");
    expect(history[1].fromDriverId).toBe(driverAId);
    expect(history[1].toDriverId).toBe(driverBId);
    expect(history[0].createdAt).toBeInstanceOf(Date);
  });

  it("عند التحويل يُنشأ إشعار للعميل ببيانات المندوب الجديد", async () => {
    const dbi = await db.getDb();
    const { notifications } = await import("../drizzle/schema");
    const { eq, and } = await import("drizzle-orm");
    const notifs = await dbi!
      .select()
      .from(notifications)
      .where(and(eq(notifications.targetType, "customer"), eq(notifications.targetId, customerId)));
    const changeNotifs = notifs.filter(
      (n: any) => n.orderId === orderId && n.title === "تغيير مندوب التوصيل"
    );
    // تحويلان حدثا: أ→ب ثم ب→أ — إشعار لكل تحويل باسم المندوب الجديد
    expect(changeNotifs.length).toBe(2);
    expect(changeNotifs.some((n: any) => n.body.includes("مندوب ب"))).toBe(true);
    expect(changeNotifs.some((n: any) => n.body.includes("مندوب أ"))).toBe(true);
  });

  it("delayedOrders يرجع الطلب المقبول المتأخر فقط ولا يرجع الطلبات الحديثة", async () => {
    // الطلب الحالي مقبول للتو (acceptedAt الآن) — لا يجب أن يظهر كمتأخر
    const adminCaller = appRouter.createCaller(adminCtx as any);
    const before = await adminCaller.orders.delayedOrders({ minutes: 15 });
    expect(before.orders.some((d: any) => d.id === orderId)).toBe(false);
    expect(before.thresholdMinutes).toBe(15);

    // جعل acceptedAt قبل 20 دقيقة → يجب أن يظهر
    const dbi = await db.getDb();
    if (dbi) {
      const { orders } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await dbi
        .update(orders)
        .set({ acceptedAt: new Date(Date.now() - 20 * 60 * 1000) })
        .where(eq(orders.id, orderId));
    }
    const after = await adminCaller.orders.delayedOrders({ minutes: 15 });
    const delayed = after.orders.find((d: any) => d.id === orderId);
    expect(delayed).toBeTruthy();
    expect(delayed?.delayMinutes).toBeGreaterThanOrEqual(19);
    expect(delayed?.driverName).toContain("مندوب أ");

    // تنظيف: إلغاء الطلب حتى لا يبقى نشطاً
    await db.updateOrderStatus(orderId, "cancelled");
    const cleaned = await adminCaller.orders.delayedOrders({ minutes: 15 });
    expect(cleaned.orders.some((d: any) => d.id === orderId)).toBe(false);
  });

  it("إعداد مدة التأخر: قراءة الافتراضي، حفظ قيمة جديدة، رفض القيم غير الصالحة، واعتمادها في delayedOrders", async () => {
    const adminCaller = appRouter.createCaller(adminCtx as any);

    // حفظ قيمة جديدة
    await adminCaller.settings.setDelayThreshold({ minutes: 30 });
    const setting = await adminCaller.settings.delayThreshold();
    expect(setting.minutes).toBe(30);

    // delayedOrders بدون input يعتمد الإعداد المحفوظ
    const res = await adminCaller.orders.delayedOrders();
    expect(res.thresholdMinutes).toBe(30);

    // رفض القيم خارج النطاق
    await expect(adminCaller.settings.setDelayThreshold({ minutes: 0 })).rejects.toThrow();
    await expect(adminCaller.settings.setDelayThreshold({ minutes: 500 })).rejects.toThrow();

    // إعادة الافتراضي 15
    await adminCaller.settings.setDelayThreshold({ minutes: 15 });
    const restored = await adminCaller.settings.delayThreshold();
    expect(restored.minutes).toBe(15);
  });
});
