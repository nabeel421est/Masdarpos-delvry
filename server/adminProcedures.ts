import { TRPCError } from "@trpc/server";
import { parse as parseCookies } from "cookie";
import { t } from "./_core/trpc";
import * as db from "./db";

// قراءة كوكي admin_session من رأس الطلب
export function getAdminTokenFromReq(req: {
  headers: { cookie?: string; authorization?: string };
}): string | undefined {
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parsed = parseCookies(cookieHeader);
    if (parsed.admin_session) return parsed.admin_session;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("AdminToken ")) {
    return authHeader.slice("AdminToken ".length);
  }
  return undefined;
}

// إجراء محمي بجلسة admin المخصصة (username/password)
// يقرأ token من كوكي admin_session أو من Authorization header
export const requireAdminSession = t.middleware(async ({ ctx, next }) => {
  const token = getAdminTokenFromReq(ctx.req);
  if (!token) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "يجب تسجيل الدخول" });
  }
  const session = await db.getSession(token);
  if (!session || session.userType !== "admin" || session.expiresAt < new Date()) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "انتهت الجلسة، يرجى تسجيل الدخول مجدداً" });
  }
  const admin = await db.getAdminById(session.userId);
  if (!admin || !admin.isActive) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "الحساب غير نشط" });
  }
  return next({ ctx: { ...ctx, admin } });
});

export const adminSessionProcedure = t.procedure.use(requireAdminSession);

/** إجراء محصور بالمدير العام لإدارة الإعدادات المركزية متعددة العملاء. */
export const superadminProcedure = adminSessionProcedure.use(({ ctx, next }) => {
  if (ctx.admin.role !== "superadmin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "هذه الصلاحية للمدير العام فقط" });
  }
  return next({ ctx });
});
