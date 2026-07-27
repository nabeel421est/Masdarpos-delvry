import { afterAll, describe, expect, it } from "vitest";
import {
  ensureVapid,
  getAllSubscriptions,
  getNotificationPrefs,
  getSubscriptionsForUser,
  removePushSubscription,
  savePushSubscription,
  setNotificationPrefs,
} from "./push";
import { and, eq } from "drizzle-orm";
import { notificationPreferences } from "../drizzle/schema";
import { getDb } from "./db";

// اختبارات وحدة إشعارات Web Push: مفاتيح VAPID + دورة حياة الاشتراك
const suffix = `P${Date.now().toString().slice(-6)}`;
const testEndpoint = `https://push.test.local/ep/${suffix}`;
const testEndpoint2 = `https://push.test.local/ep2/${suffix}`;
const testEndpointCustomer = `https://push.test.local/ep3/${suffix}`;
const TEST_USER_ID = 987654; // معرف وهمي لا يصادم بيانات حقيقية

afterAll(async () => {
  await removePushSubscription(testEndpoint);
  await removePushSubscription(testEndpoint2);
  await removePushSubscription(testEndpointCustomer);
  // تنظيف تفضيلات الاختبار
  const db = await getDb();
  if (db) {
    await db
      .delete(notificationPreferences)
      .where(and(eq(notificationPreferences.userId, TEST_USER_ID), eq(notificationPreferences.userType, "driver")));
    await db
      .delete(notificationPreferences)
      .where(and(eq(notificationPreferences.userId, TEST_USER_ID), eq(notificationPreferences.userType, "admin")));
    await db
      .delete(notificationPreferences)
      .where(
        and(eq(notificationPreferences.userId, TEST_USER_ID), eq(notificationPreferences.userType, "customer")),
      );
  }
});

describe("web push subscriptions", () => {
  it("generates and persists a VAPID public key", async () => {
    const key1 = await ensureVapid();
    expect(key1).toBeTruthy();
    expect(typeof key1).toBe("string");
    expect((key1 as string).length).toBeGreaterThan(40);
    // استدعاء ثانٍ يعيد نفس المفتاح (مخزّن)
    const key2 = await ensureVapid();
    expect(key2).toBe(key1);
  });

  it("saves a driver subscription and retrieves it", async () => {
    await savePushSubscription({
      userType: "driver",
      userId: TEST_USER_ID,
      endpoint: testEndpoint,
      p256dh: "test-p256dh-key",
      auth: "test-auth",
    });
    const subs = await getSubscriptionsForUser("driver", TEST_USER_ID);
    const found = subs.find((s) => s.endpoint === testEndpoint);
    expect(found).toBeTruthy();
    expect(found?.p256dh).toBe("test-p256dh-key");
  });

  it("updates owner when the same endpoint subscribes with a different role", async () => {
    // نفس الجهاز (endpoint) يسجل كإدارة — يجب أن ينتقل الاشتراك للدور الجديد
    await savePushSubscription({
      userType: "admin",
      userId: TEST_USER_ID,
      endpoint: testEndpoint,
      p256dh: "updated-p256dh",
      auth: "updated-auth",
    });
    const driverSubs = await getSubscriptionsForUser("driver", TEST_USER_ID);
    expect(driverSubs.find((s) => s.endpoint === testEndpoint)).toBeFalsy();
    const adminSubs = await getSubscriptionsForUser("admin", TEST_USER_ID);
    const found = adminSubs.find((s) => s.endpoint === testEndpoint);
    expect(found).toBeTruthy();
    expect(found?.p256dh).toBe("updated-p256dh");
  });

  it("supports multiple devices per user and removes one endpoint only", async () => {
    await savePushSubscription({
      userType: "admin",
      userId: TEST_USER_ID,
      endpoint: testEndpoint2,
      p256dh: "second-device",
      auth: "second-auth",
    });
    let subs = await getSubscriptionsForUser("admin", TEST_USER_ID);
    expect(subs.length).toBeGreaterThanOrEqual(2);
    await removePushSubscription(testEndpoint);
    subs = await getSubscriptionsForUser("admin", TEST_USER_ID);
    expect(subs.find((s) => s.endpoint === testEndpoint)).toBeFalsy();
    expect(subs.find((s) => s.endpoint === testEndpoint2)).toBeTruthy();
  });

  it("lists all subscriptions including the test device (devices page contract)", async () => {
    const all = await getAllSubscriptions();
    const found = all.find((s) => s.endpoint === testEndpoint2);
    expect(found).toBeTruthy();
    expect(found?.userType).toBe("admin");
    expect(found?.userId).toBe(TEST_USER_ID);
    expect(found?.createdAt).toBeTruthy();
  });

  it("removes a device by endpoint (admin unsubscribe contract)", async () => {
    await removePushSubscription(testEndpoint2);
    const all = await getAllSubscriptions();
    expect(all.find((s) => s.endpoint === testEndpoint2)).toBeFalsy();
  });
});

describe("notification preferences", () => {
  it("defaults to all kinds enabled when no row exists", async () => {
    const prefs = await getNotificationPrefs("driver", TEST_USER_ID);
    expect(prefs).toEqual({ order: true, message: true, instruction: true, general: true });
  });

  it("saves preferences and retrieves them (insert)", async () => {
    await setNotificationPrefs("driver", TEST_USER_ID, {
      order: true,
      message: false,
      instruction: true,
      general: false,
    });
    const prefs = await getNotificationPrefs("driver", TEST_USER_ID);
    expect(prefs).toEqual({ order: true, message: false, instruction: true, general: false });
  });

  it("updates existing preferences (upsert)", async () => {
    await setNotificationPrefs("driver", TEST_USER_ID, {
      order: false,
      message: true,
      instruction: false,
      general: true,
    });
    const prefs = await getNotificationPrefs("driver", TEST_USER_ID);
    expect(prefs).toEqual({ order: false, message: true, instruction: false, general: true });
    // صف واحد فقط لهذا المستخدم (لا تكرار)
    const db = await getDb();
    if (db) {
      const rows = await db
        .select()
        .from(notificationPreferences)
        .where(and(eq(notificationPreferences.userId, TEST_USER_ID), eq(notificationPreferences.userType, "driver")));
      expect(rows.length).toBe(1);
    }
  });

  it("keeps preferences isolated per userType", async () => {
    // نفس المعرف بدور إدارة — يجب أن يبقى افتراضياً كاملاً
    const adminPrefs = await getNotificationPrefs("admin", TEST_USER_ID);
    expect(adminPrefs).toEqual({ order: true, message: true, instruction: true, general: true });
  });
});

describe("customer push subscriptions", () => {
  it("saves a customer subscription and retrieves it", async () => {
    await savePushSubscription({
      userType: "customer",
      userId: TEST_USER_ID,
      endpoint: testEndpointCustomer,
      p256dh: "cust-p256dh",
      auth: "cust-auth",
    });
    const subs = await getSubscriptionsForUser("customer", TEST_USER_ID);
    const found = subs.find((s) => s.endpoint === testEndpointCustomer);
    expect(found).toBeTruthy();
    expect(found?.p256dh).toBe("cust-p256dh");
  });

  it("customer subscriptions appear in the global device list with customer role", async () => {
    const all = await getAllSubscriptions();
    const found = all.find((s) => s.endpoint === testEndpointCustomer);
    expect(found).toBeTruthy();
    expect(found?.userType).toBe("customer");
  });

  it("saves and reads customer notification preferences", async () => {
    await setNotificationPrefs("customer", TEST_USER_ID, {
      order: true,
      message: false,
      instruction: false,
      general: true,
    });
    const prefs = await getNotificationPrefs("customer", TEST_USER_ID);
    expect(prefs).toEqual({ order: true, message: false, instruction: false, general: true });
  });

  it("removes the customer device by endpoint", async () => {
    await removePushSubscription(testEndpointCustomer);
    const subs = await getSubscriptionsForUser("customer", TEST_USER_ID);
    expect(subs.find((s) => s.endpoint === testEndpointCustomer)).toBeFalsy();
  });
});
