import { TRPCError } from "@trpc/server";
import { parse as parseCookies } from "cookie";
import { t } from "./_core/trpc";
import * as db from "./db";
import * as subscriptionsDb from "./db/subscriptions";
import { resolveServiceEntitlement } from "./services/subscriptionEntitlements";

/**
 * خريطة نطاقات tRPC إلى رموز الخدمات في كتالوج الاشتراكات.
 * الحسابات الإدارية غير المرتبطة بنسخة تبقى على السلوك القديم لتوافق رجعي آمن.
 * بعد ربط الحساب بنسخة، غياب الخدمة من الكتالوج يعني المنع الافتراضي.
 */
export const SUBSCRIPTION_SERVICE_BY_ROUTER = {
  whatsapp: "whatsapp",
  drivers: "drivers",
  orders: "orders",
  notifications: "notifications",
  customers: "customers",
  ratings: "ratings",
  branches: "branches",
  users: "users",
  supervisor: "supervisor",
  chat: "chat",
  push: "push",
  store: "store",
  coupons: "coupons",
  delivery: "delivery",
  pos: "pos",
} as const;

export function getSubscriptionServiceCodeForPath(path: string) {
  const routerName = path.split(".")[0] as keyof typeof SUBSCRIPTION_SERVICE_BY_ROUTER;
  return SUBSCRIPTION_SERVICE_BY_ROUTER[routerName] ?? null;
}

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

export const requireSubscriptionEntitlement = t.middleware(async ({ ctx, next, path }) => {
  const admin = (ctx as typeof ctx & { admin?: Awaited<ReturnType<typeof db.getAdminById>> }).admin;
  if (!admin) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "يجب تسجيل الدخول" });
  }
  if (admin.role === "superadmin") return next({ ctx });

  const serviceCode = getSubscriptionServiceCodeForPath(path);
  if (!serviceCode) return next({ ctx });

  const instance = await subscriptionsDb.getSubscriptionInstanceByOwnerAdminId(admin.id);
  if (!instance) return next({ ctx });

  const service = await subscriptionsDb.getSubscriptionServiceByCode(serviceCode);
  if (!service) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `الخدمة ${serviceCode} غير مهيأة في كتالوج الاشتراكات لهذه النسخة`,
    });
  }

  const entitlementContext = await subscriptionsDb.getEntitlementContext(instance.id, service.id);
  if (!entitlementContext?.tenant || !entitlementContext.service) {
    throw new TRPCError({ code: "FORBIDDEN", message: "تعذر التحقق من استحقاق الخدمة لهذه النسخة" });
  }
  const decision = resolveServiceEntitlement({
    tenantStatus: entitlementContext.tenant.status,
    instanceStatus: entitlementContext.instance.status,
    serviceActive: entitlementContext.service.isActive,
    serviceGloballyEnabled: entitlementContext.service.isGloballyEnabled,
    subscriptionStatus: entitlementContext.subscription?.status ?? null,
    billingInterval: entitlementContext.subscription?.billingInterval ?? null,
    graceEndsAt: entitlementContext.subscription?.graceEndsAt ?? null,
    planIncludesService: Boolean(entitlementContext.mapping?.isIncluded),
    override: entitlementContext.override
      ? {
          isEnabled: entitlementContext.override.isEnabled,
          expiresAt: entitlementContext.override.expiresAt,
        }
      : null,
  });
  if (!decision.enabled) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `الخدمة غير متاحة لهذه النسخة (${decision.reason})`,
    });
  }

  return next({
    ctx: {
      ...ctx,
      subscriptionInstance: instance,
      subscriptionEntitlement: decision,
    },
  });
});

export const adminSessionProcedure = t.procedure
  .use(requireAdminSession)
  .use(requireSubscriptionEntitlement);

/** إجراء محصور بالمدير العام لإدارة الإعدادات المركزية متعددة العملاء. */
export const superadminProcedure = adminSessionProcedure.use(({ ctx, next }) => {
  if (ctx.admin.role !== "superadmin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "هذه الصلاحية للمدير العام فقط" });
  }
  return next({ ctx });
});
