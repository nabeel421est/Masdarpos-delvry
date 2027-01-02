// عميل خدمة واتساب — يتصل بخدمة Baileys على الحاسوب السحابي
import { localWhatsApp } from "./localWhatsAppService";

const BASE_URL = (process.env.WHATSAPP_SERVICE_URL || "").replace(/\/+$/, "");
const API_KEY = process.env.WHATSAPP_SERVICE_API_KEY || "";
const USE_LOCAL_SERVICE = process.env.WHATSAPP_LOCAL_ENABLED === "true";
const SUPERVISOR_INTERVAL_MS = 30_000;
let supervisorTimer: NodeJS.Timeout | null = null;
let supervisorInFlight: Promise<void> | null = null;
let supervisorStarted = false;
let manualDisconnectUntil = 0;

export type WhatsAppServiceErrorKind =
  | "not_configured"
  | "timeout"
  | "network"
  | "unauthorized"
  | "server"
  | "invalid_response";

export class WhatsAppServiceError extends Error {
  constructor(
    message: string,
    public readonly kind: WhatsAppServiceErrorKind,
    public readonly retryable = true,
    public readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "WhatsAppServiceError";
  }
}

export type WhatsAppStatus = {
  status: "disconnected" | "connecting" | "qr" | "connected";
  number: string | null;
  name: string | null;
  error: string | null;
  queueLength: number;
};

async function waFetch(path: string, init?: RequestInit, timeoutMs = 10000): Promise<Response> {
  if (!BASE_URL || !API_KEY) {
    throw new WhatsAppServiceError("WhatsApp service not configured", "not_configured", false);
  }
  try {
    const response = await fetch(`${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 401 || response.status === 403) {
      throw new WhatsAppServiceError("WhatsApp service authentication failed", "unauthorized", false, response.status);
    }
    return response;
  } catch (error) {
    if (error instanceof WhatsAppServiceError) throw error;
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new WhatsAppServiceError("WhatsApp service timed out after 10 seconds", "timeout");
    }
    throw new WhatsAppServiceError(
      error instanceof Error ? `WhatsApp service unreachable: ${error.message}` : "WhatsApp service unreachable",
      "network",
    );
  }
}

async function responseError(res: Response, fallback: string) {
  const text = await res.text().catch(() => "");
  let body: { error?: string; message?: string } = {};
  try {
    body = text ? (JSON.parse(text) as { error?: string; message?: string }) : {};
  } catch {
    // الخدمة قد تعيد نصاً أو HTML عند تعطلها؛ لا نعرض جسم الاستجابة للمستخدم.
  }
  const detail = body.error || body.message;
  return detail ? `${fallback}: ${detail}` : `${fallback}: HTTP ${res.status}`;
}

function parseJson<T>(res: Response, fallback: string): Promise<T> {
  return res.json().catch(() => {
    throw new WhatsAppServiceError(fallback, "invalid_response");
  }) as Promise<T>;
}

export async function getWhatsAppStatus(): Promise<WhatsAppStatus> {
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.ensureStarted();
    return localWhatsApp.getStatus();
  }
  const res = await waFetch("/status");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp status request failed"));
  return parseJson<WhatsAppStatus>(res, "WhatsApp status returned an invalid response");
}

export async function getWhatsAppQR(): Promise<{ status: string; qr: string | null; error?: string | null }> {
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.ensureStarted();
    return localWhatsApp.getQR();
  }
  const res = await waFetch("/qr", undefined, 20000);
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp QR request failed"));
  return parseJson<{ status: string; qr: string | null; error?: string | null }>(res, "WhatsApp QR returned an invalid response");
}

export async function connectWhatsApp(): Promise<void> {
  manualDisconnectUntil = 0;
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.reconnect();
    return;
  }
  // بدء Baileys قد يستغرق وقتاً عند استعادة جلسة أو إنشاء QR جديد.
  const res = await waFetch("/connect", { method: "POST" }, 60000);
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp connection request failed"));
}

export async function disconnectWhatsApp(): Promise<void> {
  manualDisconnectUntil = Number.POSITIVE_INFINITY;
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.disconnect();
    return;
  }
  const res = await waFetch("/disconnect", { method: "POST" });
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp disconnect request failed"));
}

// إرسال رسالة واحدة — يرمي خطأ إن لم تكن الجلسة متصلة
export async function sendWhatsAppMessage(phone: string, message: string, type = "manual"): Promise<void> {
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.send(phone, message, type);
    return;
  }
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
  if (USE_LOCAL_SERVICE) return localWhatsApp.sendBulk(recipients, message, type);
  const res = await waFetch("/send-bulk", {
    method: "POST",
    body: JSON.stringify({ recipients, message, type }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `WhatsApp bulk send failed: ${res.status}`);
  }
  return parseJson<{ queued: number }>(res, "WhatsApp bulk request returned an invalid response");
}

export async function getWhatsAppLog(): Promise<{ log: unknown[] }> {
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.ensureStarted();
    return localWhatsApp.getLog();
  }
  const res = await waFetch("/log");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp log request failed"));
  return parseJson<{ log: unknown[] }>(res, "WhatsApp log returned an invalid response");
}

// إرسال مستند (فاتورة PDF وغيرها) عبر واتساب — base64
export async function sendWhatsAppDocument(
  phone: string,
  base64: string,
  fileName: string,
  caption?: string,
  type = "invoice"
): Promise<void> {
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.sendDocument(phone, base64, fileName, caption, type);
    return;
  }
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
  error?: string | null;
  queueLength: number;
  consecutiveTimeouts: number;
  authFileCount: number;
  sent24h: number;
  failed24h: number;
  serviceStartedAt: number;
  lastConnectedAt: number | null;
  lastDisconnectAt: number | null;
  lastConnectionUpdateAt?: number | null;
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
  if (USE_LOCAL_SERVICE) {
    await localWhatsApp.ensureStarted();
    return localWhatsApp.getHealth();
  }
  const res = await waFetch("/health");
  if (!res.ok) throw new Error(await responseError(res, "WhatsApp health request failed"));
  return parseJson<WhatsAppHealth>(res, "WhatsApp health returned an invalid response");
}

// تنظيف ملفات الجلسة القديمة على الخدمة
export async function cleanupWhatsAppSession(maxAgeDays = 14): Promise<{ removed: number; kept: number; total: number }> {
  if (USE_LOCAL_SERVICE) return { removed: 0, kept: 1, total: 1 };
  const res = await waFetch("/cleanup-session", {
    method: "POST",
    body: JSON.stringify({ maxAgeDays }),
  });
  if (!res.ok) {
    throw new Error(await responseError(res, "WhatsApp cleanup failed"));
  }
  return parseJson<{ removed: number; kept: number; total: number }>(res, "WhatsApp cleanup returned an invalid response");
}

export function isWhatsAppConfigured(): boolean {
  return USE_LOCAL_SERVICE || Boolean(BASE_URL && API_KEY);
}

/**
 * True only where the host says it cannot run WhatsApp
 * (WHATSAPP_LOCAL_ENABLED=false) and no external service is set. A missing
 * setting or a dropped connection does not count, so phone checks stay on.
 */
export function isWhatsAppTurnedOff(): boolean {
  return (
    process.env.WHATSAPP_LOCAL_ENABLED === "false" && !isWhatsAppConfigured()
  );
}

/**
 * Keeps the WhatsApp session self-healing on Reserved Hosting. The external
 * service owns the Baileys socket; this supervisor only probes health and asks
 * it to reconnect after a transient disconnect. It never deletes credentials
 * and never interferes with QR or an explicit manual disconnect.
 */
export function startWhatsAppConnectionSupervisor(): void {
  if (supervisorStarted || !isWhatsAppConfigured()) return;
  supervisorStarted = true;

  const tick = async () => {
    if (supervisorInFlight || Date.now() < manualDisconnectUntil) return;
    supervisorInFlight = (async () => {
      try {
        const health = await getWhatsAppHealth();
        // لا نقاطع QR أو handshake جارياً؛ خدمة Baileys نفسها تدير backoff
        // وتعيد الاتصال، والمشرف يتدخل فقط عندما تكون الخدمة متوقفة فعلاً.
        if (health.status === "disconnected" && !health.error?.includes("logged out") && !health.error?.includes("invalid")) {
          await connectWhatsApp();
        }
      } catch (error) {
        console.warn(
          "[WhatsApp supervisor] health/reconnect attempt failed",
          error instanceof Error ? error.message : error,
        );
      } finally {
        supervisorInFlight = null;
      }
    })();
    await supervisorInFlight;
  };

  supervisorTimer = setInterval(() => void tick(), SUPERVISOR_INTERVAL_MS);
  supervisorTimer.unref?.();
  void tick();
}

export function stopWhatsAppConnectionSupervisor(): void {
  if (supervisorTimer) clearInterval(supervisorTimer);
  supervisorTimer = null;
  supervisorStarted = false;
}
