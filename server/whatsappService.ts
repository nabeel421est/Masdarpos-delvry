// عميل خدمة واتساب — يتصل بخدمة Baileys على الحاسوب السحابي
const BASE_URL = (process.env.WHATSAPP_SERVICE_URL || "").replace(/\/+$/, "");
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
  try {
    return await fetch(`${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error("WhatsApp service timed out after 15 seconds");
    }
    throw new Error(error instanceof Error ? `WhatsApp service unreachable: ${error.message}` : "WhatsApp service unreachable");
  }
}

async function responseError(res: Response, fallback: string) {
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  return body.error || body.message || `${fallback}: HTTP ${res.status}`;
}

export async function getWhatsAppStatus(): Promise<WhatsAppStatus> {
  const res = await waFetch("/status");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp status request failed"));
  return res.json() as Promise<WhatsAppStatus>;
}

export async function getWhatsAppQR(): Promise<{ status: string; qr: string | null; error?: string | null }> {
  const res = await waFetch("/qr");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp QR request failed"));
  return res.json() as Promise<{ status: string; qr: string | null; error?: string | null }>;
}

export async function connectWhatsApp(): Promise<void> {
  const res = await waFetch("/connect", { method: "POST" });
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp connection request failed"));
}

export async function disconnectWhatsApp(): Promise<void> {
  const res = await waFetch("/disconnect", { method: "POST" });
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp disconnect request failed"));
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
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp log request failed"));
  return res.json() as Promise<{ log: unknown[] }>;
}

// إرسال مستند (فاتورة PDF وغيرها) عبر واتساب — base64
export async function sendWhatsAppDocument(
  phone: string,
  base64: string,
  fileName: string,
  caption?: string,
  type = "invoice"
): Promise<void> {
  const res = await waFetch("/send-document", {
    method: "POST",
    body: JSON.stringify({ phone, base64, fileName, caption, type, mimetype: "application/pdf" }),
  });
  if (!res.ok) {
    throw new Error(await responseError(res, "WhatsApp document send failed"));
  }
}

// محاولة إرسال مستند دون رمي خطأ
export async function trySendWhatsAppDocument(
  phone: string,
  base64: string,
  fileName: string,
  caption?: string,
  type = "invoice"
): Promise<boolean> {
  try {
    await sendWhatsAppDocument(phone, base64, fileName, caption, type);
    return true;
  } catch {
    return false;
  }
}

// مقاييس الصحة الشاملة من الخدمة
export type WhatsAppHealth = {
  status: "disconnected" | "connecting" | "qr" | "connected";
  number: string | null;
  name: string | null;
  queueLength: number;
  consecutiveTimeouts: number;
  authFileCount: number;
  sent24h: number;
  failed24h: number;
  serviceStartedAt: number;
  lastConnectedAt: number | null;
  lastDisconnectAt: number | null;
  lastSentAt: number | null;
  lastFailedAt: number | null;
  sentCount: number;
  failedCount: number;
  reconnectCount: number;
  forceReconnectCount: number;
  lastForceReconnectAt: number | null;
  lastForceReconnectReason: string | null;
  lastCleanupAt: number | null;
  lastCleanupRemoved: number;
};

export async function getWhatsAppHealth(): Promise<WhatsAppHealth> {
  const res = await waFetch("/health");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp health request failed"));
  return res.json() as Promise<WhatsAppHealth>;
}

// تنظيف ملفات الجلسة القديمة على الخدمة
export async function cleanupWhatsAppSession(maxAgeDays = 14): Promise<{ removed: number; kept: number; total: number }> {
  const res = await waFetch("/cleanup-session", {
    method: "POST",
    body: JSON.stringify({ maxAgeDays }),
  });
  if (!res.ok) {
    throw new Error(await responseError(res, "WhatsApp cleanup failed"));
  }
  return res.json() as Promise<{ removed: number; kept: number; total: number }>;
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(BASE_URL && API_KEY);
}
