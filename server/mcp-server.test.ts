import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Masdar MCP server", () => {
  const source = readFileSync(new URL("./mcpServer.ts", import.meta.url), "utf8");
  const indexSource = readFileSync(new URL("./_core/index.ts", import.meta.url), "utf8");
  const docs = readFileSync(new URL("../docs/MCP_SERVER.md", import.meta.url), "utf8");

  it("registers the standard Streamable HTTP MCP endpoint", () => {
    expect(source).toContain("StreamableHTTPServerTransport");
    expect(source).toContain("new McpServer");
    expect(source).toContain('const MCP_PATH = "/api/mcp"');
    expect(indexSource).toContain("registerMcpRoutes(app)");
  });

  it("exposes read-only domain tools with least-privilege scopes", () => {
    for (const tool of ["masdar_get_customers", "masdar_get_products", "masdar_get_inventory", "masdar_get_sales", "masdar_get_purchases", "masdar_get_suppliers", "masdar_get_promotions", "masdar_get_rewards", "masdar_get_analytics_report"]) {
      expect(source).toContain(tool);
    }
    expect(source).toContain('readOnlyHint: true');
    expect(source).toContain('toolScope(auth, "read:customers")');
    expect(source).toContain('toolScope(auth, "read:inventory")');
    expect(source).toContain('toolScope(auth, "write:inventory")');
    expect(source).toContain('toolScope(auth, "write:products")');
    expect(source).toContain("pending_approval");
  });

  it("uses API key authentication and does not expose sensitive customer fields", () => {
    expect(source).toContain('startsWith("Bearer ")');
    expect(source).toContain('oauth-protected-resource');
    expect(source).toContain('code_challenge_methods_supported');
    expect(source).toContain("MCP_PUBLIC_BASE_URL");
    expect(source).toContain("https://delivdash-fptcqsw5.manus.space");
    expect(source).toContain("integrationApiKeys.keyHash");
    expect(source).toContain("integrationApiLogs");
    expect(source).not.toContain("customers.passwordHash");
    expect(source).not.toContain("customers.pushToken");
    expect(docs).toContain("pending_approval");
    expect(docs).toContain("Authorization: Bearer");
  });

  it("provides a public health check while protecting MCP operations", () => {
    expect(source).toContain('`${MCP_PATH}/health`');
    expect(source).toContain("authenticateMcp");
    expect(source.indexOf('app.get(`${MCP_PATH}/health`')).toBeLessThan(source.indexOf("app.use(MCP_PATH"));
  });
});
