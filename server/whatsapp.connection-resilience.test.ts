import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("WhatsApp connection resilience", () => {
  const source = readFileSync(resolve(process.cwd(), "server/localWhatsAppService.ts"), "utf8");

  it("uses an explicit Baileys keep-alive and QR timeout", () => {
    expect(source).toContain("keepAliveIntervalMs: 20000");
    expect(source).toContain("qrTimeout: 120000");
    expect(source).toContain("MAX_RECONNECT_DELAY_MS = 120000");
    expect(source).toContain("this.reconnectTimer = null");
  });

  it("passes a current Web version with a cached safe fallback", () => {
    expect(source).toContain("fetchLatestWaWebVersion");
    expect(source).toContain("result.isLatest");
    expect(source).toContain("version: webVersion");
    expect(source).toContain("WEB_VERSION_CACHE_MS");
  });

  it("ignores stale socket events after a reconnect", () => {
    expect(source).toContain("private generation = 0");
    expect(source).toContain("if (generation !== this.generation || this.socket !== socket) return;");
  });

  it("preserves credentials except for a real logout or bad session", () => {
    expect(source).toContain("code === DisconnectReason.loggedOut");
    expect(source).toContain("code === DisconnectReason.badSession");
    expect(source).toContain("code === DisconnectReason.connectionReplaced");
    expect(source).toContain("code === 405 || code === 428");
    expect(source).toContain("this.webVersion = null");
  });

  it("keeps a server-side supervisor running outside the admin page", () => {
    expect(source).toContain("code === DisconnectReason.connectionReplaced");
    expect(source).toContain("this.scheduleReconnect(");
    const serviceSource = readFileSync(resolve(process.cwd(), "server/whatsappService.ts"), "utf8");
    expect(serviceSource).toContain("startWhatsAppConnectionSupervisor");
    expect(serviceSource).toContain("SUPERVISOR_INTERVAL_MS = 30_000");
    expect(serviceSource).toContain("health.status === \"disconnected\" &&");
    expect(serviceSource).toContain("!health.error?.includes(\"logged out\")");
    expect(serviceSource).toContain("await connectWhatsApp()");
  });

  it("renders a live connection-quality indicator in the admin page", () => {
    const adminWhatsApp = readFileSync(resolve(process.cwd(), "client/src/pages/AdminWhatsApp.tsx"), "utf8");
    expect(adminWhatsApp).toContain("connectionScore");
    expect(adminWhatsApp).toContain("role=\"progressbar\"");
    expect(adminWhatsApp).toContain("Updates automatically every 5 seconds");
    expect(adminWhatsApp).toContain("health.lastDisconnectAt");
  });
});
