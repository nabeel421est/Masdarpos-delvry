import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { z } from "zod";
import { customers, smartlifeOutbox, smartlifeSales } from "../../drizzle/schema";
import { router } from "../_core/trpc";
import { adminSessionProcedure } from "../adminProcedures";
import { getDb } from "../db";
import { rowsOf } from "../smartlife/client";
import { CYCLE, clientFor, connect, getConfig, getSendCycle, getState, sendEntry, setEnabled, setSending, syncNow, updateConfig } from "../smartlife/sync";

const manage = adminSessionProcedure.use(({ ctx, next }) => {
  if (ctx.admin.role !== "superadmin") {
    let granted: unknown = [];
    try {
      granted = JSON.parse(ctx.admin.permissions ?? "[]");
    } catch { /* بلا صلاحيات */ }
    if (!Array.isArray(granted) || !granted.includes("settings")) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية إدارة الربط" });
  }
  return next();
});
const database = async () => (await getDb())!;
const friendly = <T>(work: Promise<T>) => work.catch((error: unknown) => {
  throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر تنفيذ الطلب" });
});
const connected = async () => {
  const config = await getConfig();
  if (!config) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "أدخل بيانات الدخول أولاً" });
  return config;
};

function describe(value: unknown, depth = 0): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return `[${value.length}]${value.length && depth < 5 ? describe(value[0], depth + 1) : ""}`;
  if (typeof value !== "object") return typeof value === "string" && value === "" ? "empty" : typeof value;
  const keys = Object.keys(value as object);
  // مفاتيح رقمية: قائمة مفهرسة بأرقام السجلات.
  if (keys.length && keys.every(key => /^\d+$/.test(key))) return `{#${keys.length}}${describe((value as Record<string, unknown>)[keys[0]], depth + 1)}`;
  return depth > 5 ? "{…}" : `{${keys.slice(0, 60).map(key => `${key}:${describe((value as Record<string, unknown>)[key], depth + 1)}`).join(" ")}}`;
}

export const smartlifeRouter = router({
  /** كلمة المرور لا تُعاد أبداً. */
  status: manage.query(async () => {
    const config = await getConfig();
    if (!config) return null;
    const db = await database();
    const counts = Object.fromEntries((await db.select({ status: smartlifeOutbox.status, count: sql<number>`count(*)` }).from(smartlifeOutbox).groupBy(smartlifeOutbox.status)).map(row => [row.status, Number(row.count)]));
    const { password: _password, fromSaleId: _sale, fromEntryId: _entry, taxRateIds: _tax, ...visible } = config;
    const [state, sendCycle] = await Promise.all([getState(), getSendCycle()]);
    const now = Date.now();
    // بالمدة المتبقية لا بالساعة: ساعة جهاز المستخدم قد تختلف عن ساعة الخادم.
    const cycle = (at: number, doneAt: number) => ({ leftMs: Math.max(0, at + CYCLE - now), running: at > 0 && !doneAt && now - at < 5 * CYCLE });
    return { ...visible, state, counts, receiveCycle: cycle(state.cycleAt, state.cycleDoneAt), sendCycle: cycle(sendCycle.at, sendCycle.doneAt) };
  }),
  connect: manage.input(z.object({ company: z.string().trim().min(1).max(100), username: z.string().trim().min(1).max(150), password: z.string().min(1).max(200) })).mutation(async ({ input }) => {
    await friendly(connect(input));
    return { ok: true };
  }),
  saveOptions: manage.input(z.object({ warehouseId: z.string().regex(/^\d+$/), methods: z.record(z.string().max(32), z.string().regex(/^\d+$/)) })).mutation(async ({ input }) => {
    const config = await connected();
    const known = new Set(config.paymentOptions.map(option => option.id));
    if (!config.warehouseOptions.some(option => option.id === input.warehouseId) || Object.values(input.methods).some(id => !known.has(id))) throw new TRPCError({ code: "BAD_REQUEST", message: "خيار غير موجود في Smartlife" });
    await updateConfig({ warehouseId: input.warehouseId, methods: { ...config.methods, ...input.methods } });
    return { ok: true };
  }),
  setEnabled: manage.input(z.object({ enabled: z.boolean() })).mutation(async ({ input }) => {
    await connected();
    await setEnabled(input.enabled);
    if (input.enabled) void syncNow();
    return { ok: true };
  }),
  setSending: manage.input(z.object({ sending: z.boolean() })).mutation(async ({ input }) => {
    if (input.sending && !(await connected()).enabled) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "شغّل الاستقبال أولاً" });
    await setSending(input.sending);
    return { ok: true };
  }),
  syncNow: manage.mutation(async () => {
    await connected();
    void syncNow();
    return { ok: true };
  }),
  /** أسماء حقول الردود وأعدادها فقط، بلا أي قيمة، للتأكد من شكل بيانات Smartlife. */
  shape: manage.input(z.object({
    version: z.enum(["v1", "v3"]), method: z.enum(["GET", "POST"]),
    // قراءة فقط: لا إضافة ولا تعديل ولا حذف.
    path: z.string().regex(/^(products|customers|clients|sales)(\/(index|list|all|search|get|show|get_client|client_sales_list|\d+|clients|products|customers|sales|[a-z_]*balance|get_products_list|clients_list|sales_list))*(\?[\w=&.:%+-]*)?$/),
    fields: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  })).query(async ({ input }) => {
    const client = clientFor(await connected());
    try {
      const body = input.version === "v1" ? await client.v1(input.path, input.fields, input.method) : await client.v3(input.path, input.method === "GET" ? undefined : input.fields);
      const rows = rowsOf(body);
      const meta = body && typeof body === "object" ? Object.fromEntries(Object.entries(body).filter(([name, value]) => ["page", "limit", "total", "count", "pages"].includes(name) && typeof value !== "object")) : {};
      return { tree: describe(body), rows: rows.length, ids: rows.slice(0, 3).map(row => String(row.id)), last: String(rows.at(-1)?.id), meta };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "خطأ" };
    }
  }),
  outbox: manage.input(z.object({ status: z.enum(["open", "sent", "all"]).default("open"), page: z.number().int().min(0).default(0) })).query(async ({ input }) => {
    const db = await database();
    const where = input.status === "all" ? undefined : input.status === "sent" ? eq(smartlifeOutbox.status, "sent") : inArray(smartlifeOutbox.status, ["pending", "sending", "failed"]);
    return db.select({ id: smartlifeOutbox.id, kind: smartlifeOutbox.kind, reference: smartlifeOutbox.reference, amount: smartlifeOutbox.amount, status: smartlifeOutbox.status, attempts: smartlifeOutbox.attempts, error: smartlifeOutbox.lastError, remoteId: smartlifeOutbox.remoteId, createdAt: smartlifeOutbox.createdAt, customer: customers.name })
      .from(smartlifeOutbox).leftJoin(customers, eq(customers.id, smartlifeOutbox.customerId)).where(where).orderBy(desc(smartlifeOutbox.id)).limit(50).offset(input.page * 50);
  }),
  send: manage.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    const entry = await friendly(sendEntry(input.id, true));
    if (!entry) throw new TRPCError({ code: "CONFLICT", message: "أُرسلت أو يجري إرسالها الآن" });
    return { status: entry.status, error: entry.lastError, remoteId: entry.remoteId };
  }),
  skip: manage.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
    await (await database()).update(smartlifeOutbox).set({ status: "skipped", lastError: "تجاهلها المدير" }).where(and(eq(smartlifeOutbox.id, input.id), inArray(smartlifeOutbox.status, ["pending", "failed"])));
    return { ok: true };
  }),
  sales: manage.input(z.object({ search: z.string().trim().max(80).default(""), page: z.number().int().min(0).default(0) })).query(async ({ input }) => {
    const term = `%${input.search.replace(/[\\%_]/g, "\\$&")}%`;
    const rows = await (await database()).select().from(smartlifeSales).where(input.search ? or(like(smartlifeSales.referenceNo, term), like(smartlifeSales.customerName, term)) : undefined).orderBy(desc(smartlifeSales.saleDate)).limit(50).offset(input.page * 50);
    return rows.map(({ itemsJson, ...sale }) => ({ ...sale, items: JSON.parse(itemsJson) as Array<{ id: string; name: string; quantity: number; total: number }> }));
  }),
});
