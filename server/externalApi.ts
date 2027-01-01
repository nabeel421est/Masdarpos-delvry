import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import * as bcrypt from "bcryptjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gte, gt, ilike, inArray, isNotNull, isNull, like, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import * as db from "./db";
import {
  coupons,
  customers,
  integrationApiKeys,
  integrationApiLogs,
  integrationIdempotencyKeys,
  mcpWriteRequests,
  orders,
  purchaseOrderItems,
  purchaseOrders,
  rewardLedger,
  storeProductSuppliers,
  storeProducts,
} from "../drizzle/schema";
import { generateOrderNumber } from "./orderNumber";

export const INTEGRATION_SCOPES = [
  "read:customers",
  "read:products",
  "read:inventory",
  "read:sales",
  "read:purchases",
  "read:suppliers",
  "read:promotions",
  "read:rewards",
  "read:analytics",
  "write:sales",
  "write:purchases",
  "write:customers",
  "write:suppliers",
  "write:products",
  "write:inventory",
] as const;
export type IntegrationScope = (typeof INTEGRATION_SCOPES)[number];

type ApiContext = { apiKeyId: number; scopes: string[]; requestId: string };

declare global {
  namespace Express {
    interface Request { integrationApi?: ApiContext; }
  }
}

function hashApiKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
function parseScopes(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string") : [];
  } catch { return []; }
}
function queryLimit(req: Request) {
  const raw = Number(req.query.limit ?? 100);
  return Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 500) : 100;
}
function updatedSince(req: Request) {
  const value = typeof req.query.updatedSince === "string" ? req.query.updatedSince : undefined;
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function success(res: Response, data: unknown, nextCursor?: Date | null) {
  res.json({ ok: true, data, meta: { nextCursor: nextCursor?.toISOString() ?? null } });
}
function failure(res: Response, status: number, code: string, message: string, requestId?: string) {
  res.status(status).json({ ok: false, error: { code, message, requestId } });
}
function requireScope(scope: IntegrationScope) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.integrationApi?.scopes.includes(scope)) {
      failure(res, 403, "INSUFFICIENT_SCOPE", `API key requires scope ${scope}`, req.integrationApi?.requestId);
      return;
    }
    next();
  };
}

export async function createIntegrationApiKey(input: { name: string; scopes: string[]; expiresAt?: Date | null }) {
  const raw = `msk_live_${randomBytes(30).toString("base64url")}`;
  const keyPrefix = raw.slice(0, 18);
  const database = await db.getDb();
  if (!database) throw new Error("Database not available");
  const result = await database.insert(integrationApiKeys).values({
    name: input.name.trim(), keyPrefix, keyHash: hashApiKey(raw),
    scopes: JSON.stringify(input.scopes), expiresAt: input.expiresAt ?? null,
  }).returning({ insertId: integrationApiKeys.id });
  return { id: Number(result[0].insertId), name: input.name.trim(), key: raw, keyPrefix, scopes: input.scopes, expiresAt: input.expiresAt ?? null };
}
export async function listIntegrationApiKeys() {
  const database = await db.getDb();
  if (!database) return [];
  return database.select({ id: integrationApiKeys.id, name: integrationApiKeys.name, keyPrefix: integrationApiKeys.keyPrefix, scopes: integrationApiKeys.scopes, isActive: integrationApiKeys.isActive, lastUsedAt: integrationApiKeys.lastUsedAt, expiresAt: integrationApiKeys.expiresAt, createdAt: integrationApiKeys.createdAt, revokedAt: integrationApiKeys.revokedAt }).from(integrationApiKeys).orderBy(desc(integrationApiKeys.createdAt));
}
export async function revokeIntegrationApiKey(id: number) {
  const database = await db.getDb();
  if (!database) return;
  await database.update(integrationApiKeys).set({ isActive: false, revokedAt: new Date() }).where(eq(integrationApiKeys.id, id));
}
type ApiDateRange = { startAt?: Date; endAt?: Date };
function apiDateCondition(range?: ApiDateRange) {
  if (range?.startAt && range?.endAt) return and(gte(integrationApiLogs.createdAt, range.startAt), lt(integrationApiLogs.createdAt, range.endAt));
  if (range?.startAt) return gte(integrationApiLogs.createdAt, range.startAt);
  if (range?.endAt) return lt(integrationApiLogs.createdAt, range.endAt);
  return undefined;
}
export async function getIntegrationApiStats(days = 30, range?: ApiDateRange) {
  const database = await db.getDb();
  if (!database) return { totalRequests: 0, successfulRequests: 0, failedRequests: 0, v2Requests: 0, activeKeys: 0, successRate: 0 };
  const since = range?.startAt ?? new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const [totals, keys] = await Promise.all([
    database.select({ totalRequests: sql<number>`count(*)`, successfulRequests: sql<number>`sum(case when ${integrationApiLogs.statusCode} < 400 then 1 else 0 end)`, failedRequests: sql<number>`sum(case when ${integrationApiLogs.statusCode} >= 400 then 1 else 0 end)`, v2Requests: sql<number>`sum(case when ${integrationApiLogs.route} like '/api/v2/%' then 1 else 0 end)` }).from(integrationApiLogs).where(range ? apiDateCondition(range) : gt(integrationApiLogs.createdAt, since)),
    database.select({ activeKeys: sql<number>`count(*)` }).from(integrationApiKeys).where(eq(integrationApiKeys.isActive, true)),
  ]);
  const row = totals[0] ?? { totalRequests: 0, successfulRequests: 0, failedRequests: 0, v2Requests: 0 };
  const totalRequests = Number(row.totalRequests ?? 0);
  return { totalRequests, successfulRequests: Number(row.successfulRequests ?? 0), failedRequests: Number(row.failedRequests ?? 0), v2Requests: Number(row.v2Requests ?? 0), activeKeys: Number(keys[0]?.activeKeys ?? 0), successRate: totalRequests ? Math.round((Number(row.successfulRequests ?? 0) / totalRequests) * 1000) / 10 : 0 };
}
export async function getIntegrationApiDailyStats(range: { startAt: Date; endAt: Date }) {
  const database = await db.getDb();
  if (!database) return [];
  return database.select({ date: sql<string>`DATE(${integrationApiLogs.createdAt})`, totalRequests: sql<number>`count(*)`, successfulRequests: sql<number>`sum(case when ${integrationApiLogs.statusCode} < 400 then 1 else 0 end)`, failedRequests: sql<number>`sum(case when ${integrationApiLogs.statusCode} >= 400 then 1 else 0 end)`, v2Requests: sql<number>`count(*)` }).from(integrationApiLogs).where(and(apiDateCondition(range), like(integrationApiLogs.route, "/api/v2/%"))).groupBy(sql`DATE(${integrationApiLogs.createdAt})`).orderBy(sql`DATE(${integrationApiLogs.createdAt})`);
}
export async function listIntegrationApiLogs(filters?: { search?: string; statusCode?: number; startAt?: Date; endAt?: Date; limit?: number; v2Only?: boolean; mcpOnly?: boolean }) {
  const database = await db.getDb();
  if (!database) return [];
  const conditions = [];
  if (filters?.statusCode) conditions.push(eq(integrationApiLogs.statusCode, filters.statusCode));
  const dateCondition = apiDateCondition(filters);
  if (dateCondition) conditions.push(dateCondition);
  if (filters?.v2Only) conditions.push(like(integrationApiLogs.route, "/api/v2/%"));
  if (filters?.mcpOnly) conditions.push(like(integrationApiLogs.route, "/api/mcp%"));
  if (filters?.search?.trim()) { const term = `%${filters.search.trim()}%`; conditions.push(or(ilike(integrationApiLogs.route, term), ilike(integrationApiLogs.requestId, term), ilike(integrationApiKeys.name, term))); }
  return database.select({ id: integrationApiLogs.id, requestId: integrationApiLogs.requestId, apiKeyId: integrationApiLogs.apiKeyId, apiKeyName: integrationApiKeys.name, method: integrationApiLogs.method, route: integrationApiLogs.route, scope: integrationApiLogs.scope, statusCode: integrationApiLogs.statusCode, recordsReturned: integrationApiLogs.recordsReturned, errorCode: integrationApiLogs.errorCode, createdAt: integrationApiLogs.createdAt }).from(integrationApiLogs).leftJoin(integrationApiKeys, eq(integrationApiLogs.apiKeyId, integrationApiKeys.id)).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(integrationApiLogs.createdAt), desc(integrationApiLogs.id)).limit(Math.min(Math.max(filters?.limit ?? 100, 1), 500));
}
export async function createMcpWriteRequest(input: { apiKeyId: number; requestId: string; operation: string; scope: string; payload: unknown }) {
  const database = await db.getDb();
  if (!database) throw new Error("Database not available");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const [existing] = await database.select().from(mcpWriteRequests).where(eq(mcpWriteRequests.requestId, input.requestId)).limit(1);
  if (existing) return existing;
  const result = await database.insert(mcpWriteRequests).values({ apiKeyId: input.apiKeyId, requestId: input.requestId, operation: input.operation, scope: input.scope, payload: JSON.stringify(input.payload), expiresAt }).returning({ insertId: mcpWriteRequests.id });
  const [created] = await database.select().from(mcpWriteRequests).where(eq(mcpWriteRequests.id, Number(result[0].insertId))).limit(1);
  return created;
}
export async function listMcpWriteRequests(filters?: { status?: "pending" | "approved" | "rejected" | "expired"; limit?: number }) {
  const database = await db.getDb();
  if (!database) return [];
  const status = filters?.status;
  const conditions = status ? [eq(mcpWriteRequests.status, status)] : [];
  return database.select({ id: mcpWriteRequests.id, requestId: mcpWriteRequests.requestId, apiKeyId: mcpWriteRequests.apiKeyId, apiKeyName: integrationApiKeys.name, operation: mcpWriteRequests.operation, scope: mcpWriteRequests.scope, payload: mcpWriteRequests.payload, status: mcpWriteRequests.status, reviewedByAdminId: mcpWriteRequests.reviewedByAdminId, reviewNote: mcpWriteRequests.reviewNote, result: mcpWriteRequests.result, createdAt: mcpWriteRequests.createdAt, reviewedAt: mcpWriteRequests.reviewedAt, expiresAt: mcpWriteRequests.expiresAt }).from(mcpWriteRequests).leftJoin(integrationApiKeys, eq(mcpWriteRequests.apiKeyId, integrationApiKeys.id)).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(mcpWriteRequests.createdAt), desc(mcpWriteRequests.id)).limit(Math.min(Math.max(filters?.limit ?? 100, 1), 500));
}
export async function decideMcpWriteRequest(input: { id: number; adminId: number; decision: "approve" | "reject"; note?: string | null }) {
  const database = await db.getDb();
  if (!database) throw new Error("Database not available");
  const [request] = await database.select().from(mcpWriteRequests).where(eq(mcpWriteRequests.id, input.id)).limit(1);
  if (!request) throw new Error("MCP write request not found");
  if (request.status !== "pending") throw new Error("MCP request has already been reviewed");
  if (request.expiresAt <= new Date()) {
    await database.update(mcpWriteRequests).set({ status: "expired", reviewedAt: new Date(), reviewedByAdminId: input.adminId, reviewNote: "Expired before review" }).where(eq(mcpWriteRequests.id, input.id));
    throw new Error("MCP request expired");
  }
  if (input.decision === "reject") {
    await database.update(mcpWriteRequests).set({ status: "rejected", reviewedAt: new Date(), reviewedByAdminId: input.adminId, reviewNote: input.note?.trim() || null }).where(eq(mcpWriteRequests.id, input.id));
    return { ...request, status: "rejected" as const, reviewNote: input.note?.trim() || null };
  }
  const payload = JSON.parse(request.payload) as Record<string, unknown>;
  let result: unknown;
  if (request.operation === "inventory.adjust") {
    result = await db.adjustStoreStock({ productId: Number(payload.productId), quantityChange: Number(payload.quantityChange), note: typeof payload.note === "string" ? payload.note : null, adminId: input.adminId, referenceType: "mcp_approved_adjustment" });
  } else if (request.operation === "product.update") {
    const productId = Number(payload.productId);
    const values: Record<string, unknown> = {};
    for (const field of ["name", "nameEn", "price", "salePrice", "unitLabel", "category", "isActive"]) if (field in payload) values[field] = payload[field] === null ? null : field === "price" || field === "salePrice" ? Number(payload[field]).toFixed(3) : payload[field];
    if (!Object.keys(values).length) throw new Error("No editable product fields supplied");
    await database.update(storeProducts).set(values).where(eq(storeProducts.id, productId));
    result = { productId, updatedFields: Object.keys(values) };
  } else throw new Error("Unsupported MCP write operation");
  await database.update(mcpWriteRequests).set({ status: "approved", reviewedAt: new Date(), reviewedByAdminId: input.adminId, reviewNote: input.note?.trim() || null, result: JSON.stringify(result) }).where(eq(mcpWriteRequests.id, input.id));
  return { ...request, status: "approved" as const, result };
}
type IdempotentResult = { status: number; body: unknown };
async function runIdempotent(req: Request, res: Response, operation: string, handler: () => Promise<IdempotentResult>) {
  const key = req.header("idempotency-key")?.trim();
  if (!key || key.length > 200) { failure(res, 428, "IDEMPOTENCY_KEY_REQUIRED", "Write requests require a valid Idempotency-Key", req.integrationApi?.requestId); return; }
  const database = await db.getDb();
  if (!database || !req.integrationApi) { failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable", req.integrationApi?.requestId); return; }
  const requestHash = hashApiKey(canonicalJson(req.body));
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  let inserted = false;
  try {
    await database.insert(integrationIdempotencyKeys).values({ apiKeyId: req.integrationApi.apiKeyId, operation, idempotencyKey: key, requestHash, expiresAt });
    inserted = true;
  } catch {
    // A concurrent retry may win the unique insert; the existing row is authoritative.
  }
  const [record] = await database.select().from(integrationIdempotencyKeys).where(and(eq(integrationIdempotencyKeys.apiKeyId, req.integrationApi.apiKeyId), eq(integrationIdempotencyKeys.operation, operation), eq(integrationIdempotencyKeys.idempotencyKey, key))).limit(1);
  if (!record) { failure(res, 503, "IDEMPOTENCY_UNAVAILABLE", "Could not reserve idempotency key", req.integrationApi.requestId); return; }
  if (!inserted) {
    if (record.requestHash !== requestHash) { failure(res, 409, "IDEMPOTENCY_CONFLICT", "This Idempotency-Key was already used with different request data", req.integrationApi.requestId); return; }
    if (record.status === "processing") { res.setHeader("Retry-After", "2"); failure(res, 409, "IDEMPOTENCY_IN_PROGRESS", "The original request is still being processed", req.integrationApi.requestId); return; }
    if (record.responseJson && record.responseStatus) { res.setHeader("Idempotent-Replayed", "true"); res.status(record.responseStatus).json(JSON.parse(record.responseJson)); return; }
  }
  try {
    const result = await handler();
    await database.update(integrationIdempotencyKeys).set({ status: "completed", responseStatus: result.status, responseJson: JSON.stringify(result.body), completedAt: new Date() }).where(eq(integrationIdempotencyKeys.id, record.id));
    res.status(result.status).json(result.body);
  } catch (error) {
    const body = { ok: false, error: { code: "WRITE_FAILED", message: error instanceof Error ? error.message : "Write operation failed", requestId: req.integrationApi.requestId } };
    await database.update(integrationIdempotencyKeys).set({ status: "failed", responseStatus: 400, responseJson: JSON.stringify(body), completedAt: new Date() }).where(eq(integrationIdempotencyKeys.id, record.id));
    res.status(400).json(body);
  }
}

async function authenticateApiKey(req: Request, res: Response, next: NextFunction) {
  const requestId = req.header("x-request-id")?.trim() || randomUUID();
  res.setHeader("x-request-id", requestId);
  if (req.path === "/openapi.json") { next(); return; }
  const header = req.header("authorization") || "";
  const raw = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!raw || !raw.startsWith("msk_")) { failure(res, 401, "AUTH_REQUIRED", "Use Authorization: Bearer <api_key>", requestId); return; }
  const database = await db.getDb();
  if (!database) { failure(res, 503, "DATABASE_UNAVAILABLE", "Database is temporarily unavailable", requestId); return; }
  const rows = await database.select().from(integrationApiKeys).where(and(eq(integrationApiKeys.keyHash, hashApiKey(raw)), eq(integrationApiKeys.isActive, true))).limit(1);
  const key = rows[0];
  if (!key || (key.expiresAt && key.expiresAt <= new Date())) { failure(res, 401, "INVALID_API_KEY", "The API key is invalid or expired", requestId); return; }
  const scopes = parseScopes(key.scopes);
  req.integrationApi = { apiKeyId: key.id, scopes, requestId };
  void database.update(integrationApiKeys).set({ lastUsedAt: new Date() }).where(eq(integrationApiKeys.id, key.id));
  res.on("finish", () => { void database.insert(integrationApiLogs).values({ apiKeyId: key.id, requestId, method: req.method, route: `${req.baseUrl}${req.path}`, scope: null, statusCode: res.statusCode, recordsReturned: 0, errorCode: res.statusCode >= 400 ? "REQUEST_FAILED" : null }).catch(() => undefined); });
  next();
}

const externalSaleSchema = z.object({
  customerId: z.number().int().positive(),
  items: z.array(z.object({ productId: z.number().int().positive(), qty: z.number().finite().positive().max(999999), price: z.number().finite().nonnegative(), salePrice: z.number().finite().nonnegative().optional(), unitLabel: z.string().trim().max(40).optional(), unitFactor: z.number().finite().positive().max(100000).optional() })).min(1).max(100),
  paymentMethod: z.enum(["cash", "card", "benefit", "deferred"]).default("cash"),
  fulfillmentType: z.enum(["delivery", "pickup"]).default("delivery"),
  deliveryAddress: z.string().trim().max(2000).optional(),
  pickupAddress: z.string().trim().max(500).optional(),
  subtotal: z.number().finite().nonnegative(),
  deliveryFee: z.number().finite().nonnegative().default(0),
  discount: z.number().finite().nonnegative().default(0),
  grandTotal: z.number().finite().nonnegative(),
  notes: z.string().trim().max(500).optional(),
});
const externalPurchaseSchema = z.object({
  supplierName: z.string().trim().max(200).nullable().optional(),
  supplierPhone: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive().max(999999), purchaseUnitLabel: z.string().trim().max(40).nullable().optional(), unitCost: z.number().finite().nonnegative().nullable().optional() })).min(1).max(500),
});
const externalCustomerSchema = z.object({
  name: z.string().trim().min(1).max(255),
  phone: z.string().trim().min(3).max(20),
  preferredLanguage: z.enum(["ar", "en"]).default("ar"),
  country: z.string().trim().max(100).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  area: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  hasDeferredAccount: z.boolean().optional(),
  deferredCreditLimit: z.number().finite().nonnegative().optional(),
});
const externalSupplierSchema = z.object({
  productId: z.number().int().positive(),
  supplierName: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(40).nullable().optional(),
  supplierCode: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isPrimary: z.boolean().optional(),
});
const externalProductSchema = z.object({
  name: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200).nullable().optional(),
  productCode: z.string().trim().max(100).nullable().optional(),
  barcode: z.string().trim().max(64).nullable().optional(),
  price: z.number().finite().nonnegative(),
  salePrice: z.number().finite().nonnegative().nullable().optional(),
  unitLabel: z.string().trim().max(40).nullable().optional(),
  purchaseUnitLabel: z.string().trim().max(40).nullable().optional(),
  costPrice: z.number().finite().nonnegative().nullable().optional(),
  taxCategory: z.enum(["vat", "excise", "exempt"]).optional(),
  taxType: z.enum(["inclusive", "exclusive", "exempt"]).optional(),
  category: z.string().trim().max(100).nullable().optional(),
  unitConversions: z.string().max(10000).nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(input => Boolean(input.productCode?.trim() || input.barcode?.trim()), "productCode or barcode is required for safe synchronization");
const externalInventorySchema = z.object({
  productId: z.number().int().positive().optional(),
  productCode: z.string().trim().max(100).optional(),
  barcode: z.string().trim().max(64).optional(),
  mode: z.enum(["set", "adjust"]).default("set"),
  quantity: z.number().int(),
  note: z.string().trim().max(500).nullable().optional(),
}).refine(input => Boolean(input.productId || input.productCode || input.barcode), "productId, productCode or barcode is required").refine(input => input.mode === "adjust" ? input.quantity !== 0 : input.quantity >= 0, "Invalid inventory quantity");

const openApiResources = ["customers", "products", "inventory", "sales", "purchases", "suppliers", "promotions", "rewards"] as const;
function buildOpenApiDocument(apiVersion: "v1" | "v2") {
  return {
  openapi: "3.0.3", info: { title: "Masdar Integration API", version: apiVersion === "v2" ? "2.0.0" : "1.3.0", description: apiVersion === "v2" ? "Masdar Integration API v2. Versioned synchronization contract with stable response envelopes, idempotent writes, cursor pagination, and least-privilege API scopes." : "Masdar synchronization API with idempotent product, inventory, customer, supplier, sales and purchase writes." },
  servers: [{ url: `/api/${apiVersion}` }], security: [{ bearerAuth: [] }],
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "msk_live_*" } } },
  paths: Object.fromEntries(openApiResources.map(resource => {
    const path: { get: Record<string, unknown>; post?: Record<string, unknown> } = { get: { summary: `List ${resource}`, parameters: [{ name: "updatedSince", in: "query", schema: { type: "string", format: "date-time" } }, { name: "limit", in: "query", schema: { type: "integer", maximum: 500 } }], responses: { "200": { description: "Paginated data" }, "401": { description: "Unauthorized" }, "403": { description: "Insufficient scope" } } } };
    if (["sales", "purchases", "customers", "suppliers", "products", "inventory"].includes(resource)) path.post = { summary: `Create idempotent ${resource}`, requiredHeaders: ["Authorization", "Idempotency-Key"], responses: { "200": { description: "Updated or synchronized" }, "201": { description: "Created" }, "409": { description: "Conflict or request in progress" }, "428": { description: "Idempotency-Key required" } } };
    return [`/${resource}`, path];
  })),
  };
}

export function registerExternalApiRoutes(app: Express) {
  const router = express.Router();
  router.use((req, res, next) => { res.setHeader("X-Masdar-API-Version", req.baseUrl.endsWith("/v2") ? "v2" : "v1"); next(); });
  router.get("/openapi.json", (req, res) => res.json(buildOpenApiDocument(req.baseUrl.endsWith("/v2") ? "v2" : "v1")));
  router.use(authenticateApiKey);

  router.get("/customers", requireScope("read:customers"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(customers.updatedAt, since)] : [];
    const items = await database.select({ id: customers.id, name: customers.name, phone: customers.phone, preferredLanguage: customers.preferredLanguage, country: customers.country, city: customers.city, area: customers.area, hasDeferredAccount: customers.hasDeferredAccount, deferredBalance: customers.deferredBalance, deferredCreditLimit: customers.deferredCreditLimit, rewardPoints: customers.rewardPoints, createdAt: customers.createdAt, updatedAt: customers.updatedAt }).from(customers).where(conditions.length ? and(...conditions) : undefined).orderBy(customers.updatedAt, customers.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.post("/customers", requireScope("write:customers"), async (req, res) => {
    await runIdempotent(req, res, "customers.upsert", async () => {
      const input = externalCustomerSchema.parse(req.body);
      const database = await db.getDb(); if (!database) throw new Error("Database unavailable");
      const existing = await db.getCustomerByPhone(input.phone);
      const values = { name: input.name, phone: input.phone, preferredLanguage: input.preferredLanguage, country: input.country ?? null, city: input.city ?? null, area: input.area ?? null, hasDeferredAccount: input.hasDeferredAccount ?? false, deferredCreditLimit: (input.deferredCreditLimit ?? 0).toFixed(3) };
      if (existing) {
        await database.update(customers).set(values).where(eq(customers.id, existing.id));
        return { status: 200, body: { ok: true, data: { id: existing.id, created: false, updated: true }, meta: { idempotencyKey: req.header("idempotency-key") } } };
      }
      const passwordHash = await bcrypt.hash(randomUUID(), 10);
      const result = await database.insert(customers).values({ ...values, passwordHash }).returning({ insertId: customers.id });
      return { status: 201, body: { ok: true, data: { id: Number(result[0].insertId), created: true, updated: false }, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/products", requireScope("read:products"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(storeProducts.updatedAt, since)] : [];
    const items = await database.select({ id: storeProducts.id, name: storeProducts.name, nameEn: storeProducts.nameEn, productCode: storeProducts.productCode, barcode: storeProducts.barcode, price: storeProducts.price, salePrice: storeProducts.salePrice, saleUnitLabel: storeProducts.saleUnitLabel, unitLabel: storeProducts.unitLabel, unitConversions: storeProducts.unitConversions, category: storeProducts.category, isActive: storeProducts.isActive, createdAt: storeProducts.createdAt, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(conditions.length ? and(...conditions) : undefined).orderBy(storeProducts.updatedAt, storeProducts.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.post("/products", requireScope("write:products"), async (req, res) => {
    await runIdempotent(req, res, "products.upsert", async () => {
      const input = externalProductSchema.parse(req.body);
      const database = await db.getDb(); if (!database) throw new Error("Database unavailable");
      const productCode = input.productCode?.trim() || null;
      const barcode = input.barcode?.trim() || null;
      const [existingByCode] = productCode ? await database.select().from(storeProducts).where(eq(storeProducts.productCode, productCode)).limit(1) : [];
      const [existingByBarcode] = barcode ? await database.select().from(storeProducts).where(eq(storeProducts.barcode, barcode)).limit(1) : [];
      if (existingByCode && existingByBarcode && existingByCode.id !== existingByBarcode.id) throw new Error("productCode and barcode belong to different products");
      const existing = existingByCode ?? existingByBarcode;
      const values = { name: input.name, nameEn: input.nameEn ?? null, productCode, barcode, price: input.price.toFixed(3), salePrice: input.salePrice == null ? null : input.salePrice.toFixed(3), unitLabel: input.unitLabel ?? null, purchaseUnitLabel: input.purchaseUnitLabel ?? null, costPrice: input.costPrice == null ? null : input.costPrice.toFixed(3), taxCategory: input.taxCategory ?? "vat" as const, taxType: input.taxType ?? "inclusive" as const, category: input.category ?? null, unitConversions: input.unitConversions ?? null, isActive: input.isActive ?? false };
      if (existing) {
        await database.update(storeProducts).set(values).where(eq(storeProducts.id, existing.id));
        return { status: 200, body: { ok: true, data: { id: existing.id, created: false, updated: true }, meta: { idempotencyKey: req.header("idempotency-key") } } };
      }
      const result = await database.insert(storeProducts).values(values).returning({ insertId: storeProducts.id });
      return { status: 201, body: { ok: true, data: { id: Number(result[0].insertId), created: true, updated: false }, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/inventory", requireScope("read:inventory"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = [isNotNull(storeProducts.stockQuantity), ...(since ? [gt(storeProducts.updatedAt, since)] : [])];
    const items = await database.select({ id: storeProducts.id, productCode: storeProducts.productCode, name: storeProducts.name, unitLabel: storeProducts.unitLabel, stockQuantity: storeProducts.stockQuantity, reorderPoint: storeProducts.reorderPoint, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(and(...conditions)).orderBy(storeProducts.updatedAt, storeProducts.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.post("/inventory", requireScope("write:inventory"), async (req, res) => {
    await runIdempotent(req, res, "inventory.sync", async () => {
      const input = externalInventorySchema.parse(req.body);
      const database = await db.getDb(); if (!database) throw new Error("Database unavailable");
      const conditions = input.productId ? eq(storeProducts.id, input.productId) : or(input.productCode ? eq(storeProducts.productCode, input.productCode) : undefined, input.barcode ? eq(storeProducts.barcode, input.barcode) : undefined);
      const [product] = await database.select({ id: storeProducts.id }).from(storeProducts).where(conditions).limit(1);
      if (!product) throw new Error("Product not found");
      const result = input.mode === "set" ? await db.setInventoryCount({ productId: product.id, countedQuantity: input.quantity, note: input.note, referenceType: "external_inventory_sync" }) : await db.adjustStoreStock({ productId: product.id, quantityChange: input.quantity, note: input.note, referenceType: "external_inventory_adjust" });
      return { status: 200, body: { ok: true, data: result, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/sales", requireScope("read:sales"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = [isNotNull(orders.storeItems), ...(since ? [gt(orders.updatedAt, since)] : [])];
    const items = await database.select({ id: orders.id, orderNumber: orders.orderNumber, customerId: orders.customerId, storeItems: orders.storeItems, status: orders.status, paymentMethod: orders.paymentMethod, subtotal: orders.subtotal, grandTotal: orders.grandTotal, couponDiscount: orders.couponDiscount, createdAt: orders.createdAt, updatedAt: orders.updatedAt }).from(orders).where(and(...conditions)).orderBy(orders.updatedAt, orders.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.post("/sales", requireScope("write:sales"), async (req, res) => {
    await runIdempotent(req, res, "sales.create", async () => {
      const input = externalSaleSchema.parse(req.body);
      const customer = await db.getCustomerById(input.customerId);
      if (!customer) throw new Error("Customer not found");
      if (input.fulfillmentType === "delivery" && !input.deliveryAddress?.trim()) throw new Error("deliveryAddress is required for delivery sales");
      const database = await db.getDb(); if (!database) throw new Error("Database unavailable");
      const ids = input.items.map(item => item.productId);
      const products = await database.select({ id: storeProducts.id, name: storeProducts.name }).from(storeProducts).where(inArray(storeProducts.id, ids));
      const byId = new Map(products.map(product => [product.id, product]));
      if (byId.size !== new Set(ids).size) throw new Error("One or more products were not found");
      const storeItems = input.items.map(item => ({ productId: item.productId, name: byId.get(item.productId)!.name, qty: item.qty, price: item.price, salePrice: item.salePrice ?? null, unitLabel: item.unitLabel ?? null, unitFactor: item.unitFactor ?? 1, lineTotal: Number(((item.salePrice ?? item.price) * item.qty).toFixed(3)) }));
      const orderNumber = await generateOrderNumber();
      const orderId = await db.createOrder({ orderNumber, customerId: input.customerId, products: JSON.stringify(storeItems.map(item => `${item.name} × ${item.qty}`)), storeItems: JSON.stringify(storeItems), deliveryAddress: input.fulfillmentType === "pickup" ? "استلام من المتجر" : input.deliveryAddress!.trim(), pickupAddress: input.pickupAddress?.trim() || "المتجر", notes: input.notes, paymentMethod: input.paymentMethod, fulfillmentType: input.fulfillmentType, subtotal: input.subtotal.toFixed(3), deliveryFee: input.deliveryFee.toFixed(3), couponDiscount: input.discount.toFixed(3), grandTotal: input.grandTotal.toFixed(3) });
      await db.decrementStoreStock(storeItems.map(item => ({ productId: item.productId, qty: item.qty, unitFactor: item.unitFactor, unitLabel: item.unitLabel })), { referenceType: "external_sale", referenceId: Number(orderId) });
      return { status: 201, body: { ok: true, data: { id: Number(orderId), orderNumber }, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/purchases", requireScope("read:purchases"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const orderConditions = since ? [gt(purchaseOrders.updatedAt, since)] : [];
    const ordersList = await database.select().from(purchaseOrders).where(orderConditions.length ? and(...orderConditions) : undefined).orderBy(purchaseOrders.updatedAt, purchaseOrders.id).limit(queryLimit(req));
    const items = ordersList.length ? await database.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, ordersList.map(order => order.id))).orderBy(purchaseOrderItems.id) : [];
    success(res, { orders: ordersList, items }, ordersList.length ? ordersList[ordersList.length - 1].updatedAt : null);
  });
  router.post("/purchases", requireScope("write:purchases"), async (req, res) => {
    await runIdempotent(req, res, "purchases.create", async () => {
      const input = externalPurchaseSchema.parse(req.body);
      const created = await db.createPurchaseOrder({ supplierName: input.supplierName, supplierPhone: input.supplierPhone, notes: input.notes, source: "manual", items: input.items.map(item => ({ productId: item.productId, quantity: item.quantity, purchaseUnitLabel: item.purchaseUnitLabel, unitCost: item.unitCost == null ? null : item.unitCost.toFixed(3) })) });
      return { status: 201, body: { ok: true, data: created, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/suppliers", requireScope("read:suppliers"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(storeProductSuppliers.updatedAt, since)] : [];
    const items = await database.select({ id: storeProductSuppliers.id, productId: storeProductSuppliers.productId, supplierName: storeProductSuppliers.supplierName, phone: storeProductSuppliers.phone, supplierCode: storeProductSuppliers.supplierCode, isPrimary: storeProductSuppliers.isPrimary, createdAt: storeProductSuppliers.createdAt, updatedAt: storeProductSuppliers.updatedAt }).from(storeProductSuppliers).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(storeProductSuppliers.updatedAt), desc(storeProductSuppliers.id)).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.post("/suppliers", requireScope("write:suppliers"), async (req, res) => {
    await runIdempotent(req, res, "suppliers.upsert", async () => {
      const input = externalSupplierSchema.parse(req.body);
      const database = await db.getDb(); if (!database) throw new Error("Database unavailable");
      const [product] = await database.select({ id: storeProducts.id }).from(storeProducts).where(eq(storeProducts.id, input.productId)).limit(1);
      if (!product) throw new Error("Product not found");
      const duplicateConditions = [eq(storeProductSuppliers.productId, input.productId), eq(storeProductSuppliers.supplierName, input.supplierName), input.phone ? eq(storeProductSuppliers.phone, input.phone) : isNull(storeProductSuppliers.phone), input.supplierCode ? eq(storeProductSuppliers.supplierCode, input.supplierCode) : isNull(storeProductSuppliers.supplierCode)];
      const [existing] = await database.select({ id: storeProductSuppliers.id }).from(storeProductSuppliers).where(and(...duplicateConditions)).limit(1);
      if (existing) return { status: 200, body: { ok: true, data: { id: existing.id, created: false, duplicate: true }, meta: { idempotencyKey: req.header("idempotency-key") } } };
      const result = await database.insert(storeProductSuppliers).values({ productId: input.productId, supplierName: input.supplierName, phone: input.phone ?? null, supplierCode: input.supplierCode ?? null, notes: input.notes ?? null, isPrimary: input.isPrimary ?? false }).returning({ insertId: storeProductSuppliers.id });
      return { status: 201, body: { ok: true, data: { id: Number(result[0].insertId), created: true, duplicate: false }, meta: { idempotencyKey: req.header("idempotency-key") } } };
    });
  });
  router.get("/promotions", requireScope("read:promotions"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const couponConditions = since ? [gt(coupons.updatedAt, since)] : [];
    const couponItems = await database.select().from(coupons).where(couponConditions.length ? and(...couponConditions) : undefined).orderBy(coupons.updatedAt, coupons.id).limit(queryLimit(req));
    const productConditions = [isNotNull(storeProducts.salePrice), ...(since ? [gt(storeProducts.updatedAt, since)] : [])];
    const productOffers = await database.select({ id: storeProducts.id, name: storeProducts.name, salePrice: storeProducts.salePrice, saleUnitLabel: storeProducts.saleUnitLabel, saleEndsAt: storeProducts.saleEndsAt, saleQuantity: storeProducts.saleQuantity, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(and(...productConditions)).orderBy(storeProducts.updatedAt, storeProducts.id).limit(queryLimit(req));
    success(res, { coupons: couponItems, productOffers });
  });
  router.get("/rewards", requireScope("read:rewards"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(rewardLedger.createdAt, since)] : [];
    const items = await database.select({ id: rewardLedger.id, customerId: rewardLedger.customerId, points: rewardLedger.points, entryType: rewardLedger.entryType, referenceKey: rewardLedger.referenceKey, referenceLabel: rewardLedger.referenceLabel, amount: rewardLedger.amount, note: rewardLedger.note, createdAt: rewardLedger.createdAt }).from(rewardLedger).where(conditions.length ? and(...conditions) : undefined).orderBy(rewardLedger.createdAt, rewardLedger.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].createdAt : null);
  });
  router.get("/health", (req, res) => { const version = req.baseUrl.endsWith("/v2") ? "v2" : "v1"; res.json({ ok: true, data: { service: "masdar-integration-api", version, contractVersion: version === "v2" ? "2.0.0" : "1.3.0", time: new Date().toISOString() } }); });
  app.use("/api/v1", router);
  app.use("/api/v2", router);
}
