import * as bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { beforeAll, describe, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";

function makeCtx(headers: Record<string, string> = {}) {
  return {
    user: null,
    req: { headers } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

// رقم بحريني محلي من 8 خانات، فريد لكل تشغيل
const local = () => "3" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0");
const address = {
  country: "البحرين",
  city: "المحرق",
  flat: "1",
  building: "2",
  road: "3",
  block: "4",
  area: "الحد",
  locationLat: 26.2,
  locationLng: 50.6,
};

describe("دخول العميل برقم الهاتف وكلمة المرور", () => {
  const publicCaller = appRouter.createCaller(makeCtx() as any);
  let admin: ReturnType<typeof appRouter.createCaller>;

  beforeAll(async () => {
    const adminId = await db.createAdmin({
      name: "مدير اختبار الدخول",
      username: `login_admin_${nanoid(6)}`,
      passwordHash: await bcrypt.hash("adminpass123", 10),
    });
    const token = nanoid(64);
    await db.createSession(token, "admin", adminId as number);
    admin = appRouter.createCaller(
      makeCtx({ authorization: `AdminToken ${token}` }) as any
    );
  });

  it("يقبل عميلاً حفظه الموظف برقم محلي وبكلمة مرور عند الدخول بصيغة +973", async () => {
    const phone = local();
    const created = await admin.customers.adminCreate({
      name: "عميل محلي",
      phone,
      password: "secret123",
      ...address,
    });
    const res = await publicCaller.auth.customerLogin({
      phone: `+973${phone}`,
      password: "secret123",
    });
    expect(res.customer.id).toBe(created.id);
    await expect(
      publicCaller.auth.customerLogin({ phone: `+973${phone}`, password: "wrong123" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("يمنع تسجيل الرقم نفسه مرتين بصيغتين مختلفتين", async () => {
    const phone = local();
    await admin.customers.adminCreate({ name: "عميل أول", phone: `+973${phone}`, ...address });
    await expect(
      admin.customers.adminCreate({ name: "عميل مكرر", phone, ...address })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("يقدّم الحساب المطابق تماماً إن وُجد حسابان قديمان بالرقم نفسه", async () => {
    const phone = local();
    const passwordHash = await bcrypt.hash("secret123", 4);
    const localId = await db.createCustomer({ name: "محلي", phone, passwordHash });
    const intlId = await db.createCustomer({ name: "دولي", phone: `+973${phone}`, passwordHash });
    expect((await db.getCustomerByPhone(phone))?.id).toBe(localId);
    expect((await db.getCustomerByPhone(`+973${phone}`))?.id).toBe(intlId);
  });

  it("لا يخلط رقماً من دولة أخرى برقم بحريني محلي", () => {
    expect(db.customerPhoneCandidates("+96633633794")).not.toContain("33633794");
    expect(db.customerPhoneCandidates("+33633794")).not.toContain("+97333633794");
  });
});
