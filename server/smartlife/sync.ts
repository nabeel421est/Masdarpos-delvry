import { and, asc, desc, eq, gt, gte, inArray, isNull, like, lt, ne, or, sql } from "drizzle-orm";
import { appSettings, customerAccountEntries, customers, inventoryMovements, posSales, smartlifeLinks, smartlifeOutbox, smartlifeSales, storeProducts } from "../../drizzle/schema";
import { getAppSetting, getDb, getTaxSettings, setAppSetting } from "../db";
import { findField, num, rowsOf, seal, SmartlifeClient, SmartlifeRefused, SmartlifeUnreachable, text, unseal, type Credentials, type Row } from "./client";
import { allocate, bahrainTime, buildReturn, buildSale, defaultMethods, parseList, phoneKey, type PaymentMap, type RemoteProduct, type SaleItem } from "./payload";

/*
 * الربط مع Smartlife. المرجع النهائي للكميات والأرصدة هو Smartlife:
 *   كميتنا = كمية Smartlife − ما بيع هنا ولم يصل إليه بعد.
 * الإرسال عبر طابور محفوظ في قاعدة البيانات، فلا تضيع فاتورة بانقطاع ولا تُرسل مرتين.
 */

type Option = { id: string; name: string; type: string };
export type LinkConfig = {
  company: string; username: string; password: string;
  enabled: boolean; sending: boolean; fromSaleId: number; fromEntryId: number;
  warehouseId: string; billerId: string; customerId: string; customerName: string;
  methods: PaymentMap; taxRateIds: Record<string, string>; paymentOptions: Option[]; warehouseOptions: Option[];
};
type ReceiveState = { productsAt: number; salesAt: number; wideSalesAt: number; balancesAt: number; balancesDirty: boolean; balancesTriedAt: number; products: number; productsTotal: number; customers: number; error: string; balancesError: string; okAt: number; cycleAt: number; cycleDoneAt: number };
type Entry = typeof smartlifeOutbox.$inferSelect;
type SalePayload = { createdAt: number; total: number; deferred: number; items: SaleItem[]; payments: Array<{ method: string; amount: number }>; notes: string | null };
type ReturnPayload = { at: number; total: number; onCredit: boolean; method: string; items: SaleItem[]; note: string | null };
type PaymentPayload = { at: number; plan?: Array<{ id: string; amount: number; paidBefore: number; done?: boolean }> };

const CONFIG_KEY = "smartlife_link";
const STATE_KEY = "smartlife_state";
const EMPTY_STATE: ReceiveState = { productsAt: 0, salesAt: 0, wideSalesAt: 0, balancesAt: 0, balancesDirty: false, balancesTriedAt: 0, products: 0, productsTotal: 0, customers: 0, error: "", balancesError: "", okAt: 0, cycleAt: 0, cycleDoneAt: 0 };
const MINUTE = 60_000;
/** كل دقيقة: تحديث كامل من Smartlife، وإعادة إرسال كل ما ينتظر. */
export const CYCLE = MINUTE;
const SEND_CYCLE_KEY = "smartlife_send_cycle";
/** بلا تاريخ بداية يعيد Smartlife فواتير اليوم فقط. */
const ALL_TIME = "2015-01-01 00:00:00";
const near = (a: number, b: number) => Math.abs(a - b) < 0.0105;
const database = async () => {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
};
const readJson = async <T>(key: string): Promise<T | null> => {
  const raw = await getAppSetting(key);
  return raw ? (JSON.parse(raw) as T) : null;
};
export const getConfig = () => readJson<LinkConfig>(CONFIG_KEY);
export const getState = async () => ({ ...EMPTY_STATE, ...(await readJson<ReceiveState>(STATE_KEY)) });
export const getSendCycle = async () => (await readJson<{ at: number; doneAt: number }>(SEND_CYCLE_KEY)) ?? { at: 0, doneAt: 0 };
export async function updateConfig(change: Partial<LinkConfig>) {
  const config = { ...(await getConfig()), ...change } as LinkConfig;
  await setAppSetting(CONFIG_KEY, JSON.stringify(config));
  return config;
}

let cached: { stamp: string; client: SmartlifeClient } | null = null;
export function clientFor(config: LinkConfig) {
  const stamp = `${config.company}|${config.username}|${config.password}`;
  if (cached?.stamp !== stamp) {
    let password: string;
    try {
      password = unseal(config.password);
    } catch {
      throw new SmartlifeRefused("أعد إدخال كلمة مرور Smartlife، فمفتاح التشفير تغيّر");
    }
    cached = { stamp, client: new SmartlifeClient({ company: config.company, username: config.username, password }) };
  }
  return cached.client;
}

const option = (row: Row): Option => ({ id: text(row.id), name: text(row.name ?? row.title), type: text(row.type ?? row.code) });
/** السجل نفسه داخل رد يلفّه بحقل أو بقائمة. */
function recordOf(body: unknown, field: string, depth = 0): Row | null {
  if (!body || typeof body !== "object" || depth > 3) return null;
  if (!Array.isArray(body) && field in body) return body as Row;
  for (const value of Object.values(body)) {
    const found = recordOf(value, field, depth + 1);
    if (found) return found;
  }
  return null;
}

/** يجرب الدخول ويقرأ إعدادات المحل، ولا يحفظ شيئاً إن فشل الدخول. */
export async function connect(credentials: Credentials) {
  const client = new SmartlifeClient(credentials);
  const store = await client.v1("info/store_settings", {}, "GET");
  const methods = rowsOf(await client.v1("info/payments_methods", { page: 0, limit: 100 })).map(option);
  const warehouses = rowsOf(await client.v1("warehouses/index", { page: 0, limit: 100 })).map(option);
  const taxes = rowsOf(await client.v1("tax/index", { page: 0, limit: 100 }));
  if (!methods.length || !warehouses.length) throw new SmartlifeRefused("لم يُرجع Smartlife طرق الدفع أو الفروع؛ تأكد من صلاحيات المستخدم");
  const previous = await getConfig();
  const same = previous?.company === credentials.company;
  const taxRateIds: Record<string, string> = {};
  for (const rate of taxes) taxRateIds[String(num(rate.rate))] ??= text(rate.id);
  return updateConfig({
    company: credentials.company, username: credentials.username, password: seal(credentials.password),
    enabled: same ? previous!.enabled : false, sending: same ? previous!.sending : false, fromSaleId: previous?.fromSaleId ?? 0, fromEntryId: previous?.fromEntryId ?? 0,
    warehouseId: (same && previous!.warehouseId) || findField(store, /^default_warehouse(_id)?$/i) || warehouses[0].id,
    billerId: findField(store, /^default_biller(_id)?$/i), customerId: findField(store, /^default_customer(_id)?$/i) || "1", customerName: "نقداً - CASH",
    methods: same && previous?.methods ? previous.methods : defaultMethods(methods), taxRateIds, paymentOptions: methods, warehouseOptions: warehouses,
  });
}

/** التشغيل يبدأ من هذه اللحظة: ما قبلها من فواتير هنا لا يُرسل. */
export async function setEnabled(enabled: boolean) {
  const db = await database();
  if (!enabled) return updateConfig({ enabled: false, sending: false });
  const config = await getConfig();
  if (config?.fromSaleId || config?.fromEntryId) return updateConfig({ enabled: true });
  const [sale] = await db.select({ id: sql<number>`coalesce(max(${posSales.id}), 0)` }).from(posSales);
  const [entry] = await db.select({ id: sql<number>`coalesce(max(${customerAccountEntries.id}), 0)` }).from(customerAccountEntries);
  return updateConfig({ enabled: true, fromSaleId: Number(sale.id), fromEntryId: Number(entry.id) });
}

/** الإرسال التلقائي يبدأ من الآن؛ ما تجمّع قبله يبقى في القائمة لمن يريد إرساله بيده. */
export async function setSending(sending: boolean) {
  if (sending) {
    await collect();
    await (await database()).update(smartlifeOutbox).set({ status: "skipped", lastError: "قبل تشغيل الإرسال" }).where(and(eq(smartlifeOutbox.status, "pending"), eq(smartlifeOutbox.attempts, 0)));
  }
  return updateConfig({ sending });
}

/* ---------- من masdarpos إلى Smartlife ---------- */

/** يضع في الطابور كل ما حدث هنا ولم يوضع بعد. */
export async function collect() {
  const config = await getConfig();
  if (!config?.enabled) return;
  const db = await database();
  const insert = async (values: Omit<typeof smartlifeOutbox.$inferInsert, "payloadJson">, payload: unknown) =>
    db.insert(smartlifeOutbox).values({ ...values, payloadJson: JSON.stringify(payload) }).onDuplicateKeyUpdate({ set: { refKey: values.refKey } });
  type Returned = SaleItem & { batch?: number; batchTotal?: number };
  const batchesOf = (raw: string | null) => {
    const batches = new Map<number, Returned[]>();
    for (const item of parseList<Returned>(raw)) batches.set(item.batch ?? 1, [...(batches.get(item.batch ?? 1) ?? []), item]);
    return Array.from(batches.entries());
  };

  const fresh = await db.select({ sale: posSales }).from(posSales)
    .leftJoin(smartlifeOutbox, and(eq(smartlifeOutbox.saleId, posSales.id), eq(smartlifeOutbox.kind, "sale")))
    .where(and(gt(posSales.id, config.fromSaleId), isNull(smartlifeOutbox.id))).orderBy(asc(posSales.id)).limit(300);
  for (const { sale } of fresh) {
    const total = num(sale.total);
    const empty = sale.returnStatus === "full" || total <= 0;
    const payload: SalePayload = { createdAt: sale.createdAt.getTime(), total, deferred: num(sale.deferredAmount), items: parseList<SaleItem>(sale.itemsJson), payments: parseList(sale.paymentLinesJson), notes: sale.notes };
    if (!payload.payments.length) payload.payments = [{ method: sale.paymentMethod, amount: total }];
    await insert({ kind: "sale", refKey: `sale:${sale.id}`, saleId: sale.id, customerId: sale.customerId, reference: sale.invoiceNumber, amount: total.toFixed(3), status: empty ? "skipped" : "pending", lastError: empty ? "أُرجعت كاملة قبل الإرسال" : null }, payload);
    // ما أُرجع قبل الإرسال مخصوم من الفاتورة أصلاً.
    for (const [batch] of batchesOf(sale.returnedItemsJson)) await insert({ kind: "return", refKey: `return:${sale.id}:${batch}`, saleId: sale.id, customerId: sale.customerId, reference: `${sale.invoiceNumber}-R${batch}`, amount: "0.000", status: "skipped", lastError: "مخصوم من الفاتورة قبل إرسالها" }, {});
  }

  const returned = await db.select().from(posSales).where(and(gt(posSales.id, config.fromSaleId), ne(posSales.returnStatus, "none"))).orderBy(desc(posSales.id)).limit(300);
  const known = returned.length ? new Set((await db.select({ refKey: smartlifeOutbox.refKey }).from(smartlifeOutbox).where(and(eq(smartlifeOutbox.kind, "return"), inArray(smartlifeOutbox.saleId, returned.map(sale => sale.id))))).map(row => row.refKey)) : new Set<string>();
  for (const sale of returned) for (const [batch, items] of batchesOf(sale.returnedItemsJson)) {
    const refKey = `return:${sale.id}:${batch}`;
    if (known.has(refKey)) continue;
    const total = num(items[0].batchTotal ?? items.reduce((sum, item) => sum + num(item.lineTotal), 0));
    const method = parseList<{ method: string }>(sale.paymentLinesJson)[0]?.method ?? sale.paymentMethod;
    const [entry] = await db.select({ payload: smartlifeOutbox.payloadJson }).from(smartlifeOutbox).where(eq(smartlifeOutbox.refKey, `sale:${sale.id}`));
    const payload: ReturnPayload = { at: Date.now(), total, onCredit: num((JSON.parse(entry?.payload ?? "{}") as Partial<SalePayload>).deferred) > 0, method, items, note: sale.returnNote };
    await insert({ kind: "return", refKey, saleId: sale.id, customerId: sale.customerId, reference: `${sale.invoiceNumber}-R${batch}`, amount: total.toFixed(3) }, payload);
  }

  const payments = await db.select({ entry: customerAccountEntries, invoice: posSales.invoiceNumber }).from(customerAccountEntries)
    .leftJoin(smartlifeOutbox, eq(smartlifeOutbox.refKey, sql`concat('payment:', ${customerAccountEntries.id})`))
    .leftJoin(posSales, eq(posSales.id, customerAccountEntries.posSaleId))
    .where(and(gt(customerAccountEntries.id, config.fromEntryId), eq(customerAccountEntries.entryType, "payment"), isNull(smartlifeOutbox.id))).orderBy(asc(customerAccountEntries.id)).limit(300);
  for (const { entry, invoice } of payments) await insert({ kind: "payment", refKey: `payment:${entry.id}`, saleId: entry.posSaleId, customerId: entry.customerId, reference: invoice ? `تحصيل ${invoice}` : `تحصيل ${entry.id}`, amount: entry.creditAmount }, { at: entry.createdAt.getTime() } satisfies PaymentPayload);
}

const rowTotal = (row: Row) => num(row.grand_total);
async function saleById(client: SmartlifeClient, id: string) {
  return recordOf(await client.v1(`sales/${encodeURIComponent(id)}`, {}, "GET"), "grand_total");
}

/** هل وصل هذا المستند في محاولة سابقة انقطع ردها؟ */
async function findSent(client: SmartlifeClient, entry: Entry, total: number, remoteCustomer: string) {
  const mentions = (row: Row) => [row.reference_no, row.reference, row.note, row.notes].some(value => text(value).split(/\s+/).includes(entry.reference));
  const since = bahrainTime(new Date(entry.createdAt.getTime() - 10 * MINUTE));
  const rows = await client.v1All("sales/index", { start_period: since, customer_id: remoteCustomer }, 200);
  const named = rows.find(mentions);
  if (named) return text(named.id);
  // بعض الردود لا تحمل الملاحظات، فنسأل عن المرشحين واحداً واحداً.
  const candidates = rows.filter(row => near(Math.abs(rowTotal(row)), total)).slice(0, 10);
  for (const row of candidates) {
    const full = await saleById(client, text(row.id));
    if (full && mentions(full)) return text(row.id);
  }
  return "";
}

async function readProducts(client: SmartlifeClient, ids: string[]) {
  const found = new Map<string, Row>();
  for (let start = 0; start < ids.length; start += 5) await Promise.all(ids.slice(start, start + 5).map(async id => {
    const product = recordOf(await client.v1(`products/${encodeURIComponent(id)}`, {}, "GET"), "quantity");
    if (product && product.quantity != null && text(product.id) === id) found.set(id, product);
  }));
  return found;
}

async function remoteProducts(client: SmartlifeClient, items: SaleItem[]) {
  const db = await database();
  const ids = Array.from(new Set(items.map(item => Number(item.productId)).filter(id => id > 0)));
  const links = ids.length ? await db.select().from(smartlifeLinks).where(and(eq(smartlifeLinks.kind, "product"), inArray(smartlifeLinks.localId, ids))) : [];
  // الوحدة لا تأتي في قائمة الأصناف، والكمية قبل الإرسال تكشف هل خُصمت بعده.
  const details = await readProducts(client, links.map(link => link.remoteId));
  const before = new Map(Array.from(details.entries()).map(([id, product]) => [id, num(product.quantity)]));
  const products = new Map<number, RemoteProduct>(links.map(link => [link.localId, { id: link.remoteId, code: link.remoteCode ?? "", unit: text(details.get(link.remoteId)?.unit) }]));
  const missing = items.filter(item => !products.has(Number(item.productId)));
  if (missing.length) throw new SmartlifeRefused(`أصناف غير موجودة في Smartlife: ${missing.map(item => text(item.name) || "صنف").join("، ")}`);
  return { products, before };
}

async function remoteCustomer(client: SmartlifeClient, config: LinkConfig, customerId: number | null, required: boolean) {
  const fallback = { id: config.customerId, name: config.customerName };
  if (!customerId) return fallback;
  const db = await database();
  const [customer] = await db.select().from(customers).where(eq(customers.id, customerId));
  if (!customer) return fallback;
  const [link] = await db.select().from(smartlifeLinks).where(and(eq(smartlifeLinks.kind, "customer"), eq(smartlifeLinks.localId, customerId)));
  if (link) return { id: link.remoteId, name: customer.name };
  if (!required) return fallback;
  // دين لعميل غير معروف هناك: نبحث عنه بهاتفه، وإلا نضيفه حتى لا يُسجل الدين على العميل النقدي.
  const key = phoneKey(customer.phone);
  const matches = (await client.v3All("clients/clients_list", 200)).filter(row => key && phoneKey(row.phone) === key);
  if (matches.length > 1) throw new SmartlifeRefused(`رقم هاتف ${customer.name} مكرر في Smartlife`);
  let id = text(matches[0]?.id);
  if (!id) {
    await client.v1("customers/add", { name: customer.name, phone: customer.phone ?? "" });
    id = text((await client.v3All("clients/clients_list", 200)).find(row => key && phoneKey(row.phone) === key)?.id);
  }
  if (!id) throw new SmartlifeRefused(`تعذر إيجاد العميل ${customer.name} في Smartlife`);
  await db.insert(smartlifeLinks).values({ kind: "customer", localId: customerId, remoteId: id }).onDuplicateKeyUpdate({ set: { remoteId: id } });
  return { id, name: customer.name };
}

class NotYet extends Error {}

async function deliver(client: SmartlifeClient, config: LinkConfig, entry: Entry): Promise<{ remoteId: string; warning?: string }> {
  const db = await database();
  const again = entry.attempts > 0;
  const original = entry.saleId ? (await db.select().from(smartlifeOutbox).where(eq(smartlifeOutbox.refKey, `sale:${entry.saleId}`)))[0] : undefined;
  const originalId = () => {
    if (original?.remoteId) return original.remoteId;
    if (original && original.status !== "skipped") throw new NotYet("بانتظار وصول الفاتورة الأصلية");
    throw new SmartlifeRefused("الفاتورة الأصلية غير مرسلة إلى Smartlife");
  };
  const verify = async (remoteId: string, total: number) => {
    const saved = await saleById(client, remoteId).catch(() => null);
    if (!saved) return { remoteId };
    const found = Math.abs(rowTotal(saved));
    return near(found, total) ? { remoteId } : { remoteId, warning: `الإجمالي في Smartlife ${found.toFixed(3)} بدلاً من ${total.toFixed(3)}` };
  };

  if (entry.kind === "payment") {
    const payload = JSON.parse(entry.payloadJson) as PaymentPayload;
    if (!payload.plan) {
      const customer = await remoteCustomer(client, config, entry.customerId, true);
      let open: Array<{ id: string; due: number; paid: number; date: string }>;
      if (entry.saleId && original) {
        const sale = await saleById(client, originalId());
        if (!sale) throw new SmartlifeUnreachable("تعذرت قراءة الفاتورة الأصلية");
        open = [{ id: original.remoteId!, due: rowTotal(sale) - num(sale.paid), paid: num(sale.paid), date: "" }];
      } else {
        const rows = [...(await client.v1All("sales/index", { customer_id: customer.id, payment_status: "due", start_period: ALL_TIME }, 200)), ...(await client.v1All("sales/index", { customer_id: customer.id, payment_status: "partial", start_period: ALL_TIME }, 200))];
        open = rows.filter(row => text(row.customer_id) === customer.id && rowTotal(row) > 0 && ["due", "partial", "pending"].includes(text(row.payment_status)))
          .map(row => ({ id: text(row.id), due: rowTotal(row) - num(row.paid), paid: num(row.paid), date: text(row.date) })).sort((a, b) => a.date.localeCompare(b.date));
      }
      const { parts, left } = allocate(num(entry.amount), open);
      if (left > 0.0005) throw new SmartlifeRefused(`بقي ${left.toFixed(3)} من التحصيل بلا فاتورة مفتوحة في Smartlife (قد يكون الدين رصيداً افتتاحياً)؛ سجّله هناك بسند قبض ثم اضغط تجاهل`);
      payload.plan = parts.map(part => ({ ...part, paidBefore: open.find(sale => sale.id === part.id)!.paid }));
      await db.update(smartlifeOutbox).set({ payloadJson: JSON.stringify(payload) }).where(eq(smartlifeOutbox.id, entry.id));
    }
    for (const part of payload.plan) {
      if (part.done) continue;
      // في الإعادة نتأكد أن الدفعة لم تُسجل في المحاولة السابقة.
      const sale = again ? await saleById(client, part.id) : null;
      if (again && !sale) throw new SmartlifeUnreachable("تعذرت قراءة الفاتورة قبل إعادة التحصيل");
      if (!sale || num(sale.paid) < part.paidBefore + part.amount - 0.0005) await client.v3(`sales/add_payments/${part.id}`, { date: bahrainTime(new Date(payload.at)), payments: [{ id: config.methods.cash, amount: String(part.amount) }] });
      part.done = true;
      await db.update(smartlifeOutbox).set({ payloadJson: JSON.stringify(payload) }).where(eq(smartlifeOutbox.id, entry.id));
    }
    const first = payload.plan[0];
    const after = first && (await saleById(client, first.id).catch(() => null));
    return after && num(after.paid) < first.paidBefore + first.amount - 0.0105 ? { remoteId: first.id, warning: "لم يظهر التحصيل على الفاتورة في Smartlife" } : { remoteId: first?.id ?? "" };
  }

  const total = num(entry.amount);
  const payload = JSON.parse(entry.payloadJson) as SalePayload & ReturnPayload;
  const { products, before } = await remoteProducts(client, payload.items);
  const customer = await remoteCustomer(client, config, entry.customerId, entry.kind === "sale" && payload.deferred > 0);
  const remoteSaleId = entry.kind === "return" ? originalId() : "";
  let remoteId = again ? await findSent(client, entry, total, customer.id) : "";
  if (!remoteId) {
    let reply: unknown;
    if (entry.kind === "sale") {
      const tax = await getTaxSettings();
      reply = await client.v3("sales/add", buildSale({ id: entry.saleId!, invoiceNumber: entry.reference, createdAt: new Date(payload.createdAt), total, deferred: payload.deferred, items: payload.items, payments: payload.payments, notes: payload.notes }, config.methods, {
        products, taxRateIds: config.taxRateIds, customerId: customer.id, customerName: customer.name, warehouseId: config.warehouseId, billerId: config.billerId,
        taxes: { vat: { enabled: tax.vatEnabled, rate: Number(tax.vatRate), pricesInclusive: tax.vatPricesInclusive }, excise: { enabled: tax.exciseEnabled, rate: Number(tax.exciseRate), pricesInclusive: tax.excisePricesInclusive } },
      }));
    } else {
      reply = await client.v1("sales/return_sale", buildReturn({ remoteSaleId, reference: entry.reference, total, refundMethod: payload.onCredit ? null : config.methods[payload.method] ?? config.methods.cash, items: payload.items, note: payload.note, at: new Date(payload.at) }, products));
    }
    remoteId = findField(reply, /^(sale_?id|return_?id|insert_?id|id)$/i);
    // رقم الفاتورة الأصلية في رد المرتجع ليس رقم المرتجع.
    if (!/^\d+$/.test(remoteId) || remoteId === remoteSaleId) remoteId = await findSent(client, entry, total, customer.id);
    if (!remoteId) throw new SmartlifeUnreachable("قبل Smartlife الطلب ولم تظهر الفاتورة بعد");
  }
  // فواتير API تدخل كارت الصنف فوراً، لكن كمية الصنف المعروضة قد لا تُخصم أبداً (تأكد في 2027-01-02).
  // نسجل ما لم يُخصم حتى لا تعود الكمية هنا إلى ما قبل البيع.
  if (!again) {
    const sign = entry.kind === "sale" ? 1 : -1;
    const sold = new Map<number, number>();
    for (const item of payload.items) sold.set(Number(item.productId), (sold.get(Number(item.productId)) ?? 0) + sign * num(item.baseQuantity ?? item.quantity));
    const after = await readProducts(client, Array.from(products.values()).map(product => product.id)).catch(() => new Map<string, Row>());
    const uncounted = Array.from(sold.entries()).filter(([id, quantity]) => {
      const product = products.get(id)!.id;
      return before.has(product) && after.has(product) && (before.get(product)! - num(after.get(product)!.quantity)) * sign < Math.abs(quantity) - 0.0005;
    }).map(([productId, quantity]) => ({ productId, quantity }));
    if (uncounted.length) await db.update(smartlifeOutbox).set({ payloadJson: JSON.stringify({ ...payload, uncounted }) }).where(eq(smartlifeOutbox.id, entry.id));
  }
  return verify(remoteId, total);
}

const STALE_CLAIM = 5 * MINUTE;

/** يرسل مستنداً واحداً. force: إرسال بيد المدير حتى مع إيقاف الإرسال التلقائي. */
export async function sendEntry(id: number, force = false) {
  const config = await getConfig();
  if (!config?.enabled) throw new SmartlifeRefused("الربط متوقف");
  const db = await database();
  const states: Entry["status"][] = force ? ["pending", "failed", "skipped"] : ["pending"];
  const [claim] = await db.update(smartlifeOutbox).set({ status: "sending", claimedAt: Date.now() }).where(and(eq(smartlifeOutbox.id, id), inArray(smartlifeOutbox.status, states)));
  if (!claim.affectedRows) return null;
  const [entry] = await db.select().from(smartlifeOutbox).where(eq(smartlifeOutbox.id, id));
  const save = (values: Partial<typeof smartlifeOutbox.$inferInsert>) => db.update(smartlifeOutbox).set(values).where(eq(smartlifeOutbox.id, id));
  let offline = false;
  try {
    if (entry.payloadJson === "{}") throw new SmartlifeRefused("مخصوم من الفاتورة أصلاً، لا حاجة لإرساله");
    const { remoteId, warning } = await deliver(clientFor(config), config, entry);
    await save({ status: "sent", sentAt: Date.now(), remoteId, lastError: warning ?? null, attempts: entry.attempts + 1 });
    // فرق في المبلغ يعني أن Smartlife يفهم بياناتنا بشكل آخر: نتوقف قبل أن يتكرر.
    if (warning) await updateConfig({ sending: false });
  } catch (error) {
    const message = (error instanceof Error ? error.message : "خطأ").slice(0, 480);
    if (error instanceof NotYet) await save({ status: "pending", nextAttemptAt: Date.now() + 15_000, lastError: message });
    else {
      const attempts = entry.attempts + 1;
      offline = !(error instanceof SmartlifeRefused);
      // الرفض الصريح لا ينفعه التكرار، والانقطاع نعيد بعده إلى أن يعود الاتصال.
      const failed = error instanceof SmartlifeRefused && (force || attempts >= 4);
      await save({ status: failed ? "failed" : "pending", attempts, nextAttemptAt: Date.now() + Math.min(10 * MINUTE, 15_000 * 2 ** Math.min(attempts - 1, 6)), lastError: message });
    }
  }
  return { ...(await db.select().from(smartlifeOutbox).where(eq(smartlifeOutbox.id, id)))[0], offline };
}

async function sendLoop() {
  await collect();
  const config = await getConfig();
  if (!config?.enabled) return;
  const db = await database();
  await db.update(smartlifeOutbox).set({ status: "pending", attempts: sql`${smartlifeOutbox.attempts} + 1` }).where(and(eq(smartlifeOutbox.status, "sending"), lt(smartlifeOutbox.claimedAt, Date.now() - STALE_CLAIM)));
  const at = Date.now();
  if (config.sending && at - (await getSendCycle()).at >= CYCLE) {
    due.send = at + CYCLE;
    await setAppSetting(SEND_CYCLE_KEY, JSON.stringify({ at, doneAt: 0 }));
    await db.update(smartlifeOutbox).set({ nextAttemptAt: 0 }).where(eq(smartlifeOutbox.status, "pending"));
    await sendWaiting();
    await setAppSetting(SEND_CYCLE_KEY, JSON.stringify({ at, doneAt: Date.now() }));
  } else await sendWaiting();
}

async function sendWaiting() {
  const db = await database();
  for (let count = 0; count < 200; count++) {
    if (!(await getConfig())?.sending) return;
    const [next] = await db.select({ id: smartlifeOutbox.id }).from(smartlifeOutbox).where(and(eq(smartlifeOutbox.status, "pending"), lt(smartlifeOutbox.nextAttemptAt, Date.now() + 1))).orderBy(asc(smartlifeOutbox.id)).limit(1);
    if (!next) return;
    const result = await sendEntry(next.id);
    // الاتصال مقطوع: لا نجرب بقية الطابور الآن.
    if (result?.offline) return;
  }
}

/* ---------- من Smartlife إلى masdarpos ---------- */

/** ما حدث هنا وقد لا يكون ضمن الرقم الذي قرأناه من Smartlife عند fetchedAt. */
const notCounted = (fetchedAt: number) => or(inArray(smartlifeOutbox.status, ["pending", "sending", "failed"]), and(eq(smartlifeOutbox.status, "sent"), gte(smartlifeOutbox.sentAt, fetchedAt)));

export async function applyStock(remote: Map<string, number>, fetchedAt: number) {
  if (!remote.size) return 0;
  await collect();
  const db = await database();
  const pending = new Map<number, number>();
  const open = await db.select({ kind: smartlifeOutbox.kind, status: smartlifeOutbox.status, sentAt: smartlifeOutbox.sentAt, payload: smartlifeOutbox.payloadJson }).from(smartlifeOutbox).where(and(ne(smartlifeOutbox.kind, "payment"), notCounted(fetchedAt)));
  const add = (id: number, quantity: number) => pending.set(id, (pending.get(id) ?? 0) + quantity);
  for (const entry of open) {
    const payload = JSON.parse(entry.payload) as Partial<SalePayload>;
    for (const item of payload.items ?? []) add(Number(item.productId), num(item.baseQuantity ?? item.quantity) * (entry.kind === "sale" ? 1 : -1));
  }
  // ما أُرسل ولم يُخصم من الكمية المعروضة هناك يبقى مخصوماً هنا دائماً، وإلا عادت الكمية إلى ما قبل البيع.
  const missed = await db.select({ items: sql<unknown>`json_extract(${smartlifeOutbox.payloadJson}, '$.uncounted')` }).from(smartlifeOutbox)
    .where(and(eq(smartlifeOutbox.status, "sent"), lt(smartlifeOutbox.sentAt, fetchedAt), like(smartlifeOutbox.payloadJson, '%"uncounted"%')));
  for (const { items } of missed) for (const item of ((typeof items === "string" ? JSON.parse(items) : items) ?? []) as Array<{ productId: number; quantity: number }>) add(item.productId, item.quantity);
  // بيع جارٍ في هذه اللحظة قد لا يكون خصم مخزونه بعد؛ يأتي دوره في القراءة التالية.
  const busy = new Set((await db.select({ items: posSales.itemsJson }).from(posSales).where(gte(posSales.createdAt, new Date(Date.now() - 10_000)))).flatMap(sale => parseList<SaleItem>(sale.items).map(item => Number(item.productId))));
  const rows = await db.select({ id: storeProducts.id, stock: storeProducts.stockQuantity, remoteId: smartlifeLinks.remoteId }).from(smartlifeLinks).innerJoin(storeProducts, eq(storeProducts.id, smartlifeLinks.localId))
    .where(and(eq(smartlifeLinks.kind, "product"), remote.size > 500 ? undefined : inArray(smartlifeLinks.remoteId, Array.from(remote.keys()))));
  const movements: Array<typeof inventoryMovements.$inferInsert> = [];
  for (const row of rows) {
    const quantity = remote.get(row.remoteId);
    if (quantity === undefined || row.stock == null || busy.has(row.id)) continue;
    const before = num(row.stock);
    const after = Number((quantity - (pending.get(row.id) ?? 0)).toFixed(3));
    const change = Number((after - before).toFixed(3));
    if (!change) continue;
    // فرق لا قيمة ثابتة، حتى لا يضيع بيع حدث بين القراءة والكتابة.
    await db.update(storeProducts).set({ stockQuantity: sql`${storeProducts.stockQuantity} + ${change}` }).where(eq(storeProducts.id, row.id));
    movements.push({ productId: row.id, movementType: change > 0 ? "adjustment_in" : "adjustment_out", quantity: Math.abs(change), quantityBefore: before, quantityAfter: after, referenceType: "smartlife", note: "تحديث من Smartlife" });
  }
  for (let start = 0; start < movements.length; start += 200) await db.insert(inventoryMovements).values(movements.slice(start, start + 200));
  return movements.length;
}

/** يقابل الأصناف بالباركود أو الرمز والعملاء بالهاتف، ويحدّث كل الكميات. */
async function syncCatalogue(client: SmartlifeClient) {
  const db = await database();
  const fetchedAt = Date.now();
  const rows = await client.v3All("products/get_products_list");
  const byCode = new Map<string, Row>();
  for (const row of rows) if (text(row.code)) byCode.set(text(row.code).toLowerCase(), row);
  const local = await db.select({ id: storeProducts.id, barcode: storeProducts.barcode, code: storeProducts.productCode }).from(storeProducts);
  const existing = new Map((await db.select().from(smartlifeLinks).where(eq(smartlifeLinks.kind, "product"))).map(link => [link.localId, link]));
  const links: Array<typeof smartlifeLinks.$inferInsert> = [];
  let matched = 0;
  for (const product of local) {
    const row = byCode.get(text(product.barcode).toLowerCase()) ?? byCode.get(text(product.code).toLowerCase());
    if (!row) continue;
    matched++;
    const link = { kind: "product" as const, localId: product.id, remoteId: text(row.id), remoteCode: text(row.code), remoteUnit: null as string | null };
    const old = existing.get(product.id);
    if (old?.remoteId === link.remoteId) link.remoteUnit = old.remoteUnit;
    if (!old || old.remoteId !== link.remoteId || old.remoteCode !== link.remoteCode || old.remoteUnit !== link.remoteUnit) links.push(link);
  }
  await saveLinks(links);
  await applyStock(new Map(rows.filter(row => row.quantity != null).map(row => [text(row.id), num(row.quantity)])), fetchedAt);
  return { products: matched, productsTotal: rows.length, customers: await linkCustomers(await client.v3All("clients/clients_list", 200)) };
}

async function saveLinks(links: Array<typeof smartlifeLinks.$inferInsert>) {
  const db = await database();
  for (let start = 0; start < links.length; start += 500) await db.insert(smartlifeLinks).values(links.slice(start, start + 500)).onDuplicateKeyUpdate({ set: { remoteId: sql`values(${smartlifeLinks.remoteId})`, remoteCode: sql`values(${smartlifeLinks.remoteCode})`, remoteUnit: sql`values(${smartlifeLinks.remoteUnit})` } });
}

async function linkCustomers(rows: Row[]) {
  const db = await database();
  const unique = <T>(items: T[], keyOf: (item: T) => string) => {
    const map = new Map<string, T | null>();
    for (const item of items) if (keyOf(item)) map.set(keyOf(item), map.has(keyOf(item)) ? null : item);
    return map;
  };
  const remote = unique(rows, row => phoneKey(row.phone));
  const local = unique(await db.select({ id: customers.id, phone: customers.phone }).from(customers), customer => phoneKey(customer.phone));
  const links: Array<typeof smartlifeLinks.$inferInsert> = [];
  // هاتف مكرر في أي جهة لا يُربط: الخطأ هنا يضع دين شخص على آخر.
  for (const [key, customer] of Array.from(local.entries())) {
    const row = remote.get(key);
    if (customer && row) links.push({ kind: "customer", localId: customer.id, remoteId: text(row.id) });
  }
  await saveLinks(links);
  return links.length;
}

/** رصيد كل عميل؛ رد v3 غير موثق، فنقبل أسماء الحقول المعروفة ونرفض ما عداها. */
export function readBalances(body: unknown) {
  const balances = new Map<string, number>();
  for (const row of rowsOf(body)) {
    const id = text(row.customer_id ?? row.client_id ?? row.company_id ?? row.id);
    const field = ["current_balance", "balance", "final_balance", "total_balance", "current_balance", "client_balance", "customer_balance", "due", "total_due", "due_amount"].find(name => row[name] != null && text(row[name]) !== "");
    const value = field ? num(row[field]) : row.debit != null || row.credit != null ? num(row.debit) - num(row.credit) : row.grand_total != null && row.paid != null ? num(row.grand_total) - num(row.paid) : null;
    if (id && value !== null) balances.set(id, Number(value.toFixed(3)));
  }
  return balances;
}

export async function applyBalances(remote: Map<string, number>, fetchedAt: number) {
  await collect();
  const db = await database();
  const waiting = new Set((await db.select({ id: smartlifeOutbox.customerId }).from(smartlifeOutbox).where(notCounted(fetchedAt))).map(row => row.id));
  const rows = await db.select({ id: customers.id, remoteId: smartlifeLinks.remoteId }).from(smartlifeLinks).innerJoin(customers, eq(customers.id, smartlifeLinks.localId)).where(eq(smartlifeLinks.kind, "customer"));
  let changed = 0;
  for (const row of rows) {
    const balance = remote.get(row.remoteId);
    // غياب العميل عن القائمة لا يعني أن رصيده صفر.
    if (balance === undefined || waiting.has(row.id)) continue;
    const target = Math.max(0, balance);
    await db.transaction(async tx => {
      const [customer] = await tx.select({ balance: customers.deferredBalance, account: customers.hasDeferredAccount }).from(customers).where(eq(customers.id, row.id)).for("update");
      const difference = Number((target - num(customer.balance)).toFixed(3));
      const [latest] = await tx.select({ at: customerAccountEntries.createdAt }).from(customerAccountEntries).where(eq(customerAccountEntries.customerId, row.id)).orderBy(desc(customerAccountEntries.id)).limit(1);
      // حركة سُجلت هنا أثناء القراءة: ننتظر الدورة التالية.
      if (!difference || (latest && latest.at.getTime() >= fetchedAt - 1000)) return;
      await tx.update(customers).set({ deferredBalance: target.toFixed(3), ...(target > 0 && !customer.account ? { hasDeferredAccount: true } : {}) }).where(eq(customers.id, row.id));
      await tx.insert(customerAccountEntries).values({ customerId: row.id, entryType: "adjustment", debitAmount: Math.max(0, difference).toFixed(3), creditAmount: Math.max(0, -difference).toFixed(3), balanceAfter: target.toFixed(3), note: "تحديث من Smartlife" });
      changed++;
    });
  }
  return changed;
}

/** الفواتير الجديدة أو المتغيرة في Smartlife؛ يعيد الأصناف والعملاء الذين تأثروا. */
async function syncSales(client: SmartlifeClient, since: number, complete: boolean) {
  const db = await database();
  const start = bahrainTime(new Date(since));
  const rows = await client.v1All("sales/index", { start_period: start }, 200, 60);
  const ids = rows.map(row => text(row.id));
  const mirror = new Map(ids.length ? (await db.select().from(smartlifeSales).where(inArray(smartlifeSales.remoteId, ids))).map(sale => [sale.remoteId, sale]) : []);
  const ours = new Set(ids.length ? (await db.select({ id: smartlifeOutbox.remoteId }).from(smartlifeOutbox).where(and(ne(smartlifeOutbox.kind, "payment"), inArray(smartlifeOutbox.remoteId, ids)))).map(row => row.id) : []);
  const products = new Set<string>();
  let money = false;
  for (const row of rows) {
    const old = mirror.get(text(row.id));
    const total = rowTotal(row).toFixed(3);
    const paid = num(row.paid).toFixed(3);
    const fromMasdar = ours.has(text(row.id)) || /^POS-\d{6,}/.test(text(row.reference_no));
    if (old && old.total === total && old.paid === paid && old.saleStatus === text(row.sale_status) && old.fromMasdar === fromMasdar) continue;
    let items = rowsOf(row.items);
    if (!items.length) items = rowsOf((await saleById(client, text(row.id)))?.items);
    const lines = items.map(item => ({ id: text(item.product_id ?? item.id), name: text(item.product_name ?? item.name), quantity: num(item.quantity), total: num(item.total ?? item.subtotal) || num(item.quantity) * num(item.unit_price) }));
    for (const item of [...lines, ...parseList<{ id: string }>(old?.itemsJson)]) if (item.id) products.add(item.id);
    if (text(row.payment_status) !== "paid" || old) money = true;
    const values = { referenceNo: text(row.reference_no).slice(0, 64), saleDate: text(row.date).slice(0, 19) || start, customerRemoteId: text(row.customer_id) || null, customerName: text(row.customer).slice(0, 255), total, paid, saleStatus: text(row.sale_status).slice(0, 32), paymentStatus: text(row.payment_status).slice(0, 32), itemsJson: JSON.stringify(lines), fromMasdar };
    await db.insert(smartlifeSales).values({ remoteId: text(row.id), ...values }).onDuplicateKeyUpdate({ set: values });
  }
  if (complete && ids.length) {
    // حُذفت هناك: نحذفها من النسخة، وكمياتها يصححها تحديث الأصناف.
    const kept = new Set(ids);
    const stored = await db.select({ id: smartlifeSales.remoteId, items: smartlifeSales.itemsJson }).from(smartlifeSales).where(gte(smartlifeSales.saleDate, bahrainTime(new Date(since + 60 * MINUTE))));
    const gone = stored.filter(sale => !kept.has(sale.id));
    for (const sale of gone) for (const item of parseList<{ id: string }>(sale.items)) products.add(item.id);
    if (gone.length) {
      await db.delete(smartlifeSales).where(inArray(smartlifeSales.remoteId, gone.map(sale => sale.id)));
      money = true;
    }
  }
  return { products: Array.from(products), money };
}

async function refreshStock(client: SmartlifeClient, ids: string[]) {
  const fetchedAt = Date.now();
  const quantities = new Map(Array.from((await readProducts(client, ids)).entries()).map(([id, product]) => [id, num(product.quantity)]));
  await applyStock(quantities, fetchedAt);
}

async function receiveLoop() {
  const config = await getConfig();
  if (!config?.enabled) return;
  const client = clientFor(config);
  const state = await getState();
  const now = Date.now();
  const full = forced || now - state.cycleAt >= CYCLE;
  forced = false;
  due.receive = (full ? now : state.cycleAt) + CYCLE;
  const save = (change: Partial<ReceiveState>) => setAppSetting(STATE_KEY, JSON.stringify(Object.assign(state, change)));
  if (full) await save({ cycleAt: now, cycleDoneAt: 0 });
  try {
    if (full) await save({ ...(await syncCatalogue(client)), productsAt: now });
    await renewLease("receive");
    const wide = now - state.wideSalesAt >= 60 * MINUTE;
    const since = wide ? now - 48 * 60 * MINUTE : Math.min(state.salesAt, now) - 30 * MINUTE;
    const { products, money } = await syncSales(client, since, wide);
    if (products.length > 60) await save({ ...(await syncCatalogue(client)), productsAt: now });
    else if (products.length) await refreshStock(client, products);
    await save({ salesAt: now, ...(wide ? { wideSalesAt: now } : {}), balancesDirty: state.balancesDirty || money, error: "", okAt: Date.now() });
  } catch (error) {
    await save({ error: error instanceof Error ? error.message.slice(0, 300) : "خطأ", cycleDoneAt: Date.now() });
    return;
  }
  // الأرصدة منفصلة: عطلها لا يوقف الفواتير والكميات.
  if (full || (state.balancesDirty && now - state.balancesTriedAt >= 45_000)) {
    try {
      const fetchedAt = Date.now();
      const balances = readBalances(await client.v3All("clients/clients_list", 200));
      if (!balances.size) throw new Error("لم يُرجع Smartlife أرصدة مفهومة");
      await applyBalances(balances, fetchedAt);
      await save({ balancesAt: Date.now(), balancesTriedAt: now, balancesDirty: false, balancesError: "" });
    } catch (error) {
      await save({ balancesTriedAt: now, balancesError: error instanceof Error ? error.message.slice(0, 300) : "خطأ" });
    }
  }
  if (full) await save({ cycleDoneAt: Date.now() });
}

/* ---------- التشغيل ---------- */

const LEASE = 3 * MINUTE;
const owner = `${process.pid}-${Math.random().toString(36).slice(2, 10)}`;
const leaseKey = (name: string) => `smartlife_lease_${name}`;
/** المستضيف قد يشغّل أكثر من نسخة من البرنامج؛ نسخة واحدة فقط تعمل على كل حلقة. */
async function takeLease(name: string) {
  const db = await database();
  await db.insert(appSettings).values({ settingKey: leaseKey(name), settingValue: "0" }).onDuplicateKeyUpdate({ set: { settingKey: leaseKey(name) } });
  const [result] = await db.update(appSettings).set({ settingValue: `${Date.now() + LEASE}:${owner}` }).where(and(eq(appSettings.settingKey, leaseKey(name)), sql`cast(substring_index(${appSettings.settingValue}, ':', 1) as unsigned) < ${Date.now()}`));
  return result.affectedRows > 0;
}
const renewLease = async (name: string) => (await database()).update(appSettings).set({ settingValue: `${Date.now() + LEASE}:${owner}` }).where(and(eq(appSettings.settingKey, leaseKey(name)), sql`${appSettings.settingValue} like ${`%:${owner}`}`));
const dropLease = async (name: string) => (await database()).update(appSettings).set({ settingValue: "0" }).where(and(eq(appSettings.settingKey, leaseKey(name)), sql`${appSettings.settingValue} like ${`%:${owner}`}`));

const running: Record<string, Promise<void> | undefined> = {};
const again: Record<string, boolean> = {};
/** موعد الدورة الكاملة التالية كما نعرفه في هذه النسخة؛ الحكم للقيمة المحفوظة في القاعدة. */
const due = { send: 0, receive: 0 };
/** طلب «حدّث الآن»، ولا يضيع إن كان فحص خفيف يجري وقتها. */
let forced = false;
function run(name: "send" | "receive"): Promise<void> {
  if (running[name]) {
    again[name] = true;
    return running[name]!;
  }
  const work = (async () => {
    if (!(await getConfig())?.enabled || !(await takeLease(name))) return;
    try {
      do {
        again[name] = false;
        await (name === "send" ? sendLoop() : receiveLoop());
      } while (name === "send" ? again[name] : forced);
    } finally {
      await dropLease(name);
    }
  })().catch(error => console.warn(`[Smartlife] ${name}:`, error instanceof Error ? error.message : error)).finally(() => { running[name] = undefined; });
  running[name] = work;
  return work;
}

export const syncNow = async () => {
  await run("send");
  forced = true;
  await run("receive");
};
/** بعد كل بيع أو مرتجع أو تحصيل: يرسل فوراً دون أن ينتظر الكاشير. */
export function kickSmartlife() {
  if (process.env.NODE_ENV === "test") return;
  setTimeout(() => void run("send"), 50).unref();
}
export function startSmartlifeSync() {
  let light = Date.now();
  setInterval(() => {
    const now = Date.now();
    const quick = now - light >= 15_000;
    if (quick) light = now;
    // الحلقة نفسها تضع الموعد الصحيح؛ هذا للحالات التي لا تصل إليه (ربط متوقف، أو نسخة أخرى تعمل).
    for (const name of ["send", "receive"] as const) {
      if (!quick && now < due[name]) continue;
      due[name] = Math.max(due[name], now + 5_000);
      void run(name);
    }
  }, 2_000).unref();
}
