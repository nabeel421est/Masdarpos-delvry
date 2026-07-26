import { describe, expect, it } from "vitest";
import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { appRouter } from "./routers";
import * as db from "./db";

function makeCtx() {
  const cookies: Record<string, string> = {};
  return {
    user: null,
    req: { headers: {} } as any,
    res: {
      cookie: (name: string, value: string) => {
        cookies[name] = value;
      },
      clearCookie: () => {},
    } as any,
    _cookies: cookies,
  };
}

describe("تدفق العميل الكامل (تسجيل → طلب → تتبع)", () => {
  const phone = `07${Date.now().toString().slice(-9)}`;
  const password = "test123456";
  let customerToken = "";
  let orderId = 0;

  it("يسجل عميلاً جديداً برقم الهاتف", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.auth.customerRegister({
      name: "عميل اختبار",
      phone,
      password,
      country: "البحرين",
      city: "المنامة",
      flat: "11",
      building: "1200",
      road: "2405",
      block: "324",
      area: "الجفير",
      locationLat: 26.2235,
      locationLng: 50.5876,
    });
    expect(res.token).toBeTruthy();
    expect(res.customer.phone).toBe(phone);
    customerToken = res.token;
  });

  it("يرفض تسجيل نفس رقم الهاتف مرتين", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.auth.customerRegister({ name: "مكرر", phone, password,
      country: "البحرين",
      city: "المنامة",
      flat: "11",
      building: "1200",
      road: "2405",
      block: "324",
      area: "الجفير",
      locationLat: 26.2235,
      locationLng: 50.5876,
    })
    ).rejects.toThrow();
  });

  it("يسجل الدخول برقم الهاتف وكلمة المرور", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.auth.customerLogin({ phone, password });
    expect(res.token).toBeTruthy();
    customerToken = res.token;
  });

  it("ينشئ طلباً جديداً", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const res = await caller.orders.create({
      token: customerToken,
      products: "بيتزا كبيرة + عصير",
      pickupAddress: "مطعم الاختبار - شارع الرئيسي",
      deliveryAddress: "بغداد - حي الاختبار - منزل 12",
      notes: "اختبار آلي",
    });
    expect(res.orderNumber).toMatch(/^ORD-/);
    orderId = res.id as number;
  });

  it("يمنع إنشاء طلب ثانٍ أثناء وجود طلب نشط", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    await expect(
      caller.orders.create({
        token: customerToken,
        products: "طلب ثاني",
        pickupAddress: "عنوان استلام تجريبي",
        deliveryAddress: "عنوان توصيل تجريبي",
      })
    ).rejects.toThrow();
  });

  it("يعرض الطلب النشط للعميل بحالة new وبدون مندوب", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const order = await caller.orders.customerActiveOrder({ token: customerToken });
    expect(order).not.toBeNull();
    expect(order!.id).toBe(orderId);
    expect(order!.status).toBe("new");
    expect(order!.driverName).toBeNull();
  });

  it("بعد قبول مندوب: يظهر اسم المندوب وacceptedAt للعداد", async () => {
    // إنشاء مندوب تجريبي وقبول الطلب
    const uname = `test_drv_${nanoid(6)}`;
    const passwordHash = await bcrypt.hash("driver123", 10);
    const driverId = await db.createDriver({
      name: "مندوب اختبار",
      phone: `077${Date.now().toString().slice(-8)}`,
      username: uname,
      passwordHash,
    });
    const driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId as number);

    const caller = appRouter.createCaller(makeCtx() as any);
    await caller.orders.driverAccept({ token: driverToken, orderId });

    const order = await caller.orders.customerActiveOrder({ token: customerToken });
    expect(order!.status).toBe("accepted");
    expect(order!.driverName).toBe("مندوب اختبار");
    expect(order!.acceptedAt).toBeTruthy();

    // إنهاء الطلب لتنظيف الحالة
    await caller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery", invoiceNumber: "INV-TEST-1" });
    await caller.orders.updateStatus({ token: driverToken, orderId, status: "delivered", paymentMethod: "cash" });
    const after = await caller.orders.customerActiveOrder({ token: customerToken });
    expect(after).toBeNull();

    const history = await caller.orders.myHistory({ token: customerToken });
    expect(history.some((o) => o.id === orderId && o.status === "delivered")).toBe(true);
  });
});

describe("تغيير كلمة مرور المدير", () => {
  it("يرفض كلمة مرور حالية خاطئة ويقبل الصحيحة", async () => {
    // إنشاء مدير مؤقت للاختبار
    const uname = `test_admin_${nanoid(6)}`;
    const passwordHash = await bcrypt.hash("oldpass123", 10);
    const adminId = await db.createAdmin({
      name: "مدير اختبار",
      username: uname,
      passwordHash,
    });
    const token = nanoid(64);
    await db.createSession(token, "admin", adminId as number);

    const ctx = makeCtx();
    (ctx.req.headers as any).authorization = `AdminToken ${token}`;
    const caller = appRouter.createCaller(ctx as any);

    await expect(
      caller.auth.adminChangePassword({ currentPassword: "wrongpass", newPassword: "newpass123" })
    ).rejects.toThrow();

    const res = await caller.auth.adminChangePassword({
      currentPassword: "oldpass123",
      newPassword: "newpass123",
    });
    expect(res.success).toBe(true);

    // تسجيل الدخول بكلمة المرور الجديدة يعمل
    const loginCaller = appRouter.createCaller(makeCtx() as any);
    const login = await loginCaller.auth.adminLogin({ username: uname, password: "newpass123" });
    expect(login.token).toBeTruthy();

    // القديمة لم تعد تعمل
    await expect(
      loginCaller.auth.adminLogin({ username: uname, password: "oldpass123" })
    ).rejects.toThrow();
  });
});

describe("إلغاء الطلب من العميل", () => {
  const phone = `075${Date.now().toString().slice(-8)}`;
  const password = "cancel12345";
  let customerToken = "";

  it("يلغي طلباً بحالة new بنجاح ويظهر في السجل كملغى", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const reg = await caller.auth.customerRegister({ name: "عميل إلغاء", phone, password,
      country: "البحرين",
      city: "المنامة",
      flat: "11",
      building: "1200",
      road: "2405",
      block: "324",
      area: "الجفير",
      locationLat: 26.2235,
      locationLng: 50.5876,
    });
    customerToken = reg.token;

    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب للإلغاء",
      pickupAddress: "عنوان استلام للإلغاء",
      deliveryAddress: "عنوان توصيل للإلغاء",
    });
    const orderId = created.id as number;

    const res = await caller.orders.customerCancel({ token: customerToken, orderId });
    expect(res.success).toBe(true);

    // لم يعد طلباً نشطاً
    const active = await caller.orders.customerActiveOrder({ token: customerToken });
    expect(active).toBeNull();

    // يظهر في السجل بحالة cancelled
    const history = await caller.orders.myHistory({ token: customerToken });
    expect(history.some((o) => o.id === orderId && o.status === "cancelled")).toBe(true);
  });

  it("يرفض إلغاء طلب بعد قبوله من مندوب", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const created = await caller.orders.create({
      token: customerToken,
      products: "طلب مقبول لا يُلغى",
      pickupAddress: "عنوان استلام تجريبي 2",
      deliveryAddress: "عنوان توصيل تجريبي 2",
    });
    const orderId = created.id as number;

    // مندوب يقبل الطلب
    const uname = `test_drv_${nanoid(6)}`;
    const passwordHash = await bcrypt.hash("driver123", 10);
    const driverId = await db.createDriver({
      name: "مندوب إلغاء",
      phone: `078${Date.now().toString().slice(-8)}`,
      username: uname,
      passwordHash,
    });
    const driverToken = nanoid(64);
    await db.createSession(driverToken, "driver", driverId as number);
    await caller.orders.driverAccept({ token: driverToken, orderId });

    // محاولة الإلغاء تفشل
    await expect(
      caller.orders.customerCancel({ token: customerToken, orderId })
    ).rejects.toThrow();

    // تنظيف: إنهاء الطلب
    await caller.orders.updateStatus({ token: driverToken, orderId, status: "in_delivery", invoiceNumber: "INV-TEST-1" });
    await caller.orders.updateStatus({ token: driverToken, orderId, status: "delivered", paymentMethod: "cash" });
  });

  it("يرفض إلغاء طلب لا يخص العميل", async () => {
    const caller = appRouter.createCaller(makeCtx() as any);
    const otherPhone = `076${Date.now().toString().slice(-8)}`;
    const other = await caller.auth.customerRegister({
      name: "عميل آخر",
      phone: otherPhone,
      password: "other12345",
      country: "البحرين",
      city: "المنامة",
      flat: "11",
      building: "1200",
      road: "2405",
      block: "324",
      area: "الجفير",
      locationLat: 26.2235,
      locationLng: 50.5876,
    });
    const created = await caller.orders.create({
      token: other.token,
      products: "طلب عميل آخر",
      pickupAddress: "عنوان استلام آخر",
      deliveryAddress: "عنوان توصيل آخر",
    });
    await expect(
      caller.orders.customerCancel({ token: customerToken, orderId: created.id as number })
    ).rejects.toThrow();
    // تنظيف
    await caller.orders.customerCancel({ token: other.token, orderId: created.id as number });
  });
});
