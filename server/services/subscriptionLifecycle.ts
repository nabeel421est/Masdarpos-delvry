import type { SubscriptionLifecycleStatus } from "./subscriptionEntitlements";

export type SupportedBillingEvent = {
  id: string;
  type: "invoice.paid" | "invoice.payment_failed" | "customer.subscription.deleted";
};

export type BillingLifecycleState = {
  status: SubscriptionLifecycleStatus;
  processedEventIds: ReadonlySet<string>;
};

export type BillingLifecycleDecision = {
  duplicate: boolean;
  nextStatus: SubscriptionLifecycleStatus;
  processedEventIds: ReadonlySet<string>;
};

/**
 * مخفض خالص لدورة حياة الاشتراك. سيستخدمه Webhook الموقّع مستقبلاً بعد
 * التحقق من التوقيع وحجز providerEventId الفريد في قاعدة البيانات.
 */
export function reduceBillingLifecycle(
  state: BillingLifecycleState,
  event: SupportedBillingEvent,
): BillingLifecycleDecision {
  if (state.processedEventIds.has(event.id)) {
    return { duplicate: true, nextStatus: state.status, processedEventIds: state.processedEventIds };
  }

  const nextStatus: SubscriptionLifecycleStatus = event.type === "invoice.paid"
    ? "active"
    : event.type === "invoice.payment_failed"
      ? "past_due"
      : "cancelled";
  const processedEventIds = new Set(state.processedEventIds);
  processedEventIds.add(event.id);
  return { duplicate: false, nextStatus, processedEventIds };
}
