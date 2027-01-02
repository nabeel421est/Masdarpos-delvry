import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { adminSessionProcedure } from "../adminProcedures";
import * as db from "../db";
import { BRANCH_REF_FIELDS, parseBranchDetails } from "../../shared/branches";

const text = (max: number) => z.string().trim().max(max).nullable().optional();
const ref = z.object({ id: z.string().min(1).max(60), label: z.string().max(255) }).nullable().optional();

const details = z.object({
  tobaccoFee: z.number().min(0).max(100_000).nullable().optional(),
  deferPercent: z.number().min(0).max(100).nullable().optional(),
  stockLocations: text(500),
  ...Object.fromEntries(BRANCH_REF_FIELDS.map(field => [field.key, ref])),
});

const branchInput = z.object({
  name: z.string().trim().min(1, "اسم الفرع مطلوب").max(255),
  address: z.string().trim().min(1, "العنوان التفصيلي مطلوب").max(2000),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  phone: text(20),
  isMain: z.boolean().optional(),
  code: text(20),
  email: z.union([z.literal(""), z.string().trim().email("البريد الإلكتروني غير صحيح").max(150)]).nullable().optional(),
  commercialRegistration: text(40),
  isActive: z.boolean().optional(),
  canSell: z.boolean().optional(),
  isPos: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(9999).optional(),
  details: details.optional(),
});
type BranchInput = z.infer<typeof branchInput>;

/** الفرع يمنع البيع في كل كاشيراته، لذلك لا يغيّره إلا من له صلاحية الإعدادات. */
const manageProcedure = adminSessionProcedure.use(({ ctx, next }) => {
  const admin = ctx.admin;
  if (admin.role !== "superadmin") {
    let granted: unknown = [];
    try {
      granted = JSON.parse(admin.permissions ?? "[]");
    } catch { /* بلا صلاحيات */ }
    if (!Array.isArray(granted) || !granted.includes("settings")) throw new TRPCError({ code: "FORBIDDEN", message: "لا تملك صلاحية إدارة الفروع" });
  }
  return next();
});

/** الحقول التي لم تُرسل تبقى كما هي. */
function toRow(input: BranchInput) {
  const keep = <T>(value: T | null | undefined) => (value === undefined ? undefined : value || null);
  return {
    name: input.name,
    address: input.address,
    lat: input.lat != null ? String(input.lat) : null,
    lng: input.lng != null ? String(input.lng) : null,
    phone: input.phone || null,
    isMain: input.isMain,
    code: keep(input.code),
    email: keep(input.email),
    commercialRegistration: keep(input.commercialRegistration),
    isActive: input.isActive,
    canSell: input.canSell,
    isPos: input.isPos,
    displayOrder: input.displayOrder,
    details: input.details === undefined ? undefined : JSON.stringify(input.details),
  };
}

async function checkCode(code: string | null | undefined, id?: number) {
  if (code && (await db.getAllBranches()).some(branch => branch.code === code && branch.id !== id))
    throw new TRPCError({ code: "CONFLICT", message: `رقم الفرع ${code} مستخدم لفرع آخر` });
}

export const branchesRouter = router({
  // عام: الفروع النشطة وبيانات التواصل فقط (بوابة المندوب والعميل)
  list: publicProcedure.query(async () =>
    (await db.getAllBranches())
      .filter(branch => branch.isActive)
      .map(({ id, name, address, lat, lng, phone, isMain, createdAt, updatedAt }) => ({ id, name, address, lat, lng, phone, isMain, createdAt, updatedAt }))
  ),

  // عام: الفرع الرئيسي (للاستلام من المحل)
  main: publicProcedure.query(async () => {
    const branch = await db.getMainBranch();
    if (!branch) return null;
    const { id, name, address, lat, lng, phone, isMain, createdAt, updatedAt } = branch;
    return { id, name, address, lat, lng, phone, isMain, createdAt, updatedAt };
  }),

  // إداري: كل الفروع بكامل إعداداتها وعدد ما يرتبط بها
  manage: manageProcedure.query(async () => {
    const [rows, terminals] = await Promise.all([db.getAllBranches(), db.listAllPosTerminals()]);
    return rows.map(row => ({
      ...row,
      details: parseBranchDetails(row.details),
      terminals: terminals.filter(terminal => terminal.branchId === row.id).map(terminal => terminal.name),
    }));
  }),

  create: manageProcedure.input(branchInput).mutation(async ({ input }) => {
    await checkCode(input.code);
    if (input.isMain && input.isActive === false) throw new TRPCError({ code: "BAD_REQUEST", message: "الفرع الرئيسي يجب أن يكون نشطاً" });
    return { id: await db.createBranch(toRow(input)) };
  }),

  update: manageProcedure.input(branchInput.extend({ id: z.number() })).mutation(async ({ input }) => {
    const existing = await db.getBranchById(input.id);
    if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "الفرع غير موجود" });
    await checkCode(input.code, input.id);
    if (existing.isMain && input.isMain === false) throw new TRPCError({ code: "BAD_REQUEST", message: "لتغيير الفرع الرئيسي، افتح الفرع الآخر واجعله رئيسياً" });
    if ((input.isMain ?? existing.isMain) && !(input.isActive ?? existing.isActive)) throw new TRPCError({ code: "BAD_REQUEST", message: "الفرع الرئيسي يجب أن يكون نشطاً" });
    await db.updateBranch(input.id, toRow(input));
    return { success: true };
  }),

  // حذف نهائي، ولا يُسمح به ما دام شيء مرتبطاً بالفرع
  delete: manageProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
    const branch = await db.getBranchById(input.id);
    if (!branch) throw new TRPCError({ code: "NOT_FOUND", message: "الفرع غير موجود" });
    if (branch.isMain) throw new TRPCError({ code: "CONFLICT", message: "لا يمكن حذف الفرع الرئيسي، اجعل فرعاً آخر رئيسياً أولاً" });
    const [drivers, terminals, admins] = await Promise.all([db.countDriversInBranch(input.id), db.listAllPosTerminals(), db.listAdmins()]);
    const linked = [
      [drivers, "من المناديب"],
      [terminals.filter(terminal => terminal.branchId === input.id).length, "من محطات الكاشير"],
      [admins.filter(admin => admin.posCashierBranchId === input.id).length, "من المستخدمين"],
    ].filter(([count]) => count);
    if (linked.length) throw new TRPCError({ code: "CONFLICT", message: `لا يمكن حذف الفرع لأن ${linked.map(([count, label]) => `${count} ${label}`).join(" و")} مرتبطون به. انقلهم لفرع آخر أو أوقف الفرع بدلاً من حذفه` });
    await db.deleteBranchById(input.id);
    return { success: true };
  }),
});

/** يُستدعى قبل فتح الوردية وقبل البيع. المحطة غير المرتبطة بفرع لا قيد عليها. */
export async function assertBranchAllows(action: "open" | "sell", branchId: number | null) {
  const branch = branchId ? await db.getBranchById(branchId) : null;
  if (!branch) return;
  const reason = !branch.isActive ? "موقوف" : !branch.canSell ? "غير مسموح له بالبيع" : action === "open" && !branch.isPos ? "لا يستخدم نقطة البيع" : null;
  if (reason) throw new TRPCError({ code: "FORBIDDEN", message: `الفرع «${branch.name}» ${reason}. يمكن تغيير ذلك من صفحة الفروع` });
}
