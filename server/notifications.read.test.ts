import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";

// اختبارات تدفق "تمت القراءة" للتعليمات: إنشاء إشعار تعليمات لمندوب،
// تسجيل قراءته (isRead + readAt)، وظهوره في سجل التعليمات مع الحالة الصحيحة

const suffix = `T${Date.now().toString().slice(-6)}`;
const createdDriverIds: number[] = [];
const createdNotificationIds: number[] = [];

async function createTestDriver(name: string) {
  const id = await db.createDriver({
    name,
    phone: `999${Math.floor(Math.random() * 9000000 + 1000000)}`,
    username: `test_read_${suffix}_${Math.random().toString(36).slice(2, 6)}`,
    passwordHash: "x".repeat(20),
    isActive: true,
  });
  createdDriverIds.push(id);
  return id;
}

async function createInstruction(driverId: number, title: string, body: string) {
  await db.createNotification({
    title,
    body,
    targetType: "driver",
    targetId: driverId,
    orderId: null,
  });
  const list = await db.getNotificationsForDriver(driverId, 10);
  const notif = list.find((n) => n.body === body);
  if (notif) createdNotificationIds.push(notif.id);
  return notif;
}

afterAll(async () => {
  // تنظيف بيانات الاختبار
  for (const nid of createdNotificationIds) {
    await db.deleteNotificationById(nid);
  }
  for (const id of createdDriverIds) {
    await db.deleteDriverById(id);
  }
});

describe("driver notifications read flow", () => {
  it("creates an instruction, lists it for the driver, and marks it read with readAt", async () => {
    const driverId = await createTestDriver(`مندوب اختبار قراءة ${suffix}`);
    const notif = await createInstruction(
      driverId,
      "تعليمات من الإدارة",
      `يرجى التوجه للفرع فوراً ${suffix}`
    );
    expect(notif).toBeDefined();
    expect(notif!.isRead).toBe(false);
    expect(notif!.readAt).toBeNull();

    // يظهر في سجل التعليمات كغير مقروء
    const logBefore = await db.getInstructionNotifications(100);
    const entryBefore = logBefore.find((n) => n.id === notif!.id);
    expect(entryBefore).toBeDefined();
    expect(entryBefore!.isRead).toBe(false);

    // تسجيل القراءة
    const ok = await db.markDriverNotificationRead(notif!.id, driverId);
    expect(ok).toBe(true);

    const after = await db.getNotificationsForDriver(driverId, 10);
    const read = after.find((n) => n.id === notif!.id);
    expect(read!.isRead).toBe(true);
    expect(read!.readAt).not.toBeNull();

    // يظهر في السجل كمقروء مع وقت القراءة
    const logAfter = await db.getInstructionNotifications(100);
    const entryAfter = logAfter.find((n) => n.id === notif!.id);
    expect(entryAfter!.isRead).toBe(true);
    expect(entryAfter!.readAt).not.toBeNull();
  });

  it("rejects marking a notification that belongs to another driver", async () => {
    const driverA = await createTestDriver(`مندوب اختبار أ ${suffix}`);
    const driverB = await createTestDriver(`مندوب اختبار ب ${suffix}`);
    const notif = await createInstruction(
      driverA,
      "تعليمات من المشرف اختبار",
      `تعليمات خاصة بالمندوب أ ${suffix}`
    );
    expect(notif).toBeDefined();

    // محاولة تسجيل القراءة من مندوب آخر يجب أن تفشل
    const ok = await db.markDriverNotificationRead(notif!.id, driverB);
    expect(ok).toBe(false);

    const still = await db.getNotificationsForDriver(driverA, 10);
    expect(still.find((n) => n.id === notif!.id)!.isRead).toBe(false);
  });

  it("does not list other drivers' notifications", async () => {
    const driverA = await createTestDriver(`مندوب اختبار ج ${suffix}`);
    const driverB = await createTestDriver(`مندوب اختبار د ${suffix}`);
    await createInstruction(driverA, "تعليمات من الإدارة", `رسالة للمندوب ج فقط ${suffix}`);

    const listB = await db.getNotificationsForDriver(driverB, 20);
    expect(listB.find((n) => n.body.includes(`ج فقط ${suffix}`))).toBeUndefined();
  });
});

describe("driver instruction quick reply", () => {
  it("saves the reply, implies read, and shows it in the instructions log", async () => {
    const driverId = await createTestDriver(`مندوب اختبار رد ${suffix}`);
    const notif = await createInstruction(
      driverId,
      "تعليمات من المشرف اختبار",
      `توجه للعميل في المنامة ${suffix}`
    );
    expect(notif).toBeDefined();
    expect(notif!.reply).toBeNull();

    const ok = await db.saveDriverNotificationReply(notif!.id, driverId, `تم الاستلام، أنا في الطريق ${suffix}`);
    expect(ok).toBe(true);

    const after = await db.getNotificationsForDriver(driverId, 10);
    const replied = after.find((n) => n.id === notif!.id);
    expect(replied!.reply).toContain("أنا في الطريق");
    expect(replied!.repliedAt).not.toBeNull();
    // الرد يسجل القراءة ضمنياً
    expect(replied!.isRead).toBe(true);
    expect(replied!.readAt).not.toBeNull();

    // يظهر الرد في سجل التعليمات للمشرف/الإدارة
    const log = await db.getInstructionNotifications(100);
    const entry = log.find((n) => n.id === notif!.id);
    expect(entry!.reply).toContain("أنا في الطريق");
  });

  it("rejects a reply from a driver who does not own the notification", async () => {
    const driverA = await createTestDriver(`مندوب اختبار رد أ ${suffix}`);
    const driverB = await createTestDriver(`مندوب اختبار رد ب ${suffix}`);
    const notif = await createInstruction(
      driverA,
      "تعليمات من الإدارة",
      `تعليمات للمندوب أ للرد ${suffix}`
    );
    expect(notif).toBeDefined();

    const ok = await db.saveDriverNotificationReply(notif!.id, driverB, "رد غير مصرح");
    expect(ok).toBe(false);

    const still = await db.getNotificationsForDriver(driverA, 10);
    expect(still.find((n) => n.id === notif!.id)!.reply).toBeNull();
  });
});
