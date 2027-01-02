import { isUniqueViolation } from "../dbConnection";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../_core/trpc";
import { superadminProcedure } from "../adminProcedures";
import * as subscriptionsDb from "../db/subscriptions";
import { resolveServiceEntitlement } from "../services/subscriptionEntitlements";
import { createStripeCheckoutSession, getStripePublicAppUrl, getStripeReadiness, retryStripeInvoice, StripeBillingError } from "../stripeBilling";

const tenantStatus = z.enum(["active", "suspended", "archived"]);
const instanceStatus = z.enum(["provisioning", "active", "suspended", "archived"]);
const subscriptionStatus = z.enum(["active", "suspended", "cancelled"]);
const billingInterval = z.enum(["free", "month", "year"]);
const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();
const codeSchema = z.string().trim().min(2).max(100).regex(/^[a-zA-Z0-9_-]+$/, "يسمح بالحروف والأرقام والشرطة فقط");
const currencySchema = z.string().trim().length(3).transform(value => value.toUpperCase());

function translateDomainError(error: unknown): never {
  const message = error instanceof Error ? error.message : "UNKNOWN";
  const known: Record<string, { code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "PRECONDITION_FAILED"; message: string }> = {
    TENANT_NOT_AVAILABLE: { code: "BAD_REQUEST", message: "العميل غير موجود أو غير متاح" },
    INSTANCE_NOT_FOUND: { code: "NOT_FOUND", message: "نسخة النظام غير موجودة" },
    INSTANCE_TENANT_MISMATCH: { code: "BAD_REQUEST", message: "نسخة النظام لا تتبع العميل المحدد" },
    INSTANCE_ADMIN_NOT_AVAILABLE: { code: "BAD_REQUEST", message: "حساب الإدارة المحدد غير موجود أو غير نشط أو لا يصلح لربط نسخة عميل" },
    INSTANCE_ADMIN_ALREADY_ASSIGNED: { code: "CONFLICT", message: "حساب الإدارة المحدد مرتبط بنسخة نظام أخرى" },
    SECTION_NOT_FOUND: { code: "NOT_FOUND", message: "قسم النظام غير موجود" },
    SERVICE_NOT_FOUND: { code: "NOT_FOUND", message: "الخدمة غير موجودة" },
    PLAN_NOT_FOUND: { code: "NOT_FOUND", message: "الخطة غير موجودة" },
    PLAN_NOT_AVAILABLE: { code: "BAD_REQUEST", message: "الخطة غير موجودة أو غير نشطة" },
    DUPLICATE_SERVICE_MAPPING: { code: "CONFLICT", message: "لا يمكن تكرار الخدمة داخل الخطة" },
    INSTANCE_ALREADY_SUBSCRIBED: { code: "CONFLICT", message: "توجد لهذه النسخة دورة اشتراك غير ملغاة" },
    PAID_PLAN_REQUIRES_PROVIDER: { code: "PRECONDITION_FAILED", message: "الخطط المدفوعة تحتاج بدء دورة الفوترة الموثقة من مزود الدفع" },
  PROVIDER_STATUS_REQUIRED: { code: "PRECONDITION_FAILED", message: "لا يمكن تنشيط اشتراك مدفوع يدوياً؛ يجب اعتماد حالة مزود الدفع الموقعة" },
    STRIPE_CHECKOUT_NOT_READY: { code: "PRECONDITION_FAILED", message: "Checkout غير متاح حتى تكتمل إعدادات Stripe الآمنة" },
    STRIPE_INVOICE_NOT_RETRYABLE: { code: "PRECONDITION_FAILED", message: "الفاتورة ليست في حالة تسمح بإعادة المحاولة" },
  };
  const mapped = known[message];
  if (mapped) throw new TRPCError(mapped);
  if (isUniqueViolation(error)) {
    throw new TRPCError({ code: "CONFLICT", message: "القيمة مستخدمة مسبقاً، يرجى اختيار رمز أو معرف مختلف" });
  }
  throw error;
}

const tenantCreateInput = z.object({
  name: z.string().trim().min(2).max(200),
  slug: codeSchema.transform(value => value.toLowerCase()),
  contactName: nullableText(200),
  contactEmail: z.string().trim().email().max(320).nullable().optional(),
  contactPhone: nullableText(40),
  billingCurrency: currencySchema.default("BHD"),
  locale: z.string().trim().min(2).max(10).default("ar"),
  notes: nullableText(4000),
});

const tenantUpdateInput = tenantCreateInput.partial().extend({
  id: z.number().int().positive(),
  status: tenantStatus.optional(),
});

const instanceCreateInput = z.object({
  tenantId: z.number().int().positive(),
  ownerAdminId: z.number().int().positive().nullable().optional(),
  name: z.string().trim().min(2).max(200),
  instanceKey: codeSchema.transform(value => value.toLowerCase()),
  domain: nullableText(255),
  status: instanceStatus.default("provisioning"),
  region: nullableText(40),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const sectionInput = z.object({
  code: codeSchema.transform(value => value.toLowerCase()),
  nameAr: z.string().trim().min(2).max(160),
  nameEn: nullableText(160),
  description: nullableText(4000),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
});

const serviceInput = z.object({
  sectionId: z.number().int().positive(),
  code: codeSchema.transform(value => value.toLowerCase()),
  nameAr: z.string().trim().min(2).max(160),
  nameEn: nullableText(160),
  description: nullableText(4000),
  isActive: z.boolean().default(true),
  isGloballyEnabled: z.boolean().default(true),
});

const planInput = z.object({
  code: codeSchema.transform(value => value.toLowerCase()),
  nameAr: z.string().trim().min(2).max(160),
  nameEn: nullableText(160),
  description: nullableText(4000),
  billingInterval,
  price: z.number().min(0).max(999_999_999),
  currency: currencySchema.default("BHD"),
  trialDays: z.number().int().min(0).max(365).default(0),
  isActive: z.boolean().default(true),
  providerPriceId: nullableText(191),
}).superRefine((value, ctx) => {
  if (value.billingInterval === "free" && value.price !== 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["price"], message: "سعر الخطة المجانية يجب أن يساوي صفراً" });
  }
  if (value.billingInterval !== "free" && value.price <= 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["price"], message: "الخطة المدفوعة تحتاج سعراً أكبر من صفر" });
  }
});

export const subscriptionsRouter = router({
  summary: superadminProcedure.query(() => subscriptionsDb.getSubscriptionDashboardSummary()),

  billingReadiness: superadminProcedure.query(() => {
    return getStripeReadiness();
  }),

  createCheckout: superadminProcedure.input(z.object({
    tenantId: z.number().int().positive(),
    instanceId: z.number().int().positive(),
    planId: z.number().int().positive(),
  })).mutation(async ({ ctx, input }) => {
    if (!getStripeReadiness().configured) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Checkout غير متاح حتى تكتمل إعدادات Stripe الآمنة" });
    try {
      const pending = await subscriptionsDb.createPendingStripeSubscription(input, ctx.admin.id);
      const baseUrl = getStripePublicAppUrl(ctx.req);
      const checkout = await createStripeCheckoutSession({
        providerPriceId: pending.providerPriceId,
        subscriptionId: pending.subscription.id,
        instanceId: pending.subscription.instanceId,
        successUrl: `${baseUrl}/subscriptions?stripe=success&subscription=${pending.subscription.id}`,
        cancelUrl: `${baseUrl}/subscriptions?stripe=cancelled&subscription=${pending.subscription.id}`,
      });
      return { subscriptionId: pending.subscription.id, checkoutUrl: checkout.url };
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      if (error instanceof StripeBillingError) throw new TRPCError({ code: error.kind === "configuration" ? "PRECONDITION_FAILED" : "BAD_GATEWAY", message: "تعذر بدء Checkout لدى Stripe" });
      translateDomainError(error);
    }
  }),

  tenants: router({
    list: superadminProcedure.query(() => subscriptionsDb.listSubscriptionTenants()),
    create: superadminProcedure.input(tenantCreateInput).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createSubscriptionTenant({ ...input, createdByAdminId: ctx.admin.id }, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    update: superadminProcedure.input(tenantUpdateInput).mutation(async ({ ctx, input }) => {
      const { id, ...updates } = input;
      try {
        const row = await subscriptionsDb.updateSubscriptionTenant(id, updates, ctx.admin.id);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
        return row;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        translateDomainError(error);
      }
    }),
  }),

  instances: router({
    list: superadminProcedure
      .input(z.object({ tenantId: z.number().int().positive().optional() }).optional())
      .query(({ input }) => subscriptionsDb.listSubscriptionInstances(input?.tenantId)),
    assignableAdmins: superadminProcedure.query(() => subscriptionsDb.listAssignableSubscriptionAdmins()),
    create: superadminProcedure.input(instanceCreateInput).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createSubscriptionInstance({
          tenantId: input.tenantId,
          ownerAdminId: input.ownerAdminId,
          name: input.name,
          instanceKey: input.instanceKey,
          domain: input.domain,
          status: input.status,
          region: input.region,
          metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
          createdByAdminId: ctx.admin.id,
        }, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    update: superadminProcedure.input(instanceCreateInput.partial().extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { id, metadata, tenantId: _tenantId, ...updates } = input;
      try {
        const row = await subscriptionsDb.updateSubscriptionInstance(id, {
          ...updates,
          ...(metadata === undefined ? {} : { metadataJson: JSON.stringify(metadata) }),
        }, ctx.admin.id);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "نسخة النظام غير موجودة" });
        return row;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        translateDomainError(error);
      }
    }),
  }),

  catalog: router({
    sections: superadminProcedure.query(() => subscriptionsDb.listSubscriptionSections()),
    createSection: superadminProcedure.input(sectionInput).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createSubscriptionSection(input, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    updateSection: superadminProcedure.input(sectionInput.partial().extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { id, ...updates } = input;
      try {
        const row = await subscriptionsDb.updateSubscriptionSection(id, updates, ctx.admin.id);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "قسم النظام غير موجود" });
        return row;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        translateDomainError(error);
      }
    }),
    services: superadminProcedure.query(() => subscriptionsDb.listSubscriptionServices()),
    createService: superadminProcedure.input(serviceInput).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createSubscriptionService(input, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    updateService: superadminProcedure.input(serviceInput.partial().extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { id, ...updates } = input;
      try {
        const row = await subscriptionsDb.updateSubscriptionService(id, updates, ctx.admin.id);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "الخدمة غير موجودة" });
        return row;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        translateDomainError(error);
      }
    }),
    setGlobalServiceEnabled: superadminProcedure
      .input(z.object({ id: z.number().int().positive(), isGloballyEnabled: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const row = await subscriptionsDb.updateSubscriptionService(
          input.id,
          { isGloballyEnabled: input.isGloballyEnabled },
          ctx.admin.id,
        );
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "الخدمة غير موجودة" });
        return row;
      }),
  }),

  plans: router({
    list: superadminProcedure.query(() => subscriptionsDb.listSubscriptionPlans()),
    create: superadminProcedure.input(planInput).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createSubscriptionPlan({
          ...input,
          price: input.price.toFixed(3),
          provider: input.billingInterval === "free" ? "none" : "stripe",
        }, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    update: superadminProcedure.input(planInput.partial().extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { id, price, billingInterval: nextInterval, ...updates } = input;
      const current = await subscriptionsDb.getSubscriptionPlanById(id);
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "الخطة غير موجودة" });
      const interval = nextInterval ?? current.billingInterval;
      const nextPrice = price ?? Number(current.price);
      if (interval === "free" && nextPrice !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "سعر الخطة المجانية يجب أن يساوي صفراً" });
      if (interval !== "free" && nextPrice <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "الخطة المدفوعة تحتاج سعراً أكبر من صفر" });
      try {
        return await subscriptionsDb.updateSubscriptionPlan(id, {
          ...updates,
          ...(nextInterval === undefined ? {} : { billingInterval: nextInterval, provider: nextInterval === "free" ? "none" : "stripe" }),
          ...(price === undefined ? {} : { price: price.toFixed(3) }),
        }, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    setServices: superadminProcedure.input(z.object({
      planId: z.number().int().positive(),
      services: z.array(z.object({
        serviceId: z.number().int().positive(),
        isIncluded: z.boolean().default(true),
        usageLimit: z.number().int().positive().nullable().optional(),
      })).max(500),
    })).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.replaceSubscriptionPlanServices(input.planId, input.services, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
  }),

  subscriptions: router({
    list: superadminProcedure.query(() => subscriptionsDb.listTenantSubscriptions()),
    createFree: superadminProcedure.input(z.object({
      tenantId: z.number().int().positive(),
      instanceId: z.number().int().positive(),
      planId: z.number().int().positive(),
    })).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.createFreeTenantSubscription(input, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    updateStatus: superadminProcedure.input(z.object({
      id: z.number().int().positive(),
      status: subscriptionStatus,
    })).mutation(async ({ ctx, input }) => {
      try {
        const row = await subscriptionsDb.updateManualSubscriptionStatus(input.id, input.status, ctx.admin.id);
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "الاشتراك غير موجود" });
        return row;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        translateDomainError(error);
      }
    }),
    entitlement: superadminProcedure.input(z.object({
      instanceId: z.number().int().positive(),
      serviceId: z.number().int().positive(),
    })).query(async ({ input }) => {
      const context = await subscriptionsDb.getEntitlementContext(input.instanceId, input.serviceId);
      if (!context?.tenant || !context.service) {
        throw new TRPCError({ code: "NOT_FOUND", message: "تعذر العثور على النسخة أو الخدمة" });
      }
      const decision = resolveServiceEntitlement({
        tenantStatus: context.tenant.status,
        instanceStatus: context.instance.status,
        serviceActive: context.service.isActive,
        serviceGloballyEnabled: context.service.isGloballyEnabled,
        subscriptionStatus: context.subscription?.status ?? null,
        billingInterval: context.subscription?.billingInterval ?? null,
        graceEndsAt: context.subscription?.graceEndsAt,
        planIncludesService: Boolean(context.mapping?.isIncluded),
        override: context.override ? { isEnabled: context.override.isEnabled, expiresAt: context.override.expiresAt } : null,
      });
      return {
        ...decision,
        tenantId: context.tenant.id,
        instanceId: context.instance.id,
        serviceId: context.service.id,
        subscriptionId: context.subscription?.id ?? null,
        planId: context.subscription?.planId ?? null,
      };
    }),
  }),

  overrides: router({
    listByInstance: superadminProcedure.input(z.object({
      instanceId: z.number().int().positive(),
    })).query(async ({ input }) => {
      try {
        return await subscriptionsDb.listInstanceServiceOverrides(input.instanceId);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    set: superadminProcedure.input(z.object({
      instanceId: z.number().int().positive(),
      serviceId: z.number().int().positive(),
      isEnabled: z.boolean(),
      reason: nullableText(500),
      expiresAt: z.number().int().positive().nullable().optional(),
    })).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.setInstanceServiceOverride({
          ...input,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        }, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
    clear: superadminProcedure.input(z.object({
      instanceId: z.number().int().positive(),
      serviceId: z.number().int().positive(),
    })).mutation(async ({ ctx, input }) => {
      try {
        return await subscriptionsDb.clearInstanceServiceOverride(input, ctx.admin.id);
      } catch (error) {
        translateDomainError(error);
      }
    }),
  }),

  invoices: router({
    list: superadminProcedure.input(z.object({ limit: z.number().int().min(1).max(250).default(100) }).optional())
      .query(({ input }) => subscriptionsDb.listSubscriptionInvoices(input?.limit ?? 100)),
    retryPayment: superadminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const invoice = await subscriptionsDb.getSubscriptionInvoiceById(input.id);
      if (!invoice || invoice.status !== "failed" || invoice.provider !== "stripe") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "الفاتورة ليست في حالة تسمح بإعادة المحاولة" });
      if (!getStripeReadiness().configured) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "إعادة المحاولة متوقفة حتى تكتمل إعدادات Stripe" });
      try {
        const result = await retryStripeInvoice(invoice.providerInvoiceId);
        await subscriptionsDb.markInvoiceRetryRequested(invoice.id, ctx.admin.id);
        return result;
      } catch (error) {
        if (error instanceof StripeBillingError) throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر إعادة محاولة الفاتورة لدى Stripe" });
        throw error;
      }
    }),
  }),

  audit: router({
    list: superadminProcedure.input(z.object({
      tenantId: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(250).default(100),
    }).optional()).query(({ input }) => subscriptionsDb.listSubscriptionAuditLogs(input ?? {})),
  }),

  webhookEvents: router({
    list: superadminProcedure.input(z.object({ limit: z.number().int().min(1).max(250).default(100) }).optional())
      .query(({ input }) => subscriptionsDb.listSubscriptionWebhookEvents(input?.limit ?? 100)),
  }),
});
