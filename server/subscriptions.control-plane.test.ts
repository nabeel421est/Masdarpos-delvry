import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { reduceBillingLifecycle } from "./services/subscriptionLifecycle";
import { resolveServiceEntitlement, type EntitlementInput } from "./services/subscriptionEntitlements";

const eligibleInput: EntitlementInput = {
  tenantStatus: "active",
  instanceStatus: "active",
  serviceActive: true,
  serviceGloballyEnabled: true,
  subscriptionStatus: "active",
  billingInterval: "month",
  planIncludesService: true,
  now: new Date("2026-09-10T08:00:00.000Z"),
};

describe("سياسة استحقاق خدمات الاشتراك", () => {
  it("يعطي التعطيل المركزي الأولوية حتى أمام استثناء تفعيل النسخة", () => {
    expect(resolveServiceEntitlement({
      ...eligibleInput,
      serviceGloballyEnabled: false,
      override: { isEnabled: true },
    })).toEqual({ enabled: false, source: "global", reason: "service_globally_disabled" });
  });

  it("يرفض نسخة لا تتبع عميلاً ونسخة نشطة واشتراكاً مؤهلاً", () => {
    expect(resolveServiceEntitlement({ ...eligibleInput, tenantStatus: "suspended" }).reason).toBe("tenant_inactive");
    expect(resolveServiceEntitlement({ ...eligibleInput, instanceStatus: "suspended" }).reason).toBe("instance_inactive");
    expect(resolveServiceEntitlement({ ...eligibleInput, subscriptionStatus: "past_due" }).reason).toBe("subscription_inactive");
  });

  it("يطبق الاستثناء غير المنتهي بعد اجتياز بوابات التحكم الأعلى", () => {
    expect(resolveServiceEntitlement({ ...eligibleInput, override: { isEnabled: false } })).toEqual({
      enabled: false,
      source: "override",
      reason: "override_disabled",
    });
    expect(resolveServiceEntitlement({ ...eligibleInput, planIncludesService: false, override: { isEnabled: true } })).toEqual({
      enabled: true,
      source: "override",
      reason: "override_enabled",
    });
  });

  it("يتجاهل الاستثناء المنتهي ويعود إلى تضمين الخطة", () => {
    expect(resolveServiceEntitlement({
      ...eligibleInput,
      override: { isEnabled: false, expiresAt: new Date("2026-09-09T08:00:00.000Z") },
    })).toEqual({ enabled: true, source: "plan", reason: "plan_included" });
  });

  it("يقبل مهلة السداد فقط قبل انتهائها", () => {
    expect(resolveServiceEntitlement({
      ...eligibleInput,
      subscriptionStatus: "grace",
      graceEndsAt: new Date("2026-09-11T08:00:00.000Z"),
    }).enabled).toBe(true);
    expect(resolveServiceEntitlement({
      ...eligibleInput,
      subscriptionStatus: "grace",
      graceEndsAt: new Date("2026-09-09T08:00:00.000Z"),
    }).reason).toBe("subscription_inactive");
  });
});

describe("حراس التحكم المركزي", () => {
  const schemaSource = readFileSync(resolve(process.cwd(), "drizzle/schema.ts"), "utf8");
  const routerSource = readFileSync(resolve(process.cwd(), "server/routers/subscriptions.ts"), "utf8");
  const dbSource = readFileSync(resolve(process.cwd(), "server/db/subscriptions.ts"), "utf8");
  const adminProcedureSource = readFileSync(resolve(process.cwd(), "server/adminProcedures.ts"), "utf8");
  const serverSource = readFileSync(resolve(process.cwd(), "server/_core/index.ts"), "utf8");

  it("يفرض قيود التفرد على ربط الخطة بالخدمة واستثناء النسخة", () => {
    expect(schemaSource).toContain('uniqueIndex("sub_plan_services_plan_service_uidx")');
    expect(schemaSource).toContain('uniqueIndex("instance_service_override_uidx")');
  });

  it("يحصر جميع إجراءات راوتر الاشتراكات بالمشرف العام", () => {
    expect(adminProcedureSource).toContain('ctx.admin.role !== "superadmin"');
    expect(routerSource).not.toContain("adminSessionProcedure");
    expect(routerSource.match(/superadminProcedure/g)?.length ?? 0).toBeGreaterThan(15);
  });

  it("يتحقق خادمياً من تبعية النسخة للعميل قبل إنشاء الاشتراك المجاني", () => {
    expect(dbSource).toContain("instance.tenantId !== input.tenantId");
    expect(dbSource).toContain("INSTANCE_TENANT_MISMATCH");
    expect(dbSource).toContain("PAID_PLAN_REQUIRES_PROVIDER");
  });

  it("يربط النسخة بحساب إداري فريد مع دعم الإلغاء وسجل التدقيق", () => {
    expect(schemaSource).toContain('ownerAdminId: integer("ownerAdminId")');
    expect(schemaSource).toContain('uniqueIndex("sub_instances_owner_admin_uidx")');
    expect(routerSource).toContain("assignableAdmins: superadminProcedure");
    expect(routerSource).toContain("ownerAdminId: z.number().int().positive().nullable().optional()");
    expect(dbSource).toContain("ownerAdminId");
    expect(dbSource).toContain("INSTANCE_ADMIN_ALREADY_ASSIGNED");
  });

  it("يدعم استعراض استثناءات النسخة وإزالتها للعودة إلى سياسة الخطة مع سجل تدقيق", () => {
    expect(routerSource).toContain("listByInstance: superadminProcedure");
    expect(routerSource).toContain("clear: superadminProcedure");
    expect(dbSource).toContain("listInstanceServiceOverrides");
    expect(dbSource).toContain("clearInstanceServiceOverride");
    expect(dbSource).toContain('action: "clear"');
  });

  it("يعرض حالة Webhook التشغيلية دون إعادة الحمولة الخام", () => {
    expect(routerSource).toContain("webhookEvents: router");
    expect(routerSource).toContain("listSubscriptionWebhookEvents");
    expect(dbSource).toContain("listSubscriptionWebhookEvents");
    expect(dbSource).toContain("errorMessage: subscriptionWebhookEvents.errorMessage");
    expect(dbSource).not.toContain("payload: subscriptionWebhookEvents");
  });

  it("يسجل Stripe قبل محلل JSON ويمنع Checkout وإعادة الدفع دون حارس الأسرار", () => {
    expect(serverSource).toContain('"/api/stripe/webhook"');
    expect(serverSource).toContain("express.raw({ type: \"application/json\", limit: \"256kb\" })");
    expect(routerSource).toContain("createCheckout: superadminProcedure");
    expect(routerSource).toContain("retryPayment: superadminProcedure");
    expect(routerSource).toContain("getStripeReadiness().configured");
    expect(dbSource).toContain("createPendingStripeSubscription");
    expect(dbSource).toContain("markInvoiceRetryRequested");
  });
});

describe("دورة حياة Webhook ومنع التكرار", () => {
  it("يحوّل حدث الفاتورة المدفوعة إلى active ثم يتجاهل الحدث المكرر", () => {
    const first = reduceBillingLifecycle(
      { status: "past_due", processedEventIds: new Set() },
      { id: "evt_paid_1", type: "invoice.paid" },
    );
    expect(first.duplicate).toBe(false);
    expect(first.nextStatus).toBe("active");

    const duplicate = reduceBillingLifecycle(
      { status: first.nextStatus, processedEventIds: first.processedEventIds },
      { id: "evt_paid_1", type: "invoice.paid" },
    );
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.nextStatus).toBe("active");
    expect(duplicate.processedEventIds.size).toBe(1);
  });

  it("يمثل فشل الدفع والإلغاء دون منح وصول", () => {
    expect(reduceBillingLifecycle(
      { status: "active", processedEventIds: new Set() },
      { id: "evt_failed_1", type: "invoice.payment_failed" },
    ).nextStatus).toBe("past_due");
    expect(reduceBillingLifecycle(
      { status: "active", processedEventIds: new Set() },
      { id: "evt_deleted_1", type: "customer.subscription.deleted" },
    ).nextStatus).toBe("cancelled");
  });
});
