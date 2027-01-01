import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createWhatsAppServer } from "./whatsappServer";

const KEY = "k".repeat(32);
const service = {
  getStatus: vi.fn(() => ({ status: "connected", number: "973", name: null, error: null, queueLength: 0 })),
  getQR: vi.fn(() => ({ status: "qr", qr: "data:image/png;base64,AA", error: null })),
  getHealth: vi.fn(() => ({ status: "connected" })),
  getLog: vi.fn(() => ({ log: [] })),
  reconnect: vi.fn(async () => undefined),
  disconnect: vi.fn(async () => undefined),
  send: vi.fn(async () => undefined),
  sendDocument: vi.fn(async () => undefined),
  sendBulk: vi.fn(async (list: unknown[]) => ({ queued: list.length })),
};
const server = createWhatsAppServer(KEY, service as never);
let client: typeof import("./whatsappService");
let base = "";

beforeAll(async () => {
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.stubEnv("WHATSAPP_LOCAL_ENABLED", "false");
  vi.stubEnv("WHATSAPP_SERVICE_URL", base);
  vi.stubEnv("WHATSAPP_SERVICE_API_KEY", KEY);
  vi.resetModules();
  client = await import("./whatsappService");
});
afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

describe("standalone WhatsApp server", () => {
  it("answers every call of the site's own client", async () => {
    expect(client.isWhatsAppConfigured()).toBe(true);
    expect((await client.getWhatsAppStatus()).status).toBe("connected");
    expect((await client.getWhatsAppQR()).qr).toContain("data:image/png");
    expect((await client.getWhatsAppHealth()).status).toBe("connected");
    expect((await client.getWhatsAppLog()).log).toEqual([]);
    await client.connectWhatsApp();
    await client.disconnectWhatsApp();
    await client.sendWhatsAppMessage("97333000000", "مرحبا", "test");
    expect(service.send).toHaveBeenCalledWith("97333000000", "مرحبا", "test");
    await client.sendWhatsAppDocument("97333000000", "QUJD", "فاتورة.pdf");
    expect(service.sendDocument).toHaveBeenCalledWith("97333000000", "QUJD", "فاتورة.pdf", "", "invoice");
    expect(await client.sendWhatsAppBulk([{ phone: "1", name: "a" }, { phone: "2" }], "hi")).toEqual({ queued: 2 });
    expect((await client.cleanupWhatsAppSession()).removed).toBe(0);
    expect(service.reconnect).toHaveBeenCalled();
    expect(service.disconnect).toHaveBeenCalled();
  });

  it("refuses a missing or wrong key and tells strangers nothing", async () => {
    for (const headers of [{}, { "x-api-key": "wrong" }] as Record<string, string>[])
      for (const path of ["/status", "/qr", "/nothing"]) expect((await fetch(base + path, { headers })).status).toBe(401);
    expect(await (await fetch(`${base}/ping`)).json()).toEqual({ ok: true });
  });

  it("passes the reason of a failed send back to the site", async () => {
    service.send.mockRejectedValueOnce(new Error("WhatsApp is not connected"));
    await expect(client.sendWhatsAppMessage("1", "x")).rejects.toThrow("WhatsApp is not connected");
  });

  it("refuses broken requests and a short key", async () => {
    const post = (body: string) => fetch(`${base}/send`, { method: "POST", headers: { "x-api-key": KEY }, body });
    expect((await post("{")).status).toBe(400);
    expect((await post("null")).status).toBe(400);
    expect((await post('{"phone":"1"}')).status).toBe(400);
    expect(() => createWhatsAppServer("short")).toThrow();
  });
});

describe("bulk messages", () => {
  it("return at once and carry on after a number that fails", async () => {
    vi.stubEnv("WHATSAPP_BULK_PAUSE_MS", "1");
    vi.resetModules();
    const { localWhatsApp } = await import("./localWhatsAppService");
    const sent: string[] = [];
    vi.spyOn(localWhatsApp, "send").mockImplementation(async (phone, message) => {
      if (phone === "bad") throw new Error("failed");
      sent.push(`${phone}:${message}`);
    });
    const result = await localWhatsApp.sendBulk([{ phone: "1", name: "$& A" }, { phone: "bad" }, { phone: "3" }], "hi {name}");
    expect(result).toEqual({ queued: 3 });
    expect(localWhatsApp.getStatus().queueLength).toBe(3);
    await vi.waitFor(() => expect(localWhatsApp.getStatus().queueLength).toBe(0));
    expect(sent).toEqual(["1:hi $& A", "3:hi "]);
  });
});
