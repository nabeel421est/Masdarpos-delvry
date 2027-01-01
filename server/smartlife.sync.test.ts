import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { createServer } from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";
import { appSettings, customerAccountEntries, customers, posSales, smartlifeLinks, smartlifeOutbox, smartlifeSales, storeProducts } from "../drizzle/schema";
import * as db from "./db";
import { appRouter } from "./routers";
import { readBalances, syncNow } from "./smartlife/sync";

/** نسخة تحاكي Smartlife: تخصم المخزون وترفع الدين كما يفعل، وتستطيع قطع الرد بعد التسجيل. */
const code = nanoid(8);
const phone = `3${Math.floor(1e6 + Math.random() * 8.9e6)}`;
const remote = {
  products: [{ id: "501", name: "حليب", code: `M${code}`, quantity: "100.0000", unit: "1" }, { id: "502", name: "ماء", code: `W${code}`, quantity: "50.0000", unit: "1" }],
  customers: [{ id: "1", name: "نقداً", phone: "" }, { id: "77", name: "سعيد", phone }],
  sales: [] as any[], opening: 2, drop: false, wrongTotal: false, lagging: false, v3: [] as any[],
};
const balance = () => remote.opening + remote.sales.filter(sale => sale.customer_id === "77").reduce((sum, sale) => sum + Number(sale.grand_total) - Number(sale.paid), 0);
const move = (id: string, change: number) => { const product = remote.products.find(item => item.id === id)!; product.quantity = (Number(product.quantity) + change).toFixed(4); };
let nextSale = 9000;
function addSale(sale: any) {
  const row = { id: String(nextSale++), sale_status: "completed", ...sale };
  remote.sales.unshift(row);
  if (!remote.lagging) for (const item of row.items) move(item.product_id, -Number(item.quantity));
  return row;
}
const server = createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  const url = new URL(request.url!, "http://x");
  const path = url.pathname;
  const reply = (body: unknown, status = 200) => { response.writeHead(status, { "Content-Type": "application/json" }); response.end(JSON.stringify(body)); };
  const form = Object.fromEntries(new URLSearchParams(raw));
  if (path === "/api/v1.0/login") return form.password === "right" ? reply({ error: false, data: { token: "T1" } }) : reply({ error: true, msg: "بيانات خاطئة" });
  if (path === "/api/v3/user/login") return reply({ success: true, data: { access_token: "T3" } });
  if (path.startsWith("/api/v3/")) {
    if (request.headers.authorization !== "access_token T3") return reply({ success: false, message: "Access-Token is not valid" }, 401);
    const page = (rows: unknown[]) => { const start = Number(url.searchParams.get("offset")); return reply({ success: true, data: rows.slice(start, start + 1), total_count: String(rows.length) }); };
    if (path.endsWith("/clients/clients_list")) return page(remote.customers.map(customer => ({ ...customer, current_balance: customer.id === "77" ? balance() : 0 })));
    if (path.endsWith("/products/get_products_list")) return page(remote.products);
    const body = JSON.parse(raw);
    remote.v3.push({ path, body });
    if (path.endsWith("/sales/add")) {
      const row = addSale({ reference_no: body.reference, date: body.date, customer_id: String(body.customer_id), customer: body.customer, grand_total: String(body.grand_total + (remote.wrongTotal ? 1 : 0)), paid: String(body.payments.reduce((sum: number, item: any) => sum + Number(item.amount), 0)), payment_status: body.payment_status, items: body.products.map((item: any) => ({ product_id: item.id, product_name: item.name, quantity: item.quantity, unit_price: item.price })) });
      if (remote.drop) { remote.drop = false; return request.socket.destroy(); }
      return reply({ success: true, data: { sale_id: row.id } });
    }
    const sale = remote.sales.find(item => item.id === path.split("/").pop());
    sale.paid = String(Number(sale.paid) + Number(body.payments[0].amount));
    sale.payment_status = Number(sale.paid) >= Number(sale.grand_total) ? "paid" : "partial";
    return reply({ success: true });
  }
  if (url.searchParams.get("token") !== "T1") return reply({ no_login: true, error: true });
  const list = (rows: unknown[]) => reply({ error: false, data: rows.slice(Number(form.page) * Number(form.limit), (Number(form.page) + 1) * Number(form.limit)) });
  const action = path.replace("/api/v1.0/", "");
  if (action === "info/store_settings") return reply({ data: { default_warehouse: "1", default_customer: "1", default_biller: "3" } });
  if (action === "info/payments_methods") return list([{ id: "2", name: "نقداً", type: "cash" }, { id: "6", name: "Benefit", type: "other" }, { id: "1", name: "شبكة", type: "span" }]);
  if (action === "warehouses/index") return list([{ id: "1", name: "المعرض" }]);
  if (action === "tax/index") return list([{ id: "1", rate: "10.0000" }, { id: "7", rate: "0.0000" }]);
  if (action === "products/index") return list(remote.products);
  if (action === "customers/index") return list(remote.customers);
  if (action === "customers/add") { remote.customers.push({ id: "88", name: form.name, phone: form.phone }); return reply({ error: false }); }
  if (action === "sales/return_sale") {
    const original = remote.sales.find(item => item.id === form.sale_id);
    const items = JSON.parse(form.products).map((item: any) => ({ product_id: item.id, quantity: -item.quantity, unit_price: original.items.find((line: any) => line.product_id === item.id).unit_price }));
    const total = items.reduce((sum: number, item: any) => sum + item.quantity * item.unit_price, 0);
    const row = addSale({ reference_no: original.reference_no, note: form.notes, date: form.date, customer_id: original.customer_id, customer: original.customer, grand_total: total.toFixed(4), paid: String(-JSON.parse(form.payments).reduce((sum: number, item: any) => sum + item.amount, 0)), payment_status: form.payment_status, sale_status: "returned", items });
    return reply({ error: false, data: { id: row.id } });
  }
  if (action === "sales/index") return list(remote.sales.filter(sale => (!form.reference_no || sale.reference_no === form.reference_no) && (!form.customer_id || sale.customer_id === form.customer_id) && (!form.payment_status || sale.payment_status === form.payment_status) && (!form.start_period || sale.date >= form.start_period)));
  const product = action.match(/^products\/(\d+)$/);
  if (product) return reply({ data: remote.products.find(item => item.id === product[1]) });
  const sale = action.match(/^sales\/(\d+)$/);
  if (sale) return reply({ data: [remote.sales.find(item => item.id === sale[1])] });
  reply({ error: true, msg: path }, 404);
});

let admin: ReturnType<typeof appRouter.createCaller>;
let milk: number, customerId: number, adminId: number;
const sql = async () => (await db.getDb())!;
const stock = async () => Number((await (await sql()).select().from(storeProducts).where(eq(storeProducts.id, milk)))[0].stockQuantity);
const debt = async () => Number((await (await sql()).select().from(customers).where(eq(customers.id, customerId)))[0].deferredBalance);
const outbox = async () => (await sql()).select().from(smartlifeOutbox).orderBy(smartlifeOutbox.id);
const last = async () => (await outbox()).at(-1)!;
const milkLeft = () => Number(remote.products[0].quantity);

/** بيعة كما يسجلها الكاشير: كرتون من 6 حبات. */
async function sell(options: { quantity?: number; deferred?: boolean; discount?: number; name?: string; productId?: number | null } = {}) {
  const quantity = options.quantity ?? 1;
  const discount = options.discount ?? 0;
  const total = quantity * 3 - discount;
  const payload = {
    invoiceNumber: `POS-${String(Date.now()).slice(-9)}${Math.floor(100 + Math.random() * 899)}`, terminalId: 1, shiftId: 1, cashierAdminId: adminId, customerId: options.deferred ? customerId : null, paymentMethod: options.deferred ? "deferred" : "benefit",
    paymentLinesJson: JSON.stringify([{ method: options.deferred ? "deferred" : "benefit", amount: total }]), subtotal: (quantity * 3).toFixed(3), discount: discount.toFixed(3), total: total.toFixed(3), paidAmount: options.deferred ? "0.000" : total.toFixed(3), deferredAmount: options.deferred ? total.toFixed(3) : "0.000",
    itemsJson: JSON.stringify([{ productId: options.productId === undefined ? milk : options.productId, name: options.name ?? "حليب كرتون", quantity, baseQuantity: quantity * 6, lineTotal: quantity * 3, taxCategory: "vat", taxType: "inclusive" }]),
  };
  const id = Number(options.deferred ? await db.createDeferredPosSale({ ...payload, customerId }) : await db.createPosSale(payload));
  if (options.productId === undefined) await db.decrementStoreStock([{ productId: milk, qty: quantity * 6 }], { referenceType: "pos_sale", referenceId: id }, { allowNegative: true });
  // الكميات لا تُمس أثناء بيع جارٍ؛ نؤخر وقت الفاتورة بدل الانتظار.
  await (await sql()).update(posSales).set({ createdAt: new Date(Date.now() - 20_000) }).where(eq(posSales.id, id));
  return { id, invoiceNumber: payload.invoiceNumber };
}
/** حركات الحساب المسجلة في اللحظة نفسها تؤجل تحديث الرصيد. */
const age = async () => (await sql()).update(customerAccountEntries).set({ createdAt: new Date(Date.now() - 20_000) }).where(eq(customerAccountEntries.customerId, customerId));

beforeAll(async () => {
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  process.env.SMARTLIFE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const base = await sql();
  for (const table of [smartlifeLinks, smartlifeOutbox, smartlifeSales]) await base.delete(table);
  for (const key of ["link", "state", "lease_send", "lease_receive"]) await base.delete(appSettings).where(eq(appSettings.settingKey, `smartlife_${key}`));
  await db.saveTaxSettings({ vatEnabled: true, vatRate: 10, vatPricesInclusive: true, exciseEnabled: false, exciseRate: 0, excisePricesInclusive: true } as any);
  adminId = (await db.createAdmin({ name: "مدير", username: `s_${nanoid(8)}`, passwordHash: await bcrypt.hash("x", 4), role: "superadmin" } as any)) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  admin = appRouter.createCaller({ user: null, req: { protocol: "https", headers: { authorization: `AdminToken ${token}` } }, res: { clearCookie() {}, cookie() {} } } as any);
  const [category] = await base.select({ id: storeProducts.categoryId }).from(storeProducts).limit(1);
  const [product] = await base.insert(storeProducts).values({ categoryId: category?.id ?? 1, name: "حليب", price: "0.500", barcode: `M${code}`, stockQuantity: 7 } as any);
  milk = product.insertId;
  const [customer] = await base.insert(customers).values({ name: "سعيد", phone: `973${phone}`, username: `c_${nanoid(8)}`, passwordHash: "x", hasDeferredAccount: true } as any);
  customerId = customer.insertId;
}, 60_000);
afterAll(() => { server.close(); });

it("بيانات خاطئة لا تُحفظ، وكلمة المرور لا تظهر في أي مكان", async () => {
  await expect(admin.smartlife.connect({ company: "masdar", username: "u", password: "wrong" })).rejects.toThrow("بيانات خاطئة");
  expect(await admin.smartlife.status()).toBeNull();
  await admin.smartlife.connect({ company: "masdar", username: "u", password: "right" });
  const status = (await admin.smartlife.status())!;
  expect(status).toMatchObject({ enabled: false, sending: false, warehouseId: "1", billerId: "3", customerId: "1", methods: { cash: "2", benefit: "6", atm: "1" } });
  expect(JSON.stringify(status)).not.toContain("right");
  expect(await db.getAppSetting("smartlife_link")).not.toContain("right");
});

it("الاستقبال يضبط الكمية والرصيد ويربط بالباركود والهاتف", async () => {
  await sell(); // قبل الربط: لا تُرسل أبداً
  await admin.smartlife.setEnabled({ enabled: true });
  await syncNow();
  expect(await stock()).toBe(100);
  expect(await debt()).toBe(2);
  expect(await outbox()).toHaveLength(0);
});

it("مع إيقاف الإرسال لا يُكتب شيء في Smartlife، والكمية هنا تبقى مخصومة", async () => {
  await sell();
  await syncNow();
  expect(remote.v3).toHaveLength(0);
  expect(await last()).toMatchObject({ status: "pending", amount: "3.000" });
  expect(await stock()).toBe(94);
  const sent = await admin.smartlife.send({ id: (await last()).id });
  expect(sent).toMatchObject({ status: "sent", error: null });
  expect(remote.v3[0].body).toMatchObject({ customer_id: 1, warehouse_id: 1, grand_total: 3, product_tax: 0.273, payment_status: "paid", payments: [{ id: "6", amount: "3" }], products: [{ id: "501", quantity: "6", price: "0.5", tax_rate_id: "1" }] });
  await syncNow();
  expect([milkLeft(), await stock()]).toEqual([94, 94]);
  await expect(admin.smartlife.send({ id: (await last()).id })).rejects.toThrow("أُرسلت");
});

it("انقطاع الرد بعد التسجيل لا يكرر الفاتورة", async () => {
  await admin.smartlife.setSending({ sending: true });
  remote.drop = true;
  const { invoiceNumber } = await sell({ discount: 0.5 });
  await syncNow();
  const entry = await last();
  expect(entry).toMatchObject({ status: "pending", attempts: 1 });
  await (await sql()).update(smartlifeOutbox).set({ nextAttemptAt: 0 }).where(eq(smartlifeOutbox.id, entry.id));
  await syncNow();
  expect(await last()).toMatchObject({ status: "sent", lastError: null });
  expect(remote.sales.filter(sale => sale.reference_no === invoiceNumber)).toMatchObject([{ grand_total: "2.5" }]);
  expect([milkLeft(), await stock()]).toEqual([88, 88]);
  const mirrored = await admin.smartlife.sales({ search: invoiceNumber });
  expect(mirrored).toMatchObject([{ fromMasdar: true, total: "2.500" }]);
});

it("بيع آجل ثم مرتجع جزئي ثم تحصيل: الدين والكمية متطابقان في البرنامجين", async () => {
  const sale = await sell({ quantity: 2, deferred: true });
  await age();
  await syncNow();
  expect(await last()).toMatchObject({ kind: "sale", status: "sent" });
  expect([balance(), await debt(), milkLeft(), await stock()]).toEqual([8, 8, 76, 76]);

  await db.returnPosSale({ saleId: sale.id, terminalId: 1, adminId, returnItems: [{ itemIndex: 0, quantity: 1 }] });
  expect(await stock()).toBe(82); // كرتون كامل لا حبة
  await age();
  await syncNow();
  expect(await last()).toMatchObject({ kind: "return", status: "sent", lastError: null });
  expect([balance(), await debt(), milkLeft(), await stock()]).toEqual([5, 5, 82, 82]);

  await db.collectDeferredAccountPayment({ customerId, amount: "1.500", adminId });
  await age();
  await syncNow();
  expect(await last()).toMatchObject({ kind: "payment", status: "sent", lastError: null });
  expect([balance(), await debt()]).toEqual([3.5, 3.5]);
});

it("إن لم يخصم Smartlife كمية فاتورتنا في الحال لا تعود الكمية هنا", async () => {
  remote.lagging = true;
  await sell();
  await syncNow();
  await syncNow();
  remote.lagging = false;
  expect([milkLeft(), await stock()]).toEqual([82, 76]);
  // اليوم التالي يعيد Smartlife احتساب الكمية
  await (await sql()).update(smartlifeOutbox).set({ sentAt: Date.now() - 86_400_000 }).where(eq(smartlifeOutbox.id, (await last()).id));
  move("501", -6);
  await syncNow();
  expect(await stock()).toBe(76);
});

it("بيع يتم في Smartlife يصل بكميته ودينه", async () => {
  addSale({ reference_no: "3/1", date: new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 19).replace("T", " "), customer_id: "77", customer: "سعيد", grand_total: "1", paid: "0", payment_status: "due", items: [{ product_id: "501", product_name: "حليب", quantity: "2", unit_price: "0.5" }] });
  await age();
  await syncNow();
  expect([await stock(), await debt()]).toEqual([74, 4.5]);
  expect(await admin.smartlife.sales({ search: "3/1" })).toMatchObject([{ fromMasdar: false, items: [{ name: "حليب", quantity: 2, total: 1 }] }]);
});

it("صنف غير موجود هناك لا يُرسل ناقصاً، والباقي يستمر", async () => {
  await sell({ productId: null, name: "صنف يدوي" });
  const { invoiceNumber } = await sell();
  await syncNow();
  const rows = await outbox();
  expect(rows.at(-2)!.lastError).toContain("صنف يدوي");
  expect((await outbox()).find(row => row.reference === invoiceNumber)).toMatchObject({ status: "sent" });
});

it("اختلاف الإجمالي يوقف الإرسال التلقائي", async () => {
  remote.wrongTotal = true;
  await sell();
  await syncNow();
  expect((await last()).lastError).toContain("4.000 بدلاً من 3.000");
  expect((await admin.smartlife.status())!.sending).toBe(false);
});

it("رد أرصدة غير مفهوم لا يغير أي رصيد", () => {
  expect(readBalances({ data: [{ id: 5, name: "أ" }] }).size).toBe(0);
  expect(readBalances({ data: [{ id: 5, debit: "9", credit: "2.5" }] }).get("5")).toBe(6.5);
});

it("كل 60 ثانية: ما ينتظر يُعاد إرساله قبل موعد محاولته، والعدّاد يبدأ من جديد", async () => {
  await admin.smartlife.setSending({ sending: true });
  remote.drop = true;
  await sell();
  await db.setAppSetting("smartlife_send_cycle", JSON.stringify({ at: Date.now() - 61_000, doneAt: 1 }));
  await syncNow();
  expect(await last()).toMatchObject({ status: "pending", attempts: 1 });
  await (await sql()).update(smartlifeOutbox).set({ nextAttemptAt: Date.now() + 600_000 }).where(eq(smartlifeOutbox.id, (await last()).id));
  await syncNow(); // لم تنته الدقيقة
  expect(await last()).toMatchObject({ status: "pending", attempts: 1 });
  await db.setAppSetting("smartlife_send_cycle", JSON.stringify({ at: Date.now() - 61_000, doneAt: 1 }));
  await syncNow();
  expect(await last()).toMatchObject({ status: "sent" });
  const { receiveCycle, sendCycle } = (await admin.smartlife.status())!;
  for (const cycle of [receiveCycle, sendCycle]) {
    expect(cycle.running).toBe(false);
    expect(cycle.leftMs).toBeGreaterThan(40_000);
    expect(cycle.leftMs).toBeLessThanOrEqual(60_000);
  }
});
