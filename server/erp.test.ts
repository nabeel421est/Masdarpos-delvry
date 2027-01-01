import { inArray, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { erpRecords, inventoryMovements, storeProducts } from "../drizzle/schema";
import { ERP_EXTRA_MENU, ERP_INSTALLMENT_MENU, ERP_INVENTORY_MENU, ERP_PURCHASES_MENU, ERP_SECTIONS, SYSTEM_SETTINGS_TABS, getErpSection, type ErpField } from "../shared/erpSections";
import * as dbModule from "./db";
import { deleteErpRecord, erpAccounts, erpOptions, getErpSettings, prepareErpRecord, saveErpRecord, saveErpSettings, type ErpData } from "./erp";
import { depreciation, ERP_REPORT_KEYS, runErpReport, unpaidInstallments } from "./erpReports";
import { erpRouter } from "./routers/erp";
import type { TrpcContext } from "./_core/context";
import { readFileSync } from "node:fs";

const ref = (id: string | number, label = "x") => ({ id: String(id), label });
const line = (account: string, debit: number, credit: number) => ({ account: ref(account, `${account} حساب`), debit, credit });

function sample(field: ErpField): unknown {
  switch (field.type) {
    case "number": return 1;
    case "money": return 5;
    case "date": return "2026-05-01";
    case "bool": return true;
    case "select": return field.options![0].value;
    case "ref": return ref(field.key === "toBranch" || field.key === "creditAccount" ? 2 : 1);
    case "lines": return [Object.fromEntries(field.columns!.map(column => [column.key, sample(column)]))];
    default: return "نص";
  }
}

const { getDb } = dbModule;

describe("أقسام النظام الإداري: التعريف والتحقق", () => {
  it("كل رابط في القائمة يشير إلى قسم معرّف وكل تقرير له حساب", () => {
    const layout = readFileSync(new URL("../client/src/components/AdminLayout.tsx", import.meta.url), "utf8");
    const linked = Array.from(layout.matchAll(/"\/erp\/([a-z-]+)"/g), match => match[1]);
    const all = [...SYSTEM_SETTINGS_TABS.map(section => section.key), ...linked, ...Object.values(ERP_EXTRA_MENU).flat(), ...ERP_INSTALLMENT_MENU, ...ERP_INVENTORY_MENU, ...ERP_PURCHASES_MENU, "bundled-products", "manufactured-products", "unit-prices"];
    expect(all.filter(key => !getErpSection(key))).toEqual([]);
    expect(ERP_SECTIONS.map(section => section.key).filter(key => !all.includes(key))).toEqual([]);
    expect(ERP_SECTIONS.filter(section => section.kind === "report").map(section => section.key).sort()).toEqual([...ERP_REPORT_KEYS].sort());
  });

  it.each(ERP_SECTIONS.filter(section => section.kind === "records").map(section => [section.key, section] as const))("يقبل %s سجلاً صحيحاً ويرفض الناقص", (_, section) => {
    const data = Object.fromEntries(section.fields.map(field => [field.key, sample(field)])) as ErpData;
    if (section.ledger === "journal" || section.key === "recurring-journals") data.lines = [line("1", 5, 0), line("2", 0, 5)];
    expect(prepareErpRecord(section, data).title.length).toBeGreaterThan(0);
    for (const field of section.fields.filter(item => item.required && item.type !== "select")) expect(() => prepareErpRecord(section, { ...data, [field.key]: undefined })).toThrow();
  });

  it("يرفض القيد غير المتوازن", () => {
    expect(() => prepareErpRecord(getErpSection("journal-entries")!, { date: "2026-05-01", status: "approved", lines: [line("1", 5, 0), line("2", 0, 4)] })).toThrow("غير متوازن");
  });

  it("يوزع الأقساط بلا فرق تقريب ويثبت آخر الشهر", () => {
    const plan = unpaidInstallments({ amount: 100, count: 3, paidCount: 1, startDate: "2026-01-31", schedule: "month" });
    expect(plan).toEqual([{ number: 2, dueDate: "2026-02-28", amount: 33.333 }, { number: 3, dueDate: "2026-03-31", amount: 33.334 }]);
  });

  it("لا يتجاوز الإهلاك قيمة الأصل", () => {
    const asset = { value: 1200, salvage: 0, years: 1, purchaseDate: "2025-01-15" };
    expect(depreciation(asset, "2025-07-14")).toEqual({ monthly: 100, total: 500, net: 700 });
    expect(depreciation(asset, "2030-01-15").net).toBe(0);
  });
});

describe.skipIf(!process.env.DATABASE_URL)("أقسام النظام الإداري: قاعدة البيانات", () => {
  const range = { from: "2031-03-01", to: "2031-03-31" };
  const created: number[] = [];
  let productId = 0;
  let previous: Record<string, ErpData> = {};
  const save = async (section: string, data: ErpData, id?: number) => {
    const result = await saveErpRecord({ section, id, data, adminId: 1 });
    created.push(result.id);
    return result;
  };
  const caller = (role: string, permissions: string[]) => {
    vi.spyOn(dbModule, "getSession").mockResolvedValue({ userType: "admin", userId: 1, expiresAt: new Date(Date.now() + 60_000) } as never);
    vi.spyOn(dbModule, "getAdminById").mockResolvedValue({ id: 1, role, permissions: JSON.stringify(permissions), isActive: true } as never);
    return erpRouter.createCaller({ user: null, req: { headers: { cookie: "admin_session=test" } }, res: {} } as unknown as TrpcContext);
  };

  beforeAll(async () => {
    const db = (await getDb())!;
    previous = { a: await getErpSettings("accounting-settings"), i: await getErpSettings("installment-settings") };
    await saveErpSettings("accounting-settings", {});
    await saveErpSettings("installment-settings", {});
    const [result] = await db.insert(storeProducts).values({ name: "صنف اختبار الأقسام", price: "2.000", costPrice: "1.000", stockQuantity: 10 } as typeof storeProducts.$inferInsert);
    productId = result.insertId;
  });
  afterAll(async () => {
    const db = (await getDb())!;
    await saveErpSettings("accounting-settings", previous.a);
    await saveErpSettings("installment-settings", previous.i);
    if (created.length) await db.delete(erpRecords).where(inArray(erpRecords.id, created));
    await db.delete(inventoryMovements).where(eq(inventoryMovements.productId, productId));
    await db.delete(storeProducts).where(eq(storeProducts.id, productId));
  });
  const stock = async () => (await (await getDb())!.select({ stock: storeProducts.stockQuantity }).from(storeProducts).where(eq(storeProducts.id, productId)))[0].stock;
  const order = (status: string, qty: number) => ({ ...Object.fromEntries(getErpSection("stock-issue-orders")!.fields.filter(field => field.required).map(field => [field.key, sample(field)])), date: "2031-03-05", status, lines: [{ product: ref(productId, "صنف"), qty, price: 1 }] });

  it("لا يحرّك المعلّق الرصيد، ويرحّل المكتمل مرة واحدة ثم يقفله", async () => {
    const pending = await save("stock-issue-orders", order("pending", 3));
    expect(await stock()).toBe(10);
    await save("stock-issue-orders", order("completed", 3), pending.id);
    expect(await stock()).toBe(7);
    await expect(save("stock-issue-orders", order("completed", 3), pending.id)).rejects.toThrow("لا يُعدّل");
    await expect(deleteErpRecord({ section: "stock-issue-orders", id: pending.id })).rejects.toThrow("لا يُحذف");
    await expect(save("stock-issue-orders", order("completed", 99))).rejects.toThrow("لا يكفي");
    expect(await stock()).toBe(7);
    const count = (await (await getDb())!.select().from(erpRecords).where(eq(erpRecords.section, "stock-issue-orders"))).filter(row => JSON.parse(row.data).lines[0].qty === 99);
    expect(count).toHaveLength(0);
  });

  it("تدخل القيود المعتمدة وحدها في القوائم وتتوازن", async () => {
    const accounts = await erpAccounts();
    const code = (type: string) => accounts.find(account => account.type === type)!.code;
    const entry = (status: string, amount: number) => ({ date: "2031-03-10", status, lines: [line(code("asset"), amount, 0), line(code("revenue"), 0, amount)] });
    await save("journal-entries", entry("approved", 50));
    await save("journal-entries", entry("draft", 900));
    const income = await runErpReport("income-statement", range);
    expect(income.totals?.[2]).toBe(50);
    const trial = await runErpReport("trial-balance", range);
    expect(trial.totals?.[2]).toBe(trial.totals?.[3]);
    const position = await runErpReport("financial-position", range);
    expect(position.totals?.[2]).toBe(position.totals?.[3]);
  });

  it("يمنع تكرار رقم الحساب وحذف الحساب المستخدم", async () => {
    const number = `T${Date.now()}`;
    const account = { code: number, name: "حساب اختبار", type: "expense", status: "active" };
    const first = await save("accounts", account);
    await expect(save("accounts", account)).rejects.toThrow("مستخدم");
    await expect(save("accounts", { ...account, code: (await erpAccounts())[0].code })).rejects.toThrow("مستخدم");
    const [option] = await erpOptions("@accounts", number);
    await save("journal-entries", { date: "2031-03-11", status: "draft", lines: [{ account: { id: option.id, label: option.label }, debit: 5 }, line("1", 0, 5)] });
    await expect(deleteErpRecord({ section: "accounts", id: first.id })).rejects.toThrow("غير نشط");
  });

  it("تُفرض الإعدادات المحفوظة", async () => {
    await saveErpSettings("accounting-settings", { manualApproval: "yes" });
    const entry = await save("journal-entries", { date: "2031-03-12", status: "approved", lines: [line("1", 5, 0), line("2", 0, 5)] });
    const [row] = await (await getDb())!.select().from(erpRecords).where(eq(erpRecords.id, entry.id));
    expect(row.status).toBe("draft");
    await saveErpSettings("accounting-settings", {});
  });

  it.each(ERP_REPORT_KEYS)("يعمل تقرير %s", async key => {
    const report = await runErpReport(key, { from: "2020-01-01", to: "2031-12-31" });
    expect(report.columns.every(column => column.ar && column.en)).toBe(true);
    expect(report.rows.every(row => row.length === report.columns.length)).toBe(true);
    expect(report.rows.flat().some(cell => typeof cell === "number" && !Number.isFinite(cell))).toBe(false);
  });

  it("يفرض الخادم صلاحية القسم", async () => {
    await expect(caller("staff", ["orders"]).list({ section: "suppliers" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("staff", ["settings"]).report({ section: "trial-balance", ...range })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("staff", ["stats"]).options({ source: "@customers", search: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("staff", ["settings"]).list({ section: "suppliers" })).resolves.toHaveProperty("total");
    await expect(caller("superadmin", []).report({ section: "trial-balance", ...range })).resolves.toHaveProperty("rows");
  });
});
