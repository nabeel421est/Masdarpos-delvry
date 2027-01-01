// وحدة الإشعارات الجماعية المجدولة — تُنشأ من لوحة الإدارة وتُرسل تلقائياً في موعدها
// الإرسال يتم عبر معالج /api/scheduled/sendDueBroadcasts الذي يستدعيه cron دوري (Heartbeat) كل دقيقة
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { scheduledBroadcasts } from "../drizzle/schema";
import { getDb } from "./db";
import { broadcastPush } from "./push";

export type BroadcastAudience = "customers" | "drivers" | "all";

/** جدولة إشعار جماعي جديد لموعد مستقبلي */
export async function createScheduledBroadcast(params: {
  audience: BroadcastAudience;
  title: string;
  body: string;
  scheduledAt: number; // Unix ms UTC
  createdByName?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("database unavailable");
  const result = await db.insert(scheduledBroadcasts).values({
    audience: params.audience,
    title: params.title,
    body: params.body,
    scheduledAt: params.scheduledAt,
    createdByName: params.createdByName ?? null,
    status: "pending",
  }).returning({ insertId: scheduledBroadcasts.id });
  return { id: Number(result[0].insertId) };
}

/** قائمة الإشعارات المجدولة (الأحدث أولاً) مع ترقيم صفحات */
export async function listScheduledBroadcasts(params: { page: number; pageSize: number }) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };
  const offset = (params.page - 1) * params.pageSize;
  const [items, countRows] = await Promise.all([
    db
      .select()
      .from(scheduledBroadcasts)
      .orderBy(desc(scheduledBroadcasts.id))
      .limit(params.pageSize)
      .offset(offset),
    db.select({ count: sql<number>`COUNT(*)` }).from(scheduledBroadcasts),
  ]);
  return { items, total: Number(countRows[0]?.count ?? 0) };
}

/** إلغاء إشعار مجدول — يُلغى فقط ما زال معلّقاً (pending) */
export async function cancelScheduledBroadcast(id: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .update(scheduledBroadcasts)
    .set({ status: "canceled" })
    .where(and(eq(scheduledBroadcasts.id, id), eq(scheduledBroadcasts.status, "pending"))).returning({ insertId: scheduledBroadcasts.id });
  return result.length > 0;
}

/** للاختبارات: حذف إشعار مجدول نهائياً */
export async function deleteScheduledBroadcast(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(scheduledBroadcasts).where(eq(scheduledBroadcasts.id, id));
}

/** للاختبارات: جلب إشعار مجدول بالمعرّف */
export async function getScheduledBroadcast(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(scheduledBroadcasts)
    .where(eq(scheduledBroadcasts.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * إرسال جميع الإشعارات المجدولة المستحقة (scheduledAt <= الآن وحالتها pending).
 * idempotent: يقفل كل صف بتحويله إلى sending بشرط أنه ما زال pending (تحديث ذري)
 * فلا يُرسل الإشعار مرتين حتى لو تزامن استدعاءان.
 */
export async function sendDueBroadcasts(now = Date.now()): Promise<{
  processed: number;
  results: { id: number; status: string; sent?: number; failed?: number }[];
}> {
  const db = await getDb();
  if (!db) return { processed: 0, results: [] };
  const due = await db
    .select()
    .from(scheduledBroadcasts)
    .where(and(eq(scheduledBroadcasts.status, "pending"), lte(scheduledBroadcasts.scheduledAt, now)))
    .limit(20);
  const results: { id: number; status: string; sent?: number; failed?: number }[] = [];
  for (const row of due) {
    // قفل ذري: pending → sending — إن لم يتأثر صف فقد التقطه استدعاء آخر
    const lock = await db
      .update(scheduledBroadcasts)
      .set({ status: "sending" })
      .where(and(eq(scheduledBroadcasts.id, row.id), eq(scheduledBroadcasts.status, "pending"))).returning({ insertId: scheduledBroadcasts.id });
    if (lock.length === 0) continue;
    try {
      const stats = await broadcastPush({
        audience: row.audience,
        title: row.title,
        body: row.body,
      });
      await db
        .update(scheduledBroadcasts)
        .set({
          status: "sent",
          sentAt: Date.now(),
          successCount: stats.sent,
          failedCount: stats.failed,
        })
        .where(eq(scheduledBroadcasts.id, row.id));
      results.push({ id: row.id, status: "sent", sent: stats.sent, failed: stats.failed });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await db
        .update(scheduledBroadcasts)
        .set({ status: "failed", errorMessage: message.slice(0, 500) })
        .where(eq(scheduledBroadcasts.id, row.id));
      results.push({ id: row.id, status: "failed" });
      console.error(`[scheduledBroadcasts] failed to send #${row.id}:`, message);
    }
  }
  return { processed: results.length, results };
}
