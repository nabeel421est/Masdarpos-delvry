export type SubscriptionLifecycleStatus =
  | "incomplete"
  | "trialing"
  | "active"
  | "past_due"
  | "grace"
  | "suspended"
  | "cancelled";

export type EntitlementInput = {
  tenantStatus: "active" | "suspended" | "archived";
  instanceStatus: "provisioning" | "active" | "suspended" | "archived";
  serviceActive: boolean;
  serviceGloballyEnabled: boolean;
  subscriptionStatus: SubscriptionLifecycleStatus | null;
  billingInterval: "free" | "month" | "year" | null;
  graceEndsAt?: Date | null;
  planIncludesService: boolean;
  override?: {
    isEnabled: boolean;
    expiresAt?: Date | null;
  } | null;
  now?: Date;
};

export type EntitlementDecision = {
  enabled: boolean;
  source: "global" | "tenant" | "instance" | "subscription" | "plan" | "override";
  reason:
    | "tenant_inactive"
    | "instance_inactive"
    | "service_inactive"
    | "service_globally_disabled"
    | "subscription_missing"
    | "subscription_inactive"
    | "plan_excludes_service"
    | "override_disabled"
    | "override_enabled"
    | "plan_included";
};

/**
 * سياسة حتمية لاستحقاق الخدمة. التعطيل المركزي أعلى أولوية دائماً، ثم صلاحية
 * العميل والنسخة والاشتراك، ثم تضمين الخطة مع استثناء النسخة غير المنتهي.
 */
export function resolveServiceEntitlement(input: EntitlementInput): EntitlementDecision {
  if (input.tenantStatus !== "active") {
    return { enabled: false, source: "tenant", reason: "tenant_inactive" };
  }
  if (input.instanceStatus !== "active") {
    return { enabled: false, source: "instance", reason: "instance_inactive" };
  }
  if (!input.serviceActive) {
    return { enabled: false, source: "global", reason: "service_inactive" };
  }
  if (!input.serviceGloballyEnabled) {
    return { enabled: false, source: "global", reason: "service_globally_disabled" };
  }
  if (!input.subscriptionStatus || !input.billingInterval) {
    return { enabled: false, source: "subscription", reason: "subscription_missing" };
  }

  const now = input.now ?? new Date();
  const subscriptionIsEligible =
    input.subscriptionStatus === "active" ||
    input.subscriptionStatus === "trialing" ||
    (input.subscriptionStatus === "grace" && Boolean(input.graceEndsAt && input.graceEndsAt > now));

  if (!subscriptionIsEligible) {
    return { enabled: false, source: "subscription", reason: "subscription_inactive" };
  }

  const overrideIsCurrent = Boolean(
    input.override && (!input.override.expiresAt || input.override.expiresAt > now),
  );
  if (overrideIsCurrent && input.override) {
    return input.override.isEnabled
      ? { enabled: true, source: "override", reason: "override_enabled" }
      : { enabled: false, source: "override", reason: "override_disabled" };
  }

  if (!input.planIncludesService) {
    return { enabled: false, source: "plan", reason: "plan_excludes_service" };
  }
  return { enabled: true, source: "plan", reason: "plan_included" };
}
