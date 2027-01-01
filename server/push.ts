// وحدة إشعارات Web Push — إرسال إشعارات مرئية/صوتية إلى الشاشة الرئيسية للهاتف
// تُولِّد مفاتيح VAPID مرة واحدة وتخزنها في appSettings، وتدير الاشتراكات والإرسال
import webpush from "web-push";
import { eq, and, inArray, desc, sql } from "drizzle-orm";
import {
  pushSubscriptions,
  appSettings,
  notificationPreferences,
  pushLogs,
} from "../drizzle/schema";
import { getDb } from "./db";
import { PUBLIC_APP_URL } from "./publicUrl";

const VAPID_SETTING_KEY = "vapid_keys";

// آبل (web.push.apple.com) ترفض subject بنطاق غير حقيقي مثل mailto:*.local وتعيد 403 BadJwtToken
// لذا نستخدم رابط https للموقع المنشور — مقبول لدى آبل وجوجل وموزيلا وWNS
const VAPID_SUBJECT = PUBLIC_APP_URL;

let vapidPublicKeyCache: string | null = null;
let vapidInitPromise: Promise<string | null> | null = null;

/** يقرأ مفاتيح VAPID من appSettings أو يولّدها ويخزّنها، ثم يهيّئ web-push */
export async function ensureVapid(): Promise<string | null> {
  if (vapidPublicKeyCache) return vapidPublicKeyCache;
  if (!vapidInitPromise) {
    vapidInitPromise = (async () => {
      const db = await getDb();
      if (!db) return null;
      const rows = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.settingKey, VAPID_SETTING_KEY))
        .limit(1);
      let keys: { publicKey: string; privateKey: string } | null = null;
      if (rows.length > 0 && rows[0].settingValue) {
        try {
          const parsed = JSON.parse(rows[0].settingValue);
          if (parsed.publicKey && parsed.privateKey) keys = parsed;
        } catch {
          keys = null;
        }
      }
      if (!keys) {
        keys = webpush.generateVAPIDKeys();
        if (rows.length > 0) {
          await db
            .update(appSettings)
            .set({ settingValue: JSON.stringify(keys) })
            .where(eq(appSettings.settingKey, VAPID_SETTING_KEY));
        } else {
          await db
            .insert(appSettings)
            .values({ settingKey: VAPID_SETTING_KEY, settingValue: JSON.stringify(keys) });
        }
      }
      webpush.setVapidDetails(VAPID_SUBJECT, keys.publicKey, keys.privateKey);
      vapidPublicKeyCache = keys.publicKey;
      return keys.publicKey;
    })();
  }
  return vapidInitPromise;
}

export type PushUserType = "admin" | "driver" | "customer";

/** حفظ/تحديث اشتراك push لجهاز معيّن */
export async function savePushSubscription(params: {
  userType: PushUserType;
  userId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}) {
  const db = await getDb();
  if (!db) return;
  // endpoint فريد — إن وُجد نحدّث صاحبه (تغيّر الدور/المستخدم على نفس الجهاز)
  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, params.endpoint))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(pushSubscriptions)
      .set({
        userType: params.userType,
        userId: params.userId,
        p256dh: params.p256dh,
        auth: params.auth,
        ...(params.userAgent ? { userAgent: params.userAgent } : {}),
      })
      .where(eq(pushSubscriptions.endpoint, params.endpoint));
  } else {
    await db.insert(pushSubscriptions).values(params);
  }
}

/** إزالة اشتراك (عند إلغاء التفعيل أو انتهاء الصلاحية) */
export async function removePushSubscription(endpoint: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
}

/**
 * تجديد اشتراك تلقائياً عند pushsubscriptionchange:
 * يبحث عن الاشتراك القديم بالـ endpoint ويستبدله بالجديد لنفس المستخدم دون حاجة لتوكن.
 * يعيد true عند نجاح التجديد، وfalse إن لم يوجد الاشتراك القديم.
 */
export async function renewPushSubscription(params: {
  oldEndpoint: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, params.oldEndpoint))
    .limit(1);
  if (existing.length === 0) return false;
  // احذف أي صف قائم بالـ endpoint الجديد لتفادي تعارض القيد الفريد
  if (params.endpoint !== params.oldEndpoint) {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, params.endpoint));
  }
  await db
    .update(pushSubscriptions)
    .set({ endpoint: params.endpoint, p256dh: params.p256dh, auth: params.auth })
    .where(eq(pushSubscriptions.endpoint, params.oldEndpoint));
  return true;
}

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** نوع الحدث لتخصيص الصوت: order | message | instruction | general */
  kind?: "order" | "message" | "instruction" | "general";
  /** تنبيه الطلب المتاح للمناديب: new يرنّ ويبقى على الشاشة، وdone يحلّ محله بعد استلامه. */
  alarm?: "new" | "done";
};

export type PushKind = NonNullable<PushPayload["kind"]>;

export type NotificationPrefs = {
  order: boolean;
  message: boolean;
  instruction: boolean;
  general: boolean;
};

const DEFAULT_PREFS: NotificationPrefs = { order: true, message: true, instruction: true, general: true };

/** جلب تفضيلات إشعارات مستخدم — افتراضياً جميع الأنواع مفعّلة */
export async function getNotificationPrefs(
  userType: PushUserType,
  userId: number,
): Promise<NotificationPrefs> {
  const db = await getDb();
  if (!db) return { ...DEFAULT_PREFS };
  const rows = await db
    .select()
    .from(notificationPreferences)
    .where(and(eq(notificationPreferences.userType, userType), eq(notificationPreferences.userId, userId)))
    .limit(1);
  if (rows.length === 0) return { ...DEFAULT_PREFS };
  const r = rows[0];
  return {
    order: r.orderEnabled === 1,
    message: r.messageEnabled === 1,
    instruction: r.instructionEnabled === 1,
    general: r.generalEnabled === 1,
  };
}

/** حفظ تفضيلات إشعارات مستخدم (upsert) */
export async function setNotificationPrefs(
  userType: PushUserType,
  userId: number,
  prefs: NotificationPrefs,
) {
  const db = await getDb();
  if (!db) return;
  const values = {
    orderEnabled: prefs.order ? 1 : 0,
    messageEnabled: prefs.message ? 1 : 0,
    instructionEnabled: prefs.instruction ? 1 : 0,
    generalEnabled: prefs.general ? 1 : 0,
  };
  const existing = await db
    .select()
    .from(notificationPreferences)
    .where(and(eq(notificationPreferences.userType, userType), eq(notificationPreferences.userId, userId)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(notificationPreferences)
      .set(values)
      .where(and(eq(notificationPreferences.userType, userType), eq(notificationPreferences.userId, userId)));
  } else {
    await db.insert(notificationPreferences).values({ userType, userId, ...values });
  }
}

/** هل يرغب المستخدم بتلقي هذا النوع من الإشعارات؟ */
async function wantsKind(userType: PushUserType, userId: number, kind?: PushKind): Promise<boolean> {
  const prefs = await getNotificationPrefs(userType, userId);
  return prefs[kind ?? "general"];
}

/** فلترة قائمة مستخدمين حسب رغبتهم في نوع الإشعار — ترجع من يريدونه فقط */
async function filterUsersByKind(
  userType: PushUserType,
  userIds: number[],
  kind?: PushKind,
): Promise<Set<number>> {
  const db = await getDb();
  const wanted = new Set<number>(userIds);
  if (!db || userIds.length === 0) return wanted;
  const k = kind ?? "general";
  const col =
    k === "order"
      ? notificationPreferences.orderEnabled
      : k === "message"
        ? notificationPreferences.messageEnabled
        : k === "instruction"
          ? notificationPreferences.instructionEnabled
          : notificationPreferences.generalEnabled;
  const rows = await db
    .select()
    .from(notificationPreferences)
    .where(and(eq(notificationPreferences.userType, userType), inArray(notificationPreferences.userId, userIds), eq(col, 0)));
  for (const r of rows) wanted.delete(r.userId);
  return wanted;
}

export type PushTargetType = "user" | "all_admins" | "all_drivers" | "all_customers" | "broadcast_all";

type RecipientInfo = { type: PushUserType; id: number; name?: string };

/** تسجيل عملية إرسال في سجل الإشعارات — الفشل هنا لا يعطّل الإرسال */
async function logPushSend(params: {
  payload: PushPayload;
  targetType: PushTargetType;
  targetUserType?: PushUserType;
  targetUserId?: number;
  recipients: RecipientInfo[];
  sent: number;
  failed: number;
}) {
  try {
    const db = await getDb();
    if (!db) return;
    const summary = JSON.stringify(params.recipients.slice(0, 20));
    await db.insert(pushLogs).values({
      title: params.payload.title.slice(0, 255),
      body: params.payload.body.slice(0, 1000),
      kind: params.payload.kind ?? "general",
      targetType: params.targetType,
      targetUserType: params.targetUserType ?? null,
      targetUserId: params.targetUserId ?? null,
      recipientCount: params.recipients.length,
      sentCount: params.sent,
      failedCount: params.failed,
      recipientsSummary: summary.length > 2000 ? summary.slice(0, 2000) : summary,
    });
  } catch (err) {
    console.error("[push] failed to write push log:", err);
  }
}

/**
 * أجهزة Apple: صيغة Declarative Web Push (iOS 18.4 فما فوق) يعرضها النظام بنفسه إن لم يعرضها
 * برنامج الخدمة sw.js. الحقول الأصلية باقية في المستوى الأعلى للإصدارات الأقدم.
 */
export function pushMessageFor(endpoint: string, payload: PushPayload): string {
  if (!endpoint.startsWith("https://web.push.apple.com/")) return JSON.stringify(payload);
  return JSON.stringify({
    ...payload,
    web_push: 8030,
    mutable: true,
    notification: {
      title: payload.title,
      body: payload.body,
      navigate: new URL(payload.url || "/", PUBLIC_APP_URL).toString(),
      dir: "rtl",
      lang: "ar",
      tag: payload.tag,
      silent: payload.alarm === "done",
      mutable: true,
      data: payload,
    },
  });
}

/** الهاتف يؤكد أنه عرض الإشعار (يستدعيها sw.js). */
export async function markPushShown(endpoint: string) {
  const db = await getDb();
  await db?.update(pushSubscriptions).set({ lastShownAt: new Date() }).where(eq(pushSubscriptions.endpoint, endpoint));
}

async function sendToRows(
  rows: { endpoint: string; p256dh: string; auth: string }[],
  payload: PushPayload,
  ttl = 3600,
): Promise<{ sent: number; failed: number }> {
  const publicKey = await ensureVapid();
  if (!publicKey || rows.length === 0) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  await Promise.allSettled(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          pushMessageFor(row.endpoint, payload),
          { TTL: ttl, urgency: "high" },
        );
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // اشتراك منتهٍ — نظّفه
          await removePushSubscription(row.endpoint).catch(() => {});
        } else {
          // سجّل الفشل للتشخيص (مثل 403 BadJwtToken من آبل)
          const body = (err as { body?: string })?.body;
          console.error(`[push] send failed status=${statusCode} endpoint=${row.endpoint.slice(0, 50)} body=${String(body).slice(0, 120)}`);
        }
      }
    }),
  );
  return { sent, failed };
}

/** إرسال إشعار push لكل أجهزة مستخدم محدد */
export async function sendPushToUser(userType: PushUserType, userId: number, payload: PushPayload) {
  const db = await getDb();
  if (!db) return;
  if (!(await wantsKind(userType, userId, payload.kind))) return;
  const rows = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userType, userType), eq(pushSubscriptions.userId, userId)));
  if (rows.length === 0) return;
  const { sent, failed } = await sendToRows(rows, payload);
  await logPushSend({
    payload,
    targetType: "user",
    targetUserType: userType,
    targetUserId: userId,
    recipients: [{ type: userType, id: userId }],
    sent,
    failed,
  });
}

/** إرسال إشعار push لجميع حسابات الإدارة المشتركة */
export async function sendPushToAllAdmins(payload: PushPayload) {
  const db = await getDb();
  if (!db) return;
  const rows = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userType, "admin"));
  const wanted = await filterUsersByKind("admin", Array.from(new Set(rows.map((r) => r.userId))), payload.kind);
  const targetRows = rows.filter((r) => wanted.has(r.userId));
  if (targetRows.length === 0) return;
  const { sent, failed } = await sendToRows(targetRows, payload);
  await logPushSend({
    payload,
    targetType: "all_admins",
    recipients: Array.from(new Set(targetRows.map((r) => r.userId))).map((id) => ({ type: "admin" as const, id })),
    sent,
    failed,
  });
}

/** إرسال إشعار push لجميع المندوبين المشتركين (أو قائمة محددة) */
export async function sendPushToDrivers(payload: PushPayload, driverIds?: number[], options: { ttl?: number; log?: boolean } = {}) {
  const db = await getDb();
  if (!db) return;
  const where =
    driverIds && driverIds.length > 0
      ? and(eq(pushSubscriptions.userType, "driver"), inArray(pushSubscriptions.userId, driverIds))
      : eq(pushSubscriptions.userType, "driver");
  const rows = await db.select().from(pushSubscriptions).where(where);
  const wanted = await filterUsersByKind("driver", Array.from(new Set(rows.map((r) => r.userId))), payload.kind);
  const targetRows = rows.filter((r) => wanted.has(r.userId));
  if (targetRows.length === 0) return;
  const { sent, failed } = await sendToRows(targetRows, payload, options.ttl);
  if (options.log === false) return;
  await logPushSend({
    payload,
    targetType: "all_drivers",
    recipients: Array.from(new Set(targetRows.map((r) => r.userId))).map((id) => ({ type: "driver" as const, id })),
    sent,
    failed,
  });
}

/** إرسال إشعار push لكل أجهزة عميل محدد (اختصار لـ sendPushToUser بنوع customer) */
export async function sendPushToCustomer(customerId: number, payload: PushPayload) {
  await sendPushToUser("customer", customerId, payload);
}

/** للاختبارات: جلب اشتراكات مستخدم */
export async function getSubscriptionsForUser(userType: PushUserType, userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userType, userType), eq(pushSubscriptions.userId, userId)));
}

/** للوحة الإدارة: جلب جميع الاشتراكات (كل الأدوار والأجهزة) */
export async function getAllSubscriptions() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(pushSubscriptions);
}

/**
 * بث إشعار جماعي مخصص من الإدارة لجميع العملاء أو المناديب أو الجميع.
 * يتجاوز فلترة التفضيلات لأن الإدارة هي المُرسِل القاصد (kind=general افتراضياً).
 * يعيد إحصاءات الإرسال ويسجّلها في سجل الإشعارات.
 */
export async function broadcastPush(params: {
  audience: "customers" | "drivers" | "all";
  title: string;
  body: string;
  url?: string;
}): Promise<{ recipients: number; devices: number; sent: number; failed: number }> {
  const db = await getDb();
  if (!db) return { recipients: 0, devices: 0, sent: 0, failed: 0 };
  const payload: PushPayload = {
    title: params.title,
    body: params.body,
    url: params.url ?? "/",
    kind: "general",
    tag: `broadcast-${Date.now()}`,
  };
  const where =
    params.audience === "customers"
      ? eq(pushSubscriptions.userType, "customer")
      : params.audience === "drivers"
        ? eq(pushSubscriptions.userType, "driver")
        : inArray(pushSubscriptions.userType, ["customer", "driver"]);
  const rows = await db.select().from(pushSubscriptions).where(where);
  const { sent, failed } = await sendToRows(rows, payload);
  const uniqueUsers = new Map<string, RecipientInfo>();
  for (const r of rows) {
    uniqueUsers.set(`${r.userType}:${r.userId}`, { type: r.userType as PushUserType, id: r.userId });
  }
  const recipients = Array.from(uniqueUsers.values());
  await logPushSend({
    payload,
    targetType:
      params.audience === "customers"
        ? "all_customers"
        : params.audience === "drivers"
          ? "all_drivers"
          : "broadcast_all",
    recipients,
    sent,
    failed,
  });
  return { recipients: recipients.length, devices: rows.length, sent, failed };
}

/** للوحة الإدارة: جلب سجل الإشعارات المرسلة مع ترقيم صفحات */
export async function listPushLogs(params: { page: number; pageSize: number }) {
  const db = await getDb();
  if (!db) return { logs: [], total: 0 };
  const offset = (params.page - 1) * params.pageSize;
  const [logs, countRows] = await Promise.all([
    db.select().from(pushLogs).orderBy(desc(pushLogs.id)).limit(params.pageSize).offset(offset),
    db.select({ count: sql<number>`COUNT(*)` }).from(pushLogs),
  ]);
  return { logs, total: Number(countRows[0]?.count ?? 0) };
}

/** للاختبارات: حذف سجلات إشعارات بعناوين محددة */
export async function deletePushLogsByTitle(title: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(pushLogs).where(eq(pushLogs.title, title));
}

/** إرسال إشعار تجريبي لجميع أجهزة مستخدم محدد — للتحقق الذاتي من وصول الإشعارات الخارجية */
export async function sendTestPush(userType: PushUserType, userId: number): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  if (!db) return { sent: 0, failed: 0 };
  const publicKey = await ensureVapid();
  if (!publicKey) return { sent: 0, failed: 0 };
  const rows = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userType, userType), eq(pushSubscriptions.userId, userId)));
  return sendToRows(rows, {
    title: "إشعار تجريبي ✅",
    body: "الإشعارات الخارجية تعمل على هذا الجهاز — ستصلك التنبيهات حتى مع إغلاق التطبيق",
    url: "/",
    kind: "general",
    tag: "test-push",
  }, 600);
}
