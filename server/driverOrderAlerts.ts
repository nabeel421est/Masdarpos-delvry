import { and, eq, gte, isNull, notInArray } from "drizzle-orm";
import { appSettings, drivers, orders } from "../drizzle/schema";
import { DRIVER_ALERT_WINDOW_MS } from "../shared/driverAlerts";
import { getDb } from "./db";
import { sendPushToDrivers } from "./push";

const STATE_KEY = "driver_order_alerts";
type State = Record<string, { count: number; last: number }>;
/** كل 30 ثانية في أول عشر دقائق، ثم كل دقيقتين. */
const gapAfter = (count: number) => (count < 20 ? 30_000 : 120_000);

/**
 * ينبّه كل المناديب المتاحين بالطلب الجديد ويكرر التنبيه حتى يستلمه أحدهم.
 * الحالة في القاعدة، فلا يتكرر التنبيه نفسه من نسختين ولا يضيع عند إعادة التشغيل.
 */
export async function alertDriversTick(now = Date.now()) {
  const db = await getDb();
  if (!db) return;
  const waiting = await db.select().from(orders).where(and(
    eq(orders.status, "new"), isNull(orders.driverId), eq(orders.fulfillmentType, "delivery"), eq(orders.isArchived, false),
    notInArray(orders.approvalStatus, ["pending", "rejected"]), gte(orders.updatedAt, new Date(now - DRIVER_ALERT_WINDOW_MS)),
  ));
  const [row] = await db.select({ value: appSettings.settingValue }).from(appSettings).where(eq(appSettings.settingKey, STATE_KEY)).limit(1);
  if (!waiting.length && (!row || row.value === "{}")) return;
  if (!row) await db.insert(appSettings).values({ settingKey: STATE_KEY, settingValue: "{}" }).onDuplicateKeyUpdate({ set: { settingKey: STATE_KEY } });
  const before = row?.value ?? "{}";
  const state = JSON.parse(before) as State;

  const next: State = {};
  const due = waiting.filter(order => {
    const sent = state[order.id];
    const isDue = !sent || now - sent.last >= gapAfter(sent.count);
    next[order.id] = isDue ? { count: (sent?.count ?? 0) + 1, last: now } : sent;
    return isDue;
  });
  const finished = Object.keys(state).filter(id => !next[id]).map(Number);
  if (!due.length && !finished.length) return;
  // من يحفظ الحالة الجديدة أولاً هو وحده من يرسل.
  const [saved] = await db.update(appSettings).set({ settingValue: JSON.stringify(next) })
    .where(and(eq(appSettings.settingKey, STATE_KEY), eq(appSettings.settingValue, before)));
  if (!saved.affectedRows) return;

  const available = (await db.select({ id: drivers.id, name: drivers.name }).from(drivers).where(and(eq(drivers.isActive, true), eq(drivers.isAvailable, true))));
  const ids = available.map(driver => driver.id);
  const send = (...args: Parameters<typeof sendPushToDrivers>) => args[1]?.length ? sendPushToDrivers(...args) : undefined;
  await Promise.all(due.map(order => {
    const { count } = next[order.id];
    return send({
      title: count === 1 ? "🔔 طلب جديد متاح" : "🔔 طلب ينتظر مندوباً",
      body: `طلب #${order.orderNumber} - ${order.deliveryAddress}\nاضغط لاستلامه`.slice(0, 900),
      url: "/driver", tag: `order-${order.id}`, kind: "order", alarm: "new",
    }, ids, { ttl: count === 1 ? 600 : 60, log: count === 1 });
  }));
  for (const id of finished) {
    const [order] = await db.select({ number: orders.orderNumber, status: orders.status, driverId: orders.driverId }).from(orders).where(eq(orders.id, id)).limit(1);
    // ما زال ينتظر لكن انتهت مدة تنبيهه: يبقى ظاهراً في التطبيق دون رنين.
    if (!order || order.status === "new") continue;
    const [taker] = order.driverId ? await db.select({ name: drivers.name }).from(drivers).where(eq(drivers.id, order.driverId)).limit(1) : [];
    await send({
      title: taker ? `تم استلام الطلب #${order.number}` : order.status === "cancelled" ? `أُلغي الطلب #${order.number}` : `الطلب #${order.number} لم يعد متاحاً`,
      body: taker ? `استلمه المندوب ${taker.name}` : "لا حاجة لاستلامه",
      url: "/driver", tag: `order-${id}`, kind: "order", alarm: "done",
    }, ids.filter(driverId => driverId !== order.driverId), { ttl: 600, log: false });
  }
}

let running: Promise<void> | null = null;
let again = false;
function run() {
  again = true;
  running ??= (async () => {
    while (again) {
      again = false;
      await alertDriversTick().catch(error => console.warn("[DriverAlerts]", error instanceof Error ? error.message : error));
    }
    running = null;
  })();
}
/** بعد إتاحة طلب أو استلامه: لا ينتظر الدورة التالية. */
export function kickDriverAlerts() {
  if (process.env.NODE_ENV !== "test") run();
}
export function startDriverAlerts() {
  setInterval(run, 5_000).unref();
}
