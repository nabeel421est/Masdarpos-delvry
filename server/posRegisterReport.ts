import { and, eq, gte, isNull, ne, or } from "drizzle-orm";
import { customerAccountEntries, drivers, erpRecords, orders, posCashRegisterShifts, posSales } from "../drizzle/schema";
import { getDb, getTaxSettings } from "./db";
import { allErpRecords } from "./erp";
import { calculateClassifiedTax, round3, type ProductTaxCategory, type ProductTaxType } from "./services/taxEngine";

type Shift = typeof posCashRegisterShifts.$inferSelect;
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const list = <T>(raw: string | null): T[] => {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** تقرير السجل المفتوح: المبيعات بعد المرتجعات، وحركة النقد الفعلية، وطلبات كل مندوب. */
export async function getRegisterReport(shift: Shift) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [sales, settings, collections, expenses, methods, deliveryRows] = await Promise.all([
    db.select().from(posSales).where(eq(posSales.shiftId, shift.id)),
    getTaxSettings(),
    db.select({ amount: customerAccountEntries.creditAmount }).from(customerAccountEntries)
      .innerJoin(posSales, eq(customerAccountEntries.posSaleId, posSales.id))
      .where(and(eq(customerAccountEntries.entryType, "payment"), eq(posSales.terminalId, shift.terminalId), gte(customerAccountEntries.createdAt, shift.openedAt))),
    // المصروف لا يحمل رقم سجل: يُحسب ما سجّله فاتح السجل أثناء فتحه.
    db.select({ data: erpRecords.data }).from(erpRecords)
      .where(and(eq(erpRecords.section, "expenses"), eq(erpRecords.status, "completed"), eq(erpRecords.createdByAdminId, shift.openedByAdminId), gte(erpRecords.createdAt, shift.openedAt))),
    allErpRecords(["payment-methods"]),
    // فواتير هذا السجل، ومعها طلبات العملاء التي لا ترتبط بأي فاتورة كاشير.
    db.select({ driverId: orders.driverId, name: drivers.name, status: orders.status, saleTotal: posSales.total, orderTotal: orders.grandTotal }).from(orders)
      .leftJoin(posSales, eq(posSales.orderId, orders.id))
      .leftJoin(drivers, eq(orders.driverId, drivers.id))
      .where(and(
        eq(orders.fulfillmentType, "delivery"), ne(orders.status, "cancelled"), isNull(posSales.returnedAt),
        or(eq(posSales.shiftId, shift.id), and(isNull(posSales.id), gte(orders.createdAt, shift.openedAt))),
      )),
  ]);

  const taxModes = {
    vat: { enabled: settings.vatEnabled, rate: Number(settings.vatRate), pricesInclusive: settings.vatPricesInclusive },
    excise: { enabled: settings.exciseEnabled, rate: Number(settings.exciseRate), pricesInclusive: settings.excisePricesInclusive },
  };
  const totals = { total: 0, tax: 0, discount: 0, taxed: 0, untaxed: 0, deferred: 0, cash: 0, card: 0, other: 0, refunds: 0, collected: 0, expenses: 0, cashExpenses: 0 };
  const counts = { sales: 0, taxed: 0, untaxed: 0, payments: 0, refunds: 0, collected: 0, expenses: 0, cashExpenses: 0 };

  for (const sale of sales) {
    // الآجل لا يُرد نقداً: يُخصم من دين العميل.
    if (sale.paymentMethod !== "deferred") {
      const batches = new Map<number, number>();
      for (const item of list<{ batch?: number; batchTotal?: number; lineTotal?: number }>(sale.returnedItemsJson)) {
        const batch = item.batch ?? 1;
        batches.set(batch, item.batchTotal ?? (batches.get(batch) ?? 0) + num(item.lineTotal));
      }
      batches.forEach(amount => { counts.refunds++; totals.refunds += amount; });
    }
    if (sale.returnedAt) continue;

    const total = num(sale.total);
    const breakdown = calculateClassifiedTax(
      list<{ lineTotal?: number; taxCategory?: ProductTaxCategory; taxType?: ProductTaxType }>(sale.itemsJson).map(item => ({ amount: num(item.lineTotal), taxCategory: item.taxCategory, taxType: item.taxType })),
      taxModes,
    );
    const tax = breakdown.vat.taxAmount + breakdown.excise.taxAmount;
    const kind = tax > 0 ? "taxed" : "untaxed";
    counts.sales++;
    counts[kind]++;
    totals[kind] += total;
    totals.total += total;
    totals.tax += tax;
    totals.discount += num(sale.discount);

    const lines = list<{ method?: string; amount?: number }>(sale.paymentLinesJson);
    if (!lines.length) lines.push({ method: sale.paymentMethod, amount: total });
    let nonCash = 0;
    let hasCash = false;
    for (const { method, amount } of lines) {
      if (method === "deferred") totals.deferred += num(amount);
      else counts.payments++;
      if (method === "cash") { hasCash = true; continue; }
      nonCash += num(amount);
      if (["benefit", "atm", "visa", "mastercard", "apple_pay"].includes(method ?? "")) totals.card += num(amount);
      else if (method !== "deferred") totals.other += num(amount);
    }
    // المبلغ المستلم نقداً قد يزيد عن الفاتورة؛ الذي يبقى في الصندوق هو ما يغطيها فقط.
    if (hasCash) totals.cash += Math.max(0, total - nonCash);
  }

  for (const entry of collections) { counts.collected++; totals.collected += num(entry.amount); }
  const cashMethods = new Set(methods.filter(method => method.data.kind === "cash").map(method => String(method.id)));
  for (const row of expenses) {
    const data = JSON.parse(row.data) as { amount?: number; tax?: number; payStatus?: string; method?: { id: string } };
    const amount = num(data.amount) + num(data.tax);
    counts.expenses++;
    totals.expenses += amount;
    if (data.payStatus === "paid" && data.method && cashMethods.has(data.method.id)) { counts.cashExpenses++; totals.cashExpenses += amount; }
  }

  const byDriver = new Map<number, { name: string | null; orders: number; delivered: number; total: number }>();
  for (const row of deliveryRows) {
    const key = row.driverId ?? 0;
    const entry = byDriver.get(key) ?? { name: row.name, orders: 0, delivered: 0, total: 0 };
    entry.orders++;
    if (row.status === "delivered") entry.delivered++;
    entry.total = round3(entry.total + num(row.saleTotal ?? row.orderTotal));
    byDriver.set(key, entry);
  }

  const opening = num(shift.openingBalance);
  const cashPayments = totals.cash + totals.collected;
  const netCash = cashPayments - totals.cashExpenses;
  const rounded = Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, round3(value)])) as typeof totals;
  return {
    counts,
    ...rounded,
    opening: round3(opening),
    netBeforeTax: round3(totals.total - totals.tax),
    // التحصيل لا تُسجَّل طريقته، ويُعامل نقداً كما في الربط مع Smartlife.
    payments: round3(cashPayments + totals.card + totals.other),
    paymentsCount: counts.payments + counts.collected,
    cashPayments: round3(cashPayments),
    netCash: round3(netCash),
    expectedCash: round3(opening + netCash),
    drivers: Array.from(byDriver.values()).sort((a, b) => b.orders - a.orders || b.total - a.total),
  };
}
