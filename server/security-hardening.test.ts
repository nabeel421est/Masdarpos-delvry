import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const serverEntry = readFileSync(new URL("./_core/index.ts", import.meta.url), "utf8");
const scheduledHandlers = readFileSync(new URL("./scheduledHandlers.ts", import.meta.url), "utf8");
const cookies = readFileSync(new URL("./_core/cookies.ts", import.meta.url), "utf8");

describe("security hardening", () => {
  it("sets browser security headers and removes the Express fingerprint", () => {
    expect(serverEntry).toContain('app.disable("x-powered-by")');
    expect(serverEntry).toContain('X-Content-Type-Options');
    expect(serverEntry).toContain('X-Frame-Options');
    expect(serverEntry).toContain('Referrer-Policy');
    expect(serverEntry).toContain('Permissions-Policy');
    expect(serverEntry).toContain('Strict-Transport-Security');
  });

  it("does not return internal error stacks from scheduled endpoints", () => {
    expect(scheduledHandlers).toContain('res.status(500).json({ error: "scheduled-task-failed" })');
    expect(scheduledHandlers).not.toContain("stack: err.stack");
    expect(scheduledHandlers).not.toContain("context: { url: req.originalUrl }");
  });

  it("keeps session cookies HttpOnly and enables Secure only for HTTPS", () => {
    expect(cookies).toContain("httpOnly: true");
    expect(cookies).toContain("secure: isSecureRequest(req)");
    expect(cookies).toContain('sameSite: "none"');
    expect(cookies).not.toContain("secure: false");
  });
});
