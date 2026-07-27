// وحدة إشعارات Web Push — إرسال إشعارات مرئية/صوتية إلى الشاشة الرئيسية للهاتف
// تُولِّد مفاتيح VAPID مرة واحدة وتخزنها في appSettings، وتدير الاشتراكات والإرسال
import webpush from "web-push";
import { eq, and, inArray } from "drizzle-orm";
import { pushSubscriptions, appSettings, notificationPreferences } from "../drizzle/schema";
import { getDb } from "./db";

const VAPID_SETTING_KEY = "vapid_keys";

// آبل (web.push.apple.com) ترفض subject بنطاق غير حقيقي مثل mailto:*.local وتعيد 403 BadJwtToken
// لذا نستخدم رابط https للموقع المنشور — مقبول لدى آبل وجوجل وموزيلا وWNS
const VAPID_SUBJECT = "https://delivdash-fptcqsw5.manus.space";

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

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** نوع الحدث لتخصيص الصوت: order | message | instruction | general */
  kind?: "order" | "message" | "instruction" | "general";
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

async function sendToRows(
  rows: { endpoint: string; p256dh: string; auth: string }[],
  payload: PushPayload,
) {
  const publicKey = await ensureVapid();
  if (!publicKey || rows.length === 0) return;
  const json = JSON.stringify(payload);
  await Promise.allSettled(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          json,
          { TTL: 3600, urgency: "high" },
        );
      } catch (err: unknown) {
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
  await sendToRows(rows, payload);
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
  await sendToRows(rows.filter((r) => wanted.has(r.userId)), payload);
}

/** إرسال إشعار push لجميع المندوبين المشتركين (أو قائمة محددة) */
export async function sendPushToDrivers(payload: PushPayload, driverIds?: number[]) {
  const db = await getDb();
  if (!db) return;
  const where =
    driverIds && driverIds.length > 0
      ? and(eq(pushSubscriptions.userType, "driver"), inArray(pushSubscriptions.userId, driverIds))
      : eq(pushSubscriptions.userType, "driver");
  const rows = await db.select().from(pushSubscriptions).where(where);
  const wanted = await filterUsersByKind("driver", Array.from(new Set(rows.map((r) => r.userId))), payload.kind);
  await sendToRows(rows.filter((r) => wanted.has(r.userId)), payload);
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
  const json = JSON.stringify({
    title: "إشعار تجريبي ✅",
    body: "الإشعارات الخارجية تعمل على هذا الجهاز — ستصلك التنبيهات حتى مع إغلاق التطبيق",
    url: "/",
    kind: "general",
    tag: "test-push",
  } satisfies PushPayload);
  let sent = 0;
  let failed = 0;
  await Promise.allSettled(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          json,
          { TTL: 600, urgency: "high" },
        );
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await removePushSubscription(row.endpoint).catch(() => {});
        }
      }
    }),
  );
  return { sent, failed };
}
