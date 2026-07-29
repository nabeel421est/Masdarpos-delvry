// عميل خدمة واتساب — يتصل بخدمة Baileys على الحاسوب السحابي
const BASE_URL = process.env.WHATSAPP_SERVICE_URL || "";
const API_KEY = process.env.WHATSAPP_SERVICE_API_KEY || "";

export type WhatsAppStatus = {
  status: "disconnected" | "connecting" | "qr" | "connected";
  number: string | null;
  name: string | null;
  error: string | null;
  queueLength: number;
};

async function waFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!BASE_URL || !API_KEY) throw new Error("WhatsApp service not configured");
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY,
      ...(init?.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  return res;
}

export async function getWhatsAppStatus(): Promise<WhatsAppStatus> {
  const res = await waFetch("/status");
  if (!res.ok) throw new Error(`WhatsApp service error: ${res.status}`);
  return res.json() as Promise<WhatsAppStatus>;
}

export async function getWhatsAppQR(): Promise<{ status: string; qr: string | null }> {
  const res = await waFetch("/qr");
  if (!res.ok) throw new Error(`WhatsApp service error: ${res.status}`);
  return res.json() as Promise<{ status: string; qr: string | null }>;
}

export async function connectWhatsApp(): Promise<void> {
  await waFetch("/connect", { method: "POST" });
}

export async function disconnectWhatsApp(): Promise<void> {
  const res = await waFetch("/disconnect", { method: "POST" });
  if (!res.ok) throw new Error(`WhatsApp service error: ${res.status}`);
}

// إرسال رسالة واحدة — يرمي خطأ إن لم تكن الجلسة متصلة
export async function sendWhatsAppMessage(phone: string, message: string, type = "manual"): Promise<void> {
  const res = await waFetch("/send", {
    method: "POST",
    body: JSON.stringify({ phone, message, type }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `WhatsApp send failed: ${res.status}`);
  }
}

// محاولة إرسال دون رمي خطأ — تُرجع نجاح/فشل (للاستخدام في التدفقات التلقائية)
export async function trySendWhatsAppMessage(phone: string, message: string, type = "auto"): Promise<boolean> {
  try {
    await sendWhatsAppMessage(phone, message, type);
    return true;
  } catch {
    return false;
  }
}

export async function sendWhatsAppBulk(
  recipients: { phone: string; name?: string }[],
  message: string,
  type = "reminder"
): Promise<{ queued: number }> {
  const res = await waFetch("/send-bulk", {
    method: "POST",
    body: JSON.stringify({ recipients, message, type }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `WhatsApp bulk send failed: ${res.status}`);
  }
  return res.json() as Promise<{ queued: number }>;
}

export async function getWhatsAppLog(): Promise<{ log: unknown[] }> {
  const res = await waFetch("/log");
  if (!res.ok) throw new Error(`WhatsApp service error: ${res.status}`);
  return res.json() as Promise<{ log: unknown[] }>;
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(BASE_URL && API_KEY);
}
