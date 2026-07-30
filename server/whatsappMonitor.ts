// مراقب صحة خدمة واتساب — يقيّم المقاييس ويرسل تنبيهات للمدير عند المشاكل
// يُستدعى دورياً من كرون Heartbeat (كل 10 دقائق) عبر /api/scheduled/whatsappHealthCheck
import * as wa from "./whatsappService";
import { notifyOwner } from "./_core/notification";

// حالة آخر تنبيه (في الذاكرة) لمنع إغراق المدير بالتنبيهات المتكررة
// ملاحظة: في بيئة serverless قد تُعاد التهيئة بين الاستدعاءات، لذا نعتمد أيضاً
// على عتبات زمنية من مقاييس الخدمة نفسها (آخر إعادة اتصال قسرية خلال نافذة الفحص)
const ALERT_COOLDOWN_MS = 60 * 60 * 1000; // ساعة واحدة بين تنبيهات النوع الواحد
const lastAlertAt: Record<string, number> = {};

function shouldAlert(kind: string): boolean {
  const now = Date.now();
  if (lastAlertAt[kind] && now - lastAlertAt[kind] < ALERT_COOLDOWN_MS) return false;
  lastAlertAt[kind] = now;
  return true;
}

export type HealthCheckResult = {
  ok: boolean;
  status: string;
  alerts: string[];
};

// نافذة الفحص: الكرون يعمل كل 10 دقائق، نعتبر الأحداث خلال آخر 15 دقيقة "جديدة"
const CHECK_WINDOW_MS = 15 * 60 * 1000;

export async function runWhatsAppHealthCheck(): Promise<HealthCheckResult> {
  if (!wa.isWhatsAppConfigured()) {
    return { ok: true, status: "not-configured", alerts: [] };
  }

  const alerts: string[] = [];
  let health: wa.WhatsAppHealth;

  try {
    health = await wa.getWhatsAppHealth();
  } catch (err) {
    // الخدمة نفسها غير قابلة للوصول — أخطر حالة
    if (shouldAlert("unreachable")) {
      const msg = err instanceof Error ? err.message : "unreachable";
      await notifyOwner({
        title: "⛔ خدمة واتساب متوقفة",
        content: `تعذر الوصول لخدمة واتساب على الحاسوب السحابي (${msg}). رموز التحقق والرسائل لن تُرسل حتى تعود الخدمة. تحقق من صفحة ربط واتساب في لوحة الإدارة.`,
      }).catch(() => {});
      alerts.push("service-unreachable");
    }
    return { ok: false, status: "unreachable", alerts };
  }

  const now = Date.now();

  // 1) الجلسة غير متصلة (انقطاع كامل — يحتاج مسح QR غالباً)
  if (health.status !== "connected") {
    if (shouldAlert("disconnected")) {
      await notifyOwner({
        title: "⚠️ واتساب غير متصل",
        content: `جلسة واتساب حالياً بحالة "${health.status}". رموز التحقق لن تصل للعملاء. افتح صفحة ربط واتساب في لوحة الإدارة وأعد الربط عبر رمز QR إن لزم.`,
      }).catch(() => {});
      alerts.push("disconnected");
    }
  }

  // 2) إعادة اتصال قسرية حديثة (جلسة معلقة اكتُشفت وعولجت تلقائياً)
  if (health.lastForceReconnectAt && now - health.lastForceReconnectAt < CHECK_WINDOW_MS) {
    if (shouldAlert("force-reconnect")) {
      await notifyOwner({
        title: "🔄 أُعيد اتصال واتساب تلقائياً",
        content: `اكتشف النظام جلسة واتساب معلقة وأعاد الاتصال تلقائياً (السبب: ${health.lastForceReconnectReason || "غير محدد"}). الخدمة تعافت ذاتياً، ولا حاجة لتدخل إلا إذا تكررت المشكلة.`,
      }).catch(() => {});
      alerts.push("force-reconnect");
    }
  }

  // 3) فشل إرسال حديث ومتكرر (3+ رسائل فاشلة خلال آخر 24 ساعة مع فشل حديث)
  if (
    health.failed24h >= 3 &&
    health.lastFailedAt &&
    now - health.lastFailedAt < CHECK_WINDOW_MS &&
    // لا نكرر التنبيه إذا كان آخر نجاح أحدث من آخر فشل (تعافى بالفعل)
    (!health.lastSentAt || health.lastSentAt < health.lastFailedAt)
  ) {
    if (shouldAlert("send-failures")) {
      await notifyOwner({
        title: "❌ فشل متكرر في إرسال رسائل واتساب",
        content: `فشل إرسال ${health.failed24h} رسالة خلال آخر 24 ساعة وآخرها قبل قليل. حالة الجلسة: ${health.status}، الطابور: ${health.queueLength}. راجع سجل الإرسال في صفحة ربط واتساب.`,
      }).catch(() => {});
      alerts.push("send-failures");
    }
  }

  return { ok: alerts.length === 0, status: health.status, alerts };
}
