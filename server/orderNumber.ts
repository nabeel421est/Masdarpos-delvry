import { desc, like } from "drizzle-orm";
import { getDb } from "./db";
import { orders, posSales } from "../drizzle/schema";

/**
 * نظام ترقيم الطلبات:
 * - الطلبات الحقيقية:   ORD-000000001 (بادئة ORD- + 9 أرقام تسلسلية)
 * - طلبات المتجر:       ST-00000001   (بادئة ST- + 8 أرقام تسلسلية)
 * - الطلبات التجريبية:  TST-00000001  (بادئة TST- + 8 أرقام تسلسلية)
 * طلبات المتجر (سلة أصناف من متجر العميل) لها تسلسل مستقل تماماً عن
 * طلبات التوصيل العادية، فيبدأ عدّادها من ST-00000001.
 * التجريبية تُنشأ من الاختبارات الآلية فقط ويمكن تنظيفها من قاعدة
 * البيانات بأمان عبر حذف كل طلب يبدأ رقمه بـ TST- أو STT-.
 */

export const REAL_ORDER_PREFIX = "ORD-";
export const STORE_ORDER_PREFIX = "ST-";
export const TEST_ORDER_PREFIX = "TST-";
/** نظير ST- التجريبي: طلبات متجر تُنشأ من الاختبارات الآلية */
export const TEST_STORE_ORDER_PREFIX = "STT-";
const REAL_PAD = 9;
const TEST_PAD = 8;
const STORE_PAD = 8;
export const POS_INVOICE_PREFIX = "POS-";
const POS_INVOICE_PAD = 12;

/** كل البادئات التي تُعتبر بيانات تجريبية قابلة للتنظيف */
export const TEST_PREFIXES = [TEST_ORDER_PREFIX, TEST_STORE_ORDER_PREFIX] as const;

export type OrderKind = "real" | "store" | "test" | "test_store";

/** يستنتج نوع الطلب من رقمه — يُراعى ترتيب الفحص لأن ST- بادئة لـ STT- شكلياً */
export function orderKindFromNumber(orderNumber: string): OrderKind {
  if (orderNumber.startsWith(TEST_STORE_ORDER_PREFIX)) return "test_store";
  if (orderNumber.startsWith(TEST_ORDER_PREFIX)) return "test";
  if (orderNumber.startsWith(STORE_ORDER_PREFIX)) return "store";
  return "real";
}

/** هل الرقم يمثل طلب متجر (حقيقي أو تجريبي)؟ */
export function isStoreOrderNumber(orderNumber: string): boolean {
  const kind = orderKindFromNumber(orderNumber);
  return kind === "store" || kind === "test_store";
}

/** هل الرقم يمثل بيانات تجريبية قابلة للحذف؟ */
export function isTestOrderNumber(orderNumber: string): boolean {
  const kind = orderKindFromNumber(orderNumber);
  return kind === "test" || kind === "test_store";
}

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
    // ST- تطابق STT- في like، فنستثني الأرقام التي تنتمي لبادئة أخرى
    if (prefix === STORE_ORDER_PREFIX && r.orderNumber.startsWith(TEST_STORE_ORDER_PREFIX)) {
      continue;
    }
    const n = extractSeq(r.orderNumber, prefix);
    if (n > max) max = n;
  }
  return max + 1;
}

/** بادئة وحشو كل نوع في مكان واحد لتفادي التفرّع المتكرر */
function prefixPadFor(kind: OrderKind): { prefix: string; pad: number } {
  switch (kind) {
    case "store":
      return { prefix: STORE_ORDER_PREFIX, pad: STORE_PAD };
    case "test":
      return { prefix: TEST_ORDER_PREFIX, pad: TEST_PAD };
    case "test_store":
      return { prefix: TEST_STORE_ORDER_PREFIX, pad: TEST_PAD };
    default:
      return { prefix: REAL_ORDER_PREFIX, pad: REAL_PAD };
  }
}

export function formatOrderNumber(seq: number, kindOrIsTest: OrderKind | boolean = false): string {
  // توافق خلفي: القيمة المنطقية القديمة تعني تجريبي/حقيقي
  const kind: OrderKind =
    typeof kindOrIsTest === "boolean" ? (kindOrIsTest ? "test" : "real") : kindOrIsTest;
  const { prefix, pad } = prefixPadFor(kind);
  return `${prefix}${String(seq).padStart(pad, "0")}`;
}

/**
 * يولّد رقم الطلب التالي. عند التعارض (سباق بين طلبين متزامنين) على
 * القيد الفريد يعيد المستدعي المحاولة برقم أعلى عبر `attempt`.
 * داخل بيئة الاختبارات (vitest) تُولَّد أرقام TST-/STT- تلقائياً حتى
 * تكون جميع طلبات الاختبارات تجريبية قابلة للتنظيف من قاعدة البيانات.
 * `isStore` يفصل تسلسل طلبات المتجر (ST-) عن طلبات التوصيل (ORD-).
 */
export async function generateOrderNumber(
  opts: { isStore?: boolean; isTest?: boolean; attempt?: number } | boolean = false,
  attemptLegacy = 0,
): Promise<string> {
  // توافق خلفي مع النداء القديم generateOrderNumber(isTest, attempt)
  const o = typeof opts === "boolean" ? { isTest: opts, attempt: attemptLegacy } : opts;
  const attempt = o.attempt ?? 0;
  const testMode =
    !!o.isTest || process.env.VITEST === "true" || !!process.env.VITEST_WORKER_ID;
  const kind: OrderKind = o.isStore
    ? testMode
      ? "test_store"
      : "store"
    : testMode
      ? "test"
      : "real";
  const { prefix } = prefixPadFor(kind);
  const seq = (await nextSequence(prefix)) + attempt;
  return formatOrderNumber(seq, kind);
}

/** تنسيق رقم فاتورة نقطة البيع بتسلسل مستقل عن أرقام الطلبات. */
export function formatPosInvoiceNumber(sequence: number): string {
  return `${POS_INVOICE_PREFIX}${String(sequence).padStart(POS_INVOICE_PAD, "0")}`;
}

/**
 * يولّد رقم فاتورة POS التالي. يعتمد قيداً فريداً في قاعدة البيانات؛ يعيد
 * المستدعي المحاولة عند حدوث سباق متزامن باستخدام attempt.
 */
export async function generatePosInvoiceNumber(attempt = 0): Promise<string> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db
    .select({ invoiceNumber: posSales.invoiceNumber })
    .from(posSales)
    .where(like(posSales.invoiceNumber, `${POS_INVOICE_PREFIX}%`))
    .orderBy(desc(posSales.id))
    .limit(500);
  let max = 0;
  for (const row of rows) {
    const seq = extractSeq(row.invoiceNumber, POS_INVOICE_PREFIX);
    if (seq > max) max = seq;
  }
  return formatPosInvoiceNumber(max + 1 + attempt);
}
