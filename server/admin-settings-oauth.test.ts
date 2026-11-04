import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("admin OAuth settings UI contract", () => {
  const source = readFileSync(resolve(process.cwd(), "client/src/pages/AdminSettings.tsx"), "utf8");

  it("exposes OAuth discovery and token endpoints without embedding a secret", () => {
    expect(source).toContain("إعدادات OAuth لخادم MCP");
    expect(source).toContain("MCP OAuth settings");
    expect(source).toContain("/.well-known/oauth-protected-resource");
    expect(source).toContain("/.well-known/oauth-authorization-server");
    expect(source).toContain("/oauth/authorize");
    expect(source).toContain("/oauth/token");
    expect(source).toContain("PKCE S256");
    expect(source).toContain("msk_live_YOUR_KEY");
  });
});
