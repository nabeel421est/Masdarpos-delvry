// وحدة إشعارات Web Push — إرسال إشعارات مرئية/صوتية إلى الشاشة الرئيسية للهاتف
// تُولِّد مفاتيح VAPID مرة واحدة وتخزنها في appSettings، وتدير الاشتراكات والإرسال
import webpush from "web-push";
import { eq, and, inArray } from "drizzle-orm";
import { pushSubscriptions, appSettings } from "../drizzle/schema";
import { getDb } from "./db";

const VAPID_SETTING_KEY = "vapid_keys";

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
      webpush.setVapidDetails("mailto:admin@delivery.local", keys.publicKey, keys.privateKey);
      vapidPublicKeyCache = keys.publicKey;
      return keys.publicKey;
    })();
  }
  return vapidInitPromise;
}

export type PushUserType = "admin" | "driver";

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
        }
      }
    }),
  );
}

/** إرسال إشعار push لكل أجهزة مستخدم محدد */
export async function sendPushToUser(userType: PushUserType, userId: number, payload: PushPayload) {
  const db = await getDb();
  if (!db) return;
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
  await sendToRows(rows, payload);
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
  await sendToRows(rows, payload);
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
