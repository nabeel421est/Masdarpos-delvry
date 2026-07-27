import { describe, expect, it, afterAll } from "vitest";
import * as db from "./db";

// اختبارات المحادثة المستمرة بين الإدارة/المشرف والمندوب:
// إرسال رسائل متعددة من الطرفين، الترتيب الزمني، تسجيل القراءة لكل طرف، والعدّادات

const suffix = `C${Date.now().toString().slice(-6)}`;
const createdDriverIds: number[] = [];

async function createTestDriver(name: string) {
  const id = await db.createDriver({
    name,
    phone: `998${Math.floor(Math.random() * 9000000 + 1000000)}`,
    username: `test_chat_${suffix}_${Math.random().toString(36).slice(2, 6)}`,
    passwordHash: "x".repeat(20),
    isActive: true,
  });
  createdDriverIds.push(id);
  return id;
}

afterAll(async () => {
  for (const id of createdDriverIds) {
    await db.deleteConversationForDriver(id);
    await db.deleteDriverById(id);
  }
});

describe("conversation chat flow", () => {
  it("exchanges multiple messages between admin/supervisor and driver in order", async () => {
    const driverId = await createTestDriver(`مندوب اختبار محادثة ${suffix}`);

    await db.createConversationMessage({
      driverId,
      senderType: "admin",
      senderId: null,
      senderName: "الإدارة",
      body: `مرحباً، ما حالة الطلب؟ ${suffix}`,
    });
    await db.createConversationMessage({
      driverId,
      senderType: "driver",
      senderId: driverId,
      senderName: "المندوب",
      body: `في الطريق الآن ${suffix}`,
    });
    await db.createConversationMessage({
      driverId,
      senderType: "supervisor",
      senderId: 999999,
      senderName: "المشرف",
      body: `ممتاز، أبلغنا عند التسليم ${suffix}`,
    });

    const msgs = await db.getConversationMessages(driverId, 100);
    expect(msgs.length).toBe(3);
    // الترتيب تصاعدي حسب الإنشاء
    expect(msgs[0].senderType).toBe("admin");
    expect(msgs[1].senderType).toBe("driver");
    expect(msgs[2].senderType).toBe("supervisor");
    expect(msgs[1].body).toContain("في الطريق");
  });

  it("tracks unread counts per side and marks read correctly", async () => {
    const driverId = await createTestDriver(`مندوب اختبار قراءة محادثة ${suffix}`);

    await db.createConversationMessage({
      driverId,
      senderType: "admin",
      senderId: null,
      senderName: "الإدارة",
      body: `رسالة إدارة 1 ${suffix}`,
    });
    await db.createConversationMessage({
      driverId,
      senderType: "supervisor",
      senderId: 999999,
      senderName: "المشرف",
      body: `رسالة مشرف 1 ${suffix}`,
    });
    await db.createConversationMessage({
      driverId,
      senderType: "driver",
      senderId: driverId,
      senderName: "المندوب",
      body: `رد المندوب ${suffix}`,
    });

    // غير المقروء لدى المندوب = رسالتا الإدارة والمشرف
    expect(await db.countUnreadForDriver(driverId)).toBe(2);

    // ملخصات الإدارة: رسالة المندوب غير مقروءة لدى الطاقم
    const summaries = await db.getConversationSummaries();
    const mine = summaries.find((s) => s.driverId === driverId);
    expect(mine).toBeDefined();
    expect(mine!.unreadFromDriver).toBe(1);

    // المندوب يقرأ رسائل الطاقم
    await db.markConversationRead(driverId, "driver");
    expect(await db.countUnreadForDriver(driverId)).toBe(0);

    // الطاقم يقرأ رسائل المندوب
    await db.markConversationRead(driverId, "staff");
    const summariesAfter = await db.getConversationSummaries();
    const mineAfter = summariesAfter.find((s) => s.driverId === driverId);
    // بعد القراءة إما تختفي من الملخصات أو يصبح العداد صفراً
    expect(mineAfter ? mineAfter.unreadFromDriver : 0).toBe(0);

    // القراءة لا تُعلّم رسائل المرسل نفسه
    const msgs = await db.getConversationMessages(driverId, 100);
    const driverMsg = msgs.find((m) => m.senderType === "driver");
    expect(driverMsg!.isRead).toBe(true);
  });
});
