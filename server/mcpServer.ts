import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import { createHash, randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { and, eq, gt, inArray, isNotNull, like, or } from "drizzle-orm";
import { z } from "zod";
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

const MCP_PATH = "/api/mcp";
const READ_SCOPES = ["read:customers", "read:products", "read:inventory", "read:sales", "read:purchases", "read:suppliers", "read:promotions", "read:rewards"] as const;
type ReadScope = (typeof READ_SCOPES)[number];
type McpAuth = { apiKeyId: number; scopes: string[]; requestId: string };

declare global {
  namespace Express {
    interface Request { mcpAuth?: McpAuth; }
  }
}

function hashApiKey(value: string) { return createHash("sha256").update(value).digest("hex"); }
function parseScopes(value: string) {
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string") : []; }
  catch { return []; }
}
function limit(value: unknown) {
  const parsed = Number(value ?? 100);
  return Number.isFinite(parsed) ? Math.min(Math.max(Math.floor(parsed), 1), 500) : 100;
}
function parseSince(value: unknown) {
  if (typeof value !== "string" || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ ok: true, data }, null, 2) }], structuredContent: { ok: true, data } };
}
function errorResult(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: message }) }] };
}
function toolScope(auth: McpAuth, scope: ReadScope) {
  if (!auth.scopes.includes(scope)) throw new Error(`API key requires scope ${scope}`);
}
function safeError(error: unknown) { return error instanceof Error ? error.message : "MCP tool failed"; }

function createMasdarMcpServer(auth: McpAuth) {
  const server = new McpServer({ name: "masdar-integration-mcp", version: "1.0.0" }, { capabilities: { logging: {} } });
  const commonInput = { updatedSince: z.string().datetime().optional(), limit: z.number().int().min(1).max(500).default(100) };

  server.registerTool("masdar_get_customers", { description: "Read customers from Masdar. Requires read:customers.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:customers"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const rows = await database.select({ id: customers.id, name: customers.name, phone: customers.phone, preferredLanguage: customers.preferredLanguage, country: customers.country, city: customers.city, area: customers.area, hasDeferredAccount: customers.hasDeferredAccount, deferredBalance: customers.deferredBalance, deferredCreditLimit: customers.deferredCreditLimit, rewardPoints: customers.rewardPoints, createdAt: customers.createdAt, updatedAt: customers.updatedAt }).from(customers).where(since ? gt(customers.updatedAt, since) : undefined).orderBy(customers.updatedAt, customers.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_products", { description: "Read products, prices, units and availability from Masdar. Requires read:products.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:products"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const rows = await database.select({ id: storeProducts.id, name: storeProducts.name, nameEn: storeProducts.nameEn, productCode: storeProducts.productCode, barcode: storeProducts.barcode, price: storeProducts.price, salePrice: storeProducts.salePrice, unitLabel: storeProducts.unitLabel, purchaseUnitLabel: storeProducts.purchaseUnitLabel, unitConversions: storeProducts.unitConversions, category: storeProducts.category, stockQuantity: storeProducts.stockQuantity, reorderPoint: storeProducts.reorderPoint, isActive: storeProducts.isActive, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(since ? gt(storeProducts.updatedAt, since) : undefined).orderBy(storeProducts.updatedAt, storeProducts.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_inventory", { description: "Read current inventory balances and reorder points. Requires read:inventory.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:inventory"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const conditions = [isNotNull(storeProducts.stockQuantity), ...(since ? [gt(storeProducts.updatedAt, since)] : [])]; const rows = await database.select({ id: storeProducts.id, productCode: storeProducts.productCode, name: storeProducts.name, unitLabel: storeProducts.unitLabel, stockQuantity: storeProducts.stockQuantity, reorderPoint: storeProducts.reorderPoint, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(and(...conditions)).orderBy(storeProducts.updatedAt, storeProducts.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_sales", { description: "Read store sales orders and item snapshots. Requires read:sales.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:sales"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const rows = await database.select({ id: orders.id, orderNumber: orders.orderNumber, customerId: orders.customerId, storeItems: orders.storeItems, status: orders.status, paymentMethod: orders.paymentMethod, subtotal: orders.subtotal, grandTotal: orders.grandTotal, couponDiscount: orders.couponDiscount, createdAt: orders.createdAt, updatedAt: orders.updatedAt }).from(orders).where(and(isNotNull(orders.storeItems), ...(since ? [gt(orders.updatedAt, since)] : []))).orderBy(orders.updatedAt, orders.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_purchases", { description: "Read purchase orders and their items. Requires read:purchases.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:purchases"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const purchaseRows = await database.select().from(purchaseOrders).where(since ? gt(purchaseOrders.updatedAt, since) : undefined).orderBy(purchaseOrders.updatedAt, purchaseOrders.id).limit(input.limit); const items = purchaseRows.length ? await database.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, purchaseRows.map(row => row.id))) : [];
      return jsonResult({ orders: purchaseRows, items });
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_suppliers", { description: "Read product supplier links. Requires read:suppliers.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:suppliers"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const rows = await database.select({ id: storeProductSuppliers.id, productId: storeProductSuppliers.productId, supplierName: storeProductSuppliers.supplierName, phone: storeProductSuppliers.phone, supplierCode: storeProductSuppliers.supplierCode, isPrimary: storeProductSuppliers.isPrimary, createdAt: storeProductSuppliers.createdAt, updatedAt: storeProductSuppliers.updatedAt }).from(storeProductSuppliers).where(since ? gt(storeProductSuppliers.updatedAt, since) : undefined).orderBy(storeProductSuppliers.updatedAt, storeProductSuppliers.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_promotions", { description: "Read coupons and active product offers. Requires read:promotions.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:promotions"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const couponsRows = await database.select().from(coupons).where(since ? gt(coupons.updatedAt, since) : undefined).orderBy(coupons.updatedAt, coupons.id).limit(input.limit); const offerConditions = [isNotNull(storeProducts.salePrice), ...(since ? [gt(storeProducts.updatedAt, since)] : [])]; const productOffers = await database.select({ id: storeProducts.id, name: storeProducts.name, salePrice: storeProducts.salePrice, saleUnitLabel: storeProducts.saleUnitLabel, saleEndsAt: storeProducts.saleEndsAt, saleQuantity: storeProducts.saleQuantity, updatedAt: storeProducts.updatedAt }).from(storeProducts).where(and(...offerConditions)).orderBy(storeProducts.updatedAt, storeProducts.id).limit(input.limit);
      return jsonResult({ coupons: couponsRows, productOffers });
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_get_rewards", { description: "Read customer reward ledger entries. Requires read:rewards.", inputSchema: commonInput, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:rewards"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const since = parseSince(input.updatedSince); const rows = await database.select({ id: rewardLedger.id, customerId: rewardLedger.customerId, points: rewardLedger.points, entryType: rewardLedger.entryType, referenceKey: rewardLedger.referenceKey, referenceLabel: rewardLedger.referenceLabel, amount: rewardLedger.amount, note: rewardLedger.note, createdAt: rewardLedger.createdAt }).from(rewardLedger).where(since ? gt(rewardLedger.createdAt, since) : undefined).orderBy(rewardLedger.createdAt, rewardLedger.id).limit(input.limit);
      return jsonResult(rows);
    } catch (error) { return errorResult(safeError(error)); }
  });
  return server;
}

async function authenticateMcp(req: Request, res: Response, next: NextFunction) {
  const requestId = req.header("x-request-id")?.trim() || randomUUID(); res.setHeader("x-request-id", requestId);
  const raw = (req.header("authorization") || "").startsWith("Bearer ") ? req.header("authorization")!.slice(7).trim() : "";
  if (!raw.startsWith("msk_")) { res.status(401).json({ ok: false, error: { code: "AUTH_REQUIRED", message: "Use Authorization: Bearer <api_key>", requestId } }); return; }
  const database = await db.getDb(); if (!database) { res.status(503).json({ ok: false, error: { code: "DATABASE_UNAVAILABLE", message: "Database unavailable", requestId } }); return; }
  const [key] = await database.select().from(integrationApiKeys).where(and(eq(integrationApiKeys.keyHash, hashApiKey(raw)), eq(integrationApiKeys.isActive, true))).limit(1);
  if (!key || (key.expiresAt && key.expiresAt <= new Date())) { res.status(401).json({ ok: false, error: { code: "INVALID_API_KEY", message: "The API key is invalid or expired", requestId } }); return; }
  req.mcpAuth = { apiKeyId: key.id, scopes: parseScopes(key.scopes), requestId };
  void database.update(integrationApiKeys).set({ lastUsedAt: new Date() }).where(eq(integrationApiKeys.id, key.id));
  res.on("finish", () => { void database.insert(integrationApiLogs).values({ apiKeyId: key.id, requestId, method: req.method, route: MCP_PATH, scope: "mcp", statusCode: res.statusCode, recordsReturned: 0, errorCode: res.statusCode >= 400 ? "MCP_REQUEST_FAILED" : null }).catch(() => undefined); });
  next();
}

export function registerMcpRoutes(app: Express) {
  const handler = async (req: Request, res: Response) => {
    if (!req.mcpAuth) { res.status(401).json({ ok: false, error: { code: "AUTH_REQUIRED", message: "MCP authentication required" } }); return; }
    const server = createMasdarMcpServer(req.mcpAuth); const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try { await server.connect(transport); await transport.handleRequest(req, res, req.body); } catch (error) { if (!res.headersSent) res.status(500).json({ ok: false, error: { code: "MCP_SERVER_ERROR", message: safeError(error), requestId: req.mcpAuth.requestId } }); }
  };
  app.get(`${MCP_PATH}/health`, (_req, res) => res.json({ ok: true, service: "masdar-mcp", protocol: "MCP", mode: "read-only", tools: READ_SCOPES.length, time: new Date().toISOString() }));
  app.use(MCP_PATH, express.json({ limit: "256kb" }), authenticateMcp, handler);
}
