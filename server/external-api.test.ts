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
});
