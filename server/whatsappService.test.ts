import { describe, expect, it } from "vitest";
import { getWhatsAppStatus, getWhatsAppQR, isWhatsAppConfigured } from "./whatsappService";

describe("خدمة واتساب على الحاسوب السحابي", () => {
  it("الأسرار مضبوطة", () => {
    expect(isWhatsAppConfigured()).toBe(true);
  });

  it("جلب حالة الاتصال بنجاح (تحقق من المفتاح والعنوان)", async () => {
    const status = await getWhatsAppStatus();
    expect(["disconnected", "connecting", "qr", "connected"]).toContain(status.status);
  });

  it("نقطة QR تستجيب", async () => {
    const qr = await getWhatsAppQR();
    expect(qr).toHaveProperty("status");
  });

  it("يستخدم مسار واتساب الداخلي عند تفعيل متغير البيئة", async () => {
    expect(process.env.WHATSAPP_LOCAL_ENABLED).toBe("true");
    const status = await getWhatsAppStatus();
    expect(["disconnected", "connecting", "qr", "connected"]).toContain(status.status);
    expect(status).toHaveProperty("queueLength");
  });
});
