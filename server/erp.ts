import { and, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { branches, customers, erpRecords, inventoryMovements, storeProducts } from "../drizzle/schema";
import { BASE_ACCOUNTS, REFERENCE_PREFIX, getErpSection, type ErpField, type ErpRefValue, type ErpSection } from "../shared/erpSections";
import { getAppSetting, getDb, setAppSetting } from "./db";

/** خطأ في مدخلات المستخدم يصلح عرضه له كما هو. */
export class ErpError extends Error {}
export type ErpData = Record<string, unknown>;
const MAX_LINES = 200;
const round3 = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

async function database() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
}

function sectionOf(key: string, kind: ErpSection["kind"]) {
  const section = getErpSection(key);
  if (!section || section.kind !== kind) throw new ErpError("القسم غير موجود");
  return section;
}

const isRealDate = (value: string) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

function cleanValue(field: ErpField, raw: unknown): unknown {
  if (field.type === "lines") {
    if (raw != null && !Array.isArray(raw)) throw new ErpError(`${field.ar}: قيمة غير صالحة`);
    const rows = (raw ?? []) as unknown[];
    if (rows.length > MAX_LINES) throw new ErpError(`${field.ar}: الحد الأقصى ${MAX_LINES} سطر`);
    if (field.required && rows.length === 0) throw new ErpError(`${field.ar}: أضف سطراً واحداً على الأقل`);
    return rows.map((row, index) => {
      try {
        return cleanFields(field.columns ?? [], (row ?? {}) as ErpData);
      } catch (error) {
        if (error instanceof ErpError) throw new ErpError(`السطر ${index + 1}: ${error.message}`);
        throw error;
      }
    });
  }
  const empty = raw == null || raw === "" || (field.type === "ref" && !(raw as ErpRefValue).id);
  if (empty) {
    if (field.required) throw new ErpError(`${field.ar} مطلوب`);
    return undefined;
  }
  switch (field.type) {
    case "number":
    case "money": {
      const value = Number(raw);
      if (!Number.isFinite(value) || Math.abs(value) > 99_999_999_999) throw new ErpError(`${field.ar}: أدخل رقماً صحيحاً`);
      return round3(value);
    }
    case "date":
      if (typeof raw !== "string" || !isRealDate(raw)) throw new ErpError(`${field.ar}: تاريخ غير صالح`);
      return raw;
    case "select":
      if (!field.options?.some(option => option.value === raw)) throw new ErpError(`${field.ar}: خيار غير صالح`);
      return raw;
    case "ref": {
      const { id, label } = raw as ErpRefValue;
      return { id: String(id).slice(0, 80), label: String(label ?? id).slice(0, 255) };
    }
    default:
      return String(raw).trim().slice(0, field.type === "textarea" ? 5000 : 255);
  }
}

function cleanFields(fields: ErpField[], data: ErpData) {
  const clean: ErpData = {};
  for (const field of fields) {
    const value = cleanValue(field, data[field.key]);
    if (value !== undefined) clean[field.key] = value;
  }
  return clean;
}

const linesOf = (data: ErpData) => (Array.isArray(data.lines) ? (data.lines as ErpData[]) : []);
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const labelOf = (value: unknown) => (value && typeof value === "object" ? (value as ErpRefValue).label : value == null ? "" : String(value));

/** ينظّف بيانات القسم ويطبّق قواعده، ويعيد القيم المفهرسة معها. */
export function prepareErpRecord(section: ErpSection, input: ErpData) {
  const data = cleanFields(section.fields, input);
  const lines = linesOf(data);
  for (const line of lines) {
    if ("qty" in line && num(line.qty) <= 0) throw new ErpError("الكمية يجب أن تكون أكبر من صفر");
    if (num(line.price) < 0) throw new ErpError("السعر لا يكون سالباً");
  }
  if (section.ledger === "journal" || section.key === "recurring-journals") {
    let debit = 0;
    let credit = 0;
    for (const line of lines) {
      const lineDebit = num(line.debit);
      const lineCredit = num(line.credit);
      if (lineDebit < 0 || lineCredit < 0 || (lineDebit > 0) === (lineCredit > 0)) throw new ErpError("كل سطر يحتاج مبلغاً في المدين أو الدائن، لا الاثنين معاً");
      debit += lineDebit;
      credit += lineCredit;
    }
    if (round3(debit) !== round3(credit)) throw new ErpError(`القيد غير متوازن: المدين ${debit.toFixed(3)} والدائن ${credit.toFixed(3)}`);
  }
  if (section.ledger === "voucher" && (data.debitAccount as ErpRefValue).id === (data.creditAccount as ErpRefValue).id) throw new ErpError("اختر حسابين مختلفين");
  if (section.key === "stock-transfers" && (data.fromBranch as ErpRefValue).id === (data.toBranch as ErpRefValue).id) throw new ErpError("اختر فرعين مختلفين");
  for (const key of ["amount", "total", "value"]) {
    if (section.amount === key && num(data[key]) <= 0) throw new ErpError("المبلغ يجب أن يكون أكبر من صفر");
  }
  for (const key of ["count", "every", "times", "years"]) {
    if (data[key] !== undefined && num(data[key]) <= 0) throw new ErpError(`${section.fields.find(field => field.key === key)?.ar} يجب أن يكون أكبر من صفر`);
  }
  if (section.key.endsWith("-installments")) {
    if (!Number.isInteger(data.count) || num(data.count) > 600) throw new ErpError("عدد الأقساط يجب أن يكون عدداً صحيحاً لا يتجاوز 600");
    if (data.paidCount !== undefined && (!Number.isInteger(data.paidCount) || num(data.paidCount) < 0 || num(data.paidCount) > num(data.count))) throw new ErpError("عدد الأقساط المسددة غير صحيح");
  }
  if (data.startDate && data.endDate && String(data.endDate) < String(data.startDate)) throw new ErpError("تاريخ النهاية قبل تاريخ البداية");

  const amount = section.amount === "lines"
    ? lines.reduce((sum, line) => sum + ("qty" in line ? num(line.qty) * num(line.price) : num(line.amount)), 0)
    : section.ledger === "journal"
      ? lines.reduce((sum, line) => sum + num(line.debit), 0)
      : section.amount ? num(data[section.amount]) : null;
  const titleKey = ["name", "title", "customer", "supplier", "representative", "customerName", "person", "statement", "chequeNo", "cardNo", "bank", "invoice", "purchase", "category", "subject", "body", "notes"].find(key => data[key]);
  return {
    data,
    status: typeof data.status === "string" ? data.status : null,
    recordDate: (data.date ?? data.startDate ?? null) as string | null,
    amount: amount == null ? null : round3(amount).toFixed(3),
    title: (titleKey ? labelOf(data[titleKey]) : "").slice(0, 255),
  };
}

export async function getErpSettings(key: string): Promise<ErpData> {
  const section = sectionOf(key, "settings");
  const initial = () => Object.fromEntries(section.fields.filter(field => field.initial).map(field => [field.key, field.type === "number" ? Number(field.initial) : field.initial]));
  try {
    const saved = await getAppSetting(`erp_${key}`);
    return saved ? JSON.parse(saved) : initial();
  } catch {
    return initial();
  }
}

/** ما يحتاجه الكاشير من إعدادات النظام. */
export async function getSalePolicy() {
  const [items, operations] = await Promise.all([getErpSettings("settings-items"), getErpSettings("settings-operations")]);
  return {
    searchLimit: num(items.searchLimit) || 300,
    sellZeroStock: operations.sellZeroStock === "yes",
    blockBelowCost: operations.blockBelowCost === "yes",
  };
}

/** يمنع إرجاع فاتورة تجاوزت المدة المحددة في إعدادات المبيعات. */
export async function returnBlockedAfterDays(createdAt: Date) {
  const days = num((await getErpSettings("settings-sales")).returnDays);
  return days > 0 && ageInDays(createdAt) > days ? days : null;
}

export async function saveErpSettings(key: string, input: ErpData) {
  const data = cleanFields(sectionOf(key, "settings").fields, input);
  for (const field of ["yearStart", "yearEnd"]) {
    if (data[field] !== undefined && (!Number.isInteger(data[field]) || num(data[field]) < 1 || num(data[field]) > 12)) throw new ErpError("شهر السنة المالية من 1 إلى 12");
  }
  for (const [name, value] of Object.entries(data)) if (typeof value === "number" && value < 0) throw new ErpError(`${name}: القيمة لا تكون سالبة`);
  if (key === "settings-references" && data.digits !== undefined && (!Number.isInteger(data.digits) || num(data.digits) < 1 || num(data.digits) > 12)) throw new ErpError("عدد خانات الرقم المرجعي من 1 إلى 12");
  for (const field of ["searchLimit", "expiryAlertDays", "editLockDays", "returnDays"]) if (data[field] !== undefined && !Number.isInteger(data[field])) throw new ErpError("أدخل عدداً صحيحاً");
  await setAppSetting(`erp_${key}`, JSON.stringify(data));
  return data;
}

const parse = (row: typeof erpRecords.$inferSelect) => ({ ...row, data: JSON.parse(row.data) as ErpData });
export type ErpRecord = ReturnType<typeof parse>;

export async function listErpRecords(key: string, options: { search?: string; limit?: number; offset?: number } = {}) {
  sectionOf(key, "records");
  const db = await database();
  const term = options.search?.trim();
  const pattern = term ? `%${term.replace(/[\\%_]/g, "\\$&")}%` : null;
  const where = and(eq(erpRecords.section, key), pattern ? or(like(erpRecords.reference, pattern), like(erpRecords.title, pattern), like(erpRecords.data, pattern)) : undefined);
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(erpRecords).where(where).orderBy(desc(erpRecords.recordDate), desc(erpRecords.id)).limit(options.limit ?? 50).offset(options.offset ?? 0),
    db.select({ total: sql<number>`COUNT(*)` }).from(erpRecords).where(where),
  ]);
  return { rows: rows.map(parse), total: Number(total) };
}

export async function allErpRecords(keys: string[]) {
  const db = await database();
  return (await db.select().from(erpRecords).where(inArray(erpRecords.section, keys)).orderBy(erpRecords.recordDate, erpRecords.id)).map(parse);
}

const ageInDays = (date: Date) => (Date.now() - date.getTime()) / 86_400_000;

/** لا يُحذف حساب ولا يتغير رقمه بعد استخدامه، حتى لا تضيع قيوده من القوائم. */
async function assertAccountUnused(code: string) {
  const db = await database();
  const [used] = await db.select({ reference: erpRecords.reference }).from(erpRecords)
    .where(and(sql`${erpRecords.section} <> 'accounts'`, like(erpRecords.data, `%"id":"${code.replace(/[\\%_]/g, "\\$&")}","label":"${code.replace(/[\\%_]/g, "\\$&")} %`))).limit(1);
  if (used) throw new ErpError(`الحساب مستخدم في ${used.reference}. اجعله «غير نشط» بدلاً من ذلك`);
}

/** الرقم التالي بالبداية وعدد الخانات المحددين في الأرقام المرجعية. */
async function nextReference(tx: Tx, section: ErpSection, settings: ErpData) {
  const start = String(settings[REFERENCE_PREFIX[section.key]] ?? "");
  const prefix = /[^\s\\/\-_.#]$/.test(start) ? `${start}-` : start;
  const rows = await tx.select({ reference: erpRecords.reference }).from(erpRecords).where(and(eq(erpRecords.section, section.key), like(erpRecords.reference, `${prefix.replace(/[\\%_]/g, "\\$&")}%`))).orderBy(desc(erpRecords.id)).limit(500);
  const last = rows.reduce((max, row) => (/^\d{1,12}$/.test(row.reference.slice(prefix.length)) ? Math.max(max, Number(row.reference.slice(prefix.length))) : max), 0);
  return `${prefix}${String(last + 1).padStart(num(settings.digits) || 4, "0")}`;
}

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof database>>["transaction"]>[0]>[0];

/** يرحّل كميات المستند إلى المخزون مع حركة موثّقة لكل سطر. */
async function applyStock(tx: Tx, section: ErpSection, id: number, reference: string, lines: ErpData[], adminId: number) {
  for (const line of lines) {
    const productId = Number((line.product as ErpRefValue).id);
    const [product] = await tx.select({ name: storeProducts.name, stock: storeProducts.stockQuantity }).from(storeProducts).where(eq(storeProducts.id, productId)).limit(1).for("update");
    if (!product) throw new ErpError(`الصنف غير موجود: ${labelOf(line.product)}`);
    if (product.stock == null) throw new ErpError(`الصنف «${product.name}» بلا رصيد محدد. حدّد رصيده من صفحة الصنف أولاً`);
    const incoming = section.stock === "in" || (section.stock === "signed" && line.direction === "in");
    const change = incoming ? num(line.qty) : -num(line.qty);
    const after = round3(product.stock + change);
    if (!incoming && after < 0) throw new ErpError(`رصيد «${product.name}» هو ${product.stock} ولا يكفي لخصم ${num(line.qty)}`);
    await tx.update(storeProducts).set({ stockQuantity: after }).where(eq(storeProducts.id, productId));
    await tx.insert(inventoryMovements).values({
      productId, movementType: incoming ? "adjustment_in" : "adjustment_out", quantity: change, quantityBefore: product.stock, quantityAfter: after,
      referenceType: section.key, referenceId: id, note: `${section.ar} ${reference}`, performedByAdminId: adminId,
    });
  }
}

export async function saveErpRecord(input: { section: string; id?: number; reference?: string; data: ErpData; adminId: number }) {
  const section = sectionOf(input.section, "records");
  const db = await database();
  const accounting = section.ledger ? await getErpSettings("accounting-settings") : {};
  const installments = section.key.endsWith("-installments") ? await getErpSettings("installment-settings") : {};
  const general = await getErpSettings("settings-general");
  const references = REFERENCE_PREFIX[section.key] ? await getErpSettings("settings-references") : null;
  const dated = section.fields.some(field => field.key === "date");
  const payload = { ...input.data };
  if (!input.id && accounting.manualApproval === "yes") payload.status = "draft";
  const record = prepareErpRecord(section, payload);
  if (section.ledger === "voucher" && accounting.requireCostCenter === "yes" && !record.data.costCenter) throw new ErpError("مركز التكلفة إلزامي حسب إعدادات النظام المحاسبي");
  if (section.key === "expenses" && general.expenseCostCenter === "yes" && !record.data.costCenter) throw new ErpError("مركز التكلفة إلزامي للمصروفات حسب إعدادات النظام");
  if (installments.requireInvoice === "yes" && !record.data.invoice) throw new ErpError("رقم الفاتورة إلزامي حسب إعدادات الأقساط");
  if (installments.minAmount && num(record.data.amount) < num(installments.minAmount)) throw new ErpError(`أقل مبلغ للأقساط ${num(installments.minAmount).toFixed(3)}`);
  if (installments.maxCount && num(record.data.count) > num(installments.maxCount)) throw new ErpError(`أقصى عدد للأقساط ${installments.maxCount}`);

  const values = { title: record.title, status: record.status, recordDate: record.recordDate, amount: record.amount, data: JSON.stringify(record.data), updatedByAdminId: input.adminId };
  // رقم الحساب هو مرجعه، فيمنع الفهرس الفريد تكراره.
  const wanted = (section.key === "accounts" ? String(record.data.code) : input.reference)?.trim().slice(0, 60);
  if (section.key === "accounts" && BASE_ACCOUNTS.some(([code]) => code === wanted)) throw new ErpError("رقم الحساب مستخدم في الحسابات الأساسية");
  try {
    return await db.transaction(async tx => {
      let id = input.id;
      let reference = wanted;
      if (id) {
        const [current] = await tx.select().from(erpRecords).where(and(eq(erpRecords.id, id), eq(erpRecords.section, section.key))).limit(1).for("update");
        if (!current) throw new ErpError("السجل غير موجود");
        if (current.appliedAt) throw new ErpError("المستند مكتمل ورُحّل إلى المخزون، فلا يُعدّل. أنشئ مستنداً معاكساً للتصحيح");
        if (accounting.lockEditDays !== undefined && ageInDays(current.createdAt) > num(accounting.lockEditDays)) throw new ErpError(`التعديل مغلق بعد ${accounting.lockEditDays} يوم حسب إعدادات النظام المحاسبي`);
        if (dated && num(general.editLockDays) > 0 && ageInDays(current.createdAt) > num(general.editLockDays)) throw new ErpError(`التعديل مغلق بعد ${general.editLockDays} يوم حسب إعدادات النظام`);
        if (section.key === "accounts" && wanted !== current.reference) await assertAccountUnused(current.reference);
        reference = wanted || current.reference;
        await tx.update(erpRecords).set({ ...values, reference }).where(eq(erpRecords.id, id));
      } else {
        const [result] = await tx.insert(erpRecords).values({ ...values, section: section.key, reference: wanted || `tmp-${randomUUID()}`, createdByAdminId: input.adminId });
        id = result.insertId;
        if (!wanted) {
          reference = references ? await nextReference(tx, section, references) : `${section.prefix ? `${section.prefix}-` : ""}${String(id).padStart(section.prefix ? 6 : 1, "0")}`;
          await tx.update(erpRecords).set({ reference }).where(eq(erpRecords.id, id));
        }
      }
      if (section.stock && record.status === "completed") {
        await applyStock(tx, section, id, reference!, linesOf(record.data), input.adminId);
        await tx.update(erpRecords).set({ appliedAt: new Date() }).where(eq(erpRecords.id, id));
      }
      return { id, reference: reference! };
    });
  } catch (error) {
    const code = (error as { cause?: { code?: string }; code?: string }).cause?.code ?? (error as { code?: string }).code;
    if (code === "ER_DUP_ENTRY") throw new ErpError("الرقم المرجعي مستخدم في هذا القسم");
    throw error;
  }
}

export async function deleteErpRecord(input: { section: string; id: number }) {
  const section = sectionOf(input.section, "records");
  const db = await database();
  const accounting = section.ledger ? await getErpSettings("accounting-settings") : {};
  await db.transaction(async tx => {
    const [current] = await tx.select().from(erpRecords).where(and(eq(erpRecords.id, input.id), eq(erpRecords.section, section.key))).limit(1).for("update");
    if (!current) throw new ErpError("السجل غير موجود");
    if (current.appliedAt) throw new ErpError("المستند مكتمل ورُحّل إلى المخزون، فلا يُحذف. أنشئ مستنداً معاكساً للتصحيح");
    if (accounting.lockDeleteDays !== undefined && ageInDays(current.createdAt) > num(accounting.lockDeleteDays)) throw new ErpError(`الحذف مغلق بعد ${accounting.lockDeleteDays} يوم حسب إعدادات النظام المحاسبي`);
    if (section.key === "accounts") await assertAccountUnused(current.reference);
    await tx.delete(erpRecords).where(eq(erpRecords.id, input.id));
  });
}

/** الحساب الموقوف يختفي من الاختيار، ويبقى في القوائم المالية بقيوده السابقة. */
export async function erpAccounts(includeInactive = false) {
  const added = (await allErpRecords(["accounts"])).filter(row => includeInactive || row.status !== "inactive");
  const accounts = BASE_ACCOUNTS.map(([code, name, , type]) => ({ code: code as string, name: name as string, type: type as string }));
  for (const row of added) accounts.push({ code: String(row.data.code), name: String(row.data.name), type: String(row.data.type) });
  return accounts.sort((a, b) => a.code.localeCompare(b.code));
}

/** خيارات الحقول المرتبطة بقسم آخر أو بجداول النظام. */
export async function erpOptions(source: string, search = ""): Promise<Array<ErpRefValue & { price?: number; cost?: number; stock?: number | null }>> {
  const db = await database();
  const term = search.trim();
  const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = (label: string) => !term || label.toLowerCase().includes(term.toLowerCase());
  if (source === "@products") {
    const rows = await db.select({ id: storeProducts.id, name: storeProducts.name, barcode: storeProducts.barcode, price: storeProducts.price, cost: storeProducts.costPrice, stock: storeProducts.stockQuantity })
      .from(storeProducts).where(term ? or(like(storeProducts.name, pattern), like(storeProducts.barcode, pattern), like(storeProducts.productCode, pattern)) : undefined)
      .orderBy(sql`${storeProducts.barcode} = ${term} DESC`, storeProducts.name).limit(25);
    return rows.map(row => ({ id: String(row.id), label: row.name, price: Number(row.price), cost: Number(row.cost ?? 0), stock: row.stock }));
  }
  if (source === "@customers") {
    const rows = await db.select({ id: customers.id, name: customers.name, phone: customers.phone }).from(customers).where(term ? or(like(customers.name, pattern), like(customers.phone, pattern)) : undefined).orderBy(customers.name).limit(50);
    return rows.map(row => ({ id: String(row.id), label: row.name || row.phone }));
  }
  if (source === "@branches") return (await db.select({ id: branches.id, name: branches.name }).from(branches).orderBy(branches.id)).map(row => ({ id: String(row.id), label: row.name })).filter(row => matches(row.label));
  if (source === "@accounts") return (await erpAccounts()).map(row => ({ id: row.code, label: `${row.code} ${row.name}` })).filter(row => matches(row.label));
  sectionOf(source, "records");
  const rows = await db.select({ id: erpRecords.id, title: erpRecords.title, reference: erpRecords.reference }).from(erpRecords)
    .where(and(eq(erpRecords.section, source), or(isNull(erpRecords.status), sql`${erpRecords.status} <> 'inactive'`), term ? or(like(erpRecords.title, pattern), like(erpRecords.reference, pattern)) : undefined)).orderBy(erpRecords.title).limit(50);
  return rows.map(row => ({ id: String(row.id), label: row.title || row.reference }));
}
