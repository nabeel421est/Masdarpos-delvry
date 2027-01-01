import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  admins,
  instanceServiceOverrides,
  subscriptionAuditLogs,
  subscriptionInstances,
  subscriptionInvoices,
  subscriptionPlanServices,
  subscriptionPlans,
  subscriptionSections,
  subscriptionServices,
  subscriptionTenants,
  subscriptionWebhookEvents,
  tenantSubscriptions,
  type InsertSubscriptionInstance,
  type InsertSubscriptionPlan,
  type InsertSubscriptionSection,
  type InsertSubscriptionService,
  type InsertSubscriptionTenant,
} from "../../drizzle/schema";
import { getDb } from "../db";

type AuditContext = {
  actorAdminId?: number | null;
  tenantId?: number | null;
  instanceId?: number | null;
  entityType: string;
  entityId?: number | null;
  action: string;
  before?: unknown;
  after?: unknown;
};

function auditJson(value: unknown) {
  return value === undefined ? null : JSON.stringify(value);
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
}

async function writeAudit(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, context: AuditContext) {
  await db.insert(subscriptionAuditLogs).values({
    tenantId: context.tenantId ?? null,
    instanceId: context.instanceId ?? null,
    entityType: context.entityType,
    entityId: context.entityId ?? null,
    action: context.action,
    beforeJson: auditJson(context.before),
    afterJson: auditJson(context.after),
    actorAdminId: context.actorAdminId ?? null,
  });
}

export async function getSubscriptionDashboardSummary() {
  const db = await requireDb();
  const [tenantRows, instanceRows, subscriptionRows, invoiceRows, serviceRows, failedWebhookRows] = await Promise.all([
    db.select({ status: subscriptionTenants.status, count: sql<number>`count(*)` }).from(subscriptionTenants).groupBy(subscriptionTenants.status),
    db.select({ status: subscriptionInstances.status, count: sql<number>`count(*)` }).from(subscriptionInstances).groupBy(subscriptionInstances.status),
    db.select({ status: tenantSubscriptions.status, count: sql<number>`count(*)` }).from(tenantSubscriptions).groupBy(tenantSubscriptions.status),
    db.select({ status: subscriptionInvoices.status, count: sql<number>`count(*)` }).from(subscriptionInvoices).groupBy(subscriptionInvoices.status),
    db
      .select({
        active: subscriptionServices.isActive,
        globallyEnabled: subscriptionServices.isGloballyEnabled,
        count: sql<number>`count(*)`,
      })
      .from(subscriptionServices)
      .groupBy(subscriptionServices.isActive, subscriptionServices.isGloballyEnabled),
    db
      .select({ count: sql<number>`count(*)` })
      .from(subscriptionWebhookEvents)
      .where(eq(subscriptionWebhookEvents.status, "failed")),
  ]);

  const countByStatus = <T extends { status: string; count: number }>(rows: T[]) =>
    Object.fromEntries(rows.map(row => [row.status, Number(row.count)]));
  const tenantCounts = countByStatus(tenantRows);
  const instanceCounts = countByStatus(instanceRows);
  const subscriptionCounts = countByStatus(subscriptionRows);
  const invoiceCounts = countByStatus(invoiceRows);

  return {
    tenants: {
      total: Object.values(tenantCounts).reduce((sum, count) => sum + count, 0),
      active: tenantCounts.active ?? 0,
      suspended: tenantCounts.suspended ?? 0,
    },
    instances: {
      total: Object.values(instanceCounts).reduce((sum, count) => sum + count, 0),
      active: instanceCounts.active ?? 0,
      provisioning: instanceCounts.provisioning ?? 0,
      suspended: instanceCounts.suspended ?? 0,
    },
    subscriptions: {
      total: Object.values(subscriptionCounts).reduce((sum, count) => sum + count, 0),
      active: (subscriptionCounts.active ?? 0) + (subscriptionCounts.trialing ?? 0),
      attention: (subscriptionCounts.past_due ?? 0) + (subscriptionCounts.grace ?? 0),
      suspended: subscriptionCounts.suspended ?? 0,
    },
    invoices: {
      paid: invoiceCounts.paid ?? 0,
      failed: invoiceCounts.failed ?? 0,
      open: invoiceCounts.open ?? 0,
    },
    services: {
      total: serviceRows.reduce((sum, row) => sum + Number(row.count), 0),
      enabled: serviceRows
        .filter(row => row.active && row.globallyEnabled)
        .reduce((sum, row) => sum + Number(row.count), 0),
      centrallyDisabled: serviceRows
        .filter(row => !row.active || !row.globallyEnabled)
        .reduce((sum, row) => sum + Number(row.count), 0),
    },
    failedWebhookEvents: Number(failedWebhookRows[0]?.count ?? 0),
  };
}

export async function listSubscriptionTenants() {
  const db = await requireDb();
  const rows = await db.select().from(subscriptionTenants).orderBy(desc(subscriptionTenants.createdAt));
  return Promise.all(rows.map(async tenant => {
    const [instanceCount, subscriptionCount] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(subscriptionInstances).where(eq(subscriptionInstances.tenantId, tenant.id)),
      db.select({ count: sql<number>`count(*)` }).from(tenantSubscriptions).where(eq(tenantSubscriptions.tenantId, tenant.id)),
    ]);
    return {
      ...tenant,
      instanceCount: Number(instanceCount[0]?.count ?? 0),
      subscriptionCount: Number(subscriptionCount[0]?.count ?? 0),
    };
  }));
}

export async function getSubscriptionTenantById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionTenants).where(eq(subscriptionTenants.id, id)).limit(1))[0];
}

export async function createSubscriptionTenant(data: InsertSubscriptionTenant, actorAdminId: number) {
  const db = await requireDb();
  const result = await db.insert(subscriptionTenants).values(data).returning({ insertId: subscriptionTenants.id });
  const id = Number(result[0].insertId);
  const created = await getSubscriptionTenantById(id);
  await writeAudit(db, { actorAdminId, tenantId: id, entityType: "tenant", entityId: id, action: "create", after: created });
  return created;
}

export async function updateSubscriptionTenant(
  id: number,
  data: Partial<Pick<InsertSubscriptionTenant, "name" | "slug" | "contactName" | "contactEmail" | "contactPhone" | "status" | "billingCurrency" | "locale" | "notes">>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getSubscriptionTenantById(id);
  if (!before) return undefined;
  await db.update(subscriptionTenants).set(data).where(eq(subscriptionTenants.id, id));
  const after = await getSubscriptionTenantById(id);
  await writeAudit(db, { actorAdminId, tenantId: id, entityType: "tenant", entityId: id, action: "update", before, after });
  return after;
}

export async function listSubscriptionInstances(tenantId?: number) {
  const db = await requireDb();
  const query = db
    .select({ instance: subscriptionInstances, tenantName: subscriptionTenants.name })
    .from(subscriptionInstances)
    .innerJoin(subscriptionTenants, eq(subscriptionTenants.id, subscriptionInstances.tenantId));
  const rows = tenantId
    ? await query.where(eq(subscriptionInstances.tenantId, tenantId)).orderBy(desc(subscriptionInstances.createdAt))
    : await query.orderBy(desc(subscriptionInstances.createdAt));
  return rows.map(row => ({ ...row.instance, tenantName: row.tenantName }));
}

export async function getSubscriptionInstanceById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionInstances).where(eq(subscriptionInstances.id, id)).limit(1))[0];
}

export async function getSubscriptionInstanceByOwnerAdminId(ownerAdminId: number) {
  const db = await requireDb();
  return (await db
    .select()
    .from(subscriptionInstances)
    .where(eq(subscriptionInstances.ownerAdminId, ownerAdminId))
    .limit(1))[0];
}

export async function listAssignableSubscriptionAdmins() {
  const db = await requireDb();
  return db
    .select({
      id: admins.id,
      name: admins.name,
      username: admins.username,
      role: admins.role,
      instanceId: subscriptionInstances.id,
      instanceName: subscriptionInstances.name,
    })
    .from(admins)
    .leftJoin(subscriptionInstances, eq(subscriptionInstances.ownerAdminId, admins.id))
    .where(and(eq(admins.isActive, true), ne(admins.role, "superadmin")))
    .orderBy(asc(admins.name));
}

async function assertAssignableOwnerAdmin(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  ownerAdminId: number,
  excludeInstanceId?: number,
) {
  const admin = (await db.select().from(admins).where(eq(admins.id, ownerAdminId)).limit(1))[0];
  if (!admin || !admin.isActive || admin.role === "superadmin") {
    throw new Error("INSTANCE_ADMIN_NOT_AVAILABLE");
  }
  const existing = (await db
    .select({ id: subscriptionInstances.id })
    .from(subscriptionInstances)
    .where(eq(subscriptionInstances.ownerAdminId, ownerAdminId))
    .limit(1))[0];
  if (existing && existing.id !== excludeInstanceId) {
    throw new Error("INSTANCE_ADMIN_ALREADY_ASSIGNED");
  }
}

export async function createSubscriptionInstance(data: InsertSubscriptionInstance, actorAdminId: number) {
  const db = await requireDb();
  const tenant = await getSubscriptionTenantById(data.tenantId);
  if (!tenant || tenant.status === "archived") throw new Error("TENANT_NOT_AVAILABLE");
  if (data.ownerAdminId) await assertAssignableOwnerAdmin(db, data.ownerAdminId);
  const result = await db.insert(subscriptionInstances).values(data).returning({ insertId: subscriptionInstances.id });
  const id = Number(result[0].insertId);
  const created = await getSubscriptionInstanceById(id);
  await writeAudit(db, {
    actorAdminId,
    tenantId: data.tenantId,
    instanceId: id,
    entityType: "instance",
    entityId: id,
    action: "create",
    after: created,
  });
  return created;
}

export async function updateSubscriptionInstance(
  id: number,
  data: Partial<Pick<InsertSubscriptionInstance, "ownerAdminId" | "name" | "instanceKey" | "domain" | "status" | "region" | "metadataJson">>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getSubscriptionInstanceById(id);
  if (!before) return undefined;
  if (data.ownerAdminId) await assertAssignableOwnerAdmin(db, data.ownerAdminId, id);
  await db.update(subscriptionInstances).set(data).where(eq(subscriptionInstances.id, id));
  const after = await getSubscriptionInstanceById(id);
  await writeAudit(db, {
    actorAdminId,
    tenantId: before.tenantId,
    instanceId: id,
    entityType: "instance",
    entityId: id,
    action: "update",
    before,
    after,
  });
  return after;
}

export async function listSubscriptionSections() {
  const db = await requireDb();
  return db.select().from(subscriptionSections).orderBy(asc(subscriptionSections.sortOrder), asc(subscriptionSections.nameAr));
}

export async function getSubscriptionSectionById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionSections).where(eq(subscriptionSections.id, id)).limit(1))[0];
}

export async function createSubscriptionSection(data: InsertSubscriptionSection, actorAdminId: number) {
  const db = await requireDb();
  const result = await db.insert(subscriptionSections).values(data).returning({ insertId: subscriptionSections.id });
  const id = Number(result[0].insertId);
  const created = await getSubscriptionSectionById(id);
  await writeAudit(db, { actorAdminId, entityType: "section", entityId: id, action: "create", after: created });
  return created;
}

export async function updateSubscriptionSection(
  id: number,
  data: Partial<Pick<InsertSubscriptionSection, "code" | "nameAr" | "nameEn" | "description" | "sortOrder" | "isActive">>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getSubscriptionSectionById(id);
  if (!before) return undefined;
  await db.update(subscriptionSections).set(data).where(eq(subscriptionSections.id, id));
  const after = await getSubscriptionSectionById(id);
  await writeAudit(db, { actorAdminId, entityType: "section", entityId: id, action: "update", before, after });
  return after;
}

export async function listSubscriptionServices() {
  const db = await requireDb();
  return db
    .select({ service: subscriptionServices, sectionNameAr: subscriptionSections.nameAr, sectionCode: subscriptionSections.code })
    .from(subscriptionServices)
    .innerJoin(subscriptionSections, eq(subscriptionSections.id, subscriptionServices.sectionId))
    .orderBy(asc(subscriptionSections.sortOrder), asc(subscriptionServices.nameAr))
    .then(rows => rows.map(row => ({ ...row.service, sectionNameAr: row.sectionNameAr, sectionCode: row.sectionCode })));
}

export async function getSubscriptionServiceById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionServices).where(eq(subscriptionServices.id, id)).limit(1))[0];
}

export async function getSubscriptionServiceByCode(code: string) {
  const db = await requireDb();
  return (await db
    .select()
    .from(subscriptionServices)
    .where(eq(subscriptionServices.code, code))
    .limit(1))[0];
}

export async function createSubscriptionService(data: InsertSubscriptionService, actorAdminId: number) {
  const db = await requireDb();
  const section = await getSubscriptionSectionById(data.sectionId);
  if (!section) throw new Error("SECTION_NOT_FOUND");
  const result = await db.insert(subscriptionServices).values(data).returning({ insertId: subscriptionServices.id });
  const id = Number(result[0].insertId);
  const created = await getSubscriptionServiceById(id);
  await writeAudit(db, { actorAdminId, entityType: "service", entityId: id, action: "create", after: created });
  return created;
}

export async function updateSubscriptionService(
  id: number,
  data: Partial<Pick<InsertSubscriptionService, "sectionId" | "code" | "nameAr" | "nameEn" | "description" | "isActive" | "isGloballyEnabled">>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getSubscriptionServiceById(id);
  if (!before) return undefined;
  if (data.sectionId !== undefined && !(await getSubscriptionSectionById(data.sectionId))) throw new Error("SECTION_NOT_FOUND");
  await db.update(subscriptionServices).set(data).where(eq(subscriptionServices.id, id));
  const after = await getSubscriptionServiceById(id);
  await writeAudit(db, { actorAdminId, entityType: "service", entityId: id, action: "update", before, after });
  return after;
}

export async function listSubscriptionPlans() {
  const db = await requireDb();
  const rows = await db.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.price), asc(subscriptionPlans.nameAr));
  return Promise.all(rows.map(async plan => {
    const mappings = await db
      .select({ serviceId: subscriptionPlanServices.serviceId, isIncluded: subscriptionPlanServices.isIncluded, usageLimit: subscriptionPlanServices.usageLimit })
      .from(subscriptionPlanServices)
      .where(eq(subscriptionPlanServices.planId, plan.id));
    return { ...plan, services: mappings };
  }));
}

export async function getSubscriptionPlanById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, id)).limit(1))[0];
}

export async function createSubscriptionPlan(data: InsertSubscriptionPlan, actorAdminId: number) {
  const db = await requireDb();
  const result = await db.insert(subscriptionPlans).values(data).returning({ insertId: subscriptionPlans.id });
  const id = Number(result[0].insertId);
  const created = await getSubscriptionPlanById(id);
  await writeAudit(db, { actorAdminId, entityType: "plan", entityId: id, action: "create", after: created });
  return created;
}

export async function updateSubscriptionPlan(
  id: number,
  data: Partial<Pick<InsertSubscriptionPlan, "code" | "nameAr" | "nameEn" | "description" | "billingInterval" | "price" | "currency" | "trialDays" | "isActive" | "provider" | "providerPriceId">>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getSubscriptionPlanById(id);
  if (!before) return undefined;
  await db.update(subscriptionPlans).set(data).where(eq(subscriptionPlans.id, id));
  const after = await getSubscriptionPlanById(id);
  await writeAudit(db, { actorAdminId, entityType: "plan", entityId: id, action: "update", before, after });
  return after;
}

export async function replaceSubscriptionPlanServices(
  planId: number,
  services: Array<{ serviceId: number; isIncluded: boolean; usageLimit?: number | null }>,
  actorAdminId: number,
) {
  const db = await requireDb();
  const plan = await getSubscriptionPlanById(planId);
  if (!plan) throw new Error("PLAN_NOT_FOUND");
  const serviceIds = services.map(item => item.serviceId);
  if (new Set(serviceIds).size !== serviceIds.length) throw new Error("DUPLICATE_SERVICE_MAPPING");
  if (serviceIds.length) {
    const available = await db.select({ id: subscriptionServices.id }).from(subscriptionServices).where(inArray(subscriptionServices.id, serviceIds));
    if (available.length !== serviceIds.length) throw new Error("SERVICE_NOT_FOUND");
  }
  const before = await db.select().from(subscriptionPlanServices).where(eq(subscriptionPlanServices.planId, planId));
  await db.transaction(async tx => {
    await tx.delete(subscriptionPlanServices).where(eq(subscriptionPlanServices.planId, planId));
    if (services.length) {
      await tx.insert(subscriptionPlanServices).values(services.map(item => ({
        planId,
        serviceId: item.serviceId,
        isIncluded: item.isIncluded,
        usageLimit: item.usageLimit ?? null,
      })));
    }
  });
  const after = await db.select().from(subscriptionPlanServices).where(eq(subscriptionPlanServices.planId, planId));
  await writeAudit(db, { actorAdminId, entityType: "plan", entityId: planId, action: "replace_services", before, after });
  return after;
}

export async function listTenantSubscriptions() {
  const db = await requireDb();
  return db
    .select({
      subscription: tenantSubscriptions,
      tenantName: subscriptionTenants.name,
      instanceName: subscriptionInstances.name,
      planName: subscriptionPlans.nameAr,
    })
    .from(tenantSubscriptions)
    .innerJoin(subscriptionTenants, eq(subscriptionTenants.id, tenantSubscriptions.tenantId))
    .innerJoin(subscriptionInstances, eq(subscriptionInstances.id, tenantSubscriptions.instanceId))
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, tenantSubscriptions.planId))
    .orderBy(desc(tenantSubscriptions.createdAt))
    .then(rows => rows.map(row => ({
      ...row.subscription,
      tenantName: row.tenantName,
      instanceName: row.instanceName,
      planName: row.planName,
    })));
}

export async function getTenantSubscriptionById(id: number) {
  const db = await requireDb();
  return (await db.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.id, id)).limit(1))[0];
}

export async function createFreeTenantSubscription(
  input: { tenantId: number; instanceId: number; planId: number },
  actorAdminId: number,
) {
  const db = await requireDb();
  const [tenant, instance, plan] = await Promise.all([
    getSubscriptionTenantById(input.tenantId),
    getSubscriptionInstanceById(input.instanceId),
    getSubscriptionPlanById(input.planId),
  ]);
  if (!tenant || tenant.status !== "active") throw new Error("TENANT_NOT_AVAILABLE");
  if (!instance || instance.tenantId !== input.tenantId) throw new Error("INSTANCE_TENANT_MISMATCH");
  if (!plan || !plan.isActive) throw new Error("PLAN_NOT_AVAILABLE");
  if (plan.billingInterval !== "free" || plan.provider !== "none") throw new Error("PAID_PLAN_REQUIRES_PROVIDER");
  const existing = await db
    .select({ id: tenantSubscriptions.id })
    .from(tenantSubscriptions)
    .where(and(eq(tenantSubscriptions.instanceId, input.instanceId), ne(tenantSubscriptions.status, "cancelled")))
    .limit(1);
  if (existing[0]) throw new Error("INSTANCE_ALREADY_SUBSCRIBED");
  const result = await db.insert(tenantSubscriptions).values({
    ...input,
    status: "active",
    billingInterval: "free",
    unitAmount: "0.000",
    currency: plan.currency,
    provider: "none",
    currentPeriodStart: new Date(),
    createdByAdminId: actorAdminId,
  }).returning({ insertId: tenantSubscriptions.id });
  const id = Number(result[0].insertId);
  const created = await getTenantSubscriptionById(id);
  await writeAudit(db, {
    actorAdminId,
    tenantId: input.tenantId,
    instanceId: input.instanceId,
    entityType: "subscription",
    entityId: id,
    action: "create_free",
    after: created,
  });
  return created;
}

export async function updateManualSubscriptionStatus(
  id: number,
  status: "active" | "suspended" | "cancelled",
  actorAdminId: number,
) {
  const db = await requireDb();
  const before = await getTenantSubscriptionById(id);
  if (!before) return undefined;
  if (status === "active" && before.provider !== "none") throw new Error("PROVIDER_STATUS_REQUIRED");
  const update = status === "cancelled" ? { status, cancelledAt: new Date() } : { status, cancelledAt: null };
  await db.update(tenantSubscriptions).set(update).where(eq(tenantSubscriptions.id, id));
  const after = await getTenantSubscriptionById(id);
  await writeAudit(db, {
    actorAdminId,
    tenantId: before.tenantId,
    instanceId: before.instanceId,
    entityType: "subscription",
    entityId: id,
    action: `status_${status}`,
    before,
    after,
  });
  return after;
}

export async function createPendingStripeSubscription(
  input: { tenantId: number; instanceId: number; planId: number },
  actorAdminId: number,
) {
  const db = await requireDb();
  const [tenant, instance, plan] = await Promise.all([
    getSubscriptionTenantById(input.tenantId),
    getSubscriptionInstanceById(input.instanceId),
    getSubscriptionPlanById(input.planId),
  ]);
  if (!tenant || tenant.status !== "active") throw new Error("TENANT_NOT_AVAILABLE");
  if (!instance || instance.tenantId !== input.tenantId || instance.status === "archived") throw new Error("INSTANCE_TENANT_MISMATCH");
  if (!plan || !plan.isActive) throw new Error("PLAN_NOT_AVAILABLE");
  if (plan.billingInterval === "free" || plan.provider !== "stripe" || !plan.providerPriceId) throw new Error("PAID_PLAN_REQUIRES_PROVIDER");
  const existing = await db.select({ id: tenantSubscriptions.id }).from(tenantSubscriptions).where(and(eq(tenantSubscriptions.instanceId, input.instanceId), ne(tenantSubscriptions.status, "cancelled"))).limit(1);
  if (existing[0]) throw new Error("INSTANCE_ALREADY_SUBSCRIBED");
  const now = new Date();
  const result = await db.insert(tenantSubscriptions).values({
    ...input,
    status: "incomplete",
    billingInterval: plan.billingInterval,
    unitAmount: plan.price,
    currency: plan.currency,
    provider: "stripe",
    trialEndsAt: plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86_400_000) : null,
    createdByAdminId: actorAdminId,
  }).returning({ insertId: tenantSubscriptions.id });
  const id = Number(result[0].insertId);
  const created = await getTenantSubscriptionById(id);
  await writeAudit(db, { actorAdminId, tenantId: input.tenantId, instanceId: input.instanceId, entityType: "subscription", entityId: id, action: "create_stripe_pending", after: created });
  return { subscription: created!, providerPriceId: plan.providerPriceId };
}

function stripeSecondsDate(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? new Date(value * 1000) : null;
}

function stripeText(value: unknown, max = 500) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized ? normalized.slice(0, max) : null;
}

function stripeId(value: unknown) {
  return typeof value === "string" && value.length <= 191 ? value : null;
}

function stripeAmount(value: unknown, currency: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "0.000";
  const decimals = ["BHD", "KWD", "OMR", "JOD"].includes(currency) ? 3 : 2;
  return (value / 10 ** decimals).toFixed(3);
}

function stripeSubscriptionStatus(value: unknown): "incomplete" | "trialing" | "active" | "past_due" | "suspended" | "cancelled" {
  switch (value) {
    case "trialing": return "trialing";
    case "active": return "active";
    case "past_due": return "past_due";
    case "unpaid":
    case "paused": return "suspended";
    case "canceled":
    case "incomplete_expired": return "cancelled";
    default: return "incomplete";
  }
}

function stripeMetadataId(object: Record<string, unknown>, key: string) {
  const metadata = object.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const id = Number((metadata as Record<string, unknown>)[key]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function processStripeWebhookEvent(input: {
  providerEventId: string;
  eventType: string;
  payloadHash: string;
  object: Record<string, unknown>;
}) {
  const db = await requireDb();
  const existing = await db.select().from(subscriptionWebhookEvents).where(eq(subscriptionWebhookEvents.providerEventId, input.providerEventId)).limit(1);
  if (existing[0]) return { duplicate: true, status: existing[0].status };
  const inserted = await db.insert(subscriptionWebhookEvents).values({ provider: "stripe", providerEventId: input.providerEventId, eventType: input.eventType, payloadHash: input.payloadHash, status: "received" }).returning({ insertId: subscriptionWebhookEvents.id });
  const eventId = Number(inserted[0].insertId);
  const object = input.object;
  const objectSubscriptionId = stripeId(object.subscription) ?? (input.eventType.startsWith("customer.subscription") ? stripeId(object.id) : null);
  const metadataSubscriptionId = stripeMetadataId(object, "subscriptionId");
  const subscription = objectSubscriptionId
    ? (await db.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.providerSubscriptionId, objectSubscriptionId)).limit(1))[0]
    : metadataSubscriptionId ? await getTenantSubscriptionById(metadataSubscriptionId) : undefined;
  const checkoutEvent = input.eventType === "checkout.session.completed";
  const subscriptionEvent = input.eventType.startsWith("customer.subscription.");
  const invoiceEvent = input.eventType.startsWith("invoice.");
  if (!subscription && (checkoutEvent || subscriptionEvent || invoiceEvent)) {
    await db.update(subscriptionWebhookEvents).set({ status: "ignored", errorMessage: "لا يوجد اشتراك محلي مطابق", processedAt: new Date() }).where(eq(subscriptionWebhookEvents.id, eventId));
    return { duplicate: false, status: "ignored" as const };
  }
  let eventStatus: "processed" | "ignored" = "ignored";
  if (subscription && checkoutEvent) {
    await db.update(tenantSubscriptions).set({
      providerSubscriptionId: stripeId(object.subscription) ?? subscription.providerSubscriptionId,
      providerCustomerId: stripeId(object.customer) ?? subscription.providerCustomerId,
    }).where(eq(tenantSubscriptions.id, subscription.id));
    eventStatus = "processed";
  } else if (subscription && subscriptionEvent) {
    await db.update(tenantSubscriptions).set({
      status: input.eventType === "customer.subscription.deleted" ? "cancelled" : stripeSubscriptionStatus(object.status),
      providerSubscriptionId: stripeId(object.id) ?? subscription.providerSubscriptionId,
      providerCustomerId: stripeId(object.customer) ?? subscription.providerCustomerId,
      currentPeriodStart: stripeSecondsDate(object.current_period_start),
      currentPeriodEnd: stripeSecondsDate(object.current_period_end),
      trialEndsAt: stripeSecondsDate(object.trial_end),
      cancelAtPeriodEnd: object.cancel_at_period_end === true,
      cancelledAt: input.eventType === "customer.subscription.deleted" ? (stripeSecondsDate(object.canceled_at) ?? new Date()) : stripeSecondsDate(object.canceled_at),
    }).where(eq(tenantSubscriptions.id, subscription.id));
    eventStatus = "processed";
  } else if (subscription && invoiceEvent) {
    const invoiceId = stripeId(object.id);
    const currency = typeof object.currency === "string" ? object.currency.toUpperCase().slice(0, 3) : subscription.currency;
    if (invoiceId && currency.length === 3) {
      const invoiceStatus = input.eventType === "invoice.paid" ? "paid" : input.eventType === "invoice.payment_failed" ? "failed" : input.eventType === "invoice.finalized" ? "open" : input.eventType === "invoice.voided" ? "void" : input.eventType === "invoice.marked_uncollectible" ? "uncollectible" : "draft";
      const errorObject = object.last_payment_error && typeof object.last_payment_error === "object" && !Array.isArray(object.last_payment_error) ? object.last_payment_error as Record<string, unknown> : null;
      const statusTransitions = object.status_transitions && typeof object.status_transitions === "object" && !Array.isArray(object.status_transitions) ? object.status_transitions as Record<string, unknown> : null;
      const invoiceValues = {
        tenantId: subscription.tenantId,
        subscriptionId: subscription.id,
        provider: "stripe" as const,
        providerInvoiceId: invoiceId,
        status: invoiceStatus as "draft" | "open" | "paid" | "failed" | "void" | "uncollectible",
        amountDue: stripeAmount(object.amount_due, currency),
        amountPaid: stripeAmount(object.amount_paid, currency),
        currency,
        attemptCount: typeof object.attempt_count === "number" ? Math.max(0, Math.trunc(object.attempt_count)) : 0,
        dueAt: stripeSecondsDate(object.due_date),
        nextPaymentAttemptAt: stripeSecondsDate(object.next_payment_attempt),
        paidAt: input.eventType === "invoice.paid" ? (stripeSecondsDate(statusTransitions?.paid_at) ?? new Date()) : null,
        hostedInvoiceUrl: stripeText(object.hosted_invoice_url, 500),
        lastErrorCode: errorObject ? stripeText(errorObject.code, 100) : null,
        lastErrorMessage: errorObject ? stripeText(errorObject.message, 500) : null,
      };
      await db.insert(subscriptionInvoices).values(invoiceValues).onConflictDoUpdate({ target: subscriptionInvoices.providerInvoiceId, set: invoiceValues });
      await db.update(tenantSubscriptions).set({
        status: input.eventType === "invoice.paid" ? "active" : input.eventType === "invoice.payment_failed" ? "past_due" : subscription.status,
        providerSubscriptionId: objectSubscriptionId ?? subscription.providerSubscriptionId,
        providerCustomerId: stripeId(object.customer) ?? subscription.providerCustomerId,
        lastPaymentAt: input.eventType === "invoice.paid" ? new Date() : subscription.lastPaymentAt,
      }).where(eq(tenantSubscriptions.id, subscription.id));
      eventStatus = "processed";
    }
  }
  await db.update(subscriptionWebhookEvents).set({ status: eventStatus, tenantId: subscription?.tenantId ?? null, subscriptionId: subscription?.id ?? null, processedAt: new Date() }).where(eq(subscriptionWebhookEvents.id, eventId));
  if (eventStatus === "processed") await writeAudit(db, { tenantId: subscription?.tenantId, instanceId: subscription?.instanceId, entityType: "stripe_webhook", entityId: subscription?.id, action: input.eventType, after: { providerEventId: input.providerEventId } });
  return { duplicate: false, status: eventStatus };
}

export async function setInstanceServiceOverride(
  input: { instanceId: number; serviceId: number; isEnabled: boolean; reason?: string | null; expiresAt?: Date | null },
  actorAdminId: number,
) {
  const db = await requireDb();
  const [instance, service] = await Promise.all([
    getSubscriptionInstanceById(input.instanceId),
    getSubscriptionServiceById(input.serviceId),
  ]);
  if (!instance) throw new Error("INSTANCE_NOT_FOUND");
  if (!service) throw new Error("SERVICE_NOT_FOUND");
  const before = (await db
    .select()
    .from(instanceServiceOverrides)
    .where(and(eq(instanceServiceOverrides.instanceId, input.instanceId), eq(instanceServiceOverrides.serviceId, input.serviceId)))
    .limit(1))[0];
  await db.insert(instanceServiceOverrides).values({
    ...input,
    reason: input.reason ?? null,
    expiresAt: input.expiresAt ?? null,
    setByAdminId: actorAdminId,
  }).onConflictDoUpdate({ target: [instanceServiceOverrides.instanceId, instanceServiceOverrides.serviceId], set: {
    isEnabled: input.isEnabled,
    reason: input.reason ?? null,
    expiresAt: input.expiresAt ?? null,
    setByAdminId: actorAdminId,
  } });
  const after = (await db
    .select()
    .from(instanceServiceOverrides)
    .where(and(eq(instanceServiceOverrides.instanceId, input.instanceId), eq(instanceServiceOverrides.serviceId, input.serviceId)))
    .limit(1))[0];
  await writeAudit(db, {
    actorAdminId,
    tenantId: instance.tenantId,
    instanceId: input.instanceId,
    entityType: "service_override",
    entityId: after.id,
    action: before ? "update" : "create",
    before,
    after,
  });
  return after;
}

export async function listInstanceServiceOverrides(instanceId: number) {
  const db = await requireDb();
  const instance = await getSubscriptionInstanceById(instanceId);
  if (!instance) throw new Error("INSTANCE_NOT_FOUND");
  return db
    .select({
      id: instanceServiceOverrides.id,
      instanceId: instanceServiceOverrides.instanceId,
      serviceId: instanceServiceOverrides.serviceId,
      isEnabled: instanceServiceOverrides.isEnabled,
      reason: instanceServiceOverrides.reason,
      expiresAt: instanceServiceOverrides.expiresAt,
      setByAdminId: instanceServiceOverrides.setByAdminId,
      createdAt: instanceServiceOverrides.createdAt,
      updatedAt: instanceServiceOverrides.updatedAt,
      serviceCode: subscriptionServices.code,
      serviceNameAr: subscriptionServices.nameAr,
      serviceNameEn: subscriptionServices.nameEn,
      serviceIsActive: subscriptionServices.isActive,
      serviceGloballyEnabled: subscriptionServices.isGloballyEnabled,
    })
    .from(instanceServiceOverrides)
    .innerJoin(subscriptionServices, eq(subscriptionServices.id, instanceServiceOverrides.serviceId))
    .where(eq(instanceServiceOverrides.instanceId, instanceId))
    .orderBy(asc(subscriptionServices.nameAr));
}

export async function clearInstanceServiceOverride(
  input: { instanceId: number; serviceId: number },
  actorAdminId: number,
) {
  const db = await requireDb();
  const instance = await getSubscriptionInstanceById(input.instanceId);
  if (!instance) throw new Error("INSTANCE_NOT_FOUND");
  const before = (await db
    .select()
    .from(instanceServiceOverrides)
    .where(and(eq(instanceServiceOverrides.instanceId, input.instanceId), eq(instanceServiceOverrides.serviceId, input.serviceId)))
    .limit(1))[0];
  if (!before) return { removed: false };
  await db
    .delete(instanceServiceOverrides)
    .where(and(eq(instanceServiceOverrides.instanceId, input.instanceId), eq(instanceServiceOverrides.serviceId, input.serviceId)));
  await writeAudit(db, {
    actorAdminId,
    tenantId: instance.tenantId,
    instanceId: input.instanceId,
    entityType: "service_override",
    entityId: before.id,
    action: "clear",
    before,
    after: null,
  });
  return { removed: true };
}

export async function getEntitlementContext(instanceId: number, serviceId: number) {
  const db = await requireDb();
  const instance = await getSubscriptionInstanceById(instanceId);
  if (!instance) return undefined;
  const [tenant, service, subscriptions, override] = await Promise.all([
    getSubscriptionTenantById(instance.tenantId),
    getSubscriptionServiceById(serviceId),
    db.select().from(tenantSubscriptions).where(eq(tenantSubscriptions.instanceId, instanceId)).orderBy(desc(tenantSubscriptions.createdAt)).limit(1),
    db
      .select()
      .from(instanceServiceOverrides)
      .where(and(eq(instanceServiceOverrides.instanceId, instanceId), eq(instanceServiceOverrides.serviceId, serviceId)))
      .limit(1),
  ]);
  const subscription = subscriptions[0];
  const mapping = subscription
    ? (await db
        .select()
        .from(subscriptionPlanServices)
        .where(and(eq(subscriptionPlanServices.planId, subscription.planId), eq(subscriptionPlanServices.serviceId, serviceId)))
        .limit(1))[0]
    : undefined;
  return { tenant, instance, service, subscription, override: override[0], mapping };
}

export async function listSubscriptionInvoices(limit = 100) {
  const db = await requireDb();
  return db
    .select({ invoice: subscriptionInvoices, tenantName: subscriptionTenants.name, instanceName: subscriptionInstances.name })
    .from(subscriptionInvoices)
    .innerJoin(subscriptionTenants, eq(subscriptionTenants.id, subscriptionInvoices.tenantId))
    .innerJoin(tenantSubscriptions, eq(tenantSubscriptions.id, subscriptionInvoices.subscriptionId))
    .innerJoin(subscriptionInstances, eq(subscriptionInstances.id, tenantSubscriptions.instanceId))
    .orderBy(desc(subscriptionInvoices.createdAt))
    .limit(limit)
    .then(rows => rows.map(row => ({ ...row.invoice, tenantName: row.tenantName, instanceName: row.instanceName })));
}

export async function getSubscriptionInvoiceById(id: number) {
  const db = await requireDb();
  return (await db.select().from(subscriptionInvoices).where(eq(subscriptionInvoices.id, id)).limit(1))[0];
}

export async function markInvoiceRetryRequested(id: number, actorAdminId: number) {
  const db = await requireDb();
  const before = await getSubscriptionInvoiceById(id);
  if (!before) return undefined;
  await db.update(subscriptionInvoices).set({
    status: "open",
    attemptCount: before.attemptCount + 1,
    nextPaymentAttemptAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
  }).where(eq(subscriptionInvoices.id, id));
  const after = await getSubscriptionInvoiceById(id);
  await writeAudit(db, {
    actorAdminId,
    tenantId: before.tenantId,
    entityType: "invoice",
    entityId: id,
    action: "retry_requested",
    before,
    after,
  });
  return after;
}

export async function listSubscriptionAuditLogs(input: { tenantId?: number; limit?: number }) {
  const db = await requireDb();
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 250);
  return input.tenantId
    ? db.select().from(subscriptionAuditLogs).where(eq(subscriptionAuditLogs.tenantId, input.tenantId)).orderBy(desc(subscriptionAuditLogs.createdAt)).limit(limit)
    : db.select().from(subscriptionAuditLogs).orderBy(desc(subscriptionAuditLogs.createdAt)).limit(limit);
}

/** قائمة تشغيلية مختصرة؛ لا نعيد payload الخام أو أي أسرار. */
export async function listSubscriptionWebhookEvents(limit = 100) {
  const db = await requireDb();
  return db
    .select({
      id: subscriptionWebhookEvents.id,
      provider: subscriptionWebhookEvents.provider,
      providerEventId: subscriptionWebhookEvents.providerEventId,
      eventType: subscriptionWebhookEvents.eventType,
      status: subscriptionWebhookEvents.status,
      tenantId: subscriptionWebhookEvents.tenantId,
      subscriptionId: subscriptionWebhookEvents.subscriptionId,
      errorMessage: subscriptionWebhookEvents.errorMessage,
      receivedAt: subscriptionWebhookEvents.receivedAt,
      processedAt: subscriptionWebhookEvents.processedAt,
    })
    .from(subscriptionWebhookEvents)
    .orderBy(desc(subscriptionWebhookEvents.receivedAt))
    .limit(Math.min(Math.max(limit, 1), 250));
}
