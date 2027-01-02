import { PUBLIC_APP_URL } from "./publicUrl";
import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { and, eq, gt, inArray, isNotNull, like, lt, or } from "drizzle-orm";
import { z } from "zod";
import * as db from "./db";
import { createMcpWriteRequest } from "./externalApi";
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
const READ_SCOPES = ["read:customers", "read:products", "read:inventory", "read:sales", "read:purchases", "read:suppliers", "read:promotions", "read:rewards", "read:analytics"] as const;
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
function toolScope(auth: McpAuth, scope: string) {
  if (!auth.scopes.includes(scope)) throw new Error(`API key requires scope ${scope}`);
}
function safeError(error: unknown) { return error instanceof Error ? error.message : "MCP tool failed"; }
const OAUTH_ISSUER_PATH = "/oauth";
const MCP_PUBLIC_BASE_URL = (process.env.MCP_PUBLIC_BASE_URL || PUBLIC_APP_URL).replace(/\/+$/, "");
const OAUTH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const OAUTH_REFRESH_TTL_SECONDS = 90 * 24 * 60 * 60;
function oauthSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET is required");
  return "masdar-mcp-development-secret";
}
function encodePart(value: unknown) { return Buffer.from(JSON.stringify(value), "utf8").toString("base64url"); }
function decodePart<T>(value: string): T | null { try { return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as T; } catch { return null; } }
function signPart(value: unknown) { const body = encodePart(value); const signature = createHmac("sha256", oauthSecret()).update(body).digest("base64url"); return `${body}.${signature}`; }
function verifyPart<T extends { exp: number; typ?: string }>(token: string, prefix: string): T | null {
  const [body, signature] = token.split("."); if (!body || !signature) return null;
  const expected = createHmac("sha256", oauthSecret()).update(body).digest("base64url");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const payload = decodePart<T>(body); return payload && payload.typ === prefix && payload.exp > Math.floor(Date.now() / 1000) ? payload : null;
}
function htmlEscape(value: string) { return value.replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character] ?? character)); }
function absoluteUrl(_req: Request, path: string) { return `${MCP_PUBLIC_BASE_URL}${path}`; }
type OAuthCode = { typ: "code"; exp: number; apiKeyId: number; scopes: string[]; redirectUri: string; clientId: string; codeChallenge: string; resource: string };
const usedOAuthCodes = new Set<string>();
function issueOAuthTokens(input: { apiKeyId: number; scopes: string[]; resource: string }) {
  const now = Math.floor(Date.now() / 1000);
  const accessToken = signPart({ typ: "access", apiKeyId: input.apiKeyId, scopes: input.scopes, resource: input.resource, iat: now, exp: now + OAUTH_TOKEN_TTL_SECONDS });
  const refreshToken = signPart({ typ: "refresh", apiKeyId: input.apiKeyId, scopes: input.scopes, resource: input.resource, iat: now, exp: now + OAUTH_REFRESH_TTL_SECONDS });
  return { access_token: `mcp_at_${accessToken}`, token_type: "Bearer", expires_in: OAUTH_TOKEN_TTL_SECONDS, refresh_token: `mcp_rt_${refreshToken}`, scope: input.scopes.join(" ") };
}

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

  server.registerTool("masdar_get_analytics_report", { description: "Summarize sales performance and inventory health for a flexible date range. Requires read:analytics.", inputSchema: { startAt: z.string().datetime().optional(), endAt: z.string().datetime().optional(), productSearch: z.string().trim().max(120).optional(), limit: z.number().int().min(1).max(100).default(10) }, annotations: { readOnlyHint: true, openWorldHint: false } }, async input => {
    try {
      toolScope(auth, "read:analytics"); const database = await db.getDb(); if (!database) return errorResult("Database unavailable");
      const startAt = input.startAt ? new Date(input.startAt) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const endAt = input.endAt ? new Date(input.endAt) : new Date();
      if (startAt >= endAt) return errorResult("startAt must be before endAt");
      const boundedSales = await database.select({ id: orders.id, orderNumber: orders.orderNumber, storeItems: orders.storeItems, grandTotal: orders.grandTotal, status: orders.status, createdAt: orders.createdAt }).from(orders).where(and(isNotNull(orders.storeItems), gt(orders.createdAt, startAt), lt(orders.createdAt, endAt))).orderBy(orders.createdAt, orders.id);
      const productRows = await database.select({ id: storeProducts.id, name: storeProducts.name, productCode: storeProducts.productCode, stockQuantity: storeProducts.stockQuantity, reorderPoint: storeProducts.reorderPoint, unitLabel: storeProducts.unitLabel }).from(storeProducts).where(isNotNull(storeProducts.stockQuantity)).limit(5000);
      const search = input.productSearch?.toLocaleLowerCase();
      const inventory = productRows.filter(row => !search || row.name.toLocaleLowerCase().includes(search) || row.productCode?.toLocaleLowerCase().includes(search));
      const byProduct = new Map<number, { productId: number; name: string; soldQuantity: number; revenue: number }>();
      for (const order of boundedSales) {
        let items: Array<{ productId?: number; name?: string; qty?: number; lineTotal?: number; price?: number }> = [];
        try { items = order.storeItems ? JSON.parse(order.storeItems) as typeof items : []; } catch { /* historical malformed snapshots are skipped */ }
        for (const item of items) {
          const productId = Number(item.productId ?? 0); if (!productId) continue;
          const current = byProduct.get(productId) ?? { productId, name: item.name ?? `#${productId}`, soldQuantity: 0, revenue: 0 };
          current.soldQuantity += Number(item.qty ?? 0); current.revenue += Number(item.lineTotal ?? (Number(item.qty ?? 0) * Number(item.price ?? 0))); byProduct.set(productId, current);
        }
      }
      const topProducts = Array.from(byProduct.values()).sort((a, b) => b.revenue - a.revenue).slice(0, input.limit).map(item => ({ ...item, revenue: Number(item.revenue.toFixed(3)) }));
      const lowStock = inventory.filter(item => item.reorderPoint != null && (item.stockQuantity ?? 0) <= item.reorderPoint).sort((a, b) => (a.stockQuantity ?? 0) - (b.stockQuantity ?? 0)).slice(0, input.limit);
      const totalSales = boundedSales.reduce((sum, row) => sum + Number(row.grandTotal ?? 0), 0);
      return jsonResult({ period: { startAt: startAt.toISOString(), endAt: endAt.toISOString() }, sales: { orderCount: boundedSales.length, totalSales: Number(totalSales.toFixed(3)), averageOrderValue: boundedSales.length ? Number((totalSales / boundedSales.length).toFixed(3)) : 0, cancelledOrders: boundedSales.filter(row => row.status === "cancelled").length }, inventory: { trackedProducts: inventory.length, lowStockCount: lowStock.length, lowStock, totalTrackedUnits: inventory.reduce((sum, row) => sum + (row.stockQuantity ?? 0), 0) }, topProducts });
    } catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_request_inventory_adjustment", { description: "Request an inventory adjustment. It never changes stock immediately; a Masdar administrator must approve it in the dashboard. Requires write:inventory.", inputSchema: { productId: z.number().int().positive(), quantityChange: z.number().int().refine(value => value !== 0), note: z.string().trim().max(500).optional() }, annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false } }, async input => {
    try { toolScope(auth, "write:inventory"); const request = await createMcpWriteRequest({ apiKeyId: auth.apiKeyId, requestId: auth.requestId, operation: "inventory.adjust", scope: "write:inventory", payload: input }); return jsonResult({ status: "pending_approval", requestId: request.requestId, expiresAt: request.expiresAt, message: "A manager must approve this inventory adjustment in Masdar before it is executed." }); }
    catch (error) { return errorResult(safeError(error)); }
  });

  server.registerTool("masdar_request_product_update", { description: "Request a product edit. It never changes product data immediately; a Masdar administrator must approve it in the dashboard. Requires write:products.", inputSchema: { productId: z.number().int().positive(), name: z.string().trim().min(1).max(200).optional(), nameEn: z.string().trim().max(200).nullable().optional(), price: z.number().finite().nonnegative().optional(), salePrice: z.number().finite().nonnegative().nullable().optional(), unitLabel: z.string().trim().max(40).nullable().optional(), category: z.string().trim().max(100).nullable().optional(), isActive: z.boolean().optional() }, annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false } }, async input => {
    try { toolScope(auth, "write:products"); const request = await createMcpWriteRequest({ apiKeyId: auth.apiKeyId, requestId: auth.requestId, operation: "product.update", scope: "write:products", payload: input }); return jsonResult({ status: "pending_approval", requestId: request.requestId, expiresAt: request.expiresAt, message: "A manager must approve this product update in Masdar before it is executed." }); }
    catch (error) { return errorResult(safeError(error)); }
  });
  return server;
}

async function authenticateMcp(req: Request, res: Response, next: NextFunction) {
  const requestId = req.header("x-request-id")?.trim() || randomUUID(); res.setHeader("x-request-id", requestId);
  const raw = (req.header("authorization") || "").startsWith("Bearer ") ? req.header("authorization")!.slice(7).trim() : "";
  const resourceMetadataUrl = absoluteUrl(req, "/.well-known/oauth-protected-resource");
  if (!raw) { res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${resourceMetadataUrl}"`); res.status(401).json({ ok: false, error: { code: "AUTH_REQUIRED", message: "OAuth authorization or an API key is required", requestId } }); return; }
  const oauthPayload = raw.startsWith("mcp_at_") ? verifyPart<{ typ: "access"; exp: number; apiKeyId: number; scopes: string[] }>(raw.slice(7), "access") : null;
  const database = await db.getDb(); if (!database) { res.status(503).json({ ok: false, error: { code: "DATABASE_UNAVAILABLE", message: "Database unavailable", requestId } }); return; }
  const [key] = await database.select().from(integrationApiKeys).where(and(eq(integrationApiKeys.id, oauthPayload?.apiKeyId ?? -1), eq(integrationApiKeys.isActive, true))).limit(1);
  const [apiKey] = raw.startsWith("msk_") ? await database.select().from(integrationApiKeys).where(and(eq(integrationApiKeys.keyHash, hashApiKey(raw)), eq(integrationApiKeys.isActive, true))).limit(1) : [];
  const authenticatedKey = oauthPayload ? key : apiKey;
  if (!authenticatedKey || (authenticatedKey.expiresAt && authenticatedKey.expiresAt <= new Date()) || (raw.startsWith("mcp_at_") && !oauthPayload)) { res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${resourceMetadataUrl}"`); res.status(401).json({ ok: false, error: { code: "INVALID_TOKEN", message: "The OAuth access token or API key is invalid or expired", requestId } }); return; }
  req.mcpAuth = { apiKeyId: authenticatedKey.id, scopes: oauthPayload?.scopes ?? parseScopes(authenticatedKey.scopes), requestId };
  void database.update(integrationApiKeys).set({ lastUsedAt: new Date() }).where(eq(integrationApiKeys.id, authenticatedKey.id));
  res.on("finish", () => { void database.insert(integrationApiLogs).values({ apiKeyId: authenticatedKey.id, requestId, method: req.method, route: MCP_PATH, scope: "mcp", statusCode: res.statusCode, recordsReturned: 0, errorCode: res.statusCode >= 400 ? "MCP_REQUEST_FAILED" : null }).catch(() => undefined); });
  next();
}
export function registerMcpRoutes(app: Express) {
  const handler = async (req: Request, res: Response) => {
    if (!req.mcpAuth) { res.status(401).json({ ok: false, error: { code: "AUTH_REQUIRED", message: "MCP authentication required" } }); return; }
    const server = createMasdarMcpServer(req.mcpAuth); const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try { await server.connect(transport); await transport.handleRequest(req, res, req.body); } catch (error) { if (!res.headersSent) res.status(500).json({ ok: false, error: { code: "MCP_SERVER_ERROR", message: safeError(error), requestId: req.mcpAuth.requestId } }); }
  };
  const protectedResource = (req: Request, res: Response) => res.json({ resource: absoluteUrl(req, MCP_PATH), authorization_servers: [absoluteUrl(req, OAUTH_ISSUER_PATH)], scopes_supported: [...READ_SCOPES, "write:inventory", "write:products"], resource_documentation: absoluteUrl(req, "/docs/MCP_SERVER.md") });
  const authorizationMetadata = (req: Request, res: Response) => res.json({ issuer: absoluteUrl(req, OAUTH_ISSUER_PATH), authorization_endpoint: absoluteUrl(req, `${OAUTH_ISSUER_PATH}/authorize`), token_endpoint: absoluteUrl(req, `${OAUTH_ISSUER_PATH}/token`), client_id_metadata_document_supported: true, token_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"], scopes_supported: [...READ_SCOPES, "write:inventory", "write:products"] });
  app.get("/.well-known/oauth-protected-resource", protectedResource);
  app.get("/.well-known/oauth-protected-resource/api/mcp", protectedResource);
  app.get("/.well-known/oauth-authorization-server", authorizationMetadata);
  app.get(`${OAUTH_ISSUER_PATH}/.well-known/oauth-authorization-server`, authorizationMetadata);
  app.get(`${MCP_PATH}/health`, (_req, res) => res.json({ ok: true, service: "masdar-mcp", protocol: "MCP", mode: "read-and-approved-write", tools: READ_SCOPES.length + 2, time: new Date().toISOString() }));
  app.get(`${OAUTH_ISSUER_PATH}/authorize`, async (req, res) => {
    const clientId = String(req.query.client_id ?? "").trim(); const redirectUri = String(req.query.redirect_uri ?? "").trim(); const responseType = String(req.query.response_type ?? ""); const state = String(req.query.state ?? ""); const codeChallenge = String(req.query.code_challenge ?? ""); const resource = String(req.query.resource ?? absoluteUrl(req, MCP_PATH));
    if (!clientId || !redirectUri || responseType !== "code" || !codeChallenge || String(req.query.code_challenge_method ?? "") !== "S256") { res.status(400).type("text/plain").send("OAuth authorization requires client_id, redirect_uri, response_type=code, and PKCE S256."); return; }
    const database = await db.getDb(); if (!database) { res.status(503).send("Database unavailable"); return; }
    const requestedScopes = String(req.query.scope ?? "").split(/\s+/).filter(Boolean); const scopes = requestedScopes.length ? requestedScopes.filter(scope => [...READ_SCOPES, "write:inventory", "write:products"].includes(scope as never)) : ["read:analytics", "read:inventory", "read:sales"];
    res.type("html").send(`<!doctype html><meta charset="utf-8"><title>Masdar MCP authorization</title><form method="post" action="${OAUTH_ISSUER_PATH}/authorize/approve" style="font-family:system-ui;max-width:560px;margin:40px auto;padding:24px"><h2>Authorize Masdar MCP</h2><p>أدخل مفتاح API الخاص بالتكامل. لن يتم عرض المفتاح أو حفظه كنص صريح.</p><input type="hidden" name="client_id" value="${htmlEscape(clientId)}"><input type="hidden" name="redirect_uri" value="${htmlEscape(redirectUri)}"><input type="hidden" name="state" value="${htmlEscape(state)}"><input type="hidden" name="code_challenge" value="${htmlEscape(codeChallenge)}"><input type="hidden" name="resource" value="${htmlEscape(resource)}"><input type="hidden" name="scope" value="${htmlEscape(scopes.join(" "))}"><label>API key<input required type="password" name="api_key" autocomplete="off" style="display:block;width:100%;padding:10px;margin:8px 0 18px"></label><p>الصلاحيات المطلوبة: ${htmlEscape(scopes.join(", "))}</p><button style="padding:10px 18px">متابعة</button></form>`);
  });
  app.post(`${OAUTH_ISSUER_PATH}/authorize/approve`, express.urlencoded({ extended: false }), async (req, res) => {
    const database = await db.getDb(); const rawApiKey = String(req.body.api_key ?? "").trim(); const [apiKey] = database && rawApiKey.startsWith("msk_") ? await database.select().from(integrationApiKeys).where(and(eq(integrationApiKeys.keyHash, hashApiKey(rawApiKey)), eq(integrationApiKeys.isActive, true))).limit(1) : [];
    const requestedScopes = String(req.body.scope ?? "").split(/\s+/).filter(Boolean); const grantedScopes = apiKey ? parseScopes(apiKey.scopes).filter(scope => requestedScopes.includes(scope)) : [];
    if (!apiKey || grantedScopes.length !== requestedScopes.length) { res.status(400).type("text/plain").send("The API key is invalid or does not grant all requested scopes."); return; }
    const code = signPart({ typ: "code", apiKeyId: apiKey.id, scopes: grantedScopes, redirectUri: String(req.body.redirect_uri), clientId: String(req.body.client_id), codeChallenge: String(req.body.code_challenge), resource: String(req.body.resource), exp: Math.floor(Date.now() / 1000) + 300 } satisfies OAuthCode); const location = new URL(String(req.body.redirect_uri)); location.searchParams.set("code", code); if (req.body.state) location.searchParams.set("state", String(req.body.state)); res.redirect(location.toString());
  });
  app.post(`${OAUTH_ISSUER_PATH}/token`, express.urlencoded({ extended: false }), async (req, res) => {
    const grantType = String(req.body.grant_type ?? "");
    if (grantType === "refresh_token") { const refreshToken = String(req.body.refresh_token ?? ""); const refresh = refreshToken.startsWith("mcp_rt_") ? verifyPart<{ typ: "refresh"; exp: number; apiKeyId: number; scopes: string[]; resource: string }>(refreshToken.slice(7), "refresh") : null; if (!refresh) { res.status(400).json({ error: "invalid_grant" }); return; } res.json(issueOAuthTokens(refresh)); return; }
    if (grantType !== "authorization_code") { res.status(400).json({ error: "unsupported_grant_type" }); return; }
    const code = verifyPart<OAuthCode>(String(req.body.code ?? ""), "code"); const verifier = String(req.body.code_verifier ?? ""); if (!code || usedOAuthCodes.has(String(req.body.code)) || code.clientId !== String(req.body.client_id ?? "") || code.redirectUri !== String(req.body.redirect_uri ?? "") || createHash("sha256").update(verifier).digest("base64url") !== code.codeChallenge) { res.status(400).json({ error: "invalid_grant" }); return; } usedOAuthCodes.add(String(req.body.code)); res.json(issueOAuthTokens(code));
  });
  app.use(MCP_PATH, express.json({ limit: "256kb" }), authenticateMcp, handler);
}
