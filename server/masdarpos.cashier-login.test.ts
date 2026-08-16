import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const projectFile = (...parts: string[]) => resolve(process.cwd(), ...parts);

describe("masdarPos cashier login contract", () => {
  const loginPage = readFileSync(projectFile("client", "src", "pages", "MasdarPosCashierLogin.tsx"), "utf8");
  const appRoutes = readFileSync(projectFile("client", "src", "App.tsx"), "utf8");
  const registerPage = readFileSync(projectFile("client", "src", "pages", "AdminPOSRegister.tsx"), "utf8");
  const salesPage = readFileSync(projectFile("client", "src", "pages", "AdminPOSSales.tsx"), "utf8");
  const portalPage = readFileSync(projectFile("client", "src", "pages", "MasdarPosPortal.tsx"), "utf8");
  const manifest = readFileSync(projectFile("server", "pwaManifest.ts"), "utf8");
  const router = readFileSync(projectFile("server", "routers.ts"), "utf8");

  it("uses the verified active-admin session rather than a parallel client-only credential store", () => {
    expect(loginPage).toContain("trpc.auth.adminLogin.useMutation");
    expect(loginPage).toContain("utils.auth.adminMe.invalidate()");
    expect(loginPage).toContain("username: normalizedUsername, password");
  });

  it("requires both credentials and provides accessible input fields", () => {
    expect(loginPage).toContain('id="masdar-pos-username"');
    expect(loginPage).toContain('id="masdar-pos-password"');
    expect(loginPage).toContain("if (!normalizedUsername || !password.trim())");
    expect(loginPage).toContain('role="alert"');
  });

  it("exposes the login route and redirects unauthenticated masdarPos operation pages to it", () => {
    expect(appRoutes).toContain('path="/masdar-pos/login"');
    expect(registerPage).toContain('"/masdar-pos/login"');
    expect(salesPage).toContain('"/masdar-pos/login"');
  });

  it("starts the installed masdarPos app from the cashier login screen", () => {
    expect(manifest).toContain('startUrl: "/masdar-pos/login"');
  });

  it("enforces the cashier branch or directly assigned terminal on the server without exposing its scope in the portal", () => {
    expect(router).toContain("posCashierBranchId");
    expect(router).toContain("async function assertAssignedCashierAccess");
    expect(router).toContain("هذه المحطة خارج فرع نقطة البيع المعيّن لحساب الكاشير");
    expect(router).toContain("لا تملك محطة مبيعات أو فرعاً معيّناً لتشغيل نقطة البيع");
    expect(portalPage).not.toContain("cashierBranchId");
    expect(portalPage).not.toContain("نطاق تشغيلك:");
  });
});
