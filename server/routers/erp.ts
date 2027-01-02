import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../_core/trpc";
import { adminSessionProcedure } from "../adminProcedures";
import { deleteErpRecord, ErpError, erpOptions, getErpSettings, listErpRecords, saveErpRecord, saveErpSettings } from "../erp";
import { runErpReport } from "../erpReports";
import { erpPermission, getErpSection } from "../../shared/erpSections";

const key = z.string().regex(/^[a-z-]{2,60}$/);
const data = z.record(z.string(), z.unknown());
const day = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

/** الخادم هو من يفرض الصلاحية: التقارير تتبع «الإحصائيات» وبقية الأقسام تتبع «الإعدادات». */
function authorize(admin: { role: string; permissions: string | null }, allowed: string[]) {
  if (admin.role === "superadmin") return;
  let granted: unknown = [];
  try {
    granted = JSON.parse(admin.permissions ?? "[]");
  } catch { /* بلا صلاحيات */ }
  if (!Array.isArray(granted) || !allowed.some(permission => (granted as unknown[]).includes(permission))) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية هذا القسم" });
}
function authorizeSection(admin: { role: string; permissions: string | null }, name: string) {
  const section = getErpSection(name);
  if (!section) throw new TRPCError({ code: "NOT_FOUND", message: "القسم غير موجود" });
  authorize(admin, [erpPermission(section)]);
}
async function guard<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ErpError) throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
    throw error;
  }
}

export const erpRouter = router({
  list: adminSessionProcedure.input(z.object({ section: key, search: z.string().max(120).optional(), limit: z.number().int().min(1).max(200).default(50), offset: z.number().int().min(0).default(0) }))
    .query(({ input, ctx }) => { authorizeSection(ctx.admin, input.section); return guard(() => listErpRecords(input.section, input)); }),
  save: adminSessionProcedure.input(z.object({ section: key, id: z.number().int().positive().optional(), reference: z.string().max(60).optional(), data }))
    .mutation(({ input, ctx }) => { authorizeSection(ctx.admin, input.section); return guard(() => saveErpRecord({ ...input, adminId: ctx.admin.id })); }),
  remove: adminSessionProcedure.input(z.object({ section: key, id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => { authorizeSection(ctx.admin, input.section); await guard(() => deleteErpRecord(input)); return { success: true }; }),
  settings: adminSessionProcedure.input(z.object({ section: key })).query(({ input, ctx }) => { authorizeSection(ctx.admin, input.section); return guard(() => getErpSettings(input.section)); }),
  saveSettings: adminSessionProcedure.input(z.object({ section: key, data })).mutation(({ input, ctx }) => { authorizeSection(ctx.admin, input.section); return guard(() => saveErpSettings(input.section, input.data)); }),
  options: adminSessionProcedure.input(z.object({ source: z.string().regex(/^@?[a-z-]{2,60}$/), search: z.string().max(120).default("") })).query(({ input, ctx }) => { authorize(ctx.admin, ["settings"]); return guard(() => erpOptions(input.source, input.search)); }),
  report: adminSessionProcedure.input(z.object({ section: key, from: day, to: day })).query(({ input, ctx }) => { authorizeSection(ctx.admin, input.section); return guard(() => runErpReport(input.section, input)); }),
});
