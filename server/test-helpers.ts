/**
 * مساعد مشترك: يقوم بالتحقق من رقم الهاتف ثم التسجيل (يجتاز اشتراط التحقق الجديد).
 * يُستخدم في كل اختبار يحتاج إنشاء عميل.
 */
import { appRouter } from "./routers";
import * as db from "./db";

export function makeCtx() {
  return {
    user: null,
    req: { headers: {} } as any,
    res: { cookie: () => {}, clearCookie: () => {} } as any,
  };
}

/**
 * يُسجّل عميلاً جديداً بعد اجتياز خطوة التحقق من الرقم تلقائياً.
 */
export async function registerVerifiedCustomer(
  caller: ReturnType<typeof appRouter.createCaller>,
  payload: {
    name: string;
    phone: string;
    password: string;
    country: string;
    city: string;
    flat: string;
    building: string;
    road: string;
    block: string;
    area: string;
    locationLat: number;
    locationLng: number;
  }
) {
  // إرسال رمز التحقق
  await caller.auth.requestRegistrationCode({ phone: payload.phone });
  // جلب الرمز من DB مباشرة
  const rec = await db.getPhoneVerification(payload.phone);
  if (!rec) throw new Error("لم يُنشأ سجل التحقق");
  // التحقق من الرمز
  await caller.auth.verifyRegistrationCode({ phone: payload.phone, code: rec.code });
  // إتمام التسجيل
  return caller.auth.customerRegister(payload);
}
