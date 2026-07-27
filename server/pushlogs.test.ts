// اختبارات سجل الإشعارات المرسلة + البث الجماعي + تجديد الاشتراك
import { describe, it, expect, afterAll } from "vitest";
import {
  savePushSubscription,
  removePushSubscription,
  renewPushSubscription,
  broadcastPush,
  listPushLogs,
  deletePushLogsByTitle,
  getSubscriptionsForUser,
} from "./push";

const TEST_ENDPOINT_OLD = "https://test.push.local/pushlogs-old-endpoint-001";
const TEST_ENDPOINT_NEW = "https://test.push.local/pushlogs-new-endpoint-001";
const TEST_BROADCAST_TITLE = "TST بث اختباري — لا يُعتد به";

afterAll(async () => {
  await removePushSubscription(TEST_ENDPOINT_OLD).catch(() => {});
  await removePushSubscription(TEST_ENDPOINT_NEW).catch(() => {});
  await deletePushLogsByTitle(TEST_BROADCAST_TITLE).catch(() => {});
});

describe("تجديد اشتراك push (pushsubscriptionchange)", () => {
  it("يستبدل endpoint القديم بالجديد لنفس المستخدم", async () => {
    await savePushSubscription({
      userType: "driver",
      userId: 999999,
      endpoint: TEST_ENDPOINT_OLD,
      p256dh: "old-p256dh",
      auth: "old-auth",
    });
    const renewed = await renewPushSubscription({
      oldEndpoint: TEST_ENDPOINT_OLD,
      endpoint: TEST_ENDPOINT_NEW,
      p256dh: "new-p256dh",
      auth: "new-auth",
    });
    expect(renewed).toBe(true);
    const subs = await getSubscriptionsForUser("driver", 999999);
    const endpoints = subs.map((s) => s.endpoint);
    expect(endpoints).toContain(TEST_ENDPOINT_NEW);
    expect(endpoints).not.toContain(TEST_ENDPOINT_OLD);
    const renewedSub = subs.find((s) => s.endpoint === TEST_ENDPOINT_NEW);
    expect(renewedSub?.p256dh).toBe("new-p256dh");
    expect(renewedSub?.auth).toBe("new-auth");
  });

  it("يرفض التجديد لاشتراك غير موجود", async () => {
    const renewed = await renewPushSubscription({
      oldEndpoint: "https://test.push.local/does-not-exist-xyz",
      endpoint: "https://test.push.local/whatever-xyz",
      p256dh: "k",
      auth: "a",
    });
    expect(renewed).toBe(false);
  });
});

describe("البث الجماعي وسجل الإشعارات", () => {
  it("broadcastPush يستهدف أجهزة الفئة ويسجل النتيجة في push_logs", async () => {
    // اشتراك مندوب تجريبي (endpoint وهمي — سيفشل الإرسال الفعلي وهذا متوقع ومسجّل)
    await savePushSubscription({
      userType: "driver",
      userId: 999999,
      endpoint: TEST_ENDPOINT_NEW,
      p256dh: "new-p256dh",
      auth: "new-auth",
    });
    const result = await broadcastPush({
      audience: "drivers",
      title: TEST_BROADCAST_TITLE,
      body: "نص اختباري للبث الجماعي",
    });
    expect(result.devices).toBeGreaterThanOrEqual(1);
    expect(result.recipients).toBeGreaterThanOrEqual(1);
    expect(result.sent + result.failed).toBe(result.devices);
    // تحقق من تسجيل العملية في السجل
    const { logs, total } = await listPushLogs({ page: 1, pageSize: 10 });
    expect(total).toBeGreaterThanOrEqual(1);
    const logged = logs.find((l) => l.title === TEST_BROADCAST_TITLE);
    expect(logged).toBeTruthy();
    expect(logged?.targetType).toBe("all_drivers");
    expect(logged?.kind).toBe("general");
    expect((logged?.sentCount ?? 0) + (logged?.failedCount ?? 0)).toBe(result.devices);
    const recipients = JSON.parse(logged?.recipientsSummary ?? "[]");
    expect(recipients.some((r: { type: string; id: number }) => r.type === "driver" && r.id === 999999)).toBe(true);
  });

  it("listPushLogs يرقم الصفحات ويرتب تنازلياً", async () => {
    const { logs } = await listPushLogs({ page: 1, pageSize: 5 });
    expect(logs.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < logs.length; i++) {
      expect(logs[i - 1].id).toBeGreaterThan(logs[i].id);
    }
  });
});
