import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, inArray, isNotNull } from "drizzle-orm";
import * as db from "./db";
import {
  coupons,
  customers,
  integrationApiKeys,
  integrationApiLogs,
  orders,
  purchaseOrderItems,
  purchaseOrders,
  rewardLedger,
  storeProductSuppliers,
  storeProducts,
} from "../drizzle/schema";

export const INTEGRATION_SCOPES = [
  "read:customers",
  "read:products",
  "read:inventory",
  "read:sales",
  "read:purchases",
  "read:suppliers",
  "read:promotions",
  "read:rewards",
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
  });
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
  res.on("finish", () => { void database.insert(integrationApiLogs).values({ apiKeyId: key.id, requestId, method: req.method, route: req.path, scope: null, statusCode: res.statusCode, recordsReturned: 0, errorCode: res.statusCode >= 400 ? "REQUEST_FAILED" : null }).catch(() => undefined); });
  next();
}

const openApiDocument = {
  openapi: "3.0.3", info: { title: "Masdar Integration API", version: "1.0.0", description: "API for synchronizing Masdar customers, products, inventory, sales, purchases, suppliers, promotions and rewards." },
  servers: [{ url: "/api/v1" }], security: [{ bearerAuth: [] }],
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "msk_live_*" } } },
  paths: Object.fromEntries(["customers", "products", "inventory", "sales", "purchases", "suppliers", "promotions", "rewards"].map(resource => [`/${resource}`, { get: { summary: `List ${resource}`, parameters: [{ name: "updatedSince", in: "query", schema: { type: "string", format: "date-time" } }, { name: "limit", in: "query", schema: { type: "integer", maximum: 500 } }], responses: { "200": { description: "Paginated data" }, "401": { description: "Unauthorized" }, "403": { description: "Insufficient scope" } } } }])),
};

export function registerExternalApiRoutes(app: Express) {
  const router = express.Router();
  router.get("/openapi.json", (_req, res) => res.json(openApiDocument));
  router.use(authenticateApiKey);

  router.get("/customers", requireScope("read:customers"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(customers.updatedAt, since)] : [];
    const items = await database.select({ id: customers.id, name: customers.name, phone: customers.phone, preferredLanguage: customers.preferredLanguage, country: customers.country, city: customers.city, area: customers.area, hasDeferredAccount: customers.hasDeferredAccount, deferredBalance: customers.deferredBalance, deferredCreditLimit: customers.deferredCreditLimit, rewardPoints: customers.rewardPoints, createdAt: customers.createdAt, updatedAt: customers.updatedAt }).from(customers).where(conditions.length ? and(...conditions) : undefined).orderBy(customers.updatedAt, customers.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.get("/products", requireScope("read:products"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(storeProducts.updatedAt, since)] : [];
    const items = await database.select({ id: storeProducts.id, name: storeProducts.name, nameEn: storeProducts.nameEn, productCode: storeProducts.productCode, barcode: storeProducts.barcode, price: storeProducts.price, salePrice: storeProducts.salePrice, saleUnitLabel: storeProducts.saleUnitLabel, unitLabel: storeProducts.unitLabel, unitConversions: storeProducts.unitConversions, category: storeProducts.category, isActive: storeProducts.isActive, createdAt: storeProducts.createdAt, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(conditions.length ? and(...conditions) : undefined).orderBy(storeProducts.updatedAt, storeProducts.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.get("/inventory", requireScope("read:inventory"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = [isNotNull(storeProducts.stockQuantity), ...(since ? [gt(storeProducts.updatedAt, since)] : [])];
    const items = await database.select({ id: storeProducts.id, productCode: storeProducts.productCode, name: storeProducts.name, unitLabel: storeProducts.unitLabel, stockQuantity: storeProducts.stockQuantity, reorderPoint: storeProducts.reorderPoint, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(and(...conditions)).orderBy(storeProducts.updatedAt, storeProducts.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.get("/sales", requireScope("read:sales"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = [isNotNull(orders.storeItems), ...(since ? [gt(orders.updatedAt, since)] : [])];
    const items = await database.select({ id: orders.id, orderNumber: orders.orderNumber, customerId: orders.customerId, storeItems: orders.storeItems, status: orders.status, paymentMethod: orders.paymentMethod, subtotal: orders.subtotal, grandTotal: orders.grandTotal, couponDiscount: orders.couponDiscount, createdAt: orders.createdAt, updatedAt: orders.updatedAt }).from(orders).where(and(...conditions)).orderBy(orders.updatedAt, orders.id).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
  });
  router.get("/purchases", requireScope("read:purchases"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const orderConditions = since ? [gt(purchaseOrders.updatedAt, since)] : [];
    const ordersList = await database.select().from(purchaseOrders).where(orderConditions.length ? and(...orderConditions) : undefined).orderBy(purchaseOrders.updatedAt, purchaseOrders.id).limit(queryLimit(req));
    const items = ordersList.length ? await database.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, ordersList.map(order => order.id))) : [];
    success(res, { orders: ordersList, items }, ordersList.length ? ordersList[ordersList.length - 1].updatedAt : null);
  });
  router.get("/suppliers", requireScope("read:suppliers"), async (req, res) => {
    const database = await db.getDb(); if (!database) return failure(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable");
    const since = updatedSince(req); const conditions = since ? [gt(storeProductSuppliers.updatedAt, since)] : [];
    const items = await database.select({ id: storeProductSuppliers.id, productId: storeProductSuppliers.productId, supplierName: storeProductSuppliers.supplierName, phone: storeProductSuppliers.phone, supplierCode: storeProductSuppliers.supplierCode, isPrimary: storeProductSuppliers.isPrimary, createdAt: storeProductSuppliers.createdAt, updatedAt: storeProductSuppliers.updatedAt }).from(storeProductSuppliers).where(conditions.length ? and(...conditions) : undefined).orderBy(desc(storeProductSuppliers.updatedAt), desc(storeProductSuppliers.id)).limit(queryLimit(req));
    success(res, items, items.length ? items[items.length - 1].updatedAt : null);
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
  router.get("/health", (_req, res) => res.json({ ok: true, data: { service: "masdar-integration-api", version: "v1", time: new Date().toISOString() } }));
  app.use("/api/v1", router);
}
