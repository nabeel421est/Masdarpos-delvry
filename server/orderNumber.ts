import { desc, like } from "drizzle-orm";
import { getDb } from "./db";
import { orders } from "../drizzle/schema";

/**
 * نظام ترقيم الطلبات:
 * - الطلبات الحقيقية:   ORD-000000001 (بادئة ORD- + 9 أرقام تسلسلية)
 * - الطلبات التجريبية:  TST-00000001  (بادئة TST- + 8 أرقام تسلسلية)
 * التجريبية تُنشأ من الاختبارات الآلية فقط ويمكن تنظيفها من قاعدة
 * البيانات بأمان عبر حذف كل طلب يبدأ رقمه بـ TST-.
 */

export const REAL_ORDER_PREFIX = "ORD-";
export const TEST_ORDER_PREFIX = "TST-";
const REAL_PAD = 9;
const TEST_PAD = 8;

function extractSeq(orderNumber: string, prefix: string): number {
  const raw = orderNumber.slice(prefix.length);
  // نتجاهل الأرقام القديمة غير الرقمية بالكامل (صيغة base36 السابقة)
  if (!/^\d+$/.test(raw)) return 0;
  return parseInt(raw, 10);
}

async function nextSequence(prefix: string): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // نجلب آخر مجموعة أرقام بنفس البادئة ونحسب أعلى تسلسل رقمي فعلي
  const rows = await db
    .select({ orderNumber: orders.orderNumber })
    .from(orders)
    .where(like(orders.orderNumber, `${prefix}%`))
    .orderBy(desc(orders.id))
    .limit(500);
  let max = 0;
  for (const r of rows) {
    const n = extractSeq(r.orderNumber, prefix);
    if (n > max) max = n;
  }
  return max + 1;
}

export function formatOrderNumber(seq: number, isTest = false): string {
  return isTest
    ? `${TEST_ORDER_PREFIX}${String(seq).padStart(TEST_PAD, "0")}`
    : `${REAL_ORDER_PREFIX}${String(seq).padStart(REAL_PAD, "0")}`;
}

/**
 * يولّد رقم الطلب التالي. عند التعارض (سباق بين طلبين متزامنين) على
 * القيد الفريد يعيد المستدعي المحاولة برقم أعلى عبر `attempt`.
 * داخل بيئة الاختبارات (vitest) تُولَّد أرقام TST- تلقائياً حتى تكون
 * جميع طلبات الاختبارات تجريبية قابلة للتنظيف من قاعدة البيانات.
 */
export async function generateOrderNumber(
  isTest = false,
  attempt = 0,
): Promise<string> {
  const testMode = isTest || process.env.VITEST === "true" || !!process.env.VITEST_WORKER_ID;
  const seq = (await nextSequence(testMode ? TEST_ORDER_PREFIX : REAL_ORDER_PREFIX)) + attempt;
  return formatOrderNumber(seq, testMode);
}
