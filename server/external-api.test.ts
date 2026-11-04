import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Masdar external integration API", () => {
  const apiSource = readFileSync(new URL("./externalApi.ts", import.meta.url), "utf8");
  const schemaSource = readFileSync(new URL("../drizzle/schema.ts", import.meta.url), "utf8");
  const serverSource = readFileSync(new URL("./_core/index.ts", import.meta.url), "utf8");
  const routerSource = readFileSync(new URL("./routers/integration.ts", import.meta.url), "utf8");

  it("uses hashed bearer keys with revocation and expiry", () => {
    expect(apiSource).toContain('Authorization: Bearer <api_key>');
    expect(apiSource).toContain("hashApiKey(raw)");
    expect(apiSource).toContain("integrationApiKeys.isActive");
    expect(apiSource).toContain("key.expiresAt <= new Date()");
    expect(schemaSource).toContain('keyHash: varchar("keyHash", { length: 64 })');
    expect(schemaSource).toContain('revokedAt: timestamp("revokedAt")');
  });

  it("exposes all synchronization domains with least-privilege scopes", () => {
    for (const domain of ["customers", "products", "inventory", "sales", "purchases", "suppliers", "promotions", "rewards"]) {
      expect(apiSource).toContain(`router.get("/${domain}"`);
    }
    expect(apiSource).toContain('"read:customers"');
    expect(apiSource).toContain('"read:rewards"');
    expect(apiSource).toContain("updatedSince");
    expect(apiSource).toContain("limit");
  });

  it("does not expose customer passwords and registers API before the static fallback", () => {
    expect(apiSource).not.toContain("passwordHash: customers.passwordHash");
    expect(apiSource).toContain("registerExternalApiRoutes");
    expect(serverSource).toContain("registerExternalApiRoutes(app)");
    expect(serverSource.indexOf("registerExternalApiRoutes(app)")).toBeLessThan(serverSource.indexOf("serveStatic(app)"));
  });

  it("restricts key management to the superadmin and returns the raw key once", () => {
    expect(routerSource).toContain("listApiKeys: superadminProcedure");
    expect(routerSource).toContain("createApiKey: superadminProcedure");
    expect(routerSource).toContain("revokeApiKey: superadminProcedure");
    expect(routerSource).toContain("لن يتم عرضه مرة أخرى");
  });

  it("requires idempotency keys for external sales, purchases, customers and suppliers", () => {
    expect(apiSource).toContain('router.post("/sales", requireScope("write:sales")');
    expect(apiSource).toContain('router.post("/purchases", requireScope("write:purchases")');
    expect(apiSource).toContain('router.post("/customers", requireScope("write:customers")');
    expect(apiSource).toContain('router.post("/suppliers", requireScope("write:suppliers")');
    expect(apiSource).toContain('router.post("/products", requireScope("write:products")');
    expect(apiSource).toContain('router.post("/inventory", requireScope("write:inventory")');
    expect(apiSource).toContain('req.header("idempotency-key")');
    expect(apiSource).toContain('"IDEMPOTENCY_KEY_REQUIRED"');
    expect(apiSource).toContain('"IDEMPOTENCY_CONFLICT"');
    expect(apiSource).toContain('"IDEMPOTENCY_IN_PROGRESS"');
    expect(apiSource).toContain('"Idempotent-Replayed"');
    expect(apiSource).toContain('"customers.upsert"');
    expect(apiSource).toContain('"suppliers.upsert"');
    expect(apiSource).toContain('"products.upsert"');
    expect(apiSource).toContain('"inventory.sync"');
    expect(apiSource).toContain("getCustomerByPhone");
    expect(apiSource).toContain("productCode and barcode belong to different products");
    expect(schemaSource).toContain('keyOperationUnique: uniqueIndex("integration_idempotency_key_operation_unique")');
    expect(schemaSource).toContain('status: mysqlEnum("status", ["processing", "completed", "failed"])');
  });

  it("marks external inventory writes for the admin audit log", () => {
    expect(apiSource).toContain('"external_inventory_sync"');
    expect(apiSource).toContain('"external_inventory_adjust"');
    expect(apiSource).toContain('"inventory.sync"');
    expect(apiSource).toContain('router.post("/inventory", requireScope("write:inventory")');
    expect(readFileSync(new URL("./db.ts", import.meta.url), "utf8")).toContain("getExternalInventoryAudit");
    expect(readFileSync(new URL("./routers/store.ts", import.meta.url), "utf8")).toContain("externalAudit");
  });
  it("registers a separate v2 contract without removing v1", () => {
    expect(apiSource).toContain('app.use("/api/v1", router)');
    expect(apiSource).toContain('app.use("/api/v2", router)');
    expect(apiSource).toContain('buildOpenApiDocument(apiVersion');
    expect(apiSource).toContain('version === "v2" ? "2.0.0" : "1.3.0"');
    expect(apiSource).toContain('X-Masdar-API-Version');
    expect(apiSource).toContain('contractVersion');
  });
  it("exposes superadmin-only API monitoring procedures", () => {
    expect(routerSource).toContain("apiStats: superadminProcedure");
    expect(routerSource).toContain("apiLogs: superadminProcedure");
    expect(apiSource).toContain("getIntegrationApiStats");
    expect(apiSource).toContain("listIntegrationApiLogs");
    expect(apiSource).toContain("/api/v2/%");
    expect(apiSource).toContain("req.baseUrl}${req.path}");
  });
  it("supports date-bounded v2 logs and daily usage aggregation", () => {
    expect(routerSource).toContain("apiDailyStats: superadminProcedure");
    expect(routerSource).toContain("startAt: z.number().int().positive()");
    expect(routerSource).toContain("endAt: z.number().int().positive()");
    expect(apiSource).toContain("getIntegrationApiDailyStats");
    expect(apiSource).toContain("DATE(${integrationApiLogs.createdAt})");
    expect(apiSource).toContain('like(integrationApiLogs.route, "/api/v2/%")');
    expect(apiSource).toContain("gte(integrationApiLogs.createdAt");
  });
});
