// اختبارات مؤشر صحة واتساب والتنظيف الدوري والمراقبة
import { describe, expect, it } from "vitest";
import * as wa from "./whatsappService";

describe("WhatsApp health metrics", () => {
  it("service is configured with URL and API key", () => {
    expect(wa.isWhatsAppConfigured()).toBe(true);
  });

  it("GET /health returns full metrics shape", async () => {
    const h = await wa.getWhatsAppHealth();
    expect(["disconnected", "connecting", "qr", "connected"]).toContain(h.status);
    expect(typeof h.queueLength).toBe("number");
    expect(typeof h.authFileCount).toBe("number");
    expect(typeof h.sent24h).toBe("number");
    expect(typeof h.failed24h).toBe("number");
    expect(typeof h.sentCount).toBe("number");
    expect(typeof h.failedCount).toBe("number");
    expect(typeof h.reconnectCount).toBe("number");
    expect(typeof h.forceReconnectCount).toBe("number");
    expect(typeof h.serviceStartedAt).toBe("number");
  });

  it("POST /cleanup-session removes only old files and reports counts", async () => {
    const r = await wa.cleanupWhatsAppSession(14);
    expect(r).toHaveProperty("removed");
    expect(r).toHaveProperty("kept");
    expect(r).toHaveProperty("total");
    expect(r.removed + r.kept).toBe(r.total);
  });
});

describe("WhatsApp monitor", () => {
  it("runWhatsAppHealthCheck returns status and alerts array", async () => {
    const { runWhatsAppHealthCheck } = await import("./whatsappMonitor");
    const result = await runWhatsAppHealthCheck();
    expect(result).toHaveProperty("ok");
    expect(result).toHaveProperty("status");
    expect(Array.isArray(result.alerts)).toBe(true);
    // الخدمة متصلة حالياً — لا يجب أن تكون هناك تنبيهات انقطاع
    if (result.status === "connected") {
      expect(result.alerts).not.toContain("disconnected");
      expect(result.alerts).not.toContain("service-unreachable");
    }
  });
});
