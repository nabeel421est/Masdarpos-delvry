import { and, desc, eq, gte, inArray, isNotNull, lt, ne, sql } from "drizzle-orm";
import {
  admins, couponUsageLog, customers, erpRecords, inventoryMovements, posCashRegisterShifts, posSaleCancellationAudits, posSales,
  purchaseOrderItems, purchaseOrders, rewardLedger, storeCategories, storeProductCompositeItems, storeProducts,
} from "../drizzle/schema";
import { getErpSection, type ErpRefValue } from "../shared/erpSections";
import { getDb } from "./db";
import { allErpRecords, erpAccounts, ErpError, getErpSettings, type ErpData, type ErpRecord } from "./erp";

type Cell = string | number | null;
export type ErpReport = { columns: Array<{ ar: string; en: string; kind?: "money" | "number" }>; rows: Cell[][]; totals?: Cell[]; truncated?: boolean };
type Range = { from: string; to: string };

const MAX_ROWS = 2000;
const DAY = 86_400_000;
/** البحرين UTC+3 طوال السنة. */
const OFFSET = 3 * 3_600_000;
const localDate = (date: Date) => new Date(date.getTime() + OFFSET).toISOString().slice(0, 10);
const localTime = (date: Date) => new Date(date.getTime() + OFFSET).toISOString().slice(0, 16).replace("T", " ");
const today = () => localDate(new Date());
const startOf = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const round3 = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const ref = (value: unknown) => (value as ErpRefValue | undefined) ?? { id: "", label: "" };

/** أعمدة بصيغة "عربي~English~kind"؛ أعمدة المبالغ تُجمع في سطر الإجمالي. */
function table(columns: string[], rows: Cell[][], sumNumbers = true): ErpReport {
  const parsed = columns.map(column => {
    const [ar, en, kind] = column.split("~");
    return { ar, en, kind: kind as "money" | "number" | undefined };
  });
  const clean = rows.map(row => row.map(cell => (typeof cell === "number" ? round3(cell) : cell)));
  const canSum = sumNumbers && rows.length > 0 && parsed.some(column => column.kind);
  const totals = canSum ? parsed.map((column, index) => (column.kind ? round3(clean.reduce((sum, row) => sum + num(row[index]), 0)) : null)) : undefined;
  return { columns: parsed, rows: clean.slice(0, MAX_ROWS), totals, truncated: clean.length > MAX_ROWS };
}

async function database() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
}

type SaleItem = { productId?: number; name?: string; quantity?: number; baseQuantity?: number; lineTotal?: number; costTotal?: number; unitCost?: number };
const itemsOf = (json: string): SaleItem[] => {
  try {
    const items = JSON.parse(json);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
};
const costOf = (item: SaleItem) => num(item.unitCost) * num(item.quantity);

/** فواتير الكاشير بعد استبعاد المرتجعة بالكامل؛ المرتجعة جزئياً محفوظة بما بقي منها. */
async function salesIn({ from, to }: Range) {
  const db = await database();
  return db.select().from(posSales).where(and(gte(posSales.createdAt, startOf(from)), lt(posSales.createdAt, new Date(startOf(to).getTime() + DAY)), ne(posSales.returnStatus, "full"))).orderBy(desc(posSales.createdAt));
}

async function purchasesIn(range?: Range) {
  const db = await database();
  const received = inArray(purchaseOrders.status, ["received", "partially_received"]);
  const orders = await db.select().from(purchaseOrders).where(range ? and(received, gte(purchaseOrders.createdAt, startOf(range.from)), lt(purchaseOrders.createdAt, new Date(startOf(range.to).getTime() + DAY))) : received).orderBy(desc(purchaseOrders.createdAt));
  const items = orders.length ? await db.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, orders.map(order => order.id))) : [];
  const byOrder = new Map<number, typeof items>();
  for (const item of items) byOrder.set(item.purchaseOrderId, [...(byOrder.get(item.purchaseOrderId) ?? []), item]);
  return orders.map(order => {
    const lines = byOrder.get(order.id) ?? [];
    return { ...order, lines, total: lines.reduce((sum, line) => sum + line.receivedQuantity * num(line.unitCost), 0) };
  });
}

const names = async () => {
  const db = await database();
  const [customerRows, adminRows] = await Promise.all([db.select({ id: customers.id, name: customers.name, phone: customers.phone }).from(customers), db.select({ id: admins.id, name: admins.name }).from(admins)]);
  return { customer: new Map(customerRows.map(row => [row.id, row.name || row.phone])), admin: new Map(adminRows.map(row => [row.id, row.name ?? ""])) };
};

const inRange = ({ from, to }: Range) => (row: ErpRecord) => Boolean(row.recordDate && row.recordDate >= from && row.recordDate <= to);

/** يجمع صفوفاً حسب مفتاح ويعيدها مرتبة. */
function group<T>(rows: T[], keyOf: (row: T) => string, values: (row: T) => number[]) {
  const sums = new Map<string, number[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const next = values(row);
    const current = sums.get(key);
    sums.set(key, current ? current.map((value, index) => value + next[index]) : next);
  }
  return Array.from(sums, ([key, totals]) => [key, ...totals] as [string, ...number[]]);
}
const byFirst = (a: Cell[], b: Cell[]) => String(b[0]).localeCompare(String(a[0]));

// ==================== المحاسبة ====================
type Posting = { date: string; reference: string; source: string; statement: string; account: string; debit: number; credit: number; costCenter: string };
const LEDGER_SECTIONS = ["journal-entries", "payment-vouchers", "receipt-vouchers", "transfer-vouchers"];

export function postingsOf(records: ErpRecord[]): Posting[] {
  return records.filter(row => row.status === "approved").flatMap(row => {
    const common = { date: row.recordDate ?? "", reference: row.reference, source: getErpSection(row.section)?.ar ?? row.section, statement: String(row.data.statement ?? "") };
    if (row.section === "journal-entries") {
      return (row.data.lines as ErpData[]).map(line => ({ ...common, statement: String(line.statement ?? common.statement), account: ref(line.account).id, debit: num(line.debit), credit: num(line.credit), costCenter: ref(line.costCenter).label }));
    }
    const amount = num(row.data.amount);
    const costCenter = ref(row.data.costCenter).label;
    return [
      { ...common, account: ref(row.data.debitAccount).id, debit: amount, credit: 0, costCenter },
      { ...common, account: ref(row.data.creditAccount).id, debit: 0, credit: amount, costCenter },
    ];
  });
}

async function ledger() {
  const [records, accounts] = await Promise.all([allErpRecords(LEDGER_SECTIONS), erpAccounts(true)]);
  return { postings: postingsOf(records), accounts: new Map(accounts.map(account => [account.code, account])) };
}
const RESULT_TYPES = ["purchase", "sale", "expense", "revenue"];
const TYPE_NAMES: Record<string, string> = { asset: "الأصول", liability: "الخصوم", equity: "حقوق الملكية", purchase: "صافي المشتريات", sale: "صافي المبيعات", expense: "المصروفات", revenue: "الإيرادات" };

async function accountBalances(filter: (posting: Posting) => boolean) {
  const { postings, accounts } = await ledger();
  return group(postings.filter(filter), row => row.account, row => [row.debit, row.credit])
    .map(([code, debit, credit]) => ({ code, debit, credit, name: accounts.get(code)?.name ?? code, type: accounts.get(code)?.type ?? "" }))
    .sort((a, b) => a.code.localeCompare(b.code));
}
const netResult = (balances: Awaited<ReturnType<typeof accountBalances>>) => balances.filter(row => RESULT_TYPES.includes(row.type)).reduce((sum, row) => sum + row.credit - row.debit, 0);

// ==================== الديون والأقساط ====================
const AGING = ["حتى 30 يوماً~Up to 30 days~money", "31–60~31–60~money", "61–90~61–90~money", "أكثر من 90~Over 90~money"];
const bucket = (amount: number, age: number) => [age <= 30, age > 30 && age <= 60, age > 60 && age <= 90, age > 90].map(hit => (hit ? amount : 0));

const addPeriods = (start: string, schedule: string, count: number) => {
  if (schedule === "week" || schedule === "twoweeks") return new Date(Date.parse(start) + count * (schedule === "week" ? 7 : 14) * DAY).toISOString().slice(0, 10);
  const months = count * (schedule === "quarter" ? 3 : schedule === "year" ? 12 : 1);
  const [year, month, day] = start.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
};

/** أقساط العقد غير المسددة بتواريخها؛ فرق التقريب يضاف إلى القسط الأخير. */
export function unpaidInstallments(data: ErpData) {
  const count = num(data.count);
  const each = Math.floor((num(data.amount) / count) * 1000) / 1000;
  return Array.from({ length: count - num(data.paidCount) }, (_, index) => {
    const number = num(data.paidCount) + index + 1;
    return { number, dueDate: addPeriods(String(data.startDate), String(data.schedule), number - 1), amount: number === count ? round3(num(data.amount) - each * (count - 1)) : each };
  });
}

/** الإهلاك بطريقة القسط الثابت حتى تاريخ معيّن. */
export function depreciation(data: ErpData, until: string) {
  const base = Math.max(0, num(data.value) - num(data.salvage));
  const monthly = base / (num(data.years) * 12);
  const [startYear, startMonth, startDay] = String(data.purchaseDate).split("-").map(Number);
  const [year, month, day] = until.split("-").map(Number);
  const months = Math.max(0, (year - startYear) * 12 + month - startMonth - (day < startDay ? 1 : 0));
  const total = Math.min(base, monthly * months);
  return { monthly: round3(monthly), total: round3(total), net: round3(num(data.value) - total) };
}

const productRows = async () => (await database()).select({
  id: storeProducts.id, name: storeProducts.name, barcode: storeProducts.barcode, stock: storeProducts.stockQuantity, cost: storeProducts.costPrice, price: storeProducts.price, reorder: storeProducts.reorderPoint,
  expiry: storeProducts.expiryDate, categoryId: storeProducts.categoryId, category: storeProducts.category, type: storeProducts.productType, unit: storeProducts.unitLabel, conversions: storeProducts.unitConversions,
}).from(storeProducts).orderBy(storeProducts.name);
const categoryNames = async () => new Map((await (await database()).select({ id: storeCategories.id, name: storeCategories.name }).from(storeCategories)).map(row => [row.id, row.name]));

const soldByProduct = async (range: Range) => {
  const lines = (await salesIn(range)).flatMap(sale => itemsOf(sale.itemsJson));
  const label = new Map(lines.map(line => [String(line.productId), line.name ?? ""]));
  return group(lines, line => String(line.productId), line => [num(line.quantity), num(line.lineTotal), costOf(line)]).map(([id, quantity, total, cost]) => ({ id: Number(id), name: label.get(id) ?? "", quantity, total, cost }));
};

const movements = async ({ from, to }: Range, kind?: (row: { referenceType: string | null; movementType: string }) => boolean) => {
  const db = await database();
  const [rows, people] = await Promise.all([
    db.select({ date: inventoryMovements.createdAt, name: storeProducts.name, movementType: inventoryMovements.movementType, quantity: inventoryMovements.quantity, before: inventoryMovements.quantityBefore, after: inventoryMovements.quantityAfter, referenceType: inventoryMovements.referenceType, note: inventoryMovements.note, adminId: inventoryMovements.performedByAdminId })
      .from(inventoryMovements).leftJoin(storeProducts, eq(storeProducts.id, inventoryMovements.productId)).where(and(gte(inventoryMovements.createdAt, startOf(from)), lt(inventoryMovements.createdAt, new Date(startOf(to).getTime() + DAY)))).orderBy(desc(inventoryMovements.id)).limit(10_000),
    names(),
  ]);
  const label: Record<string, string> = { opening: "رصيد افتتاحي", purchase: "شراء", sale: "بيع", adjustment_in: "إضافة", adjustment_out: "خصم", stock_count: "جرد", return: "مرتجع" };
  return table(["التاريخ~Date", "الصنف~Product", "النوع~Type", "الكمية~Quantity", "قبل~Before", "بعد~After", "البيان~Note", "بواسطة~By"],
    (kind ? rows.filter(kind) : rows).map(row => [localTime(row.date), row.name, label[row.movementType] ?? row.movementType, row.quantity, row.before, row.after, row.note, people.admin.get(row.adminId ?? 0) ?? null]), false);
};

const recordsReport = (keys: string[], columns: string[], toRow: (row: ErpRecord) => Cell[], filter: (row: ErpRecord) => boolean = () => true) => async (range: Range) =>
  table(columns, (await allErpRecords(keys)).filter(inRange(range)).filter(filter).reverse().map(toRow));
const statusName = (row: ErpRecord) => getErpSection(row.section)?.fields.find(field => field.key === "status")?.options?.find(option => option.value === row.status)?.ar ?? row.status;
const expenseRecords = async (range: Range) => (await allErpRecords(["expenses"])).filter(row => row.status === "completed" && inRange(range)(row));
const expenseTotal = (row: ErpRecord) => num(row.data.amount) + num(row.data.tax);

const supplierTotals = async () => {
  const [orders, vouchers, suppliers] = await Promise.all([purchasesIn(), allErpRecords(["payment-vouchers"]), allErpRecords(["suppliers"])]);
  const totals = new Map<string, { purchases: number; paid: number; count: number }>(suppliers.map(row => [row.title, { purchases: 0, paid: 0, count: 0 }]));
  const entry = (name: string) => totals.get(name) ?? totals.set(name, { purchases: 0, paid: 0, count: 0 }).get(name)!;
  for (const order of orders) {
    const current = entry(order.supplierName || "بلا مورد");
    current.purchases += order.total;
    current.count += 1;
  }
  for (const row of vouchers) if (row.status === "approved" && ref(row.data.supplier).id) entry(ref(row.data.supplier).label).paid += num(row.data.amount);
  return totals;
};
const customerDebts = async () => (await database()).select({ id: customers.id, name: customers.name, phone: customers.phone, balance: customers.deferredBalance, limit: customers.deferredCreditLimit }).from(customers).where(ne(customers.deferredBalance, "0.000")).orderBy(desc(customers.deferredBalance));

const METHOD_NAMES: Record<string, string> = { cash: "نقداً", card: "بطاقة", benefit: "بنفت", deferred: "آجل", mixed: "متعدد" };

const REPORTS: Record<string, (range: Range) => Promise<ErpReport>> = {
  // ----- المحاسبة -----
  "all-vouchers": recordsReport(LEDGER_SECTIONS.slice(1), ["التاريخ~Date", "المرجع~Reference", "نوع السند~Voucher type", "إلى حساب~Debit account", "من حساب~Credit account", "البيان~Statement", "الحالة~Status", "المبلغ~Amount~money"],
    row => [row.recordDate, row.reference, getErpSection(row.section)!.ar, ref(row.data.debitAccount).label, ref(row.data.creditAccount).label, String(row.data.statement ?? ""), statusName(row), num(row.amount)]),
  "account-ledger": async range => {
    const { postings, accounts } = await ledger();
    const balance = new Map<string, number>();
    const rows: Cell[][] = [];
    for (const row of postings.sort((a, b) => a.account.localeCompare(b.account) || a.date.localeCompare(b.date))) {
      const next = (balance.get(row.account) ?? 0) + row.debit - row.credit;
      balance.set(row.account, next);
      if (row.date >= range.from && row.date <= range.to) rows.push([`${row.account} ${accounts.get(row.account)?.name ?? ""}`, row.date, row.reference, row.source, row.statement, row.debit, row.credit, round3(next)]);
    }
    const result = table(["الحساب~Account", "التاريخ~Date", "المرجع~Reference", "المصدر~Source", "البيان~Statement", "مدين~Debit~money", "دائن~Credit~money", "الرصيد~Balance"], rows);
    return result;
  },
  "trial-balance": async range => table(["رقم الحساب~Code", "الحساب~Account", "مدين~Debit~money", "دائن~Credit~money", "رصيد مدين~Debit balance~money", "رصيد دائن~Credit balance~money"],
    (await accountBalances(row => row.date <= range.to)).map(row => [row.code, row.name, row.debit, row.credit, Math.max(0, row.debit - row.credit), Math.max(0, row.credit - row.debit)])),
  "income-statement": async range => {
    const balances = (await accountBalances(row => row.date >= range.from && row.date <= range.to)).filter(row => RESULT_TYPES.includes(row.type));
    const result = table(["النوع~Type", "الحساب~Account", "المبلغ~Amount~money"], balances.map(row => [TYPE_NAMES[row.type], row.name, row.credit - row.debit]));
    if (result.totals) result.totals[0] = "صافي الربح أو الخسارة";
    return result;
  },
  "financial-position": async range => {
    const balances = await accountBalances(row => row.date <= range.to);
    const rows: Cell[][] = balances.filter(row => !RESULT_TYPES.includes(row.type)).map(row => [TYPE_NAMES[row.type] ?? "غير مصنف", row.name, row.type === "asset" ? row.debit - row.credit : null, row.type === "asset" ? null : row.credit - row.debit]);
    const net = netResult(balances);
    if (net) rows.push(["حقوق الملكية", "صافي الربح أو الخسارة المرحّل", null, net]);
    return table(["النوع~Type", "الحساب~Account", "الأصول~Assets~money", "الخصوم وحقوق الملكية~Liabilities and equity~money"], rows);
  },
  "cash-flow": async range => {
    const rows = (await allErpRecords(LEDGER_SECTIONS.slice(1))).filter(row => row.status === "approved" && row.section !== "transfer-vouchers" && inRange(range)(row));
    return table(["النوع~Type", "المقبوضات~Receipts~money", "المدفوعات~Payments~money", "الصافي~Net~money"],
      group(rows, row => getErpSection(row.section)!.ar, row => (row.section === "receipt-vouchers" ? [num(row.amount), 0, num(row.amount)] : [0, num(row.amount), -num(row.amount)])));
  },
  "profit-distribution": async range => {
    const net = netResult(await accountBalances(row => row.date >= range.from && row.date <= range.to));
    return table(["الشريك~Partner", "النسبة %~Share %~number", "النصيب~Amount~money"], (await allErpRecords(["partners"])).filter(row => row.status === "active").map(row => [row.title, num(row.data.share), (net * num(row.data.share)) / 100]));
  },
  "cost-center-details": async range => {
    const { postings, accounts } = await ledger();
    const rows = postings.filter(row => row.costCenter && row.date >= range.from && row.date <= range.to && RESULT_TYPES.includes(accounts.get(row.account)?.type ?? ""));
    return table(["مركز التكلفة~Cost center", "المصروفات~Expenses~money", "الإيرادات~Revenue~money", "الباقي~Net~money"],
      group(rows, row => row.costCenter, row => (["sale", "revenue"].includes(accounts.get(row.account)!.type) ? [0, row.credit - row.debit, row.credit - row.debit] : [row.debit - row.credit, 0, row.credit - row.debit])));
  },
  "asset-depreciation": async () => table(["رقم الأصل~Number", "الأصل~Asset", "تاريخ الشراء~Purchased", "القيمة~Value~money", "الإهلاك الشهري~Monthly~money", "إجمالي الإهلاك~Total depreciation~money", "صافي القيمة~Net value~money"],
    (await allErpRecords(["assets"])).filter(row => row.status === "active").map(row => {
      const result = depreciation(row.data, today());
      return [String(row.data.code ?? row.reference), row.title, String(row.data.purchaseDate), num(row.data.value), result.monthly, result.total, result.net];
    })),
  "item-balances": async () => table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "التكلفة~Cost", "قيمة الرصيد~Stock value~money"],
    (await productRows()).filter(row => row.stock != null && row.stock !== 0).map(row => [row.barcode, row.name, row.stock, num(row.cost), row.stock! * num(row.cost)])),
  "customer-balances": async () => table(["العميل~Customer", "الهاتف~Phone", "حد الائتمان~Credit limit", "الرصيد~Balance~money"], (await customerDebts()).map(row => [row.name, row.phone, row.limit == null ? null : num(row.limit), num(row.balance)])),
  "supplier-balances": async () => table(["المورد~Supplier", "المشتريات~Purchases~money", "المدفوع~Paid~money", "الرصيد~Balance~money"], Array.from(await supplierTotals(), ([name, row]) => [name, row.purchases, row.paid, row.purchases - row.paid])),
  "installments-due": async () => {
    const settings = await getErpSettings("installment-settings");
    const limit = new Date(Date.parse(today()) + num(settings.alertDays ?? 30) * DAY).toISOString().slice(0, 10);
    const rows = (await allErpRecords(["payment-installments", "receipt-installments"])).flatMap(row => unpaidInstallments(row.data).filter(item => item.dueDate <= limit)
      .map(item => [item.dueDate, getErpSection(row.section)!.ar, row.reference, row.title, `${item.number} / ${row.data.count}`, Math.max(0, daysBetween(item.dueDate, today())), item.amount] as Cell[]));
    return table(["الاستحقاق~Due date", "النوع~Type", "المرجع~Reference", "الطرف~Party", "القسط~Installment", "أيام التأخير~Days late", "المبلغ~Amount~money"], rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  },

  // ----- المبيعات -----
  "sales-list": async range => {
    const [sales, people] = await Promise.all([salesIn(range), names()]);
    return table(["التاريخ~Date", "الفاتورة~Invoice", "العميل~Customer", "الكاشير~Cashier", "طريقة الدفع~Payment", "الخصم~Discount~money", "الإجمالي~Total~money", "آجل~Due~money"],
      sales.map(sale => [localTime(sale.createdAt), sale.invoiceNumber, people.customer.get(sale.customerId ?? 0) ?? null, people.admin.get(sale.cashierAdminId) ?? null, METHOD_NAMES[sale.paymentMethod] ?? sale.paymentMethod, num(sale.discount), num(sale.total), num(sale.deferredAmount) - num(sale.deferredPaidAmount)]));
  },
  "daily-sales": async range => table(["اليوم~Day", "الفواتير~Invoices~number", "الخصم~Discount~money", "الإجمالي~Total~money"], group(await salesIn(range), sale => localDate(sale.createdAt), sale => [1, num(sale.discount), num(sale.total)]).sort(byFirst)),
  "monthly-sales": async range => table(["الشهر~Month", "الفواتير~Invoices~number", "الخصم~Discount~money", "الإجمالي~Total~money"], group(await salesIn(range), sale => localDate(sale.createdAt).slice(0, 7), sale => [1, num(sale.discount), num(sale.total)]).sort(byFirst)),
  "product-sales": async range => table(["الصنف~Product", "الكمية~Quantity~number", "المبيعات~Sales~money", "التكلفة~Cost~money", "الربح~Profit~money"], (await soldByProduct(range)).sort((a, b) => b.total - a.total).map(row => [row.name, row.quantity, row.total, row.cost, row.total - row.cost])),
  "best-sellers": async range => table(["الترتيب~Rank", "الصنف~Product", "الكمية~Quantity", "المبيعات~Sales~money"], (await soldByProduct(range)).sort((a, b) => b.quantity - a.quantity).slice(0, 50).map((row, index) => [index + 1, row.name, row.quantity, row.total])),
  "category-sales": async range => {
    const [sold, products, categories] = await Promise.all([soldByProduct(range), productRows(), categoryNames()]);
    const categoryOf = new Map(products.map(row => [row.id, categories.get(row.categoryId ?? 0) ?? row.category ?? "بلا فئة"]));
    return table(["الفئة~Category", "الكمية~Quantity~number", "المبيعات~Sales~money", "الربح~Profit~money"], group(sold, row => categoryOf.get(row.id) ?? "بلا فئة", row => [row.quantity, row.total, row.total - row.cost]).sort((a, b) => b[2] - a[2]));
  },
  "stagnant-products": async range => {
    const [sold, products] = await Promise.all([soldByProduct(range), productRows()]);
    const active = new Set(sold.map(row => row.id));
    return table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "قيمة الرصيد~Stock value~money"], products.filter(row => num(row.stock) > 0 && !active.has(row.id)).sort((a, b) => num(b.stock) * num(b.cost) - num(a.stock) * num(a.cost)).map(row => [row.barcode, row.name, row.stock, num(row.stock) * num(row.cost)]));
  },
  "payments-by-method": async range => {
    const lines = (await salesIn(range)).flatMap(sale => {
      try {
        const parsed = JSON.parse(sale.paymentLinesJson ?? "null");
        if (Array.isArray(parsed) && parsed.length) return parsed.map(line => ({ method: String(line.method), amount: num(line.amount) }));
      } catch { /* تُستخدم وسيلة الفاتورة الرئيسية */ }
      return [{ method: sale.paymentMethod, amount: num(sale.total) }];
    });
    return table(["طريقة الدفع~Payment method", "العمليات~Count~number", "المبلغ~Amount~money"], group(lines, line => METHOD_NAMES[line.method] ?? line.method, line => [1, line.amount]));
  },
  "gross-profit": async range => table(["اليوم~Day", "المبيعات~Sales~money", "التكلفة~Cost~money", "الخصم~Discount~money", "إجمالي الربح~Gross profit~money"], group(await salesIn(range), sale => localDate(sale.createdAt), sale => {
    const items = itemsOf(sale.itemsJson);
    const sales = items.reduce((sum, item) => sum + num(item.lineTotal), 0);
    const cost = items.reduce((sum, item) => sum + costOf(item), 0);
    return [sales, cost, num(sale.discount), sales - cost - num(sale.discount)];
  }).sort(byFirst)),
  "sales-costs": async range => table(["الصنف~Product", "الكمية~Quantity~number", "متوسط التكلفة~Average cost", "إجمالي التكلفة~Total cost~money"], (await soldByProduct(range)).sort((a, b) => b.cost - a.cost).map(row => [row.name, row.quantity, row.quantity ? row.cost / row.quantity : 0, row.cost])),
  "customers-report": async range => {
    const [sales, people] = await Promise.all([salesIn(range), names()]);
    return table(["العميل~Customer", "الفواتير~Invoices~number", "المشتريات~Total~money", "آجل~Due~money"], group(sales, sale => people.customer.get(sale.customerId ?? 0) ?? "بلا عميل", sale => [1, num(sale.total), num(sale.deferredAmount) - num(sale.deferredPaidAmount)]).sort((a, b) => b[2] - a[2]));
  },
  "staff-report": async range => {
    const [sales, people] = await Promise.all([salesIn(range), names()]);
    return table(["الموظف~Employee", "الفواتير~Invoices~number", "المبيعات~Sales~money"], group(sales, sale => people.admin.get(sale.cashierAdminId) ?? `#${sale.cashierAdminId}`, sale => [1, num(sale.total)]).sort((a, b) => b[2] - a[2]));
  },
  "sales-returns": async ({ from, to }) => {
    const db = await database();
    const [rows, people] = await Promise.all([db.select().from(posSales).where(and(isNotNull(posSales.returnedItemsJson), ne(posSales.returnStatus, "none"))).orderBy(desc(posSales.createdAt)), names()]);
    const result: Cell[][] = [];
    for (const sale of rows) {
      const day = localDate(sale.returnedAt ?? sale.createdAt);
      if (day < from || day > to) continue;
      const items = itemsOf(sale.returnedItemsJson!);
      result.push([day, sale.invoiceNumber, people.customer.get(sale.customerId ?? 0) ?? null, sale.returnStatus === "full" ? "كامل" : "جزئي", items.map(item => `${item.name} × ${item.quantity}`).join("، "), sale.returnNote, items.reduce((sum, item) => sum + num(item.lineTotal), 0)]);
    }
    return table(["التاريخ~Date", "الفاتورة~Invoice", "العميل~Customer", "النوع~Type", "الأصناف~Items", "السبب~Reason", "قيمة الأصناف~Items value~money"], result);
  },
  "cancelled-sales": async ({ from, to }) => {
    const db = await database();
    const [rows, people] = await Promise.all([db.select().from(posSaleCancellationAudits).where(and(gte(posSaleCancellationAudits.cancelledAt, startOf(from)), lt(posSaleCancellationAudits.cancelledAt, new Date(startOf(to).getTime() + DAY)))).orderBy(desc(posSaleCancellationAudits.id)), names()]);
    return table(["تاريخ الإلغاء~Cancelled at", "العميل~Customer", "ألغاها~Cancelled by", "عدد الأصناف~Items~number", "المبلغ~Amount~money"], rows.map(row => [localTime(row.cancelledAt), people.customer.get(row.customerId ?? 0) ?? null, row.approvedByAdminName, row.lineCount, num(row.totalAmount)]));
  },
  "shifts-report": async ({ from, to }) => {
    const db = await database();
    const [rows, people] = await Promise.all([db.select().from(posCashRegisterShifts).where(and(gte(posCashRegisterShifts.openedAt, startOf(from)), lt(posCashRegisterShifts.openedAt, new Date(startOf(to).getTime() + DAY)))).orderBy(desc(posCashRegisterShifts.id)), names()]);
    return table(["فُتحت~Opened", "أُغلقت~Closed", "الكاشير~Cashier", "الحالة~Status", "رصيد الفتح~Opening~money", "رصيد الإغلاق~Closing~money"], rows.map(row => [localTime(row.openedAt), row.closedAt ? localTime(row.closedAt) : null, people.admin.get(row.openedByAdminId) ?? null, row.status === "open" ? "مفتوحة" : "مغلقة", num(row.openingBalance), num(row.closingBalance)]));
  },
  "coupons-report": async ({ from, to }) => {
    const db = await database();
    const rows = await db.select().from(couponUsageLog).where(and(gte(couponUsageLog.createdAt, startOf(from)), lt(couponUsageLog.createdAt, new Date(startOf(to).getTime() + DAY))));
    return table(["الكوبون~Coupon", "مرات الاستخدام~Uses~number", "قيمة الخصم~Discount~money"], group(rows, row => row.couponCode, row => [1, num(row.discountAmount)]));
  },
  "points-balances": async () => table(["العميل~Customer", "الهاتف~Phone", "النقاط~Points~number"], (await (await database()).select({ name: customers.name, phone: customers.phone, points: customers.rewardPoints }).from(customers)).filter(row => num(row.points) !== 0).sort((a, b) => num(b.points) - num(a.points)).map(row => [row.name, row.phone, num(row.points)])),
  "points-report": async ({ from, to }) => {
    const db = await database();
    const [rows, people] = await Promise.all([db.select().from(rewardLedger).where(and(gte(rewardLedger.createdAt, startOf(from)), lt(rewardLedger.createdAt, new Date(startOf(to).getTime() + DAY)))).orderBy(desc(rewardLedger.id)), names()]);
    const label: Record<string, string> = { earned: "اكتساب", redeemed: "استبدال", adjustment: "تسوية", expired: "انتهاء" };
    return table(["التاريخ~Date", "العميل~Customer", "النوع~Type", "البيان~Note", "النقاط~Points~number"], rows.map(row => [localTime(row.createdAt), people.customer.get(row.customerId) ?? null, label[row.entryType] ?? row.entryType, row.referenceLabel, row.points]));
  },
  "commissions-report": async range => {
    const [sales, reps, settings] = await Promise.all([allErpRecords(["representative-sales"]), allErpRecords(["sales-representatives"]), getErpSettings("commission-settings")]);
    const byId = new Map(reps.map(row => [String(row.id), row.data]));
    const rows = sales.filter(inRange(range)).map(row => {
      const rep = byId.get(ref(row.data.representative).id) ?? {};
      const base = rep.commissionType === "paid" ? num(row.data.paid) : num(row.data.total);
      const commission = rep.commissionType === "fixed" ? num(rep.commission) : (base * num(rep.commission)) / 100;
      return { name: ref(row.data.representative).label, total: num(row.data.total), paid: num(row.data.paid), commission: commission < num(settings.minimum) ? 0 : commission };
    });
    return table(["المندوب~Representative", "الفواتير~Invoices~number", "المبيعات~Sales~money", "المدفوع~Paid~money", "العمولة~Commission~money"], group(rows, row => row.name, row => [1, row.total, row.paid, row.commission]));
  },
  "representative-locations": async () => table(["المندوب~Representative", "الهاتف~Phone", "العنوان~Address", "خط العرض~Latitude", "خط الطول~Longitude"], (await allErpRecords(["sales-representatives"])).map(row => [row.title, String(row.data.phone ?? ""), String(row.data.address ?? ""), String(row.data.latitude ?? ""), String(row.data.longitude ?? "")])),
  "quotes-report": recordsReport(["quotes"], ["التاريخ~Date", "المرجع~Reference", "العميل~Customer", "الحالة~Status", "المبلغ~Amount~money"], row => [row.recordDate, row.reference, row.title, statusName(row), num(row.amount)]),

  // ----- المخزون -----
  "bundled-products": async () => table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "السعر~Price"], (await productRows()).filter(row => row.type === "bundle").map(row => [row.barcode, row.name, row.stock, num(row.price)]), false),
  "manufactured-products": async () => table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "السعر~Price"], (await productRows()).filter(row => row.type === "manufactured").map(row => [row.barcode, row.name, row.stock, num(row.price)]), false),
  "unit-prices": async () => table(["الصنف~Product", "الوحدة الأساسية~Base unit", "الوحدة~Unit", "المعامل~Factor", "السعر~Price"], (await productRows()).flatMap(row => {
    try {
      const units = JSON.parse(row.conversions ?? "[]") as Array<{ label: string; factor: number; price?: number | null }>;
      return units.map(unit => [row.name, row.unit, unit.label, num(unit.factor), unit.price == null ? num(row.price) * num(unit.factor) : num(unit.price)] as Cell[]);
    } catch {
      return [];
    }
  }), false),
  "low-stock": async () => table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "حد الطلب~Reorder limit"], (await productRows()).filter(row => num(row.reorder) > 0 && row.stock != null && row.stock <= row.reorder!).sort((a, b) => a.stock! - b.stock!).map(row => [row.barcode, row.name, row.stock, row.reorder]), false),
  "expiry-alerts": async () => {
    const now = today();
    const alertDays = num((await getErpSettings("settings-items")).expiryAlertDays);
    return table(["الباركود~Barcode", "الصنف~Product", "الرصيد~Stock", "تاريخ الانتهاء~Expiry date", "الأيام المتبقية~Days left"], (await productRows()).filter(row => row.expiry && daysBetween(now, row.expiry) <= alertDays).sort((a, b) => b.expiry!.localeCompare(a.expiry!)).map(row => [row.barcode, row.name, row.stock, row.expiry, daysBetween(now, row.expiry!)]), false);
  },
  "stock-by-category": async () => {
    const [products, categories] = await Promise.all([productRows(), categoryNames()]);
    return table(["الفئة~Category", "عدد الأصناف~Products~number", "الكمية~Quantity~number", "قيمة التكلفة~Cost value~money", "قيمة البيع~Sale value~money"], group(products, row => categories.get(row.categoryId ?? 0) ?? row.category ?? "بلا فئة", row => [1, num(row.stock), num(row.stock) * num(row.cost), num(row.stock) * num(row.price)]).sort((a, b) => b[3] - a[3]));
  },
  "stock-movements": range => movements(range),
  "stock-count-report": range => movements(range, row => row.movementType === "stock_count"),
  "adjustments-report": range => movements(range, row => row.movementType.startsWith("adjustment") && !["stock-issue-orders", "stock-supply-orders", "purchase-returns"].includes(row.referenceType ?? "")),
  "issue-orders-report": recordsReport(["stock-issue-orders"], ["التاريخ~Date", "المرجع~Reference", "المستلم~Recipient", "الحالة~Status", "القيمة~Value~money"], row => [row.recordDate, row.reference, String(row.data.person ?? ""), statusName(row), num(row.amount)]),
  "transfers-report": recordsReport(["stock-transfers"], ["التاريخ~Date", "المرجع~Reference", "من~From", "إلى~To", "الحالة~Status", "القيمة~Value~money"], row => [row.recordDate, row.reference, ref(row.data.fromBranch).label, ref(row.data.toBranch).label, statusName(row), num(row.amount)]),
  "raw-materials": async () => {
    const db = await database();
    const [items, products] = await Promise.all([db.select().from(storeProductCompositeItems), productRows()]);
    const byId = new Map(products.map(row => [row.id, row.name]));
    return table(["المنتج~Product", "الصنف الخام~Raw material", "الكمية~Quantity", "الوحدة~Unit", "التكلفة~Cost~money"], items.map(row => [byId.get(row.productId) ?? null, byId.get(row.componentProductId) ?? null, num(row.quantity), row.unitLabel, num(row.quantity) * num(row.unitCost)]));
  },

  // ----- المشتريات والمصروفات -----
  "purchases-list": async range => table(["التاريخ~Date", "المرجع~Reference", "المورد~Supplier", "الفاتورة~Invoice", "الإجمالي~Total~money"], (await purchasesIn(range)).map(row => [localDate(row.createdAt), row.reference, row.supplierName, row.invoiceNumber, row.total])),
  "daily-purchases": async range => table(["اليوم~Day", "الطلبات~Orders~number", "الإجمالي~Total~money"], group(await purchasesIn(range), row => localDate(row.createdAt), row => [1, row.total]).sort(byFirst)),
  "monthly-purchases": async range => table(["الشهر~Month", "الطلبات~Orders~number", "الإجمالي~Total~money"], group(await purchasesIn(range), row => localDate(row.createdAt).slice(0, 7), row => [1, row.total]).sort(byFirst)),
  "product-purchases": async range => table(["الصنف~Product", "الكمية~Quantity~number", "الإجمالي~Total~money"], group((await purchasesIn(range)).flatMap(row => row.lines), line => line.productName, line => [line.receivedQuantity, line.receivedQuantity * num(line.unitCost)]).sort((a, b) => b[2] - a[2])),
  "received-quantities": async range => table(["التاريخ~Date", "المرجع~Reference", "المورد~Supplier", "الصنف~Product", "المطلوب~Ordered~number", "المستلم~Received~number"], (await purchasesIn(range)).flatMap(row => row.lines.map(line => [localDate(row.createdAt), row.reference, row.supplierName, line.productName, line.quantity, line.receivedQuantity]))),
  "suppliers-report": async range => table(["المورد~Supplier", "الطلبات~Orders~number", "المشتريات~Purchases~money"], group(await purchasesIn(range), row => row.supplierName || "بلا مورد", row => [1, row.total]).sort((a, b) => b[2] - a[2])),
  "daily-expenses": async range => table(["اليوم~Day", "العدد~Count~number", "الإجمالي~Total~money"], group(await expenseRecords(range), row => row.recordDate!, row => [1, expenseTotal(row)]).sort(byFirst)),
  "monthly-expenses": async range => table(["الشهر~Month", "العدد~Count~number", "الإجمالي~Total~money"], group(await expenseRecords(range), row => row.recordDate!.slice(0, 7), row => [1, expenseTotal(row)]).sort(byFirst)),
  "expenses-report": async range => table(["الفئة~Category", "العدد~Count~number", "المبلغ~Amount~money", "الضريبة~Tax~money", "الإجمالي~Total~money"], group(await expenseRecords(range), row => ref(row.data.category).label, row => [1, num(row.data.amount), num(row.data.tax), expenseTotal(row)]).sort((a, b) => b[4] - a[4])),

  // ----- المالية -----
  "cash-liquidity": async range => {
    const cash = (await salesIn(range)).flatMap(sale => {
      const day = localDate(sale.createdAt);
      return [{ day, in: num(sale.total) - num(sale.deferredAmount), out: 0 }];
    });
    const records = (await allErpRecords(["receipt-vouchers", "payment-vouchers"])).filter(row => row.status === "approved" && inRange(range)(row)).map(row => ({ day: row.recordDate!, in: row.section === "receipt-vouchers" ? num(row.amount) : 0, out: row.section === "payment-vouchers" ? num(row.amount) : 0 }));
    return table(["اليوم~Day", "الداخل~In~money", "الخارج~Out~money", "الصافي~Net~money"], group([...cash, ...records], row => row.day, row => [row.in, row.out, row.in - row.out]).sort(byFirst));
  },
  "customers-suppliers": async () => {
    const [debts, suppliers] = await Promise.all([customerDebts(), supplierTotals()]);
    return table(["النوع~Type", "الاسم~Name", "لنا~Owed to us~money", "علينا~We owe~money"], [
      ...debts.map(row => ["عميل", row.name, Math.max(0, num(row.balance)), Math.max(0, -num(row.balance))] as Cell[]),
      ...Array.from(suppliers).filter(([, row]) => round3(row.purchases - row.paid) !== 0).map(([name, row]) => ["مورد", name, Math.max(0, row.paid - row.purchases), Math.max(0, row.purchases - row.paid)] as Cell[]),
    ]);
  },
  "customer-aging": async () => {
    const db = await database();
    const [debts, invoices] = await Promise.all([customerDebts(), openInvoices(db)]);
    return table(["العميل~Customer", ...AGING, "رصيد سابق بلا فاتورة~Earlier balance~money", "الإجمالي~Total~money"], debts.map(row => {
      const buckets = invoices.filter(invoice => invoice.customerId === row.id).map(invoice => bucket(invoice.due, invoice.age)).reduce((sum, next) => sum.map((value, index) => value + next[index]), [0, 0, 0, 0]);
      return [row.name, ...buckets, num(row.balance) - buckets.reduce((sum, value) => sum + value, 0), num(row.balance)];
    }));
  },
  "sales-invoice-aging": async () => {
    const [invoices, people] = await Promise.all([openInvoices(await database()), names()]);
    return table(["الفاتورة~Invoice", "التاريخ~Date", "العميل~Customer", "العمر (يوم)~Age (days)", "المتبقي~Due~money"], invoices.sort((a, b) => b.age - a.age).map(row => [row.invoiceNumber, localDate(row.createdAt), people.customer.get(row.customerId ?? 0) ?? null, row.age, row.due]));
  },
  "supplier-aging": async () => table(["المورد~Supplier", ...AGING, "الإجمالي~Total~money"], group(await openPurchases(), row => row.name, row => [...bucket(row.due, row.age), row.due])),
  "purchase-invoice-aging": async () => table(["المرجع~Reference", "الفاتورة~Invoice", "التاريخ~Date", "المورد~Supplier", "العمر (يوم)~Age (days)", "المتبقي~Due~money"], (await openPurchases()).map(row => [row.reference, row.invoiceNumber, localDate(row.createdAt), row.name, row.age, row.due])),
  "user-activity": async ({ from, to }) => {
    const db = await database();
    const [rows, people] = await Promise.all([db.select().from(erpRecords).where(and(gte(erpRecords.updatedAt, startOf(from)), lt(erpRecords.updatedAt, new Date(startOf(to).getTime() + DAY)))).orderBy(desc(erpRecords.updatedAt)).limit(MAX_ROWS), names()]);
    return table(["آخر تحديث~Last update", "القسم~Section", "المرجع~Reference", "العنوان~Title", "أنشأه~Created by", "عدّله~Updated by"], rows.map(row => [localTime(row.updatedAt), getErpSection(row.section)?.ar ?? row.section, row.reference, row.title, people.admin.get(row.createdByAdminId ?? 0) ?? null, people.admin.get(row.updatedByAdminId ?? 0) ?? null]));
  },
};

async function openInvoices(db: Awaited<ReturnType<typeof database>>) {
  const rows = await db.select({ invoiceNumber: posSales.invoiceNumber, createdAt: posSales.createdAt, customerId: posSales.customerId, deferred: posSales.deferredAmount, paid: posSales.deferredPaidAmount }).from(posSales).where(and(ne(posSales.returnStatus, "full"), sql`${posSales.deferredAmount} > ${posSales.deferredPaidAmount}`));
  return rows.map(row => ({ ...row, due: round3(num(row.deferred) - num(row.paid)), age: daysBetween(localDate(row.createdAt), today()) }));
}

/** المشتريات غير المسددة؛ المدفوع للمورد يسدد الأقدم أولاً. */
async function openPurchases() {
  const [orders, totals] = await Promise.all([purchasesIn(), supplierTotals()]);
  const paid = new Map(Array.from(totals, ([name, row]) => [name, row.paid]));
  return [...orders].reverse().flatMap(order => {
    const name = order.supplierName || "بلا مورد";
    const settled = Math.min(order.total, paid.get(name) ?? 0);
    paid.set(name, (paid.get(name) ?? 0) - settled);
    const due = round3(order.total - settled);
    return due > 0 ? [{ name, due, age: daysBetween(localDate(order.createdAt), today()), reference: order.reference, invoiceNumber: order.invoiceNumber, createdAt: order.createdAt }] : [];
  });
}

export const ERP_REPORT_KEYS = Object.keys(REPORTS);

export async function runErpReport(key: string, range: Range): Promise<ErpReport> {
  const section = getErpSection(key);
  const run = REPORTS[key];
  if (!section || section.kind !== "report" || !run) throw new ErpError("التقرير غير موجود");
  if (range.from > range.to) throw new ErpError("تاريخ البداية بعد تاريخ النهاية");
  return run(range);
}
