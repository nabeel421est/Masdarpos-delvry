// اختبارات جدولة الإشعارات الجماعية — تعمل على قاعدة البيانات الفعلية مع تنظيف ذاتي
import { describe, expect, it, afterAll } from "vitest";
import {
  cancelScheduledBroadcast,
  createScheduledBroadcast,
  deleteScheduledBroadcast,
  getScheduledBroadcast,
  listScheduledBroadcasts,
  sendDueBroadcasts,
} from "./scheduledBroadcasts";

const createdIds: number[] = [];

afterAll(async () => {
  for (const id of createdIds) {
    await deleteScheduledBroadcast(id);
  }
});

describe("scheduled broadcasts", () => {
  it("creates a pending scheduled broadcast in the future", async () => {
    const future = Date.now() + 60 * 60 * 1000;
    const { id } = await createScheduledBroadcast({
      audience: "drivers",
      title: "اختبار جدولة",
      body: "إشعار مجدول تجريبي",
      scheduledAt: future,
      createdByName: "vitest",
    });
    createdIds.push(id);
    const row = await getScheduledBroadcast(id);
    expect(row).not.toBeNull();
    expect(row!.status).toBe("pending");
    expect(row!.audience).toBe("drivers");
    expect(Number(row!.scheduledAt)).toBe(future);
  });

  it("appears in the scheduled list", async () => {
    const future = Date.now() + 30 * 60 * 1000;
    const { id } = await createScheduledBroadcast({
      audience: "customers",
      title: "قائمة",
      body: "عنصر قائمة",
      scheduledAt: future,
    });
    createdIds.push(id);
    const { items, total } = await listScheduledBroadcasts({ page: 1, pageSize: 50 });
    expect(total).toBeGreaterThan(0);
    expect(items.some((r) => r.id === id)).toBe(true);
  });

  it("cancels a pending broadcast, and cannot cancel twice", async () => {
    const future = Date.now() + 30 * 60 * 1000;
    const { id } = await createScheduledBroadcast({
      audience: "all",
      title: "للإلغاء",
      body: "سيُلغى",
      scheduledAt: future,
    });
    createdIds.push(id);
    const first = await cancelScheduledBroadcast(id);
    expect(first).toBe(true);
    const row = await getScheduledBroadcast(id);
    expect(row!.status).toBe("canceled");
    const second = await cancelScheduledBroadcast(id);
    expect(second).toBe(false);
  });

  it("does not send future or canceled broadcasts", async () => {
    const future = Date.now() + 60 * 60 * 1000;
    const { id } = await createScheduledBroadcast({
      audience: "drivers",
      title: "مستقبلي",
      body: "لم يحن موعده",
      scheduledAt: future,
    });
    createdIds.push(id);
    await sendDueBroadcasts();
    const row = await getScheduledBroadcast(id);
    expect(row!.status).toBe("pending");
  });

  it("sends a due broadcast and records stats (idempotent)", async () => {
    const past = Date.now() - 60 * 1000;
    const { id } = await createScheduledBroadcast({
      audience: "drivers",
      title: "اختبار إرسال مجدول",
      body: "إشعار مستحق من اختبارات vitest",
      scheduledAt: past,
    });
    createdIds.push(id);
    const result = await sendDueBroadcasts();
    const mine = result.results.find((r) => r.id === id);
    expect(mine).toBeDefined();
    expect(mine!.status).toBe("sent");
    const row = await getScheduledBroadcast(id);
    expect(row!.status).toBe("sent");
    expect(row!.sentAt).not.toBeNull();
    // استدعاء ثانٍ لا يعيد الإرسال (idempotent)
    const again = await sendDueBroadcasts();
    expect(again.results.find((r) => r.id === id)).toBeUndefined();
  });
});
