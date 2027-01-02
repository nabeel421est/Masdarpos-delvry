import { kickDriverAlerts } from "./driverOrderAlerts";
import { getRegisterReport } from "./posRegisterReport";
import { PUBLIC_APP_URL } from "./publicUrl";
import { TRPCError } from "@trpc/server";
import { createHash } from "node:crypto";
import * as bcrypt from "bcryptjs";
import { parse as parseCookies } from "cookie";
import { nanoid } from "nanoid";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const";
import {
  parseTiers,
  resolveQuantityTierPricing,
  round3,
} from "../shared/storePricing";
import { getSessionCookieOptions } from "./_core/cookies";
import { isGithubLoginEnabled } from "./githubLogin";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, t } from "./_core/trpc";
import * as db from "./db";
import { generateOrderNumber, generatePosInvoiceNumber } from "./orderNumber";
import * as push from "./push";
import * as scheduled from "./scheduledBroadcasts";
import { storagePut } from "./storage";
import { storeRouter } from "./routers/store";
import { assertBranchAllows, branchesRouter } from "./routers/branches";
import { erpRouter } from "./routers/erp";
import { smartlifeRouter } from "./routers/smartlife";
import { kickSmartlife } from "./smartlife/sync";
import { subscriptionsRouter } from "./routers/subscriptions";
import { integrationRouter } from "./routers/integration";
import {
  adminSessionProcedure,
  getAdminTokenFromReq,
  superadminProcedure,
} from "./adminProcedures";
import {
  getPortalSplash,
  setPortalSplash as savePortalSplash,
  resetPortalSplash as clearPortalSplash,
  clearSplashCache,
  isHexColor,
  shiftColor,
  type PortalSplashKey,
} from "./portalSplash";
import * as wa from "./whatsappService";
import {
  generateInvoicePdf,
  generateCouponCardPdf,
  generateCouponCardsPdf,
  uploadInvoicePdf,
  fetchLogoBase64,
  generateShiftDailyReportPdf,
  uploadShiftDailyReportPdf,
  type InvoiceItem,
  type CouponCardPageLayout,
  type CouponCardPrintSettings,
} from "./invoicePdf";
import {
  getMposPrintBranding,
  MPOS_PRINT_BRANDING_SETTING_KEY,
  mposPrintBrandingSchema,
} from "./mposPrintBranding";
import {
  activateCouponCardTemplate,
  couponCardTemplateSchema,
  couponCardThemeSchema,
  deleteCouponCardTemplate,
  getCouponCardTheme,
  getCouponCardTemplates,
  saveCouponCardTemplate,
  setCouponCardTheme,
} from "./couponCardTheme";
import { calculateClassifiedTax } from "./services/taxEngine";
import { awardRewardPoints, consumeRewardRedemption, getAvailableRewardRedemption, getAvailableRewardRedemptionByCode, getCustomerRewards, importRewardBalances, listRewardEarningTiers, listRewardTiers, migrateHistoricalCumulativeRewardPoints, redeemCustomerReward, replaceRewardEarningTiers, replaceRewardTiers } from "./rewards";
import { createRewardProgram, listRewardLedger, listRewardPrograms, listRewardRedemptions, updateRewardProgram } from "./rewardsAdmin";
import { getSalePolicy } from "./erp";

function supportsDecimalQuantity(unitLabel: string | null | undefined) {
  const unit = (unitLabel ?? "").trim().toLocaleLowerCase();
  return /kg|كيلو|كغ|جرام|غرام|غ\b|gram|g\b|رطل|lb|لتر|liter|litre|متر|meter|metre|سم|cm|قدم|ft/.test(unit);
}
import {
  createTapApplePayCharge,
  createTapHostedCheckout,
  getTapSecretForEnvironment,
  TapPaymentError,
  testTapConnection,
} from "./tapPayments";
const posTerminalSettingsPayloadSchema = z.object({
  values: z
    .record(z.string(), z.string().max(500))
    .refine(
      entries => Object.keys(entries).length <= 120,
      "عدد حقول إعدادات المحطة غير صالح"
    ),
  toggles: z
    .record(z.string(), z.boolean())
    .refine(
      entries => Object.keys(entries).length <= 60,
      "عدد مفاتيح إعدادات المحطة غير صالح"
    ),
});

function parsePosTerminalSettings(settingsJson: string | null | undefined) {
  if (!settingsJson) return { values: {}, toggles: {} };
  try {
    return posTerminalSettingsPayloadSchema.parse(JSON.parse(settingsJson));
  } catch {
    return { values: {}, toggles: {} };
  }
}

function getChangedPosSettingFields(
  previousJson: string | null | undefined,
  nextJson: string
) {
  const previous = parsePosTerminalSettings(previousJson);
  const next = parsePosTerminalSettings(nextJson);
  const changed: string[] = [];
  const valueKeys = [
    ...Object.keys(previous.values),
    ...Object.keys(next.values),
  ].filter((key, index, keys) => keys.indexOf(key) === index);
  for (const key of valueKeys) {
    if (previous.values[key] !== next.values[key])
      changed.push(`values.${key}`);
  }
  const toggleKeys = [
    ...Object.keys(previous.toggles),
    ...Object.keys(next.toggles),
  ].filter((key, index, keys) => keys.indexOf(key) === index);
  for (const key of toggleKeys) {
    if (previous.toggles[key] !== next.toggles[key])
      changed.push(`toggles.${key}`);
  }
  return changed.sort();
}

const posTerminalInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9-]+$/, "رمز المحطة يسمح بالحروف والأرقام والشرطة فقط"),
  name: z.string().trim().min(2).max(150),
  nameEn: z.string().trim().max(150).nullable().optional(),
  branchId: z.number().int().positive().nullable().optional(),
  assignedCashierAdminId: z.number().int().positive().nullable().optional(),
  openShiftAlertMinutes: z.coerce.number().int().min(30).max(1440).optional(),
});

const cashBalanceSchema = z.coerce
  .number()
  .min(0)
  .max(999999999.999)
  .transform(value => value.toFixed(3));

async function assertAssignedCashierAccess(
  terminal: { assignedCashierAdminId: number | null; branchId: number | null },
  adminId: number
) {
  if (
    terminal.assignedCashierAdminId &&
    Number(terminal.assignedCashierAdminId) !== Number(adminId)
  ) {
    const cashier = await db.getAdminById(terminal.assignedCashierAdminId);
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `هذه المحطة مخصصة للكاشير ${cashier?.name ?? "المعيّن"} ولا يمكن تشغيل سجلها بحساب آخر`,
    });
  }
  const admin = await db.getAdminById(adminId);
  if (!admin || admin.role === "superadmin") return;
  const hasDirectTerminalAssignment =
    terminal.assignedCashierAdminId != null &&
    Number(terminal.assignedCashierAdminId) === Number(adminId);
  if (admin.posCashierBranchId) {
    if (Number(terminal.branchId) !== Number(admin.posCashierBranchId)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "هذه المحطة خارج فرع نقطة البيع المعيّن لحساب الكاشير",
      });
    }
    return;
  }
  if (!hasDirectTerminalAssignment && terminal.assignedCashierAdminId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "لا تملك محطة مبيعات أو فرعاً معيّناً لتشغيل نقطة البيع",
    });
  }
}

async function assertAssignableCashier(cashierId: number | null | undefined) {
  if (!cashierId) return;
  const cashier = await db.getAdminById(cashierId);
  if (!cashier || !cashier.isActive) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "الكاشير المحدد غير موجود أو غير نشط",
    });
  }
}

function parsePosShiftApprovalBranchIds(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter(
          (branchId): branchId is number =>
            Number.isInteger(branchId) && branchId > 0
        )
      : [];
  } catch {
    return [];
  }
}

function hasPosShiftReviewPermission(admin: {
  role: string;
  permissions: string | null;
}) {
  if (admin.role === "superadmin") return true;
  try {
    const permissions = JSON.parse(admin.permissions ?? "[]");
    return (
      Array.isArray(permissions) && permissions.includes("pos_shift_review")
    );
  } catch {
    return false;
  }
}

function hasAdminPermission(admin: { role: string; permissions: string | null }, permission: string) {
  if (admin.role === "superadmin") return true;
  try {
    const permissions = JSON.parse(admin.permissions ?? "[]");
    return Array.isArray(permissions) && permissions.includes(permission);
  } catch {
    return false;
  }
}

function posShiftReviewBranchScope(admin: {
  role: string;
  permissions: string | null;
  posShiftApprovalBranchIds: string | null;
}) {
  if (admin.role === "superadmin") return null;
  if (!hasPosShiftReviewPermission(admin)) return [];
  return parsePosShiftApprovalBranchIds(admin.posShiftApprovalBranchIds);
}

async function assertPosShiftReviewAccess(
  admin: {
    id: number;
    role: string;
    permissions: string | null;
    posShiftApprovalBranchIds: string | null;
  },
  shiftId: number
) {
  if (admin.role === "superadmin") return;
  if (!hasPosShiftReviewPermission(admin)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "لا تملك صلاحية اعتماد تقارير ورديات نقاط البيع",
    });
  }
  const shift = await db.getPosCashRegisterShiftById(shiftId);
  if (!shift)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "تقرير إغلاق الوردية غير موجود",
    });
  const terminal = await db.getPosTerminalById(shift.terminalId);
  const allowedBranchIds = parsePosShiftApprovalBranchIds(
    admin.posShiftApprovalBranchIds
  );
  if (!terminal?.branchId || !allowedBranchIds.includes(terminal.branchId)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "يمكنك مراجعة تقارير الفروع المسندة إليك فقط",
    });
  }
}

const posRouter = router({
  terminals: adminSessionProcedure.query(async ({ ctx }) => {
    const terminals = await db.listPosTerminals();
    const visibleTerminals =
      ctx.admin.role === "superadmin"
        ? terminals
        : terminals.filter(terminal => {
            if (
              terminal.assignedCashierAdminId &&
              Number(terminal.assignedCashierAdminId) !== Number(ctx.admin.id)
            )
              return false;
            if (ctx.admin.posCashierBranchId)
              return (
                Number(terminal.branchId) ===
                Number(ctx.admin.posCashierBranchId)
              );
            // assignedCashierAdminId الفارغ يعني أن المحطة متاحة للكاشير غير المرتبط بفرع.
            return (
              !terminal.assignedCashierAdminId ||
              Number(terminal.assignedCashierAdminId) === Number(ctx.admin.id)
            );
          });
    return Promise.all(
      visibleTerminals.map(async terminal => ({
        ...terminal,
        canOperate:
          !terminal.assignedCashierAdminId ||
          Number(terminal.assignedCashierAdminId) === Number(ctx.admin.id),
        hasOpenShift: Boolean(
          await db.getOpenPosCashRegisterShift(terminal.id)
        ),
      }))
    );
  }),
  /** يجمع مرجع المنتجات والعملاء تحت صلاحية POS حتى لا تفشل الشاشة بسبب صلاحية راوتر فرعي. */
  referenceData: adminSessionProcedure.query(async () => {
    const [data, policy] = await Promise.all([db.getMposReferenceData(), getSalePolicy()]);
    return { ...data, searchLimit: policy.searchLimit };
  }),
  /** الرصيد الحالي لأصناف الفاتورة المفتوحة فقط، دون تنزيل القائمة كاملة. */
  stockLevels: adminSessionProcedure
    .input(z.object({ productIds: z.array(z.number().int().positive()).min(1).max(300) }))
    .query(({ input }) => db.getStockLevels(input.productIds)),
  /** تحقق كلمة مرور المدير قبل تنفيذ إجراء حساس داخل شاشة البيع. */
  verifyAdminPin: adminSessionProcedure
    .input(z.object({ pin: z.string().trim().min(1).max(128) }))
    .mutation(async ({ ctx, input }) => {
      const valid = await bcrypt.compare(input.pin, ctx.admin.passwordHash);
      if (!valid) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "الرقم السري غير صحيح",
        });
      }
      return { success: true };
    }),
  /** يثبت الإلغاء بخادم موثوق: يتحقق من الرقم السري ثم يحفظ لقطة الفاتورة وهوية المعتمد. */
  cancelInvoice: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        pin: z.string().trim().min(1).max(128),
        customerId: z.number().int().positive().optional(),
        invoiceJson: z.string().min(2).max(100_000),
        lineCount: z.number().int().min(0).max(1_000),
        subtotal: z.number().finite().min(0),
        discountAmount: z.number().finite().min(0),
        taxAmount: z.number().finite().min(0),
        totalAmount: z.number().finite().min(0),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const valid = await bcrypt.compare(input.pin, ctx.admin.passwordHash);
      if (!valid)
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "الرقم السري غير صحيح",
        });
      try {
        JSON.parse(input.invoiceJson);
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لقطة الفاتورة غير صالحة",
        });
      }
      const id = await db.createPosSaleCancellationAudit({
        terminalId: input.terminalId,
        customerId: input.customerId,
        approvedByAdminId: ctx.admin.id,
        approvedByAdminName: ctx.admin.name,
        invoiceJson: input.invoiceJson,
        lineCount: input.lineCount,
        subtotal: input.subtotal.toFixed(3),
        discountAmount: input.discountAmount.toFixed(3),
        taxAmount: input.taxAmount.toFixed(3),
        totalAmount: input.totalAmount.toFixed(3),
      });
      return { id, cancelledAt: new Date() };
    }),
  /** يعرض سجل الإلغاءات للمدير العام للمراجعة والمساءلة. */
  cancellationAudits: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      if (ctx.admin.role !== "superadmin")
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "سجل الإلغاءات متاح للمدير العام فقط",
        });
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة",
        });
      return db.listPosSaleCancellationAudits(input.terminalId);
    }),
  deliveryOrders: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      return db.listPosDeliveryOrders(input.terminalId);
    }),
  drafts: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      return db.getPosSaleDraftsForCashier(input.terminalId, ctx.admin.id);
    }),
  saveDraft: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        customerId: z.number().int().positive().optional(),
        draftJson: z.string().min(2).max(100_000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      try {
        JSON.parse(input.draftJson);
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "بيانات المسودة غير صالحة",
        });
      }
      const id = await db.createPosSaleDraft({
        terminalId: input.terminalId,
        cashierAdminId: ctx.admin.id,
        customerId: input.customerId,
        draftJson: input.draftJson,
      });
      return { id };
    }),
  deleteDraft: adminSessionProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        terminalId: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      await db.deletePosSaleDraft(input.id, input.terminalId, ctx.admin.id);
      return { success: true };
    }),
  shiftSalesSummary: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const shift = await db.getOpenPosCashRegisterShift(input.terminalId);
      return shift
        ? { shift, summary: await db.getShiftSalesSummary(shift.id) }
        : null;
    }),
  registerReport: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({ code: "NOT_FOUND", message: "محطة نقاط البيع غير موجودة أو غير نشطة" });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const shift = await db.getOpenPosCashRegisterShift(input.terminalId);
      if (!shift) return null;
      const [report, meta, branch, openedBy] = await Promise.all([
        getRegisterReport(shift),
        buildInvoiceStoreMeta(),
        terminal.branchId ? db.getBranchById(terminal.branchId) : undefined,
        db.getAdminById(shift.openedByAdminId),
      ]);
      return {
        shift: { id: shift.id, openedAt: shift.openedAt },
        cashier: openedBy?.name ?? "—",
        store: { name: meta.storeName, logo: meta.logoBase64, taxNumber: meta.taxNumber, registration: branch?.commercialRegistration ?? null, place: branch?.name ?? terminal.name },
        report,
      };
    }),
  shiftSales: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        limit: z.number().int().min(1).max(250).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const shift = await db.getOpenPosCashRegisterShift(input.terminalId);
      return shift
        ? {
            shift,
            sales: await db.listPosSalesForShift({
              terminalId: input.terminalId,
              shiftId: shift.id,
              limit: input.limit,
            }),
          }
        : { shift: null, sales: [] };
    }),
  saleInvoicePdf: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive(), saleId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({ code: "NOT_FOUND", message: "محطة نقاط البيع غير موجودة أو غير نشطة" });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const shift = await db.getOpenPosCashRegisterShift(input.terminalId);
      const sale = await db.getPosSaleForCashier({ saleId: input.saleId, terminalId: input.terminalId, shiftId: shift?.id });
      if (!sale) throw new TRPCError({ code: "NOT_FOUND", message: "فاتورة البيع غير موجودة في الوردية الحالية" });
      if (sale.invoicePdfUrl) return { url: sale.invoicePdfUrl };
      let rawItems: unknown = [];
      try { rawItems = JSON.parse(sale.itemsJson); } catch { rawItems = []; }
      const items = Array.isArray(rawItems) ? rawItems.map((item) => {
        const row = item as Record<string, unknown>;
        return {
          name: String(row.name ?? "صنف"),
          quantity: Number(row.quantity ?? row.qty ?? 0),
          unitPrice: Number(row.unitPrice ?? row.price ?? 0),
          lineTotal: Number(row.lineTotal ?? 0),
          savedAmount: Number(row.savedAmount ?? 0),
          appliedTierLabel: typeof row.appliedTierLabel === "string" ? row.appliedTierLabel : null,
          taxCategory: (row.taxCategory === "vat" || row.taxCategory === "excise" || row.taxCategory === "exempt" ? row.taxCategory : null) as "vat" | "excise" | "exempt" | null,
          taxType: (row.taxType === "inclusive" || row.taxType === "exclusive" || row.taxType === "exempt" ? row.taxType : null) as "inclusive" | "exclusive" | "exempt" | null,
        };
      }) : [];
      let paymentLines: Array<{ method: string; amount: number; authRef?: string }> | undefined;
      try {
        const parsed = sale.paymentLinesJson ? JSON.parse(sale.paymentLinesJson) : null;
        if (Array.isArray(parsed)) paymentLines = parsed.map((line) => ({ method: String(line.method ?? sale.paymentMethod), amount: Number(line.amount ?? 0), authRef: line.authRef ? String(line.authRef) : undefined }));
      } catch { paymentLines = undefined; }
      const generated = await generatePosSaleInvoice({
        branchId: terminal.branchId,
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customerName: sale.customerName ?? "عميل نقدي",
        customerPhone: sale.customerPhone,
        paymentMethod: sale.paymentMethod,
        paymentLines,
        fulfillmentType: "instant",
        items,
        subtotal: Number(sale.subtotal),
        discount: Number(sale.discount),
        total: Number(sale.total),
        changeAmount: Number(sale.changeAmount),
        sendWhatsApp: false,
      });
      if (!generated.url) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر إنشاء ملف الفاتورة" });
      return { url: generated.url };
    }),
  returnSale: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive(), saleId: z.number().int().positive(), managerPin: z.string().trim().min(1).max(128), note: z.string().trim().max(500).optional(), returnItems: z.array(z.object({ itemIndex: z.number().int().nonnegative(), quantity: z.number().int().positive() })).max(250).optional() }))
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) throw new TRPCError({ code: "NOT_FOUND", message: "محطة نقاط البيع غير موجودة أو غير نشطة" });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const validManagerPin = await bcrypt.compare(input.managerPin, ctx.admin.passwordHash);
      if (!validManagerPin) throw new TRPCError({ code: "FORBIDDEN", message: "رمز المدير غير صحيح، لم يتم اعتماد الإرجاع" });
      const returned = await db.returnPosSale({ ...input, adminId: ctx.admin.id });
      kickSmartlife();
      return returned;
    }),
  collectSaleDeferredPayment: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive(), saleId: z.number().int().positive(), amount: z.number().positive().max(1_000_000), note: z.string().trim().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) throw new TRPCError({ code: "NOT_FOUND", message: "محطة نقاط البيع غير موجودة أو غير نشطة" });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const collected = await db.collectDeferredSalePayment({ ...input, amount: input.amount.toFixed(3), adminId: ctx.admin.id });
      kickSmartlife();
      return collected;
    }),
  shiftDailyReportPdf: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        closingBalance: cashBalanceSchema,
        closingNote: z.string().trim().max(500).optional(),
        recipientPhone: z
          .string()
          .trim()
          .regex(/^\+?[0-9]{8,15}$/, "رقم واتساب مدير النظام غير صالح")
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const shift = await db.getOpenPosCashRegisterShift(input.terminalId);
      if (!shift)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "لا يوجد سجل نقدي مفتوح لهذه المحطة",
        });
      const [summary, meta] = await Promise.all([
        db.getShiftSalesSummary(shift.id),
        buildInvoiceStoreMeta(),
      ]);
      const createdAt = new Date();
      const reportNumber = `SHIFT-${String(shift.id).padStart(8, "0")}-${createdAt.toISOString().slice(0, 10).replace(/-/g, "")}`;
      const pdf = await generateShiftDailyReportPdf({
        reportNumber,
        createdAt,
        ...meta,
        terminalName: terminal.name,
        cashierName: ctx.admin.name,
        openedAt: shift.openedAt,
        openingBalance: Number(shift.openingBalance ?? 0),
        closingBalance: Number(input.closingBalance),
        closingNote: input.closingNote,
        salesCount: Number(summary.salesCount ?? 0),
        subtotal: Number(summary.subtotal ?? 0),
        discountTotal: Number(summary.discountTotal ?? 0),
        total: Number(summary.total ?? 0),
        cashTotal: Number(summary.cashTotal ?? 0),
        benefitTotal: Number(summary.benefitTotal ?? 0),
        cardTotal: Number(summary.cardTotal ?? 0),
        transferTotal: Number(summary.transferTotal ?? 0),
        giftTotal: Number(summary.giftTotal ?? 0),
        deferredTotal: Number(summary.deferredTotal ?? 0),
        paidTotal: Number(summary.paidTotal ?? 0),
        changeTotal: Number(summary.changeTotal ?? 0),
      });
      const { url } = await uploadShiftDailyReportPdf(reportNumber, pdf);
      let sent = false;
      if (input.recipientPhone) {
        if (!wa.isWhatsAppConfigured()) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "خدمة واتساب غير متصلة حالياً",
          });
        }
        sent = await wa.trySendWhatsAppDocument(
          input.recipientPhone,
          pdf.toString("base64"),
          `سجل-يومية-${reportNumber}.pdf`,
          `سجل اليومية ${reportNumber} لمحطة ${terminal.name} — إجمالي المبيعات ${Number(summary.total ?? 0).toFixed(3)} د.ب`,
          "shift_daily_report"
        );
      }
      return { url, reportNumber, sent };
    }),
  validateCoupon: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        customerId: z.number().int().positive().optional(),
        couponCode: z.string().trim().min(1).max(50),
        subtotal: z.number().positive().max(1_000_000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const coupon = await db.getCouponByCode(input.couponCode.toUpperCase());
      const validation = await validateCouponForCustomer(
        coupon,
        input.customerId,
        input.subtotal
      );
      if (!validation.ok)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason,
        });
      return {
        code: validation.coupon.code,
        description: validation.coupon.description,
        discount: validation.discount,
        discountType: validation.coupon.discountType,
        discountValue: Number(validation.coupon.discountValue),
        maxDiscount:
          validation.coupon.maxDiscount == null
            ? null
            : Number(validation.coupon.maxDiscount),
      };
    }),
  quantityTierSalesReport: adminSessionProcedure.query(async () =>
    db.getPosQuantityTierSalesReport()
  ),
  customerAccountStatement: adminSessionProcedure
    .input(z.object({ customerId: z.number().int().positive() }))
    .query(async ({ input }) =>
      db.getCustomerAccountStatement(input.customerId)
    ),
  collectDeferredPayment: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        amount: z.number().positive().max(1_000_000),
        note: z.string().trim().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const collected = await db.collectDeferredAccountPayment({
        customerId: input.customerId,
        amount: input.amount.toFixed(3),
        note: input.note,
        adminId: ctx.admin.id,
      });
      kickSmartlife();
      return collected;
    }),
  adjustDeferredBalance: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        targetBalance: z.number().min(0).max(1_000_000),
        note: z.string().trim().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) =>
      db.adjustDeferredAccountBalance({
        customerId: input.customerId,
        targetBalance: input.targetBalance.toFixed(3),
        note: input.note,
        adminId: ctx.admin.id,
      })
    ),
  applePayConfig: adminSessionProcedure.query(async () => {
    try {
      const configuration = getTapApplePayConfiguration(
        await readElectronicPaymentProvidersConfig()
      );
      await assertApplePayDomainAssociation(configuration.domain);
      return {
        available: true as const,
        reason: null,
        environment: configuration.environment,
        merchantId: configuration.merchantId,
        publicKey: configuration.publicKey,
        domain: configuration.domain,
      };
    } catch (error) {
      return {
        available: false as const,
        reason:
          error instanceof TRPCError
            ? error.message
            : "Apple Pay غير جاهز حالياً.",
        environment: null,
        merchantId: null,
        publicKey: null,
        domain: null,
      };
    }
  }),
  completeSale: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        customerId: z.number().int().positive().optional(),
        fulfillmentType: z.enum(["instant", "delivery"]).default("instant"),
        driverId: z.number().int().positive().optional(),
        // الحقول المفردة تبقى اختيارية لتوافق الفواتير القديمة، وتستبدلها الواجهة الجديدة بسطور الدفع.
        paymentMethod: z
          .enum([
            "cash",
            "benefit",
            "atm",
            "visa",
            "mastercard",
            "transfer",
            "gift",
            "apple_pay",
            "deferred",
          ])
          .optional(),
        paidAmount: z.number().min(0).max(1_000_000).optional(),
        applePayToken: z
          .string()
          .regex(/^tok_[A-Za-z0-9_-]+$/)
          .max(300)
          .optional(),
        paymentLines: z
          .array(
            z.object({
              method: z.enum([
                "cash",
                "benefit",
                "atm",
                "visa",
                "mastercard",
                "transfer",
                "gift",
                "apple_pay",
                "deferred",
              ]),
              amount: z.number().positive().max(1_000_000),
              authRef: z.string().trim().min(1).max(80).optional(),
            })
          )
          .min(1)
          .max(8)
          .optional(),
        discount: z.number().min(0).max(1_000_000).default(0),
        /** الإجمالي النهائي الذي اعتمده الكاشير بعد تعديل إجمالي الفاتورة. */
        requestedTotal: z.number().finite().min(0).max(1_000_000).optional(),
        couponCode: z.string().trim().min(1).max(50).optional(),
        rewardRedemptionId: z.number().int().positive().optional(),
        deferredCreditOverridePin: z.string().trim().min(1).max(128).optional(),
        notes: z.string().trim().max(500).optional(),
        /** يولده الجهاز قبل الحفظ المحلي لمنع إنشاء فاتورتين عند إعادة المحاولة. */
        offlineId: z.string().regex(/^mpos-[A-Za-z0-9-]+$/).max(80).optional(),
        items: z
          .array(
            z.object({
              productId: z.number().int().positive(),
              quantity: z.number().finite().positive().max(999999),
              unitLabel: z.string().trim().max(40).optional(),
            })
          )
          .min(1)
          .max(100),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (input.offlineId) {
        const existingSale = await db.getPosSaleByOfflineId(input.offlineId);
        if (existingSale) {
          return {
            success: true,
            saleId: existingSale.id,
            invoiceNumber: existingSale.invoiceNumber,
            invoiceUrl: existingSale.invoicePdfUrl,
            invoiceSent: false,
            orderId: null,
            orderNumber: null,
            total: Number(existingSale.total),
            changeAmount: Number(existingSale.changeAmount),
            deferredAmount: 0,
            alreadySynced: true,
          };
        }
      }
      // لا نعتمد على معرف قديم محفوظ في الرابط أو التخزين المحلي؛ نحسم محطة تشغيلية
      // مرتبطة بحساب الكاشير ووردية مفتوحة، ثم نستخدم نفس المعرف في كامل العملية.
      const requestedTerminal = await db.getPosTerminalById(input.terminalId);
      const visibleTerminals = (await db.listPosTerminals()).filter(
        candidate => {
          if (!candidate.isActive) return false;
          if (
            candidate.assignedCashierAdminId &&
            Number(candidate.assignedCashierAdminId) !== Number(ctx.admin.id)
          )
            return false;
          if (
            ctx.admin.role !== "superadmin" &&
            ctx.admin.posCashierBranchId &&
            Number(candidate.branchId) !== Number(ctx.admin.posCashierBranchId)
          )
            return false;
          if (
            ctx.admin.role !== "superadmin" &&
            !ctx.admin.posCashierBranchId &&
            candidate.assignedCashierAdminId &&
            Number(candidate.assignedCashierAdminId) !== Number(ctx.admin.id)
          )
            return false;
          return true;
        }
      );
      const orderedTerminals = [
        ...(requestedTerminal ? [requestedTerminal] : []),
        ...visibleTerminals.filter(
          candidate => candidate.id !== requestedTerminal?.id
        ),
      ];
      let terminal: NonNullable<typeof requestedTerminal> | null = null;
      let openShift: NonNullable<
        Awaited<ReturnType<typeof db.getOpenPosCashRegisterShift>>
      > | null = null;
      for (const candidate of orderedTerminals) {
        if (!candidate.isActive) continue;
        try {
          await assertAssignedCashierAccess(candidate, ctx.admin.id);
        } catch {
          continue;
        }
        const shift = await db.getOpenPosCashRegisterShift(candidate.id);
        if (shift) {
          terminal = candidate;
          openShift = shift;
          break;
        }
      }
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "لم يتم العثور على محطة كاشير نشطة مرتبطة بحسابك",
        });
      }
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      if (!openShift)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يجب فتح السجل النقدي قبل إتمام البيع",
        });
      await assertBranchAllows("sell", terminal.branchId);
      const resolvedTerminalId = terminal.id;
      if (input.fulfillmentType === "delivery" && !input.driverId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يرجى اختيار مندوب توصيل للطلب",
        });
      }
      if (input.fulfillmentType === "delivery" && !input.customerId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يرجى اختيار عميل قبل إنشاء طلب توصيل",
        });
      }

      const salePolicy = await getSalePolicy();
      const verifiedItems = await Promise.all(
        input.items.map(async item => {
          const product = await db.getStoreProductById(item.productId);
          // isActive يتحكم بظهور الصنف للعملاء في المتجر فقط، ولا يمنع الكاشير من بيعه.
          if (!product) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "أحد أصناف الفاتورة غير متاح حالياً",
            });
          }
          let selectedConversion: { label: string; factor: number; price?: number | null; cost?: number | null } | null = null;
          if (item.unitLabel && product.unitConversions) {
            try {
              const conversions = JSON.parse(product.unitConversions) as Array<{ label?: string; factor?: number; price?: number | null; cost?: number | null }>;
              const match = conversions.find((conversion) => conversion.label === item.unitLabel && Number(conversion.factor) > 0);
              if (match?.label) selectedConversion = { label: match.label, factor: Number(match.factor), price: match.price == null ? null : Number(match.price), cost: match.cost == null ? null : Number(match.cost) };
            } catch {
              // تُستخدم الوحدة الأساسية عند وجود بيانات تحويل قديمة غير صالحة.
            }
          }
          const baseQuantity = selectedConversion ? item.quantity * selectedConversion.factor : item.quantity;
          if (
            product.stockQuantity != null &&
            baseQuantity > product.stockQuantity
          ) {
            if (!salePolicy.sellZeroStock && !hasAdminPermission(ctx.admin, "pos_sell_negative_stock")) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: `المخزون غير كافٍ للصنف: ${product.name}. يلزم تفعيل صلاحية البيع بالرصيد السالب.`,
              });
            }
          }
          const baseUnitPrice = Number(product.price);
          const baseUnitCost = Number(product.costPrice ?? 0);
          const saleUnitPrice = Number(product.salePrice ?? baseUnitPrice);
          const independentUnitPrice = selectedConversion?.price;
          const selectedUnitLabel = selectedConversion?.label ?? product.unitLabel ?? null;
          if (!Number.isInteger(item.quantity) && !supportsDecimalQuantity(selectedUnitLabel)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: `الكمية العشرية غير متاحة للوحدة: ${selectedUnitLabel || "الوحدة الأساسية"}`,
            });
          }
          const offerUnitMatches = !product.saleUnitLabel || product.saleUnitLabel === selectedUnitLabel;
          const remainingSaleQuantity =
            product.saleQuantity == null
              ? null
              : Math.max(
                  0,
                  product.saleQuantity - Number(product.saleSoldCount ?? 0)
                );
          const offerActive = Boolean(
            offerUnitMatches &&
            product.salePrice != null &&
              saleUnitPrice < baseUnitPrice &&
              (!product.saleEndsAt ||
                new Date(product.saleEndsAt).getTime() > Date.now()) &&
              (remainingSaleQuantity == null || remainingSaleQuantity > 0)
          );
          const tiers = independentUnitPrice == null ? parseTiers(product.tierPrices) : null;
          const pricingQuantity = selectedConversion && independentUnitPrice == null ? baseQuantity : item.quantity;
          const offerQuantity =
            !tiers && offerActive
              ? remainingSaleQuantity == null
                ? pricingQuantity
                : Math.min(pricingQuantity, remainingSaleQuantity)
              : 0;
          const regularUnitPrice = independentUnitPrice ?? baseUnitPrice;
          const fallbackUnitPrice = offerActive ? saleUnitPrice : regularUnitPrice;
          const tierPricing = resolveQuantityTierPricing(
            tiers,
            pricingQuantity,
            fallbackUnitPrice
          );
          const lineTotal = tiers
            ? tierPricing.total
            : offerActive
              ? round3(
                offerQuantity * saleUnitPrice +
                  (pricingQuantity - offerQuantity) * regularUnitPrice
                )
              : round3(pricingQuantity * regularUnitPrice);
          const unitPrice = independentUnitPrice != null && !offerActive
            ? independentUnitPrice
            : tierPricing.tier
              ? tierPricing.unitPrice
              : round3(lineTotal / item.quantity);
          const appliedTierLabel = tierPricing.tier
            ? tierPricing.tier.maxQty == null
              ? `${tierPricing.tier.minQty}+`
              : `${tierPricing.tier.minQty}–${tierPricing.tier.maxQty}`
            : null;
          const savedAmount = round3(
            Math.max(0, pricingQuantity * regularUnitPrice - lineTotal)
          );
          const unitCost = selectedConversion?.cost ?? round3(baseUnitCost * (selectedConversion?.factor ?? 1));
          const costTotal = round3(item.quantity * unitCost);
          if (salePolicy.blockBelowCost && lineTotal < costTotal)
            throw new TRPCError({ code: "BAD_REQUEST", message: `سعر «${product.name}» أقل من تكلفته، والبيع بأقل من التكلفة موقوف في إعدادات النظام` });
          const grossProfit = round3(lineTotal - costTotal);
          const marginPercent = lineTotal > 0 ? round3((grossProfit / lineTotal) * 100) : 0;
          return {
            productId: product.id,
            allowDeferredSale: product.allowDeferredSale !== false,
            name: product.name,
            nameEn: product.nameEn ?? null,
            quantity: item.quantity,
            baseQuantity,
            unitLabel: selectedConversion?.label ?? product.unitLabel ?? null,
            baseUnitPrice,
            unitPrice,
            unitCost,
            costTotal,
            grossProfit,
            marginPercent,
            lineTotal,
            savedAmount,
            offerQuantity,
            pricingType: tierPricing.tier
              ? "tiers"
              : offerActive
                ? "sale"
                : "base",
            appliedTier: tierPricing.tier,
            appliedTierLabel,
            taxCategory: product.taxCategory ?? "vat",
            taxType: product.taxType ?? "inclusive",
          };
        })
      );
      const subtotal = verifiedItems.reduce(
        (sum, item) => sum + item.lineTotal,
        0
      );
      const manualDiscount = Math.min(input.discount, subtotal);
      const customer = input.customerId
        ? await db.getCustomerById(input.customerId)
        : undefined;
      if (input.customerId && !customer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "العميل المحدد غير موجود؛ حدّث بيانات العملاء ثم أعد المحاولة",
        });
      }
      let appliedCoupon: CouponRow | null = null;
      let couponDiscount = 0;
      if (input.couponCode) {
        const couponValidation = await validateCouponForCustomer(
          await db.getCouponByCode(input.couponCode.toUpperCase()),
          customer?.id,
          subtotal
        );
        if (!couponValidation.ok)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: couponValidation.reason,
          });
        appliedCoupon = couponValidation.coupon;
        couponDiscount = Math.min(
          couponValidation.discount,
          Math.max(0, subtotal - manualDiscount)
        );
      }
      const rewardRedemption = input.rewardRedemptionId && customer
        ? await getAvailableRewardRedemption(input.rewardRedemptionId, customer.id)
        : null;
      if (input.rewardRedemptionId && !rewardRedemption)
        throw new TRPCError({ code: "BAD_REQUEST", message: "مكافأة العميل غير متاحة أو تم استخدامها مسبقاً" });
      const rewardDiscountBase = rewardRedemption
        ? rewardRedemption.rewardType === "fixed_discount"
          ? Math.min(subtotal, Number(rewardRedemption.rewardValue))
          : rewardRedemption.rewardType === "percent_discount"
            ? Math.min(subtotal, subtotal * Number(rewardRedemption.rewardValue) / 100)
            : 0
        : 0;
      const rewardDiscount = Math.min(rewardDiscountBase, Math.max(0, subtotal - manualDiscount - couponDiscount));
      const discount = Number((manualDiscount + couponDiscount + rewardDiscount).toFixed(3));
      const taxSettings = await db.getTaxSettings();
      const taxBreakdown = calculateClassifiedTax(
        verifiedItems.map(item => ({
          amount: item.lineTotal,
          taxCategory: item.taxCategory,
          taxType: item.taxType,
        })),
        {
          vat: {
            enabled: taxSettings.vatEnabled,
            rate: Number(taxSettings.vatRate),
            pricesInclusive: taxSettings.vatPricesInclusive,
          },
          excise: {
            enabled: taxSettings.exciseEnabled,
            rate: Number(taxSettings.exciseRate),
            pricesInclusive: taxSettings.excisePricesInclusive,
          },
        }
      );
      const taxAmount = Number(
        (taxBreakdown.vat.taxAmount + taxBreakdown.excise.taxAmount).toFixed(3)
      );
      const exclusiveTaxAmount = Number(
        verifiedItems
          .reduce((sum, item) => {
            if (item.taxType !== "exclusive") return sum;
            const lineBreakdown = calculateClassifiedTax(
              [
                {
                  amount: item.lineTotal,
                  taxCategory: item.taxCategory,
                  taxType: item.taxType,
                },
              ],
              {
                vat: {
                  enabled: taxSettings.vatEnabled,
                  rate: Number(taxSettings.vatRate),
                  pricesInclusive: taxSettings.vatPricesInclusive,
                },
                excise: {
                  enabled: taxSettings.exciseEnabled,
                  rate: Number(taxSettings.exciseRate),
                  pricesInclusive: taxSettings.excisePricesInclusive,
                },
              }
            );
            return (
              sum +
              (item.taxCategory === "excise"
                ? lineBreakdown.excise.taxAmount
                : lineBreakdown.vat.taxAmount)
            );
          }, 0)
          .toFixed(3)
      );
      const calculatedTotal = Number(
        (subtotal - discount + exclusiveTaxAmount).toFixed(3)
      );
      // يعتمد الدفع على الإجمالي الظاهر للكاشير، مع عدم السماح بتجاوزه
      // أو النزول عن الضريبة الإضافية المحسوبة من الخادم.
      const total = Number(
        Math.min(
          calculatedTotal,
          Math.max(exclusiveTaxAmount, input.requestedTotal ?? calculatedTotal)
        ).toFixed(3)
      );
      let paymentLines = input.paymentLines?.length
        ? input.paymentLines.map(line => ({
            method: line.method,
            amount: Number(line.amount.toFixed(3)),
            ...(line.authRef ? { authRef: line.authRef.trim() } : {}),
          }))
        : input.paymentMethod
          ? [
              {
                method: input.paymentMethod,
                amount: Number((input.paidAmount ?? 0).toFixed(3)),
              },
            ]
          : [];
      if (!paymentLines.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يرجى إدخال وسيلة دفع واحدة على الأقل",
        });
      }
      const cardMethods = new Set(["atm", "visa", "mastercard"]);
      const cardLineWithoutAuthorization = paymentLines.find(
        line => cardMethods.has(line.method) && !line.authRef
      );
      if (cardLineWithoutAuthorization) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "رقم التفويض مطلوب لوسائل الدفع بالبطاقات",
        });
      }
      const paymentTotal = Number(
        paymentLines.reduce((sum, line) => sum + line.amount, 0).toFixed(3)
      );
      const cashTendered = Number(
        paymentLines
          .filter(line => line.method === "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      );
      const nonCashPaid = Number(
        paymentLines
          .filter(line => line.method !== "cash")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      );
      const requiredCash = Math.max(
        0,
        Number((total - nonCashPaid).toFixed(3))
      );
      const changeAmount = Number(
        Math.max(0, cashTendered - requiredCash).toFixed(3)
      );
      const hasDeferredLine = paymentLines.some(
        line => line.method === "deferred"
      );
      const isDeferred = hasDeferredLine;
      if (isDeferred) {
        const blockedDeferredItem = verifiedItems.find(item => !item.allowDeferredSale);
        if (blockedDeferredItem) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `الصنف ${blockedDeferredItem.name} غير مسموح بيعه بالآجل`,
          });
        }
      }
      if (
        (!isDeferred || paymentLines.length > 1) &&
        (paymentTotal < total - 0.0005 ||
          (paymentTotal > total + 0.0005 && changeAmount <= 0))
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "يجب أن يغطي مجموع الدفعات إجمالي الفاتورة، ولا يُسمح بالزيادة إلا نقداً",
        });
      }
      const invoiceNumber = await generatePosInvoiceNumber();
      if (isDeferred && (!customer || !customer.hasDeferredAccount)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "الدفع الآجل يتطلب عميلاً يملك حساباً آجلاً مفعّلاً",
        });
      }
      const deferredPaymentAmount = Number(
        paymentLines
          .filter(line => line.method === "deferred")
          .reduce((sum, line) => sum + line.amount, 0)
          .toFixed(3)
      );
      if (isDeferred && paymentLines.length === 1 && Math.abs(paymentTotal - total) > 0.0005) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يجب أن يساوي مبلغ البيع الآجل إجمالي الفاتورة",
        });
      }
      const creditLimit = Number(customer?.deferredCreditLimit ?? 0);
      const currentDeferredBalance = Number(customer?.deferredBalance ?? 0);
      const creditExceeded =
        isDeferred &&
        creditLimit > 0 &&
        currentDeferredBalance + deferredPaymentAmount > creditLimit + 0.0005;
      if (
        creditExceeded &&
        !input.deferredCreditOverridePin
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "تتجاوز الدفعة الآجلة الرصيد الائتماني المتاح؛ يلزم اعتماد المدير بالرقم السري",
        });
      }
      if (creditExceeded && input.deferredCreditOverridePin) {
        const validOverride = await bcrypt.compare(
          input.deferredCreditOverridePin,
          ctx.admin.passwordHash
        );
        if (!validOverride) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "الرقم السري للمدير غير صحيح، لم يتم اعتماد تجاوز الحد الائتماني",
          });
        }
      }
      const applePayLine = paymentLines.find(
        line => line.method === "apple_pay"
      );
      if (applePayLine) {
        if (
          paymentLines.length !== 1 ||
          Math.abs(applePayLine.amount - total) > 0.0005 ||
          !input.applePayToken
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "يجب تأكيد Apple Pay على كامل قيمة الفاتورة قبل إتمام البيع.",
          });
        }
        const configuration = getTapApplePayConfiguration(
          await readElectronicPaymentProvidersConfig()
        );
        const reference = `mpos-apple-pay-${ctx.admin.id}-${nanoid(12)}`;
        const idempotencyKey = `mpos-apple-pay:${createHash("sha256").update(input.applePayToken).digest("hex").slice(0, 32)}`;
        try {
          const charge = await createTapApplePayCharge({
            secret: configuration.secret,
            amount: total.toFixed(3),
            currency: "BHD",
            token: input.applePayToken,
            merchantId: configuration.merchantId,
            orderNumber: `POS-${Date.now()}`,
            transactionReference: reference,
            idempotencyKey,
            customer: customer
              ? { name: customer.name, phone: customer.phone }
              : undefined,
          });
          paymentLines = paymentLines.map(line =>
            line.method === "apple_pay"
              ? { ...line, authRef: charge.chargeId }
              : line
          );
        } catch (error) {
          if (error instanceof TapPaymentError) {
            throw new TRPCError({
              code:
                error.reason === "validation"
                  ? "PRECONDITION_FAILED"
                  : "BAD_GATEWAY",
              message: error.message,
            });
          }
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: "تعذر تأكيد عملية Apple Pay عبر Tap.",
          });
        }
      }
      const paymentMethod =
        paymentLines.length === 1 ? paymentLines[0].method : "mixed";

      let orderId: number | undefined;
      let orderNumber: string | undefined;
      if (input.fulfillmentType === "delivery") {
        const driver = await db.getDriverById(input.driverId!);
        if (!driver || !driver.isActive) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "المندوب المحدد غير موجود أو غير مفعّل",
          });
        }
        const deliveryParts = [
          customer?.flat ? `شقة ${customer.flat}` : null,
          customer?.building ? `مبنى ${customer.building}` : null,
          customer?.road ? `طريق ${customer.road}` : null,
          customer?.block ? `مجمع ${customer.block}` : null,
          customer?.area || null,
          customer?.city || null,
        ].filter(Boolean);
        if (
          deliveryParts.length === 0 ||
          !customer?.locationLat ||
          !customer.locationLng
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "عنوان العميل غير مكتمل — يرجى إكمال عنوانه وموقعه أولاً",
          });
        }
        let pickupAddress = "المحل";
        let pickupLat: string | undefined;
        let pickupLng: string | undefined;
        const storeRaw = await db.getAppSetting("store_info");
        if (storeRaw) {
          try {
            const store = JSON.parse(storeRaw) as {
              address?: string;
              lat?: number;
              lng?: number;
            };
            pickupAddress = store.address || pickupAddress;
            if (store.lat != null && store.lng != null) {
              pickupLat = String(store.lat);
              pickupLng = String(store.lng);
            }
          } catch {
            // إعداد عنوان المتجر غير صالح؛ يستمر العنوان الافتراضي.
          }
        }
        orderNumber = await generateOrderNumber();
        const orderPaymentMethod = paymentMethod === "mixed"
          ? "card"
          : isDeferred
            ? "deferred"
          : paymentLines.every(line => line.method === "cash")
            ? "cash"
            : paymentLines.every(line => line.method === "benefit")
              ? "benefit"
              : "card";
        orderId = Number(
          await db.createOrder({
            orderNumber,
            customerId: customer!.id,
            products: JSON.stringify(
              verifiedItems.map(({ name, quantity }) => `${name} × ${quantity}`)
            ),
            storeItems: JSON.stringify(verifiedItems),
            deliveryAddress: deliveryParts.join("، "),
            pickupAddress,
            deliveryLat: String(customer!.locationLat),
            deliveryLng: String(customer!.locationLng),
            pickupLat,
            pickupLng,
            paymentMethod: orderPaymentMethod,
            fulfillmentType: "delivery",
            subtotal: subtotal.toFixed(3),
            deliveryFee: "0.000",
            couponDiscount: discount.toFixed(3),
            grandTotal: total.toFixed(3),
            notes: input.notes || "طلب مُنشأ من نقطة البيع",
          })
        );
        await db.assignDriverToOrder(orderId, input.driverId!);
        await db.createNotification({
          targetType: "driver",
          targetId: input.driverId!,
          orderId,
          title: "تم إسناد طلب من نقطة البيع",
          body: `طلب #${orderNumber} - ${deliveryParts.join("، ")}`,
        });
        push
          .sendPushToUser("driver", input.driverId!, {
            title: "تم إسناد طلب من نقطة البيع",
            body: `طلب #${orderNumber} - ${deliveryParts.join("، ")}`,
            url: "/driver",
            tag: `order-${orderId}`,
            kind: "order",
          })
          .catch(() => {});
      }

      const paidAmount = Math.max(0, total - deferredPaymentAmount);
      const salePayload = {
        invoiceNumber,
        offlineId: input.offlineId ?? null,
        terminalId: resolvedTerminalId,
        shiftId: openShift.id,
        cashierAdminId: ctx.admin.id,
        customerId: customer?.id ?? null,
        orderId: orderId ?? null,
        fulfillmentType: input.fulfillmentType,
        paymentMethod,
        paymentLinesJson: JSON.stringify(paymentLines),
        subtotal: subtotal.toFixed(3),
        discount: discount.toFixed(3),
        total: total.toFixed(3),
        paidAmount: paidAmount.toFixed(3),
        changeAmount: changeAmount.toFixed(3),
        deferredAmount: deferredPaymentAmount.toFixed(3),
        itemsJson: JSON.stringify(verifiedItems),
        notes: input.notes || null,
      };
      const saleId = isDeferred
        ? await db.createDeferredPosSale({
            ...salePayload,
            customerId: customer!.id,
          })
        : await db.createPosSale(salePayload);
      const earnedReward = await awardRewardPoints({
        customerId: customer?.id,
        subtotal,
        total,
        referenceKey: `pos-sale-${saleId}`,
        referenceLabel: invoiceNumber,
      });
      if (appliedCoupon) {
        await db.logCouponUsage({
          couponId: appliedCoupon.id,
          couponCode: appliedCoupon.code,
          customerId: customer?.id ?? null,
          orderId: orderId ?? saleId,
          orderNumber: orderNumber ?? invoiceNumber,
          discountAmount: couponDiscount.toFixed(3),
        });
      }
      if (rewardRedemption) {
        await consumeRewardRedemption(rewardRedemption.id, customer!.id, `pos-sale-${saleId}`, invoiceNumber);
      }
      await db.decrementStoreStock(
        verifiedItems.map(item => ({
          productId: item.productId,
          qty: item.baseQuantity ?? item.quantity,
        })),
        { referenceType: "pos_sale", referenceId: saleId },
        {
          allowNegative: hasAdminPermission(ctx.admin, "pos_sell_negative_stock") || salePolicy.sellZeroStock,
          performedByAdminId: ctx.admin.id,
        }
      );
      kickSmartlife();
      await db.incrementSaleSoldCount(
        verifiedItems
          .filter(item => item.offerQuantity > 0)
          .map(item => ({ productId: item.productId, qty: item.offerQuantity }))
      );
      const invoice = await generatePosSaleInvoice({
        branchId: terminal.branchId,
        saleId,
        invoiceNumber,
        customerName: customer?.name ?? "عميل نقدي",
        customerPhone: customer?.phone ?? null,
        paymentMethod,
        paymentLines,
        fulfillmentType: input.fulfillmentType,
        items: verifiedItems,
        subtotal,
        discount,
        manualDiscount,
        couponDiscount,
        rewardDiscount,
        rewardPointsUsed: rewardRedemption?.points ?? 0,
        earnedPoints: earnedReward.points,
        pointsBalance: earnedReward.pointsBalance,
        rewardLabel: rewardRedemption
          ? rewardRedemption.rewardType === "fixed_discount"
            ? "خصم ثابت | Fixed reward"
            : rewardRedemption.rewardType === "percent_discount"
              ? `خصم ${Number(rewardRedemption.rewardValue)}% | Percentage reward`
              : rewardRedemption.couponCode
                ? `كوبون المكافأة ${rewardRedemption.couponCode} | Reward coupon`
                : "مكافأة الولاء | Loyalty reward"
          : null,
        total,
        changeAmount,
        notes: input.notes ?? null,
      });
      if (customer?.phone && earnedReward.pointsBalance != null) {
        void notifyPosRewardWhatsApp({
          customer: {
            name: customer.name,
            phone: customer.phone,
            preferredLanguage: customer.preferredLanguage,
          },
          invoiceNumber,
          earnedPoints: earnedReward.points,
          pointsBalance: earnedReward.pointsBalance,
        });
      }
      return {
        success: true,
        saleId,
        invoiceNumber,
        invoiceUrl: invoice.url,
        invoiceSent: invoice.sent,
        earnedPoints: earnedReward.points,
        pointsBalance: earnedReward.pointsBalance,
        orderId: orderId ?? null,
        orderNumber: orderNumber ?? null,
        total,
        changeAmount,
        deferredAmount: deferredPaymentAmount,
        alreadySynced: false,
      };
    }),
  manageTerminals: adminSessionProcedure.query(async () =>
    db.listAllPosTerminals()
  ),
  cashiers: adminSessionProcedure.query(async () => {
    const admins = await db.listAdmins();
    return admins
      .filter(admin => admin.isActive)
      .map(admin => ({
        id: admin.id,
        name: admin.name,
        username: admin.username,
        role: admin.role,
      }));
  }),
  createTerminal: adminSessionProcedure
    .input(posTerminalInputSchema)
    .mutation(async ({ input }) => {
      await assertAssignableCashier(input.assignedCashierAdminId);
      const terminal = await db.createPosTerminal({
        ...input,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn || null,
        branchId: input.branchId ?? null,
        assignedCashierAdminId: input.assignedCashierAdminId ?? null,
        openShiftAlertMinutes: input.openShiftAlertMinutes ?? 480,
      });
      return { success: true, terminal };
    }),
  updateTerminal: adminSessionProcedure
    .input(
      posTerminalInputSchema.extend({
        terminalId: z.number().int().positive(),
        isActive: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      const current = await db.getPosTerminalById(input.terminalId);
      if (!current)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة",
        });
      await assertAssignableCashier(input.assignedCashierAdminId);
      const terminal = await db.updatePosTerminal({
        ...input,
        code: input.code.toUpperCase(),
        nameEn: input.nameEn || null,
        branchId: input.branchId ?? null,
        assignedCashierAdminId: input.assignedCashierAdminId ?? null,
        openShiftAlertMinutes: input.openShiftAlertMinutes ?? 480,
      });
      return { success: true, terminal };
    }),
  settings: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      const saved = await db.getPosTerminalSettings(input.terminalId);
      return {
        terminal,
        ...parsePosTerminalSettings(saved?.settingsJson),
        updatedAt: saved?.updatedAt ?? null,
        updatedByAdminId: saved?.updatedByAdminId ?? null,
      };
    }),
  saveSettings: adminSessionProcedure
    .input(
      z
        .object({ terminalId: z.number().int().positive() })
        .merge(posTerminalSettingsPayloadSchema)
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      const previous = await db.getPosTerminalSettings(input.terminalId);
      const settingsJson = JSON.stringify({
        values: input.values,
        toggles: input.toggles,
      });
      const changedFields = getChangedPosSettingFields(
        previous?.settingsJson,
        settingsJson
      );
      await db.savePosTerminalSettings({
        terminalId: input.terminalId,
        settingsJson,
        updatedByAdminId: ctx.admin.id,
        audit: changedFields.length
          ? {
              adminName: ctx.admin.name,
              previousSettingsJson: previous?.settingsJson ?? null,
              changedFieldsJson: JSON.stringify(changedFields),
            }
          : undefined,
      });
      return { success: true, terminalId: input.terminalId, changedFields };
    }),
  settingsAudit: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة",
        });
      return db.listPosTerminalSettingsAudit(input.terminalId);
    }),
  cashRegister: adminSessionProcedure
    .input(z.object({ terminalId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      const [openShift, shifts] = await Promise.all([
        db.getOpenPosCashRegisterShift(input.terminalId),
        db.listPosCashRegisterShifts(input.terminalId),
      ]);
      return {
        terminal,
        openShift: openShift ?? null,
        shifts,
        canOperate:
          !terminal.assignedCashierAdminId ||
          Number(terminal.assignedCashierAdminId) === Number(ctx.admin.id),
      };
    }),
  openCashRegister: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        openingBalance: cashBalanceSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      await assertBranchAllows("open", terminal.branchId);
      const openShift = await db.getOpenPosCashRegisterShift(input.terminalId);
      if (openShift)
        throw new TRPCError({
          code: "CONFLICT",
          message: "يوجد سجل نقدي مفتوح لهذه المحطة بالفعل",
        });
      const shift = await db.openPosCashRegisterShift({
        terminalId: input.terminalId,
        openedByAdminId: ctx.admin.id,
        openingBalance: input.openingBalance,
      });
      return { success: true, shift };
    }),
  closeCashRegister: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        closingBalance: cashBalanceSchema,
        closingNote: z.string().trim().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const terminal = await db.getPosTerminalById(input.terminalId);
      if (!terminal || !terminal.isActive) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "محطة نقاط البيع غير موجودة أو غير نشطة",
        });
      }
      await assertAssignedCashierAccess(terminal, ctx.admin.id);
      const openShift = await db.getOpenPosCashRegisterShift(input.terminalId);
      if (!openShift)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "لا يوجد سجل نقدي مفتوح لهذه المحطة",
        });
      const closeResult = await db.closePosCashRegisterShift({
        shiftId: openShift.id,
        terminalId: input.terminalId,
        closedByAdminId: ctx.admin.id,
        closingBalance: input.closingBalance,
        closingNote: input.closingNote,
      });
      return {
        success: true,
        terminalId: input.terminalId,
        shiftId: openShift.id,
        postedSalesCount: closeResult.postedSalesCount,
      };
    }),
  shiftCloseoutReport: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive(),
        shiftId: z.number().int().positive(),
      })
    )
    .query(async ({ input }) => {
      const report = await db.getPosCashRegisterShiftCloseout(
        input.terminalId,
        input.shiftId
      );
      if (!report)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "تقرير إغلاق الوردية غير موجود",
        });
      if (report.shift.status !== "closed")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن إصدار تقرير قبل إغلاق الوردية",
        });
      return report;
    }),
  pendingShiftReviews: adminSessionProcedure
    .input(
      z
        .object({ limit: z.number().int().min(1).max(100).optional() })
        .optional()
    )
    .query(async ({ ctx, input }) =>
      db.listPendingPosCashRegisterShiftReviews(
        input?.limit ?? 24,
        posShiftReviewBranchScope(ctx.admin)
      )
    ),
  shiftCloseoutArchive: adminSessionProcedure
    .input(
      z.object({
        terminalId: z.number().int().positive().optional(),
        branchId: z.number().int().positive().optional(),
        approvalStatus: z.enum(["pending", "approved", "rejected"]).optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
        archiveState: z.enum(["active", "archived", "all"]).optional(),
        limit: z.number().int().min(1).max(250).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const branchScope = posShiftReviewBranchScope(ctx.admin);
      if (branchScope === null)
        return db.listPosCashRegisterShiftArchive(input);
      if (branchScope.length === 0) return [];
      if (input.branchId && !branchScope.includes(input.branchId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "يمكنك الاطلاع على تقارير فروعك المسندة فقط",
        });
      }
      return db.listPosCashRegisterShiftArchive({
        ...input,
        branchIds: branchScope,
      });
    }),
  reviewShiftCloseout: adminSessionProcedure
    .input(
      z.object({
        shiftId: z.number().int().positive(),
        decision: z.enum(["approved", "rejected"]),
        reviewNote: z.string().trim().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertPosShiftReviewAccess(ctx.admin, input.shiftId);
      const report = await db.reviewPosCashRegisterShift({
        shiftId: input.shiftId,
        reviewedByAdminId: ctx.admin.id,
        decision: input.decision,
        reviewNote: input.reviewNote,
      });
      if (!report)
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "لا يمكن مراجعة هذا التقرير؛ قد يكون تم اتخاذ قرار عليه بالفعل",
        });
      return { success: true, report };
    }),
  archiveShiftCloseout: adminSessionProcedure
    .input(
      z.object({ shiftId: z.number().int().positive(), archived: z.boolean() })
    )
    .mutation(async ({ ctx, input }) => {
      await assertPosShiftReviewAccess(ctx.admin, input.shiftId);
      const report = await db.setPosCashRegisterShiftArchived({
        shiftId: input.shiftId,
        archivedByAdminId: ctx.admin.id,
        archived: input.archived,
      });
      if (!report)
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن أرشفة تقرير قيد المراجعة أو غير موجود",
        });
      return { success: true, report };
    }),
  terminalStatusBoard: adminSessionProcedure.query(async () =>
    db.getPosTerminalStatusBoard()
  ),
  overdueCashShifts: adminSessionProcedure.query(async () =>
    db.listOverduePosCashRegisterShifts()
  ),
});

// ==================== كوبونات الخصم: تحقق مشترك ====================
type CouponRow = NonNullable<Awaited<ReturnType<typeof db.getCouponByCode>>>;

/** التحقق من صلاحية كوبون على مجموع فرعي، مع تطبيق حد العميل عند توفره فقط. */
export async function validateCouponForCustomer(
  coupon: CouponRow | null,
  customerId: number | undefined,
  subtotal: number
): Promise<
  | { ok: true; discount: number; coupon: CouponRow }
  | { ok: false; reason: string }
> {
  if (!coupon) return { ok: false, reason: "كوبون الخصم غير موجود" };
  if (!coupon.isActive) return { ok: false, reason: "كوبون الخصم غير مفعّل" };
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { ok: false, reason: "انتهت صلاحية كوبون الخصم" };
  }
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
    return { ok: false, reason: "استُنفدت جميع استخدامات هذا الكوبون" };
  }
  if (coupon.minOrderTotal != null && subtotal < Number(coupon.minOrderTotal)) {
    return {
      ok: false,
      reason: `الحد الأدنى للطلب لاستخدام هذا الكوبون هو ${Number(coupon.minOrderTotal).toFixed(3)} د.ب`,
    };
  }
  if (coupon.maxUsesPerCustomer != null && customerId != null) {
    const used = await db.getCouponUsageCountByCustomer(coupon.id, customerId);
    if (used >= coupon.maxUsesPerCustomer) {
      return {
        ok: false,
        reason: "لقد استخدمت هذا الكوبون بالحد الأقصى المسموح",
      };
    }
  }
  let discount =
    coupon.discountType === "percent"
      ? round3((subtotal * Number(coupon.discountValue)) / 100)
      : round3(Number(coupon.discountValue));
  if (coupon.discountType === "percent" && coupon.maxDiscount != null) {
    discount = Math.min(discount, round3(Number(coupon.maxDiscount)));
  }
  discount = Math.min(discount, subtotal);
  if (discount <= 0)
    return { ok: false, reason: "لا ينطبق هذا الكوبون على طلبك" };
  return { ok: true, discount, coupon };
}

// ==================== فاتورة PDF عبر واتساب (طلبات المتجر) ====================
type InvoiceJob = {
  orderId: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  fulfillmentType: "delivery" | "pickup";
  paymentMethod: string;
  items: InvoiceItem[];
  subtotal: number;
  deliveryFee: number;
  couponCode: string | null;
  couponDiscount: number;
  grandTotal: number;
  notes: string | null;
};

/** جلب بيانات المتجر (اسم/عنوان/هاتف/رقم ضريبي) وشعاره من الإعدادات — تُستخدم للفاتورة الفعلية والمعاينة */
async function buildInvoiceStoreMeta(): Promise<{
  storeName: string;
  storePhone: string | null;
  storeAddress: string | null;
  taxNumber: string | null;
  logoBase64: string | null;
}> {
  let storeName = "المتجر";
  let storePhone: string | null = null;
  let storeAddress: string | null = null;
  let taxNumber: string | null = null;
  try {
    const raw = await db.getAppSetting("store_info");
    if (raw) {
      const s = JSON.parse(raw) as {
        name?: string;
        address?: string;
        phone?: string;
        taxNumber?: string;
        tax_number?: string;
      };
      if (s.name) storeName = s.name;
      if (s.address) storeAddress = s.address;
      if (s.phone) storePhone = s.phone;
      if (s.taxNumber || s.tax_number)
        taxNumber = String(s.taxNumber || s.tax_number).trim() || null;
    }
  } catch {
    // تجاهل
  }
  if (!storePhone || !taxNumber) {
    try {
      const socialRaw = await db.getAppSetting("social_links");
      if (socialRaw) {
        const social = JSON.parse(socialRaw) as {
          supportPhone?: string;
          taxNumber?: string;
          tax_number?: string;
        };
        if (!storePhone && social.supportPhone)
          storePhone = social.supportPhone;
        if (!taxNumber && (social.taxNumber || social.tax_number))
          taxNumber =
            String(social.taxNumber || social.tax_number).trim() || null;
      }
    } catch {
      // الفاتورة تستمر دون بيانات التواصل الإضافية
    }
  }
  if (!taxNumber)
    taxNumber = (await db.getAppSetting("tax_number"))?.trim() || null;
  let logoBase64: string | null = null;
  try {
    const logoUrl = await db.getAppSetting("app_logo_url");
    logoBase64 = await fetchLogoBase64(logoUrl);
  } catch {
    // الفاتورة تعمل دون شعار
  }
  return { storeName, storePhone, storeAddress, taxNumber, logoBase64 };
}

/** توليد فاتورة PDF لطلب متجر، رفعها إلى S3، وإرسالها للعميل عبر واتساب */
export async function generateAndSendInvoice(job: InvoiceJob): Promise<void> {
  const { storeName, storePhone, storeAddress, logoBase64 } =
    await buildInvoiceStoreMeta();
  const pdf = await generateInvoicePdf({
    orderNumber: job.orderNumber,
    createdAt: new Date(),
    storeName,
    storePhone,
    storeAddress,
    logoBase64,
    customerName: job.customerName,
    customerPhone: job.customerPhone,
    deliveryAddress: job.deliveryAddress,
    fulfillmentType: job.fulfillmentType,
    paymentMethod: job.paymentMethod,
    items: job.items,
    subtotal: job.subtotal,
    deliveryFee: job.deliveryFee,
    couponCode: job.couponCode,
    couponDiscount: job.couponDiscount,
    grandTotal: job.grandTotal,
    notes: job.notes,
  });
  // رفع إلى S3 وحفظ الرابط على الطلب
  try {
    const { url } = await uploadInvoicePdf(job.orderNumber, pdf);
    await db.setOrderInvoicePdfUrl(job.orderId, url);
  } catch (err) {
    console.warn("[Invoice] upload failed:", err);
  }
  // إرسال عبر واتساب
  if (wa.isWhatsAppConfigured()) {
    const caption = `فاتورة طلبك رقم ${job.orderNumber} من ${storeName} — الإجمالي ${job.grandTotal.toFixed(3)} د.ب. شكراً لتسوقكم معنا`;
    await wa
      .trySendWhatsAppDocument(
        job.customerPhone,
        pdf.toString("base64"),
        `فاتورة-${job.orderNumber}.pdf`,
        caption,
        "invoice"
      )
      .then(ok => {
        if (!ok)
          console.warn("[Invoice] WhatsApp send failed for", job.orderNumber);
      });
  }
}

/** تنشئ مستند فاتورة نقطة البيع فور الحفظ وترسله لواتساب عندما يكون هاتف العميل متاحاً. */
async function generatePosSaleInvoice(input: {
  branchId?: number | null;
  saleId: number;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string | null;
  paymentMethod: string;
  paymentLines?: Array<{ method: string; amount: number; authRef?: string }>;
  fulfillmentType: "instant" | "delivery";
  items: Array<{
    name: string;
    nameEn?: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    savedAmount?: number;
    appliedTierLabel?: string | null;
    taxCategory?: "vat" | "excise" | "exempt" | null;
    taxType?: "inclusive" | "exclusive" | "exempt" | null;
  }>;
  subtotal: number;
  discount: number;
  manualDiscount?: number;
  couponDiscount?: number;
  rewardDiscount?: number;
  rewardPointsUsed?: number;
  rewardLabel?: string | null;
  earnedPoints?: number;
  pointsBalance?: number;
  total: number;
  changeAmount?: number;
  sendWhatsApp?: boolean;
  notes?: string | null;
}) {
  try {
    const meta = await buildInvoiceStoreMeta();
    // فاتورة الكاشير تحمل بيانات فرع المحطة، وما لم يُسجَّل للفرع يبقى من بيانات المحل.
    const branch = input.branchId ? await db.getBranchById(input.branchId) : null;
    const taxSettings = await db.getTaxSettings();
    const taxModes = {
      vat: {
        enabled: taxSettings.vatEnabled,
        rate: Number(taxSettings.vatRate),
        pricesInclusive: taxSettings.vatPricesInclusive,
      },
      excise: {
        enabled: taxSettings.exciseEnabled,
        rate: Number(taxSettings.exciseRate),
        pricesInclusive: taxSettings.excisePricesInclusive,
      },
    };
    const invoiceItems = input.items.map(item => {
      const breakdown = calculateClassifiedTax(
        [
          {
            amount: item.lineTotal,
            taxCategory: item.taxCategory,
            taxType: item.taxType,
          },
        ],
        taxModes
      );
      const taxAmount =
        item.taxCategory === "excise"
          ? breakdown.excise.taxAmount
          : breakdown.vat.taxAmount;
      return { ...item, taxAmount };
    });
    const invoiceTaxAmount = invoiceItems.reduce(
      (sum, item) => sum + (item.taxAmount ?? 0),
      0
    );
    const pdf = await generateInvoicePdf({
      orderNumber: input.invoiceNumber,
      createdAt: new Date(),
      ...meta,
      branchName: branch?.name,
      storeAddress: branch?.address || meta.storeAddress,
      storePhone: branch?.phone || meta.storePhone,
      commercialRegistration: branch?.commercialRegistration,
      customerName: input.customerName,
      customerPhone: input.customerPhone ?? "",
      fulfillmentType:
        input.fulfillmentType === "delivery" ? "delivery" : "pickup",
      paymentMethod: input.paymentMethod,
      paymentLines: input.paymentLines,
      items: invoiceItems.map(item => ({
        name: item.name,
        nameEn: item.nameEn,
        qty: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        taxAmount: item.taxAmount,
        savedAmount: item.savedAmount,
        appliedTierLabel: item.appliedTierLabel,
      })),
      subtotal: input.subtotal,
      deliveryFee: 0,
      couponDiscount: input.couponDiscount ?? input.discount,
      manualDiscount: input.manualDiscount,
      rewardDiscount: input.rewardDiscount,
      rewardPointsUsed: input.rewardPointsUsed,
      rewardLabel: input.rewardLabel,
      earnedPoints: input.earnedPoints,
      pointsBalance: input.pointsBalance,
      taxAmount: invoiceTaxAmount,
      grandTotal: input.total,
      changeAmount: input.changeAmount ?? 0,
      notes: input.notes ?? null,
    });
    const { url } = await uploadInvoicePdf(input.invoiceNumber, pdf);
    let sent = false;
    if (input.sendWhatsApp !== false && input.customerPhone && wa.isWhatsAppConfigured()) {
      sent = await wa.trySendWhatsAppDocument(
        input.customerPhone,
        pdf.toString("base64"),
        `فاتورة-${input.invoiceNumber}.pdf`,
        `فاتورة نقطة البيع رقم ${input.invoiceNumber} — الإجمالي ${input.total.toFixed(3)} د.ب. شكراً لتسوقكم معنا`,
        "invoice"
      );
    }
    await db.setPosSaleInvoiceDocument({
      saleId: input.saleId,
      invoicePdfUrl: url,
      sent,
    });
    return { url, sent };
  } catch (error) {
    console.warn(
      "[POS Invoice] PDF generation or WhatsApp delivery failed:",
      error
    );
    return { url: null, sent: false };
  }
}

// ==================== AUTH ROUTER ====================
const authRouter = router({
  me: publicProcedure.query(opts => opts.ctx.user),
  logout: publicProcedure.mutation(({ ctx }) => {
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    return { success: true } as const;
  }),

  githubLoginEnabled: publicProcedure.query(() => isGithubLoginEnabled()),

  // تسجيل دخول الإدارة (username/password) - بديل عن Manus OAuth
  adminLogin: publicProcedure
    .input(z.object({ username: z.string(), password: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const admin = await db.getAdminByUsername(input.username);
      if (!admin || !admin.isActive) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "بيانات الدخول غير صحيحة",
        });
      }
      const valid = await bcrypt.compare(input.password, admin.passwordHash);
      if (!valid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "بيانات الدخول غير صحيحة",
        });
      }
      const token = nanoid(64);
      await db.createSession(token, "admin", admin.id);
      // تخزين الجلسة في كوكي مخصص للإدارة
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.cookie("admin_session", token, {
        ...cookieOptions,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
      return {
        token,
        admin: {
          id: admin.id,
          name: admin.name,
          username: admin.username,
          posCashierBranchId: admin.posCashierBranchId,
        },
      };
    }),

  // جلب بيانات المدير الحالي عبر الكوكي أو token
  adminMe: publicProcedure
    .input(z.object({ token: z.string().optional() }).optional())
    .query(async ({ input, ctx }) => {
      const token = input?.token || getAdminTokenFromReq(ctx.req);
      if (!token) return null;
      const session = await db.getSession(token);
      if (
        !session ||
        session.userType !== "admin" ||
        session.expiresAt < new Date()
      )
        return null;
      const admin = await db.getAdminById(session.userId);
      if (!admin || !admin.isActive) return null;
      return {
        id: admin.id,
        name: admin.name,
        username: admin.username,
        role: admin.role,
        permissions: admin.permissions
          ? (JSON.parse(admin.permissions) as string[])
          : null,
        posCashierBranchId: admin.posCashierBranchId,
      };
    }),

  // تسجيل خروج المدير
  adminLogout: publicProcedure
    .input(z.object({ token: z.string().optional() }).optional())
    .mutation(async ({ input, ctx }) => {
      const token = input?.token || getAdminTokenFromReq(ctx.req);
      if (token) await db.deleteSession(token);
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie("admin_session", { ...cookieOptions, maxAge: -1 });
      return { success: true };
    }),

  // تغيير كلمة مرور المدير الحالي
  adminChangePassword: adminSessionProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const valid = await bcrypt.compare(
        input.currentPassword,
        ctx.admin.passwordHash
      );
      if (!valid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "كلمة المرور الحالية غير صحيحة",
        });
      }
      const passwordHash = await bcrypt.hash(input.newPassword, 10);
      await db.updateAdminPassword(ctx.admin.id, passwordHash);
      return { success: true };
    }),

  // تسجيل دخول المندوب
  driverLogin: publicProcedure
    .input(z.object({ username: z.string(), password: z.string() }))
    .mutation(async ({ input }) => {
      const driver = await db.getDriverByUsername(input.username);
      if (!driver || !driver.isActive) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "بيانات الدخول غير صحيحة",
        });
      }
      const valid = await bcrypt.compare(input.password, driver.passwordHash);
      if (!valid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "بيانات الدخول غير صحيحة",
        });
      }
      const token = nanoid(64);
      await db.createSession(token, "driver", driver.id);
      await db.setDriverOnlineStatus(driver.id, true);
      return {
        token,
        driver: {
          id: driver.id,
          name: driver.name,
          phone: driver.phone,
          username: driver.username,
        },
      };
    }),

  // تسجيل دخول العميل برقم الهاتف
  customerLogin: publicProcedure
    .input(z.object({ phone: z.string(), password: z.string() }))
    .mutation(async ({ input }) => {
      // تسجيل الدخول بكلمة المرور (الطريقة البديلة)
      const customer = await db.getCustomerByPhone(input.phone);
      if (!customer) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "رقم الهاتف غير مسجل",
        });
      }
      const valid = await bcrypt.compare(input.password, customer.passwordHash);
      if (!valid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "كلمة المرور غير صحيحة",
        });
      }
      const token = nanoid(64);
      await db.createSession(token, "customer", customer.id);
      // إشعار دخول عبر واتساب (تلقائي إن كانت الجلسة متصلة — لا يعطل الدخول عند الفشل)
      wa.trySendWhatsAppMessage(
        customer.phone,
        `مرحباً ${customer.name}، تم تسجيل الدخول إلى حسابك بنجاح. إذا لم تكن أنت من قام بذلك، يرجى تغيير كلمة المرور فوراً.`,
        "login"
      ).catch(() => {});
      return {
        token,
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          rewardPoints: customer.rewardPoints,
        },
      };
    }),

  // إرسال رمز OTP (4 أرقام) لتسجيل الدخول عبر واتساب
  requestLoginOtp: publicProcedure
    .input(z.object({ phone: z.string().min(5) }))
    .mutation(async ({ input }) => {
      const phone = input.phone.trim();
      const customer = await db.getCustomerByPhone(phone);
      if (!customer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "رقم الهاتف غير مسجل",
        });
      }
      // حد إعادة الإرسال: 60 ثانية
      const prev = await db.getLoginOtp(phone);
      if (prev && Date.now() - new Date(prev.createdAt).getTime() < 60 * 1000) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "يرجى الانتظار قليلاً قبل طلب رمز جديد",
        });
      }
      // رمز 4 أرقام صالح 5 دقائق
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await db.upsertLoginOtp(phone, code, expiresAt);
      // إرسال عبر واتساب
      const sent = await wa.trySendWhatsAppMessage(
        customer.phone,
        `رمز الدخول الخاص بك: ${code} (صالح لمدة 5 دقائق)`,
        "login_otp"
      );
      return { sent, expiresInSeconds: 300 };
    }),

  // التحقق من رمز OTP وإنشاء الجلسة
  verifyLoginOtp: publicProcedure
    .input(z.object({ phone: z.string().min(5), code: z.string().length(4) }))
    .mutation(async ({ input }) => {
      const phone = input.phone.trim();
      const customer = await db.getCustomerByPhone(phone);
      if (!customer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "رقم الهاتف غير مسجل",
        });
      }
      const record = await db.getLoginOtp(phone);
      if (!record) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لم يُطلب رمز لهذا الرقم",
        });
      }
      if (new Date(record.expiresAt) < new Date()) {
        await db.deleteLoginOtp(phone);
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "انتهت صلاحية الرمز",
        });
      }
      if (record.attempts >= 5) {
        await db.deleteLoginOtp(phone);
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "تجاوزت الحد الأقصى للمحاولات",
        });
      }
      if (record.code !== input.code) {
        await db.incrementLoginOtpAttempts(phone);
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "الرمز غير صحيح",
        });
      }
      // نجاح — إنشاء جلسة
      await db.deleteLoginOtp(phone);
      const token = nanoid(64);
      await db.createSession(token, "customer", customer.id);
      return {
        token,
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
        },
      };
    }),

  // طلب استرجاع كلمة المرور: يولّد رمز تحقق ويُسجَّل لدى الإدارة لإرساله عبر واتساب العميل
  requestPasswordReset: publicProcedure
    .input(z.object({ phone: z.string().min(5) }))
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerByPhone(input.phone);
      if (!customer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "رقم الهاتف غير مسجل",
        });
      }
      // رمز من 4 أرقام صالح لمدة 15 دقيقة
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await db.setCustomerResetCode(customer.id, code, expiresAt);
      const waNumber = customer.phone.replace(/\D/g, "");
      // 1) محاولة إرسال الرمز مباشرة لواتساب العميل عبر الخدمة المرتبطة
      const sentDirectly = await wa.trySendWhatsAppMessage(
        customer.phone,
        `رمز التحقق الخاص بك لاسترجاع كلمة المرور: ${code} (صالح لمدة 15 دقيقة)`,
        "reset_code"
      );
      // 2) إشعار الإدارة (احتياطي يدوي إن لم تكن جلسة واتساب متصلة)
      await db.createNotification({
        targetType: "admin",
        targetId: null,
        orderId: null,
        title: "طلب استرجاع كلمة مرور عميل",
        body: sentDirectly
          ? `العميل ${customer.name} (${customer.phone}) طلب استرجاع كلمة المرور. أُرسل رمز التحقق ${code} تلقائياً عبر واتساب.`
          : `العميل ${customer.name} (${customer.phone}) طلب استرجاع كلمة المرور. رمز التحقق: ${code} — صالح 15 دقيقة. أرسله عبر واتساب: https://wa.me/${waNumber}?text=${encodeURIComponent(`رمز التحقق الخاص بك لاسترجاع كلمة المرور: ${code} (صالح لمدة 15 دقيقة)`)}`,
      });
      // إشعار مالك المشروع أيضاً
      try {
        const { notifyOwner } = await import("./_core/notification");
        await notifyOwner({
          title: "طلب استرجاع كلمة مرور",
          content: sentDirectly
            ? `العميل ${customer.name} (${customer.phone}) طلب رمز الاسترجاع — أُرسل تلقائياً عبر واتساب.`
            : `العميل ${customer.name} (${customer.phone}) طلب رمز استرجاع كلمة المرور عبر واتساب.`,
        });
      } catch {
        // الإشعار الخارجي اختياري
      }
      return { success: true, sentViaWhatsApp: sentDirectly };
    }),

  // تعيين كلمة مرور جديدة بعد التحقق من الرمز المرسل عبر واتساب
  resetPassword: publicProcedure
    .input(
      z.object({
        phone: z.string().min(5),
        code: z.string().min(4).max(10),
        newPassword: z.string().min(6),
      })
    )
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerByPhone(input.phone);
      if (!customer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "رقم الهاتف غير مسجل",
        });
      }
      if (
        !customer.resetCode ||
        !customer.resetCodeExpiresAt ||
        customer.resetCode !== input.code.trim() ||
        customer.resetCodeExpiresAt < new Date()
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "رمز التحقق غير صحيح أو منتهي الصلاحية",
        });
      }
      const passwordHash = await bcrypt.hash(input.newPassword, 10);
      await db.resetCustomerPassword(customer.id, passwordHash);
      // تأكيد تغيير كلمة المرور عبر واتساب
      wa.trySendWhatsAppMessage(
        customer.phone,
        `تم تغيير كلمة المرور لحسابك بنجاح. إذا لم تكن أنت من قام بذلك، تواصل مع الدعم فوراً.`,
        "reset_done"
      ).catch(() => {});
      return { success: true };
    }),

  // تسجيل عميل جديد
  // 1) إرسال رمز التحقق من رقم الواتساب قبل التسجيل
  requestRegistrationCode: publicProcedure
    .input(z.object({ phone: z.string().min(9) }))
    .mutation(async ({ input }) => {
      const phone = input.phone.trim();
      const existing = await db.getCustomerByPhone(phone);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مسجل مسبقاً",
        });
      }
      // واتساب متوقف على هذه الاستضافة: لا رمز، ويُكمل العميل التسجيل مباشرة
      if (wa.isWhatsAppTurnedOff()) {
        return {
          success: true,
          sentViaWhatsApp: false,
          verificationRequired: false,
        };
      }
      // حد لإعادة الإرسال: 60 ثانية بين الطلبات
      const prev = await db.getPhoneVerification(phone);
      if (
        prev &&
        Date.now() - new Date(prev.createdAt).getTime() < 60 * 1000 &&
        !prev.verified
      ) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "يرجى الانتظار قليلاً قبل طلب رمز جديد",
        });
      }
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await db.upsertPhoneVerification(phone, code, expiresAt);
      const sent = await wa.trySendWhatsAppMessage(
        phone,
        `رمز التحقق لتسجيل حسابك: ${code} (صالح لمدة 10 دقائق)`,
        "register_code"
      );
      if (!sent) {
        // احتياطي: إشعار الإدارة لإرسال الرمز يدوياً إن لم تكن جلسة واتساب متصلة
        const waNumber = phone.replace(/\D/g, "");
        await db.createNotification({
          targetType: "admin",
          targetId: null,
          orderId: null,
          title: "رمز تحقق تسجيل عميل جديد",
          body: `الرقم ${phone} يحاول التسجيل. رمز التحقق: ${code} — صالح 10 دقائق. أرسله عبر واتساب: https://wa.me/${waNumber}?text=${encodeURIComponent(`رمز التحقق لتسجيل حسابك: ${code} (صالح لمدة 10 دقائق)`)}`,
        });
      }
      return {
        success: true,
        sentViaWhatsApp: sent,
        verificationRequired: true,
      };
    }),

  // 2) التحقق من الرمز المدخل قبل إتمام التسجيل
  verifyRegistrationCode: publicProcedure
    .input(
      z.object({ phone: z.string().min(9), code: z.string().min(4).max(10) })
    )
    .mutation(async ({ input }) => {
      const phone = input.phone.trim();
      const rec = await db.getPhoneVerification(phone);
      if (!rec || new Date(rec.expiresAt) < new Date()) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "رمز التحقق غير موجود أو منتهي الصلاحية، اطلب رمزاً جديداً",
        });
      }
      if (rec.attempts >= 5) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "تجاوزت عدد المحاولات المسموح، اطلب رمزاً جديداً",
        });
      }
      if (rec.code !== input.code.trim()) {
        await db.incrementPhoneVerificationAttempts(phone);
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "رمز التحقق غير صحيح",
        });
      }
      await db.markPhoneVerified(phone);
      return { success: true };
    }),

  customerRegister: publicProcedure
    .input(
      z.object({
        name: z.string().min(2),
        phone: z.string().min(9),
        password: z.string().min(6),
        country: z.string().min(2),
        city: z.string().min(2),
        flat: z.string().min(1),
        building: z.string().min(1),
        road: z.string().min(1),
        block: z.string().min(1),
        area: z.string().min(1),
        locationLat: z.number(),
        locationLng: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مسجل مسبقاً",
        });
      }
      // اشتراط التحقق من رقم الواتساب قبل إنشاء الحساب (إلا إذا كان واتساب متوقفاً)
      const verification = await db.getPhoneVerification(input.phone.trim());
      if (
        !wa.isWhatsAppTurnedOff() &&
        (!verification ||
          !verification.verified ||
          new Date(verification.expiresAt) < new Date())
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "يجب التحقق من رقم الواتساب أولاً",
        });
      }
      const passwordHash = await bcrypt.hash(input.password, 10);
      const id = await db.createCustomer({
        name: input.name,
        phone: input.phone,
        passwordHash,
        country: input.country,
        city: input.city,
        flat: input.flat,
        building: input.building,
        road: input.road,
        block: input.block,
        area: input.area,
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
      });
      const token = nanoid(64);
      // تنظيف سجل التحقق بعد نجاح التسجيل
      db.deletePhoneVerification(input.phone.trim()).catch(() => {});
      await db.createSession(token, "customer", id as number);
      // رسالة ترحيب عبر واتساب عند التسجيل (تلقائية إن كانت الجلسة متصلة)
      wa.trySendWhatsAppMessage(
        input.phone,
        `مرحباً ${input.name}! تم إنشاء حسابك بنجاح في نظام التوصيل. يسعدنا خدمتك، ويمكنك الآن الطلب ومتابعة توصيلك لحظة بلحظة.`,
        "register"
      ).catch(() => {});
      return { token, customer: { id, name: input.name, phone: input.phone } };
    }),

  // التحقق من token المندوب/العميل
  verifyToken: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.expiresAt < new Date()) return null;
      if (session.userType === "driver") {
        const driver = await db.getDriverById(session.userId);
        if (!driver || !driver.isActive) return null;
        return {
          type: "driver" as const,
          user: {
            id: driver.id,
            name: driver.name,
            phone: driver.phone,
            username: driver.username,
          },
        };
      } else {
        const customer = await db.getCustomerById(session.userId);
        if (!customer) return null;
        return {
          type: "customer" as const,
          user: { id: customer.id, name: customer.name, phone: customer.phone },
        };
      }
    }),

  // تسجيل خروج المندوب
  driverLogout: publicProcedure
    .input(z.object({ token: z.string(), driverId: z.number() }))
    .mutation(async ({ input }) => {
      await db.deleteSession(input.token);
      await db.setDriverOnlineStatus(input.driverId, false);
      return { success: true };
    }),

  // تسجيل خروج العميل
  customerLogout: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      await db.deleteSession(input.token);
      return { success: true };
    }),

  // للعميل: جلب بياناته الكاملة (بما فيها العنوان والموقع)
  customerProfile: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt < new Date()
      )
        return null;
      const customer = await db.getCustomerById(session.userId);
      if (!customer) return null;
      return {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        country: customer.country,
        city: customer.city,
        flat: customer.flat,
        building: customer.building,
        road: customer.road,
        block: customer.block,
        area: customer.area,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        rewardPoints: customer.rewardPoints,
      };
    }),

  // للعميل: تعديل العنوان والموقع على الخريطة
  customerUpdateAddress: publicProcedure
    .input(
      z.object({
        token: z.string(),
        country: z.string().min(2),
        city: z.string().min(2),
        flat: z.string().min(1),
        building: z.string().min(1),
        road: z.string().min(1),
        block: z.string().min(1),
        area: z.string().min(1),
        locationLat: z.number(),
        locationLng: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt < new Date()
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "يجب تسجيل الدخول",
        });
      }
      await db.updateCustomerAddress(session.userId, {
        country: input.country,
        city: input.city,
        flat: input.flat,
        building: input.building,
        road: input.road,
        block: input.block,
        area: input.area,
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
      });
      return { success: true };
    }),
});

// ==================== DRIVERS ROUTER ====================
const driversRouter = router({
  // للإدارة فقط
  list: adminSessionProcedure.query(async () => {
    return db.getAllDrivers();
  }),

  create: adminSessionProcedure
    .input(
      z.object({
        name: z.string().min(2),
        phone: z.string().min(9),
        username: z.string().min(3),
        password: z.string().min(6),
        country: z.string().optional(),
        city: z.string().optional(),
        branchId: z.number().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const passwordHash = await bcrypt.hash(input.password, 10);
      const id = await db.createDriver({
        name: input.name,
        phone: input.phone,
        username: input.username,
        passwordHash,
        country: input.country || null,
        city: input.city || null,
        branchId: input.branchId ?? null,
      });
      return { id };
    }),

  toggleActive: adminSessionProcedure
    .input(z.object({ id: z.number(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      await db.updateDriver(input.id, { isActive: input.isActive });
      return { success: true };
    }),

  update: adminSessionProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(2),
        phone: z.string().min(9),
        username: z.string().min(3),
        password: z.string().min(6).optional().or(z.literal("")),
        country: z.string().optional(),
        city: z.string().optional(),
        branchId: z.number().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const updates: Record<string, unknown> = {
        name: input.name,
        phone: input.phone,
        username: input.username,
        country: input.country || null,
        city: input.city || null,
      };
      if (input.branchId !== undefined) {
        updates.branchId = input.branchId;
      }
      if (input.password && input.password.length >= 6) {
        updates.passwordHash = await bcrypt.hash(input.password, 10);
      }
      await db.updateDriver(input.id, updates);
      return { success: true };
    }),

  updateLocation: publicProcedure
    .input(z.object({ token: z.string(), lat: z.number(), lng: z.number() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return { success: false };
      await db.updateDriverLocation(session.userId, input.lat, input.lng);
      await db.recordDriverLocationPoint(session.userId, input.lat, input.lng);
      return { success: true };
    }),

  // تبديل حالة توفر المندوب (متاح / غير متاح)
  toggleAvailability: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const driver = await db.getDriverById(session.userId);
      if (!driver) throw new TRPCError({ code: "NOT_FOUND" });
      const newValue = !driver.isAvailable;
      await db.updateDriver(session.userId, { isAvailable: newValue });
      return { success: true, isAvailable: newValue };
    }),

  // حالة المندوب الحالية (للتوفر وغيره)
  myProfile: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return null;
      const driver = await db.getDriverById(session.userId);
      if (!driver) return null;
      return {
        id: driver.id,
        name: driver.name,
        isAvailable: driver.isAvailable,
        isOnline: driver.isOnline,
        branchId: driver.branchId ?? null,
      };
    }),

  getOnlineDrivers: adminSessionProcedure.query(async () => {
    const allDrivers = await db.getAllDrivers();
    return allDrivers.filter(d => d.isOnline && d.currentLat && d.currentLng);
  }),
  // مسار تحركات المندوب الأخيرة لعرضه كخط متصل على خريطة الإدارة
  getDriverPath: adminSessionProcedure
    .input(
      z.object({
        driverId: z.number(),
        sinceHours: z.number().min(1).max(24).optional(),
      })
    )
    .query(async ({ input }) => {
      const points = await db.getDriverPath(
        input.driverId,
        input.sinceHours ?? 8
      );
      return points.map(p => ({
        lat: Number(p.lat),
        lng: Number(p.lng),
        recordedAt: p.recordedAt,
      }));
    }),

  // أحداث استلام/تسليم طلبات المندوب خلال مدة المسار لعرضها كأيقونات تفاعلية على الخريطة
  getDriverOrderEvents: adminSessionProcedure
    .input(
      z.object({
        driverId: z.number(),
        sinceHours: z.number().min(1).max(24).optional(),
      })
    )
    .query(async ({ input }) => {
      return await db.getDriverOrderEvents(
        input.driverId,
        input.sinceHours ?? 8
      );
    }),

  // تقرير المسافة اليومية المقطوعة لكل مندوب (محسوبة من نقاط المسار)
  distanceReport: adminSessionProcedure
    .input(
      z.object({
        days: z.number().min(1).max(30).optional(),
      })
    )
    .query(async ({ input }) => {
      return db.getDriverDistanceReport(input.days ?? 7);
    }),

  updatePushToken: publicProcedure
    .input(z.object({ token: z.string(), pushToken: z.string() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return { success: false };
      await db.updateDriver(session.userId, { pushToken: input.pushToken });
      return { success: true };
    }),

  // حذف مندوب من لوحة الإدارة (يُمنع إن كان لديه طلب نشط)
  delete: adminSessionProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const driver = await db.getDriverById(input.id);
      if (!driver) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      }
      const hasActive = await db.driverHasActiveOrder(input.id);
      if (hasActive) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن حذف المندوب لأن لديه طلباً نشطاً حالياً",
        });
      }
      await db.deleteDriverById(input.id);
      return { success: true };
    }),
  // منح/إلغاء منصب مشرف المناديب (من لوحة الإدارة)
  setSupervisor: adminSessionProcedure
    .input(z.object({ id: z.number(), isSupervisor: z.boolean() }))
    .mutation(async ({ input }) => {
      const driver = await db.getDriverById(input.id);
      if (!driver) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      }
      await db.setDriverSupervisor(input.id, input.isSupervisor);
      return { success: true };
    }),
  // تحديد/تعديل منطقة نطاق الإشراف للمشرف (فارغة = إشراف عام)
  setSupervisorArea: adminSessionProcedure
    .input(z.object({ id: z.number(), area: z.string().max(100).nullable() }))
    .mutation(async ({ input }) => {
      const driver = await db.getDriverById(input.id);
      if (!driver) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      }
      if (!driver.isSupervisor) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "المندوب ليس مشرفاً",
        });
      }
      const area = input.area && input.area.trim() ? input.area.trim() : null;
      await db.setDriverSupervisorArea(input.id, area);
      return { success: true };
    }),
});

// ==================== SUPERVISOR ROUTER ====================
// إجراءات مشرف المناديب: تتطلب جلسة مندوب لديه isSupervisor
async function requireSupervisor(token: string) {
  const session = await db.getSession(token);
  if (!session || session.userType !== "driver") {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  const driver = await db.getDriverById(session.userId);
  if (!driver || !driver.isSupervisor) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "هذه الصلاحية لمشرف المناديب فقط",
    });
  }
  return driver;
}
// مطابقة نصية غير حساسة لحالة الأحرف بين منطقة الإشراف وحقول المنطقة/المدينة
function areaMatches(
  supervisorArea: string,
  ...fields: (string | null | undefined)[]
) {
  const target = supervisorArea.trim().toLowerCase();
  if (!target) return true;
  return fields.some(f => {
    if (!f) return false;
    const v = f.trim().toLowerCase();
    return v.includes(target) || target.includes(v);
  });
}
// تصدير للاختبارات فقط
export const areaMatchesForTest = areaMatches;

const supervisorRouter = router({
  // هل المندوب الحالي مشرف؟
  me: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver")
        return { isSupervisor: false, supervisorArea: null as string | null };
      const driver = await db.getDriverById(session.userId);
      return {
        isSupervisor: !!driver?.isSupervisor,
        supervisorArea: driver?.supervisorArea ?? null,
      };
    }),
  // الطلبات النشطة (غير المسلّمة/الملغاة) لمتابعتها
  activeOrders: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const all = await db.getAllOrders();
      const active = all.filter(
        o => !["delivered", "cancelled"].includes(o.status)
      );
      const result = [];
      for (const o of active) {
        const customer = o.customerId
          ? await db.getCustomerById(o.customerId)
          : undefined;
        const driver = o.driverId
          ? await db.getDriverById(o.driverId)
          : undefined;
        // تقييد نطاق الإشراف: طلبات عملاء منطقته أو المعينة لمناديب منطقته فقط
        if (supervisor.supervisorArea) {
          const inArea =
            areaMatches(
              supervisor.supervisorArea,
              customer?.area,
              customer?.city
            ) ||
            (driver
              ? areaMatches(
                  supervisor.supervisorArea,
                  driver.city,
                  driver.supervisorArea
                )
              : false);
          if (!inArea) continue;
        }
        result.push({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          customerName: customer?.name ?? "-",
          customerPhone: customer?.phone ?? null,
          customerArea: customer?.area ?? null,
          customerCity: customer?.city ?? null,
          driverId: o.driverId,
          driverName: driver?.name ?? null,
          fulfillmentType: o.fulfillmentType,
          createdAt: o.createdAt,
        });
      }
      return result;
    }),
  // المناديب المتاحون للتعيين
  availableDrivers: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const drivers = await db.getAllDrivers();
      return drivers
        .filter(d => d.isActive)
        .filter(d => {
          if (!supervisor.supervisorArea) return true;
          // مندوب بلا مدينة/منطقة محددة يبقى ظاهراً حتى لا يُحجب الجميع
          if (!d.city && !d.supervisorArea) return true;
          return areaMatches(
            supervisor.supervisorArea,
            d.city,
            d.supervisorArea
          );
        })
        .map(d => ({
          id: d.id,
          name: d.name,
          isOnline: d.isOnline,
          isAvailable: d.isAvailable,
        }));
    }),
  // تعيين/إعادة تعيين مندوب لطلب
  assignOrder: publicProcedure
    .input(
      z.object({ token: z.string(), orderId: z.number(), driverId: z.number() })
    )
    .mutation(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const order = await db.getOrderById(input.orderId);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (["delivered", "cancelled"].includes(order.status)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن تعيين مندوب لطلب منتهٍ",
        });
      }
      const target = await db.getDriverById(input.driverId);
      if (!target || !target.isActive) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "المندوب غير متاح",
        });
      }
      await db.assignDriverToOrder(input.orderId, input.driverId);
      await db.createNotification({
        title: "تكليف من المشرف",
        body: `كلّفك المشرف ${supervisor.name} بالطلب ${order.orderNumber}`,
        targetType: "driver",
        targetId: input.driverId,
        orderId: input.orderId,
      });
      push
        .sendPushToUser("driver", input.driverId, {
          title: "تكليف من المشرف",
          body: `كلّفك المشرف ${supervisor.name} بالطلب ${order.orderNumber}`,
          url: "/driver",
          tag: `order-${input.orderId}`,
          kind: "order",
        })
        .catch(() => {});
      if (order.status === "new") {
        push
          .sendPushToCustomer(order.customerId, {
            title: "تم قبول طلبك",
            body: `تم قبول طلبك #${order.orderNumber} وجارٍ تجهيزه`,
            url: "/customer",
            tag: `order-${order.id}`,
            kind: "order",
          })
          .catch(() => {});
      }
      return { success: true };
    }),
  // إرسال تعليمات لمندوب
  sendInstruction: publicProcedure
    .input(
      z.object({
        token: z.string(),
        driverId: z.number(),
        message: z.string().min(1).max(500),
      })
    )
    .mutation(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const target = await db.getDriverById(input.driverId);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      await db.createNotification({
        title: `تعليمات من المشرف ${supervisor.name}`,
        body: input.message,
        targetType: "driver",
        targetId: input.driverId,
        orderId: null,
      });
      push
        .sendPushToUser("driver", input.driverId, {
          title: `تعليمات من المشرف ${supervisor.name}`,
          body: input.message,
          url: "/driver",
          tag: "instruction",
          kind: "instruction",
        })
        .catch(() => {});
      return { success: true };
    }),
  // ===== إجراءات صفحة الإشراف داخل لوحة الإدارة (جلسة إدارة) =====
  // نظرة شاملة: الطلبات النشطة + المناديب بحالاتهم ومواقعهم (مع فلترة اختيارية بالمنطقة)
  adminOverview: adminSessionProcedure
    .input(z.object({ area: z.string().max(100).optional() }).optional())
    .query(async ({ input }) => {
      const area = input?.area?.trim() || null;
      const all = await db.getAllOrders();
      const allDrivers = await db.getAllDrivers();
      const active = all.filter(
        o => !["delivered", "cancelled"].includes(o.status)
      );
      const orders = [];
      for (const o of active) {
        const customer = o.customerId
          ? await db.getCustomerById(o.customerId)
          : undefined;
        const driver = o.driverId
          ? allDrivers.find(d => d.id === o.driverId)
          : undefined;
        if (area) {
          const inArea =
            areaMatches(area, customer?.area, customer?.city) ||
            (driver
              ? areaMatches(area, driver.city, driver.supervisorArea)
              : false);
          if (!inArea) continue;
        }
        orders.push({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          customerName: customer?.name ?? "-",
          customerPhone: customer?.phone ?? null,
          customerArea: customer?.area ?? null,
          customerCity: customer?.city ?? null,
          customerLat: customer?.locationLat
            ? Number(customer.locationLat)
            : null,
          customerLng: customer?.locationLng
            ? Number(customer.locationLng)
            : null,
          driverId: o.driverId,
          driverName: driver?.name ?? null,
          fulfillmentType: o.fulfillmentType,
          createdAt: o.createdAt,
        });
      }
      const driversList = allDrivers
        .filter(d => d.isActive)
        .filter(d => {
          if (!area) return true;
          if (!d.city && !d.supervisorArea) return true;
          return areaMatches(area, d.city, d.supervisorArea);
        })
        .map(d => ({
          id: d.id,
          name: d.name,
          phone: d.phone,
          city: d.city,
          isOnline: d.isOnline,
          isAvailable: d.isAvailable,
          isSupervisor: d.isSupervisor,
          supervisorArea: d.supervisorArea,
          currentLat: d.currentLat ? Number(d.currentLat) : null,
          currentLng: d.currentLng ? Number(d.currentLng) : null,
          lastLocationUpdate: d.lastLocationUpdate,
          activeOrdersCount: active.filter(o => o.driverId === d.id).length,
        }));
      return { orders, drivers: driversList };
    }),
  // إرسال تعليمات لمندوب من لوحة الإدارة
  adminSendInstruction: adminSessionProcedure
    .input(
      z.object({ driverId: z.number(), message: z.string().min(1).max(500) })
    )
    .mutation(async ({ input, ctx }) => {
      const target = await db.getDriverById(input.driverId);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      await db.createNotification({
        title: `تعليمات من الإدارة`,
        body: input.message,
        targetType: "driver",
        targetId: input.driverId,
        orderId: null,
      });
      push
        .sendPushToUser("driver", input.driverId, {
          title: "تعليمات من الإدارة",
          body: input.message,
          url: "/driver",
          tag: "instruction",
          kind: "instruction",
        })
        .catch(() => {});
      return { success: true };
    }),
});

// ==================== ORDERS ROUTER ====================
async function prepareDelayedDriverWhatsAppAlert(
  orderId: number,
  customMessage?: string
) {
  const order = await db.getOrderById(orderId);
  if (!order?.driverId)
    return { ok: false as const, reason: "no_assigned_driver" as const };
  if (order.status !== "accepted" && order.status !== "in_delivery") {
    return { ok: false as const, reason: "not_active" as const };
  }
  const rawThreshold = await db.getAppSetting("delay_threshold_minutes");
  const parsedThreshold = rawThreshold ? parseInt(rawThreshold, 10) : NaN;
  const thresholdMinutes =
    Number.isFinite(parsedThreshold) &&
    parsedThreshold >= 1 &&
    parsedThreshold <= 180
      ? parsedThreshold
      : 15;
  const now = Date.now();
  const stageStartedAt =
    order.status === "in_delivery" ? order.pickedUpAt : order.acceptedAt;
  if (!stageStartedAt)
    return { ok: false as const, reason: "missing_stage_time" as const };
  const elapsedMinutes = Math.max(
    0,
    Math.floor((now - stageStartedAt.getTime()) / 60000)
  );
  const allowedMinutes =
    order.status === "in_delivery"
      ? (order.estimatedMinutes ?? thresholdMinutes)
      : thresholdMinutes;
  if (elapsedMinutes < allowedMinutes)
    return { ok: false as const, reason: "not_delayed" as const };
  const driver = await db.getDriverById(order.driverId);
  if (!driver?.phone)
    return { ok: false as const, reason: "no_driver_phone" as const };
  const stageLabel =
    order.status === "accepted" ? "استلام الطلب" : "إتمام التوصيل";
  const defaultMessage = `تنبيه متابعة عاجل\nالطلب: ${order.orderNumber}\nالحالة المطلوبة: ${stageLabel}\nمضى على المرحلة الحالية: ${elapsedMinutes} دقيقة\nيرجى تحديث حالة الطلب فوراً أو التواصل مع الإدارة.`;
  const tokens = {
    orderNumber: order.orderNumber,
    stage: stageLabel,
    elapsedMinutes: String(elapsedMinutes),
  };
  const message = customMessage?.trim()
    ? customMessage
        .trim()
        .replace(
          /\{\{\s*(orderNumber|stage|elapsedMinutes)\s*\}\}/g,
          (_match, key: keyof typeof tokens) => tokens[key]
        )
    : defaultMessage;
  return {
    ok: true as const,
    order,
    driver,
    message,
    elapsedMinutes,
    stageLabel,
  };
}

const ordersRouter = router({
  // للإدارة
  listAll: adminSessionProcedure.query(async () => {
    const allOrders = await db.getAllOrders();
    // إضافة بيانات العميل والمندوب
    const enriched = await Promise.all(
      allOrders.map(async order => {
        const customer = await db.getCustomerById(order.customerId);
        const driver = order.driverId
          ? await db.getDriverById(order.driverId)
          : null;
        return {
          ...order,
          customerName: customer?.name ?? "غير معروف",
          customerPhone: customer?.phone ?? "",
          customerLat: customer?.locationLat ?? null,
          customerLng: customer?.locationLng ?? null,
          customerAddress: customer
            ? [
                customer.flat,
                customer.building,
                customer.road,
                customer.block,
                customer.area,
                customer.city,
                customer.country,
              ]
                .filter(Boolean)
                .join("، ")
            : "",
          driverName: driver?.name ?? null,
          driverPhone: driver?.phone ?? null,
          driverLat: driver?.currentLat ?? null,
          driverLng: driver?.currentLng ?? null,
        };
      })
    );
    return enriched;
  }),

  stats: adminSessionProcedure.query(async () => {
    return db.getOrderStats();
  }),
  // للإدارة: إحصائيات اليوم السريعة (جديد/مسلّم/ملغى اليوم) لأعلى صفحة الطلبات
  todayStats: adminSessionProcedure.query(async () => {
    return db.getTodayOrderStats();
  }),

  // للإدارة: ملخص طلبات المتجر الجديدة (سلة أصناف) لبطاقة لوحة التحكم
  storeSummary: adminSessionProcedure.query(async () => {
    return db.getStoreOrdersSummary();
  }),

  // للإدارة: تقرير طرق الدفع الشهري (طلبات مسلّمة مجمّعة حسب الشهر وطريقة الدفع)
  paymentReport: adminSessionProcedure.query(async () => {
    return db.getPaymentReport();
  }),

  // للإدارة: تقرير التوصيل مقابل الاستلام من المحل شهرياً
  fulfillmentReport: adminSessionProcedure.query(async () => {
    return db.getFulfillmentReport();
  }),

  // للإدارة: أرشيف الطلبات مع تصفية بالتاريخ والمندوب والحالة ونوع الاستلام
  archive: adminSessionProcedure
    .input(
      z.object({
        from: z.string().optional(), // ISO date (yyyy-mm-dd)
        to: z.string().optional(),
        driverId: z.number().optional(),
        status: z
          .enum(["new", "accepted", "in_delivery", "delivered", "cancelled"])
          .optional(),
        fulfillmentType: z.enum(["delivery", "pickup"]).optional(),
      })
    )
    .query(async ({ input }) => {
      let from: Date | undefined;
      let to: Date | undefined;
      if (input.from) {
        const d = new Date(input.from);
        if (!isNaN(d.getTime())) {
          d.setHours(0, 0, 0, 0);
          from = d;
        }
      }
      if (input.to) {
        const d = new Date(input.to);
        if (!isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          to = d;
        }
      }
      return db.getOrdersArchive({
        from,
        to,
        driverId: input.driverId,
        status: input.status,
        fulfillmentType: input.fulfillmentType,
      });
    }),

  // قبول الطلب من الإدارة وتعيين مندوب
  adminAccept: adminSessionProcedure
    .input(z.object({ orderId: z.number(), driverId: z.number().optional() }))
    .mutation(async ({ input }) => {
      const order = await db.getOrderById(input.orderId);
      if (!order) throw new TRPCError({ code: "NOT_FOUND" });
      if (input.driverId) {
        await db.assignDriverToOrder(input.orderId, input.driverId);
      } else {
        await db.updateOrderStatus(input.orderId, "accepted");
      }
      // إشعار العميل بقبول طلبه
      push
        .sendPushToCustomer(order.customerId, {
          title: "تم قبول طلبك",
          body: `تم قبول طلبك #${order.orderNumber} وجارٍ تجهيزه`,
          url: "/customer",
          tag: `order-${order.id}`,
          kind: "order",
        })
        .catch(() => {});
      return { success: true };
    }),
  // إنشاء طلب جديد من الإدارة لعميل موجود
  adminCreate: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number(),
        products: z.string().min(1),
        fulfillmentType: z.enum(["delivery", "pickup"]).default("delivery"),
        notes: z.string().optional(),
        driverId: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerById(input.customerId);
      if (!customer) {
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      }
      // التحقق من المندوب المُعيَّن (إن وُجد) قبل إنشاء الطلب
      if (input.driverId) {
        const assignedDriver = await db.getDriverById(input.driverId);
        if (!assignedDriver || !assignedDriver.isActive) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "المندوب المحدد غير موجود أو غير مفعّل",
          });
        }
      }
      let deliveryAddress = "استلام من المحل";
      let deliveryLat: string | undefined;
      let deliveryLng: string | undefined;
      let pickupAddress = "المحل";
      let pickupLat: string | undefined;
      let pickupLng: string | undefined;
      if (input.fulfillmentType === "delivery") {
        const parts = [
          customer.flat ? `شقة ${customer.flat}` : null,
          customer.building ? `مبنى ${customer.building}` : null,
          customer.road ? `طريق ${customer.road}` : null,
          customer.block ? `مجمع ${customer.block}` : null,
          customer.area || null,
          customer.city || null,
        ].filter(Boolean);
        if (
          parts.length === 0 ||
          !customer.locationLat ||
          !customer.locationLng
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "عنوان العميل غير مكتمل — يرجى إكمال عنوانه وموقعه من صفحة العملاء أولاً",
          });
        }
        deliveryAddress = parts.join("، ");
        deliveryLat = String(customer.locationLat);
        deliveryLng = String(customer.locationLng);
      }
      const storeRaw = await db.getAppSetting("store_info");
      if (storeRaw) {
        try {
          const store = JSON.parse(storeRaw) as {
            address?: string;
            lat?: number;
            lng?: number;
          };
          if (store.address) pickupAddress = store.address;
          if (store.lat != null && store.lng != null) {
            pickupLat = String(store.lat);
            pickupLng = String(store.lng);
          }
        } catch {
          // تجاهل قيمة غير صالحة
        }
      }
      const orderNumber = await generateOrderNumber();
      const id = await db.createOrder({
        orderNumber,
        customerId: input.customerId,
        products: input.products,
        deliveryAddress,
        pickupAddress,
        notes: input.notes,
        deliveryLat,
        deliveryLng,
        pickupLat,
        pickupLng,
        fulfillmentType: input.fulfillmentType,
      });
      if (input.driverId) {
        // تعيين المندوب مباشرة → الطلب يصبح مقبولاً فوراً
        await db.assignDriverToOrder(id as number, input.driverId);
        await db.createNotification({
          targetType: "driver",
          targetId: input.driverId,
          orderId: id as number,
          title: "تم إسناد طلب إليك",
          body: `طلب #${orderNumber} - ${deliveryAddress}`,
        });
        push
          .sendPushToUser("driver", input.driverId, {
            title: "تم إسناد طلب إليك",
            body: `طلب #${orderNumber} - ${deliveryAddress}`,
            url: "/driver",
            tag: `order-${id}`,
            kind: "order",
          })
          .catch(() => {});
        return { id, orderNumber };
      }
      // إشعار المندوبين بالطلب الجديد المتاح
      await db.createNotification({
        targetType: "driver",
        orderId: id as number,
        title: "طلب جديد متاح",
        body: `طلب جديد #${orderNumber} - ${deliveryAddress}`,
      });
      // التوصيل يتكرر تنبيهه حتى يُستلم؛ والاستلام من المحل يُعلن مرة واحدة.
      if (input.fulfillmentType === "delivery") kickDriverAlerts();
      else
        push
          .sendPushToDrivers({
            title: "طلب جديد متاح",
            body: `طلب جديد #${orderNumber} - ${deliveryAddress}`,
            url: "/driver",
            tag: `order-${id}`,
            kind: "order",
          })
          .catch(() => {});
      return { id, orderNumber };
    }),

  // إلغاء الطلب من الإدارة
  cancel: adminSessionProcedure
    .input(z.object({ orderId: z.number() }))
    .mutation(async ({ input }) => {
      const order = await db.getOrderById(input.orderId);
      await db.updateOrderStatus(input.orderId, "cancelled");
      if (order) {
        push
          .sendPushToCustomer(order.customerId, {
            title: "تم إلغاء طلبك",
            body: `نعتذر — تم إلغاء طلبك #${order.orderNumber}. تواصل معنا لمزيد من التفاصيل`,
            url: "/customer",
            tag: `order-${order.id}`,
            kind: "order",
          })
          .catch(() => {});
      }
      return { success: true };
    }),

  // إعادة إسناد طلب نشط لمندوب آخر من الإدارة
  reassign: adminSessionProcedure
    .input(z.object({ orderId: z.number(), newDriverId: z.number() }))
    .mutation(async ({ input }) => {
      const order = await db.getOrderById(input.orderId);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      // يمكن التحويل فقط للطلبات المقبولة أو قيد التوصيل (لم تُسلَّم بعد)
      if (order.status !== "accepted" && order.status !== "in_delivery") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "لا يمكن تحويل هذا الطلب — التحويل متاح فقط للطلبات المقبولة أو قيد التوصيل",
        });
      }
      if (order.driverId === input.newDriverId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "الطلب مسند بالفعل لهذا المندوب",
        });
      }
      // التحقق من المندوب الجديد: مفعّل ومتاح ولديه أقل من 10 طلبات نشطة
      const newDriver = await db.getDriverById(input.newDriverId);
      if (!newDriver || !newDriver.isActive) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "المندوب الجديد غير موجود أو غير مفعّل",
        });
      }
      if (!newDriver.isAvailable) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "المندوب الجديد غير متاح حالياً",
        });
      }
      const newDriverActive = await db.getActiveOrdersByDriver(
        input.newDriverId
      );
      if (newDriverActive.length >= 10) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "المندوب الجديد وصل إلى الحد الأقصى (10 طلبات نشطة)",
        });
      }
      const oldDriverId = order.driverId;
      await db.reassignOrderToDriver(input.orderId, input.newDriverId);
      // تسجيل التحويل في سجل التحويلات
      await db.logOrderReassignment({
        orderId: input.orderId,
        fromDriverId: oldDriverId ?? null,
        toDriverId: input.newDriverId,
        reassignedBy: "الإدارة",
      });
      // إشعار المندوب الجديد والمندوب السابق
      await db.createNotification({
        targetType: "driver",
        targetId: input.newDriverId,
        orderId: input.orderId,
        title: "طلب محوّل إليك",
        body: `حوّلت الإدارة الطلب ${order.orderNumber} إليك لإكمال التوصيل والتسليم`,
      });
      push
        .sendPushToUser("driver", input.newDriverId, {
          title: "طلب محوّل إليك",
          body: `حوّلت الإدارة الطلب ${order.orderNumber} إليك لإكمال التوصيل والتسليم`,
          url: "/driver",
          tag: `order-${input.orderId}`,
          kind: "order",
        })
        .catch(() => {});
      if (oldDriverId) {
        await db.createNotification({
          targetType: "driver",
          targetId: oldDriverId,
          orderId: input.orderId,
          title: "تم سحب الطلب منك",
          body: `قامت الإدارة بتحويل الطلب ${order.orderNumber} إلى مندوب آخر`,
        });
        push
          .sendPushToUser("driver", oldDriverId, {
            title: "تم سحب الطلب منك",
            body: `قامت الإدارة بتحويل الطلب ${order.orderNumber} إلى مندوب آخر`,
            url: "/driver",
            tag: `order-${input.orderId}`,
            kind: "order",
          })
          .catch(() => {});
      }
      // إشعار العميل ببيانات المندوب الجديد
      await db.createNotification({
        targetType: "customer",
        targetId: order.customerId,
        orderId: input.orderId,
        title: "تغيير مندوب التوصيل",
        body: `تم تحويل طلبك ${order.orderNumber} إلى المندوب ${newDriver.name} لإكمال التوصيل`,
      });
      return { success: true };
    }),

  // سجل تحويلات طلب معيّن (للإدارة)
  reassignmentHistory: adminSessionProcedure
    .input(z.object({ orderId: z.number() }))
    .query(async ({ input }) => {
      return db.getOrderReassignments(input.orderId);
    }),

  // الطلبات المقبولة المتأخرة عن بدء التوصيل (للإدارة)
  delayedOrders: adminSessionProcedure
    .input(
      z.object({ minutes: z.number().min(1).max(240).optional() }).optional()
    )
    .query(async ({ input }) => {
      let minutes = input?.minutes;
      if (!minutes) {
        const raw = await db.getAppSetting("delay_threshold_minutes");
        const parsed = raw ? parseInt(raw, 10) : NaN;
        minutes =
          Number.isFinite(parsed) && parsed >= 1 && parsed <= 180 ? parsed : 15;
      }
      const orders = await db.getDelayedAcceptedOrders(minutes);
      return { thresholdMinutes: minutes, orders };
    }),

  // تقرير الطلبات النشطة (مقبول/قيد التوصيل) مع المدة منذ القبول — للإدارة
  activeOrdersReport: adminSessionProcedure
    .input(z.object({ driverId: z.number().optional() }).optional())
    .query(async ({ input }) => {
      return db.getActiveOrdersReport(input?.driverId);
    }),

  // لوحة متابعة زمن استجابة المناديب والطلبات المتأخرة (تتجدد في الواجهة كل عدة ثوانٍ)
  responseMonitoring: adminSessionProcedure
    .input(
      z
        .object({
          hours: z.number().int().min(1).max(720).optional(),
          branchId: z.number().int().positive().optional(),
          area: z.string().trim().min(1).max(100).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const hours = input?.hours ?? 24;
      const now = Date.now();
      const since = new Date(now - hours * 60 * 60 * 1000);
      const rawThreshold = await db.getAppSetting("delay_threshold_minutes");
      const parsedThreshold = rawThreshold ? parseInt(rawThreshold, 10) : NaN;
      const thresholdMinutes =
        Number.isFinite(parsedThreshold) &&
        parsedThreshold >= 1 &&
        parsedThreshold <= 180
          ? parsedThreshold
          : 15;
      const report = await db.getDeliveryResponseMonitoringReport(since, {
        ...(input?.branchId ? { branchId: input.branchId } : {}),
        ...(input?.area ? { area: input.area } : {}),
      });
      const toMinutes = (end: Date | null, start: Date | null) =>
        end && start
          ? Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000))
          : null;
      const average = (values: Array<number | null>) => {
        const usable = values.filter(
          (value): value is number => value !== null
        );
        return usable.length
          ? Math.round(
              usable.reduce((sum, value) => sum + value, 0) / usable.length
            )
          : null;
      };
      const responseMinutes = (order: (typeof report.recentOrders)[number]) =>
        toMinutes(order.acceptedAt, order.createdAt);
      const pickupMinutes = (order: (typeof report.recentOrders)[number]) =>
        toMinutes(order.pickedUpAt, order.acceptedAt);
      const deliveryMinutes = (order: (typeof report.recentOrders)[number]) =>
        toMinutes(order.deliveredAt, order.pickedUpAt ?? order.acceptedAt);
      const makeLiveOrder = (order: (typeof report.activeOrders)[number]) => {
        const acceptedElapsedMinutes = order.acceptedAt
          ? Math.max(0, Math.floor((now - order.acceptedAt.getTime()) / 60000))
          : Math.max(0, Math.floor((now - order.createdAt.getTime()) / 60000));
        const deliveryElapsedMinutes = order.pickedUpAt
          ? Math.max(0, Math.floor((now - order.pickedUpAt.getTime()) / 60000))
          : null;
        const deliveryLimitMinutes = order.estimatedMinutes ?? thresholdMinutes;
        const isAwaitingPickup = order.status === "accepted";
        const isLate =
          (isAwaitingPickup && acceptedElapsedMinutes >= thresholdMinutes) ||
          (order.status === "in_delivery" &&
            deliveryElapsedMinutes !== null &&
            deliveryElapsedMinutes >= deliveryLimitMinutes);
        return {
          ...order,
          acceptedElapsedMinutes,
          deliveryElapsedMinutes,
          deliveryLimitMinutes,
          isLate,
          stage: isAwaitingPickup ? "awaiting_pickup" : "on_route",
          priority: isLate
            ? "critical"
            : acceptedElapsedMinutes >= Math.ceil(thresholdMinutes * 0.7)
              ? "watch"
              : "normal",
        };
      };
      const liveOrders = report.activeOrders.map(makeLiveOrder);
      const delayedOrders = liveOrders.filter(order => order.isLate);
      const drivers = report.drivers.map(driver => {
        const driverRecent = report.recentOrders.filter(
          order => order.driverId === driver.id
        );
        const driverActive = liveOrders.filter(
          order => order.driverId === driver.id
        );
        const driverDelayed = driverActive.filter(order => order.isLate);
        const avgResponseMinutes = average(driverRecent.map(responseMinutes));
        const avgPickupMinutes = average(driverRecent.map(pickupMinutes));
        const avgDeliveryMinutes = average(driverRecent.map(deliveryMinutes));
        const completedCount = driverRecent.filter(
          order => order.status === "delivered"
        ).length;
        const attention =
          driverDelayed.length > 0
            ? "critical"
            : avgResponseMinutes === null
              ? "idle"
              : avgResponseMinutes <= 5
                ? "excellent"
                : avgResponseMinutes <= thresholdMinutes
                  ? "normal"
                  : "watch";
        return {
          ...driver,
          activeOrders: driverActive.length,
          delayedOrders: driverDelayed.length,
          completedCount,
          avgResponseMinutes,
          avgPickupMinutes,
          avgDeliveryMinutes,
          attention,
        };
      });
      const completed = report.recentOrders.filter(
        order => order.status === "delivered"
      );
      return {
        generatedAt: new Date(now),
        windowHours: hours,
        thresholdMinutes,
        summary: {
          activeOrders: liveOrders.length,
          delayedOrders: delayedOrders.length,
          onRouteOrders: liveOrders.filter(
            order => order.status === "in_delivery"
          ).length,
          awaitingPickupOrders: liveOrders.filter(
            order => order.status === "accepted"
          ).length,
          completedOrders: completed.length,
          avgResponseMinutes: average(report.recentOrders.map(responseMinutes)),
          avgPickupMinutes: average(report.recentOrders.map(pickupMinutes)),
          avgDeliveryMinutes: average(report.recentOrders.map(deliveryMinutes)),
        },
        drivers,
        delayedOrders,
        liveOrders,
        filterOptions: report.filterOptions,
      };
    }),

  // إرسال تذكير فوري ومحدّد للمندوب المعيّن في طلب متأخر فقط.
  notifyDelayedDriver: adminSessionProcedure
    .input(
      z.object({
        orderId: z.number().int().positive(),
        message: z.string().trim().max(1500).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const alert = await prepareDelayedDriverWhatsAppAlert(
        input.orderId,
        input.message
      );
      if (!alert.ok) return { sent: false, reason: alert.reason };
      const sent = await wa.trySendWhatsAppMessage(
        alert.driver.phone,
        alert.message,
        "driver_delay_alert"
      );
      await db.createDriverDelayWhatsAppAlert({
        orderId: alert.order.id,
        orderNumber: alert.order.orderNumber,
        driverId: alert.driver.id,
        driverName: alert.driver.name,
        recipientPhone: alert.driver.phone,
        message: alert.message,
        deliveryStatus: sent ? "sent" : "failed",
        failureReason: sent ? null : "send_failed",
        sentByAdminId: ctx.admin.id,
      });
      return {
        sent,
        reason: sent ? null : ("send_failed" as const),
        orderNumber: alert.order.orderNumber,
      };
    }),

  // إرسال تنبيه موحّد للطلبات المتأخرة الظاهرة في الفلتر الحالي بعد إعادة التحقق خادمياً لكل طلب.
  notifyDelayedDriversBulk: adminSessionProcedure
    .input(
      z.object({
        orderIds: z.array(z.number().int().positive()).min(1).max(100),
        message: z.string().trim().max(1500).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const batchId = `delay-${Date.now()}-${ctx.admin.id}`;
      const outcomes: Array<{
        orderId: number;
        orderNumber?: string;
        sent: boolean;
        reason: string | null;
      }> = [];
      for (const orderId of Array.from(new Set(input.orderIds))) {
        const alert = await prepareDelayedDriverWhatsAppAlert(
          orderId,
          input.message
        );
        if (!alert.ok) {
          outcomes.push({ orderId, sent: false, reason: alert.reason });
          continue;
        }
        const sent = await wa.trySendWhatsAppMessage(
          alert.driver.phone,
          alert.message,
          "driver_delay_alert"
        );
        await db.createDriverDelayWhatsAppAlert({
          orderId: alert.order.id,
          orderNumber: alert.order.orderNumber,
          driverId: alert.driver.id,
          driverName: alert.driver.name,
          recipientPhone: alert.driver.phone,
          message: alert.message,
          deliveryStatus: sent ? "sent" : "failed",
          failureReason: sent ? null : "send_failed",
          sentByAdminId: ctx.admin.id,
          batchId,
          isBulk: true,
        });
        outcomes.push({
          orderId,
          orderNumber: alert.order.orderNumber,
          sent,
          reason: sent ? null : "send_failed",
        });
      }
      return {
        batchId,
        total: outcomes.length,
        sent: outcomes.filter(outcome => outcome.sent).length,
        failed: outcomes.filter(outcome => !outcome.sent).length,
        outcomes,
      };
    }),

  delayAlertHistory: adminSessionProcedure
    .input(
      z
        .object({ limit: z.number().int().min(1).max(200).optional() })
        .optional()
    )
    .query(async ({ input }) =>
      db.listDriverDelayWhatsAppAlerts(input?.limit ?? 60)
    ),

  // إدارة القوالب الجاهزة التي تُستخدم داخل محرر تنبيهات التأخير.
  delayAlertTemplates: adminSessionProcedure.query(async () =>
    db.listWhatsappMessageTemplates()
  ),

  createDelayAlertTemplate: adminSessionProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(100),
        content: z.string().trim().min(1).max(1500),
        category: z.enum(["late_delivery", "reminder", "general"]),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const id = await db.createWhatsappMessageTemplate({
        ...input,
        createdByAdminId: ctx.admin.id,
      });
      return { id };
    }),

  updateDelayAlertTemplate: adminSessionProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(2).max(100),
        content: z.string().trim().min(1).max(1500),
        category: z.enum(["late_delivery", "reminder", "general"]),
        isActive: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await db.updateWhatsappMessageTemplate(id, data);
      return { success: true };
    }),

  deleteDelayAlertTemplate: adminSessionProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await db.deleteWhatsappMessageTemplate(input.id);
      return { success: true };
    }),

  // إعادة محاولة محاولة فاشلة حصراً، مع استخدام بيانات الطلب والمندوب المحدثة وتسجيل محاولة مستقلة.
  retryDelayedDriverAlert: adminSessionProcedure
    .input(z.object({ alertId: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const previous = await db.getDriverDelayWhatsAppAlertById(input.alertId);
      if (!previous)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "سجل التنبيه غير موجود",
        });
      if (previous.deliveryStatus !== "failed") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن إعادة إرسال تنبيه لم يفشل",
        });
      }
      const [order, driver] = await Promise.all([
        db.getOrderById(previous.orderId),
        db.getDriverById(previous.driverId),
      ]);
      if (!order || !driver?.phone) {
        await db.createDriverDelayWhatsAppAlert({
          orderId: previous.orderId,
          orderNumber: order?.orderNumber ?? previous.orderNumber,
          driverId: previous.driverId,
          driverName: driver?.name ?? previous.driverName,
          recipientPhone: driver?.phone ?? previous.recipientPhone,
          message: previous.message,
          deliveryStatus: "failed",
          failureReason: "retry_target_unavailable",
          sentByAdminId: ctx.admin.id,
          batchId: `retry-${previous.id}`,
        });
        return { sent: false, reason: "retry_target_unavailable" as const };
      }
      const sent = await wa.trySendWhatsAppMessage(
        driver.phone,
        previous.message,
        "driver_delay_alert"
      );
      await db.createDriverDelayWhatsAppAlert({
        orderId: order.id,
        orderNumber: order.orderNumber,
        driverId: driver.id,
        driverName: driver.name,
        recipientPhone: driver.phone,
        message: previous.message,
        deliveryStatus: sent ? "sent" : "failed",
        failureReason: sent ? null : "send_failed",
        sentByAdminId: ctx.admin.id,
        batchId: `retry-${previous.id}`,
      });
      return {
        sent,
        reason: sent ? null : ("send_failed" as const),
        orderNumber: order.orderNumber,
      };
    }),

  delayAlertDailyStats: adminSessionProcedure
    .input(
      z.object({ days: z.number().int().min(1).max(90).optional() }).optional()
    )
    .query(async ({ input }) =>
      db.getDailyDriverDelayAlertStats(input?.days ?? 14)
    ),

  driverResponseDailyStats: adminSessionProcedure
    .input(
      z.object({ days: z.number().int().min(1).max(90).optional() }).optional()
    )
    .query(async ({ input }) =>
      db.getDailyDriverResponseStats(input?.days ?? 14)
    ),

  // للمندوب: الطلبات المتاحة
  available: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return [];
      // المندوب غير المتاح لا يرى الطلبات الجديدة
      const drv = await db.getDriverById(session.userId);
      if (!drv || !drv.isAvailable) return [];
      const availableOrders = await db.getAvailableOrders();
      const enriched = await Promise.all(
        availableOrders.map(async order => {
          const customer = await db.getCustomerById(order.customerId);
          return {
            ...order,
            customerName: customer?.name ?? "غير معروف",
            customerPhone: customer?.phone ?? "",
          };
        })
      );
      return enriched;
    }),

  // للمندوب: قبول طلب
  driverAccept: publicProcedure
    .input(z.object({ token: z.string(), orderId: z.number() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      // المندوب غير المتاح لا يستطيع قبول طلبات
      const drv = await db.getDriverById(session.userId);
      if (!drv || !drv.isAvailable) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "أنت غير متاح حالياً — فعّل حالة التوفر أولاً",
        });
      }
      // يُسمح للمندوب بقبول حتى 10 طلبات متزامنة
      const activeOrders = await db.getActiveOrdersByDriver(session.userId);
      if (activeOrders.length >= 10) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "وصلت إلى الحد الأقصى (10 طلبات نشطة في نفس الوقت)",
        });
      }
      // التأكد أن الطلب ما زال متاحاً ولم يقبله مندوب آخر (قفل حصري)
      const target = await db.getOrderById(input.orderId);
      if (!target || target.status !== "new" || target.driverId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "هذا الطلب لم يعد متاحاً",
        });
      }
      // التنبيه يصل للجميع معاً: أول من يصل طلبه إلى القاعدة يأخذ الطلب.
      if (!(await db.assignDriverToOrder(input.orderId, session.userId)))
        throw new TRPCError({ code: "CONFLICT", message: "هذا الطلب لم يعد متاحاً" });
      kickDriverAlerts();
      push
        .sendPushToCustomer(target.customerId, {
          title: "تم قبول طلبك",
          body: `قبل المندوب ${drv.name} طلبك #${target.orderNumber} وسيبدأ التجهيز`,
          url: "/customer",
          tag: `order-${target.id}`,
          kind: "order",
        })
        .catch(() => {});
      // رسالة واتساب للعميل حسب قالب "تم استلام الطلب من المندوب" (لا تعطّل العملية عند الفشل)
      notifyCustomerOrderStage(input.orderId, "accepted").catch(() => {});
      return { success: true };
    }),

  // للمندوب: طلبه الحالي
  myActiveOrder: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return null;
      const order = await db.getActiveOrderByDriver(session.userId);
      if (!order) return null;
      const customer = await db.getCustomerById(order.customerId);
      return {
        ...order,
        customerName: customer?.name ?? "غير معروف",
        customerPhone: customer?.phone ?? "",
        customerLat: customer?.locationLat ?? null,
        customerLng: customer?.locationLng ?? null,
        customerAddress: customer
          ? [
              customer.flat ? `شقة ${customer.flat}` : null,
              customer.building ? `مبنى ${customer.building}` : null,
              customer.road ? `طريق ${customer.road}` : null,
              customer.block ? `مجمع ${customer.block}` : null,
              customer.area,
              customer.city,
              customer.country,
            ]
              .filter(Boolean)
              .join("، ")
          : "",
      };
    }),

  // للمندوب: جميع طلباته النشطة (حتى 10 طلبات متزامنة)
  myActiveOrders: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") return [];
      const activeOrders = await db.getActiveOrdersByDriver(session.userId);
      return Promise.all(
        activeOrders.map(async order => {
          const customer = await db.getCustomerById(order.customerId);
          return {
            ...order,
            customerName: customer?.name ?? "غير معروف",
            customerPhone: customer?.phone ?? "",
            customerLat: customer?.locationLat ?? null,
            customerLng: customer?.locationLng ?? null,
            customerAddress: customer
              ? [
                  customer.flat ? `شقة ${customer.flat}` : null,
                  customer.building ? `مبنى ${customer.building}` : null,
                  customer.road ? `طريق ${customer.road}` : null,
                  customer.block ? `مجمع ${customer.block}` : null,
                  customer.area,
                  customer.city,
                  customer.country,
                ]
                  .filter(Boolean)
                  .join("، ")
              : "",
          };
        })
      );
    }),

  // للمندوب: تحديث حالة الطلب
  updateStatus: publicProcedure
    .input(
      z.object({
        token: z.string(),
        orderId: z.number(),
        status: z.enum(["in_delivery", "delivered"]),
        invoiceNumber: z.string().optional(),
        paymentMethod: z
          .enum(["deferred", "card", "benefit", "cash"])
          .optional(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const order = await db.getOrderById(input.orderId);
      if (!order || order.driverId !== session.userId) {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      // طلبات المتجر (تحتوي أصناف سلة) تتم بلا مطالبة المندوب برقم فاتورة أو طريقة دفع:
      // رقم الفاتورة = رقم الطلب، وطريقة الدفع مأخوذة مما اختاره العميل عند إتمام الطلب.
      const isStoreOrder = !!order.storeItems;
      if (input.status === "in_delivery") {
        const invoice = isStoreOrder
          ? input.invoiceNumber?.trim() ||
            order.invoiceNumber ||
            order.orderNumber
          : input.invoiceNumber?.trim();
        if (!invoice) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "رقم فاتورة العميل مطلوب لبدء التوصيل",
          });
        }
        await db.updateOrderStatus(input.orderId, input.status, {
          invoiceNumber: invoice,
        });
        push
          .sendPushToCustomer(order.customerId, {
            title: "طلبك في الطريق إليك",
            body: `بدأ المندوب توصيل طلبك #${order.orderNumber}`,
            url: "/customer",
            tag: `order-${order.id}`,
            kind: "order",
          })
          .catch(() => {});
        // رسالة واتساب للعميل حسب قالب "جاري التوصيل"
        notifyCustomerOrderStage(input.orderId, "inDelivery").catch(() => {});
      } else {
        const paymentMethod = isStoreOrder
          ? (input.paymentMethod ?? order.paymentMethod ?? null)
          : (input.paymentMethod ?? null);
        if (!paymentMethod) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "طريقة الدفع مطلوبة لإتمام التسليم",
          });
        }
        await db.updateOrderStatus(input.orderId, input.status, {
          paymentMethod,
        });
        await awardRewardPoints({
          customerId: order.customerId,
          subtotal: Number(order.subtotal ?? 0),
          total: Number(order.grandTotal ?? order.subtotal ?? 0) + Number(order.deliveryFee ?? 0),
          referenceKey: `delivery-order-${order.id}`,
          referenceLabel: order.orderNumber,
        });
        push
          .sendPushToCustomer(order.customerId, {
            title: "تم تسليم طلبك",
            body: `تم تسليم طلبك #${order.orderNumber} بنجاح — شكراً لتعاملك معنا`,
            url: "/customer",
            tag: `order-${order.id}`,
            kind: "order",
          })
          .catch(() => {});
        // رسالة واتساب للعميل حسب قالب "تم التسليم بنجاح"
        notifyCustomerOrderStage(input.orderId, "delivered").catch(() => {});
      }
      return { success: true };
    }),

  // للعميل: الأصناف التي استفاد منها اليوم من عرض/شرائح — لعرض تنبيه القيد اليومي في السلة
  promoStatus: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt < new Date()
      ) {
        return { usedProductIds: [] as number[] };
      }
      const usedProductIds = new Set<number>();
      try {
        const todayOrders = await db.getCustomerStoreOrdersToday(
          session.userId
        );
        for (const o of todayOrders) {
          if (!o.storeItems) continue;
          try {
            const items = JSON.parse(o.storeItems) as {
              productId?: number | null;
              qty: number;
              price: number;
              salePrice?: number | null;
              lineTotal?: number;
            }[];
            for (const it of items) {
              if (it.productId == null) continue;
              const promoUsed =
                (it.salePrice != null && it.salePrice < it.price) ||
                (it.lineTotal != null &&
                  it.lineTotal < round3(it.qty * it.price));
              if (promoUsed) usedProductIds.add(it.productId);
            }
          } catch {
            // تجاهل JSON غير صالح
          }
        }
      } catch {
        // عند تعذّر الجلب لا نعرض التنبيه
      }
      return { usedProductIds: Array.from(usedProductIds) };
    }),

  // للعميل: إنشاء طلب جديد
  create: publicProcedure
    .input(
      z.object({
        token: z.string(),
        products: z.string().min(1),
        notes: z.string().optional(),
        fulfillmentType: z.enum(["delivery", "pickup"]).default("delivery"),
        // وسيلة الدفع وكوبون الخصم — لطلبات المتجر فقط
        paymentMethod: z
          .enum(["cash", "card", "benefit", "deferred"])
          .optional(),
        couponCode: z.string().max(50).optional(),
        // خيار التوصيل لطلبات المتجر: local (عنوان العميل) / paid_zone (منطقة برسوم) / pickup (استلام)
        deliveryOption: z.enum(["local", "paid_zone", "pickup"]).optional(),
        deliveryZoneId: z.number().int().positive().optional(),
        // إيصال الدفع (base64) — إجباري لوسائل الدفع التي تتطلب إيصالاً مثل البنفت
        paymentReceipt: z
          .object({
            base64: z.string().min(1).max(8_000_000),
            mimeType: z.enum([
              "image/png",
              "image/jpeg",
              "image/webp",
              "application/pdf",
            ]),
          })
          .optional(),
        // أصناف المتجر الإلكتروني (عند الطلب من تبويب المتجر)
        storeItems: z
          .array(
            z.object({
              productId: z.number().int().optional(),
              name: z.string(),
              qty: z.number().int().min(1),
	              price: z.number().min(0),
	              salePrice: z.number().min(0).nullable().optional(),
	              unitLabel: z.string().trim().max(40).optional().nullable(),
	              unitFactor: z.number().positive().max(9999999).optional(),
	              lineTotal: z.number().min(0).optional(),
            })
          )
          .optional(),
        // عنوان مخصص اختياري للطلب الحالي فقط (لا يغيّر عنوان العميل الأساسي)
        customAddress: z
          .object({
            flat: z.string().optional(),
            building: z.string().optional(),
            road: z.string().optional(),
            block: z.string().optional(),
            area: z.string().optional(),
            city: z.string().optional(),
            lat: z.number(),
            lng: z.number(),
          })
          .optional(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      // التحقق من عدم وجود طلب نشط
      const activeOrder = await db.getActiveOrderByCustomer(session.userId);
      if (activeOrder) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لديك طلب نشط بالفعل",
        });
      }
      // بناء عنوان التوصيل تلقائياً من بيانات العميل المسجلة
      const customer = await db.getCustomerById(session.userId);
      if (!customer) {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      let deliveryAddress = "استلام من المحل";
      let deliveryLat: string | undefined;
      let deliveryLng: string | undefined;
      let pickupAddress = "المحل";
      let pickupLat: string | undefined;
      let pickupLng: string | undefined;
      if (input.fulfillmentType === "delivery") {
        if (input.customAddress) {
          // عنوان مخصص لهذا الطلب فقط
          const ca = input.customAddress;
          const parts = [
            ca.flat ? `شقة ${ca.flat}` : null,
            ca.building ? `مبنى ${ca.building}` : null,
            ca.road ? `طريق ${ca.road}` : null,
            ca.block ? `مجمع ${ca.block}` : null,
            ca.area || null,
            ca.city || null,
          ].filter(Boolean);
          if (parts.length === 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "يرجى إدخال تفاصيل العنوان المخصص لهذا الطلب",
            });
          }
          deliveryAddress = parts.join("، ");
          deliveryLat = String(ca.lat);
          deliveryLng = String(ca.lng);
        } else {
          const parts = [
            customer.flat ? `شقة ${customer.flat}` : null,
            customer.building ? `مبنى ${customer.building}` : null,
            customer.road ? `طريق ${customer.road}` : null,
            customer.block ? `مجمع ${customer.block}` : null,
            customer.area || null,
            customer.city || null,
          ].filter(Boolean);
          if (
            parts.length === 0 ||
            !customer.locationLat ||
            !customer.locationLng
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                'يرجى إكمال عنوانك وتحديد موقعك من تبويب "عنواني" قبل طلب التوصيل',
            });
          }
          deliveryAddress = parts.join("، ");
          deliveryLat = String(customer.locationLat);
          deliveryLng = String(customer.locationLng);
        }
      }
      // عنوان المحل من الإعدادات (إن وُجد) يُسجل كنقطة استلام
      const storeRaw = await db.getAppSetting("store_info");
      if (storeRaw) {
        try {
          const store = JSON.parse(storeRaw) as {
            address?: string;
            lat?: number;
            lng?: number;
          };
          if (store.address) pickupAddress = store.address;
          if (store.lat != null && store.lng != null) {
            pickupLat = String(store.lat);
            pickupLng = String(store.lng);
          }
        } catch {
          // تجاهل قيمة غير صالحة
        }
      }
      // إعادة احتساب الإجمالي من قاعدة البيانات (شرائح تدريجية / سعر العرض بكمية محدودة) — لا نثق بسعر الواجهة
      let normalizedStoreItems = input.storeItems;
      // أسطر سجل استفادة العروض المعلّقة (تُدرج بعد إنشاء الطلب)
      let pendingUsageRows: {
        customerId: number;
        productId: number;
        productName: string;
        qty: number;
        basePrice: string;
        lineTotal: string;
        savedAmount: string;
        promoType: "sale" | "tiers";
      }[] = [];
      if (input.storeItems && input.storeItems.length > 0) {
        // الأصناف التي استفاد منها العميل اليوم من تسعير ترويجي (لقيد "مرة واحدة يومياً")
        const usedPromoToday = new Set<number>();
        try {
          const todayOrders = await db.getCustomerStoreOrdersToday(
            session.userId
          );
          for (const o of todayOrders) {
            if (!o.storeItems) continue;
            try {
              const items = JSON.parse(o.storeItems) as {
                productId?: number | null;
                qty: number;
                price: number;
                salePrice?: number | null;
                lineTotal?: number;
              }[];
              for (const it of items) {
                if (it.productId == null) continue;
                const promoUsed =
                  (it.salePrice != null && it.salePrice < it.price) ||
                  (it.lineTotal != null &&
                    it.lineTotal < round3(it.qty * it.price));
                if (promoUsed) usedPromoToday.add(it.productId);
              }
            } catch {
              // تجاهل JSON غير صالح
            }
          }
        } catch {
          // في حال تعذّر الجلب لا نمنع الطلب — يُطبق التسعير الاعتيادي
        }
        // بيانات سجل استفادة العروض — تُدرج بعد إنشاء الطلب
        const usageRows: {
          customerId: number;
          productId: number;
          productName: string;
          qty: number;
          basePrice: string;
          lineTotal: string;
          savedAmount: string;
          promoType: "sale" | "tiers";
        }[] = [];
        normalizedStoreItems = await Promise.all(
          input.storeItems.map(async item => {
            if (item.productId == null) return item;
            const product = await db
              .getStoreProductById(item.productId)
              .catch(() => null);
            if (!product) return item;
            const basePrice = Number(product.price);
            const baseUnitLabel = product.unitLabel?.trim() || "وحدة";
            const requestedUnitLabel = item.unitLabel?.trim() || baseUnitLabel;
            let unitFactor = 1;
            let selectedUnitPrice = basePrice;
            const isAlternativeUnit = requestedUnitLabel !== baseUnitLabel;
            if (isAlternativeUnit) {
              let conversions: Array<{ label?: string; factor?: number; price?: number | null }> = [];
              try {
                conversions = product.unitConversions ? JSON.parse(product.unitConversions) : [];
              } catch {
                conversions = [];
              }
              const conversion = conversions.find(entry => entry.label?.trim() === requestedUnitLabel);
              if (!conversion || Number(conversion.factor) <= 0) {
                throw new TRPCError({ code: "BAD_REQUEST", message: `وحدة الصنف المحددة غير متاحة للصنف "${product.name}"` });
              }
              unitFactor = Number(conversion.factor);
              selectedUnitPrice = conversion.price == null ? round3(basePrice * unitFactor) : Number(conversion.price);
            }
            // فرض الحد الأقصى للكمية المسموح بها في الطلب الواحد (لمنع استنزاف العرض)
            if (product.maxPerOrder != null && item.qty > product.maxPerOrder) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: `الحد الأقصى المسموح لصنف "${product.name}" في الطلب الواحد هو ${product.maxPerOrder}`,
              });
            }
            // قيد "مرة واحدة يومياً": إن استفاد العميل اليوم من عرض هذا الصنف تُحسب الطلبات اللاحقة بالسعر الأساسي فقط
            const promoBlockedToday =
              !!product.saleOncePerDay && usedPromoToday.has(item.productId);
            // سعر العرض ساري فقط قبل تاريخ الانتهاء وقبل نفاد كمية العرض المحددة (إن وُجدت)
            const saleRemaining =
              product.saleQuantity != null
                ? Math.max(
                    product.saleQuantity - (product.saleSoldCount ?? 0),
                    0
                  )
                : null;
            const saleActive =
              !isAlternativeUnit &&
              !promoBlockedToday &&
              product.salePrice != null &&
              (!product.saleEndsAt ||
                new Date(product.saleEndsAt).getTime() > Date.now()) &&
              (saleRemaining == null || saleRemaining > 0);
            const tiers = isAlternativeUnit || promoBlockedToday
              ? null
              : parseTiers(product.tierPrices);
            let lineTotal: number;
            if (tiers) {
              // عند بلوغ شريحة كمية، يطبق سعرها الفعلي على كامل سطر الفاتورة.
              const fallbackUnit = saleActive
                ? Number(product.salePrice)
                : basePrice;
              lineTotal = resolveQuantityTierPricing(
                tiers,
                item.qty,
                fallbackUnit
              ).total;
            } else if (saleActive) {
              // العرض يغطي الوحدات المتبقية من كمية العرض فقط، والباقي بالسعر الأصلي
              const saleUnits =
                saleRemaining == null
                  ? item.qty
                  : Math.min(item.qty, saleRemaining);
              lineTotal = round3(
                saleUnits * Number(product.salePrice) +
                  (item.qty - saleUnits) * basePrice
              );
            } else {
              lineTotal = round3(item.qty * (isAlternativeUnit ? selectedUnitPrice : basePrice));
            }
            const avgUnit = round3(lineTotal / item.qty);
            // تسجيل الاستفادة من التسعير الترويجي في سجل العروض
            const fullBase = round3(item.qty * (isAlternativeUnit ? selectedUnitPrice : basePrice));
            if (lineTotal < fullBase) {
              usageRows.push({
                customerId: session.userId,
                productId: item.productId,
                productName: product.name,
                qty: item.qty,
                basePrice: String(basePrice),
                lineTotal: String(lineTotal),
                savedAmount: String(round3(fullBase - lineTotal)),
                promoType: tiers ? "tiers" : "sale",
              });
            }
            return {
              ...item,
              price: isAlternativeUnit ? selectedUnitPrice : basePrice,
              salePrice: avgUnit !== basePrice ? avgUnit : null,
              unitLabel: requestedUnitLabel,
              unitFactor,
              lineTotal,
              taxCategory: product.taxCategory ?? "vat",
              taxType: product.taxType ?? "inclusive",
            };
          })
        );
        pendingUsageRows = usageRows;
      }
      const isStoreOrderPre = !!(
        normalizedStoreItems && normalizedStoreItems.length > 0
      );
      // رقم الطلب يُولَّد بعد معرفة نوعه: طلبات المتجر لها تسلسل ST- مستقل
      const orderNumber = await generateOrderNumber({
        isStore: isStoreOrderPre,
      });
      // ==== خيار التوصيل ووسيلة الدفع (طلبات المتجر) ====
      // local = عنوان العميل بدون رسوم منطقة | paid_zone = توصيل عبر المناديب برسوم منطقة | pickup = استلام من المحل
      const deliveryOption: "local" | "paid_zone" | "pickup" | null =
        isStoreOrderPre
          ? (input.deliveryOption ??
            (input.fulfillmentType === "pickup" ? "pickup" : "local"))
          : null;
      let deliveryZoneRow: Awaited<
        ReturnType<typeof db.getDeliveryZoneById>
      > | null = null;
      if (isStoreOrderPre && deliveryOption === "paid_zone") {
        if (input.deliveryZoneId == null) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "يرجى اختيار منطقة التوصيل",
          });
        }
        deliveryZoneRow = await db.getDeliveryZoneById(input.deliveryZoneId);
        if (!deliveryZoneRow || !deliveryZoneRow.isActive) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "منطقة التوصيل غير متاحة",
          });
        }
      }
      // التحقق من تفعيل خيار التوصيل ووسيلة الدفع من إعدادات الإدارة
      let paymentConfig:
        | Awaited<ReturnType<typeof readPaymentMethodsConfig>>[number]
        | null = null;
      if (isStoreOrderPre) {
        const optionsCfg = await readDeliveryOptionsConfig();
        const optCfg = optionsCfg.find(o => o.code === deliveryOption);
        if (!optCfg || !optCfg.enabled) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "وسيلة التوصيل المختارة غير متاحة حالياً",
          });
        }
        if (!input.paymentMethod) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "يرجى اختيار وسيلة الدفع",
          });
        }
        const methodsCfg = await readPaymentMethodsConfig();
        paymentConfig =
          methodsCfg.find(m => m.code === input.paymentMethod) ?? null;
        if (!paymentConfig || !paymentConfig.enabled) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "وسيلة الدفع المختارة غير متاحة حالياً",
          });
        }
        if (input.paymentMethod === "card") {
          const tapAvailability = getPublicTapCheckoutAvailability(
            await readElectronicPaymentProvidersConfig()
          );
          if (!tapAvailability.tapHostedCheckoutAvailable) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: "الدفع بالبطاقة غير متاح حالياً.",
            });
          }
        }
        if (paymentConfig.requiresReceipt && !input.paymentReceipt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "يرجى رفع صورة أو ملف إيصال الدفع لإتمام الطلب",
          });
        }
      }
      // رفع إيصال الدفع إلى التخزين (S3) قبل إنشاء الطلب
      let paymentReceiptUrl: string | null = null;
      if (isStoreOrderPre && input.paymentReceipt) {
        const buffer = Buffer.from(input.paymentReceipt.base64, "base64");
        if (buffer.length > 5 * 1024 * 1024) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "حجم ملف الإيصال يتجاوز 5 ميغابايت",
          });
        }
        const ext =
          input.paymentReceipt.mimeType === "image/png"
            ? "png"
            : input.paymentReceipt.mimeType === "image/jpeg"
              ? "jpg"
              : input.paymentReceipt.mimeType === "image/webp"
                ? "webp"
                : "pdf";
        const fileKey = `payment-receipts/receipt-${session.userId}-${Date.now()}.${ext}`;
        const uploaded = await storagePut(
          fileKey,
          buffer,
          input.paymentReceipt.mimeType
        );
        paymentReceiptUrl = uploaded.url;
      }
      // طلب البطاقة يظل بانتظار الاعتماد دائماً؛ لا يصبح متاحاً للمندوبين قبل Webhook موثّق ثم اعتماد الإدارة.
      const approvalStatus: "not_required" | "pending" =
        isStoreOrderPre &&
        (paymentConfig?.requiresApproval || input.paymentMethod === "card")
          ? "pending"
          : "not_required";
      // ==== الإجماليات + كوبون الخصم (طلبات المتجر فقط) ====
      let subtotalNum = 0;
      let deliveryFeeNum = 0;
      let couponDiscountNum = 0;
      let appliedCoupon: Awaited<ReturnType<typeof db.getCouponByCode>> = null;
      let grandTotalNum: number | null = null;
      if (isStoreOrderPre) {
        subtotalNum = round3(
          normalizedStoreItems!.reduce(
            (s, i) => s + (i.lineTotal ?? (i.salePrice ?? i.price) * i.qty),
            0
          )
        );
        if (deliveryOption === "paid_zone" && deliveryZoneRow) {
          // رسوم منطقة التوصيل المختارة (مناديب التوصيل)
          deliveryFeeNum = round3(Number(deliveryZoneRow.fee));
        } else if (deliveryOption === "local") {
          const feeRaw = await db
            .getAppSetting("store_delivery_fee")
            .catch(() => null);
          deliveryFeeNum =
            feeRaw != null && feeRaw !== "" && !isNaN(Number(feeRaw))
              ? round3(Number(feeRaw))
              : 0;
        }
        if (input.couponCode && input.couponCode.trim()) {
          const coupon = await db.getCouponByCode(input.couponCode);
          const validation = await validateCouponForCustomer(
            coupon,
            session.userId,
            subtotalNum
          );
          if (!validation.ok) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: validation.reason,
            });
          }
          appliedCoupon = coupon;
          couponDiscountNum = validation.discount;
        }
        grandTotalNum = round3(
          Math.max(subtotalNum + deliveryFeeNum - couponDiscountNum, 0)
        );
      }
      const id = await db.createOrder({
        orderNumber,
        customerId: session.userId,
        products: input.products,
        deliveryAddress,
        pickupAddress,
        notes: input.notes,
        deliveryLat,
        deliveryLng,
        pickupLat,
        pickupLng,
        fulfillmentType: input.fulfillmentType,
        paymentMethod: isStoreOrderPre
          ? (input.paymentMethod ?? "cash")
          : undefined,
        deliveryOption: deliveryOption ?? undefined,
        deliveryZoneId: deliveryZoneRow ? deliveryZoneRow.id : undefined,
        deliveryZoneName: deliveryZoneRow ? deliveryZoneRow.name : undefined,
        paymentReceiptUrl: paymentReceiptUrl ?? undefined,
        approvalStatus,
        subtotal: isStoreOrderPre ? String(subtotalNum) : undefined,
        deliveryFee: isStoreOrderPre ? String(deliveryFeeNum) : undefined,
        couponCode: appliedCoupon ? appliedCoupon.code : undefined,
        couponDiscount: appliedCoupon ? String(couponDiscountNum) : undefined,
        grandTotal: grandTotalNum != null ? String(grandTotalNum) : undefined,
        storeItems:
          normalizedStoreItems && normalizedStoreItems.length > 0
            ? JSON.stringify(normalizedStoreItems)
            : null,
      });
      const isStoreOrder = !!(
        normalizedStoreItems && normalizedStoreItems.length > 0
      );
      // تسجيل استخدام الكوبون
      if (appliedCoupon) {
        await db
          .logCouponUsage({
            couponId: appliedCoupon.id,
            couponCode: appliedCoupon.code,
            customerId: session.userId,
            orderId: id as number,
            orderNumber,
            discountAmount: String(couponDiscountNum),
          })
          .catch(() => {});
      }
      // خصم المخزون تلقائياً لأصناف المتجر ذات الكمية المحددة
      if (isStoreOrder) {
        await db
          .decrementStoreStock(
            normalizedStoreItems!
              .filter(i => i.productId != null)
              .map(i => ({
                productId: i.productId!,
                qty: i.qty,
                unitFactor: i.unitFactor ?? 1,
                unitLabel: i.unitLabel,
              })),
            { referenceType: "store_order", referenceId: id as number }
          )
          .catch(() => {});
        // زيادة عداد المباع من كمية العرض للأصناف ذات العرض محدود الكمية
        // (فقط للأسطر التي استفادت فعلاً من تسعير مخفّض — لا تُحتسب أسطر السعر الأساسي)
        await db
          .incrementSaleSoldCount(
            normalizedStoreItems!
              .filter(
                i =>
                  i.productId != null &&
                  ((i.salePrice != null && i.salePrice < i.price) ||
                    (i.lineTotal != null &&
                      i.lineTotal < round3(i.qty * i.price)))
              )
              .map(i => ({ productId: i.productId!, qty: i.qty }))
          )
          .catch(() => {});
        // تسجيل استفادة العميل من العروض في سجل الاستفادة (للتقرير الإداري)
        if (pendingUsageRows.length > 0) {
          await db
            .logSaleUsage(
              pendingUsageRows.map(r => ({
                ...r,
                orderId: id as number,
                orderNumber,
              }))
            )
            .catch(() => {});
        }
      }
      const storeTotal = isStoreOrder
        ? (grandTotalNum ?? subtotalNum).toFixed(3)
        : null;
      // توليد فاتورة PDF وإرسالها للعميل عبر واتساب — في الخلفية دون تعطيل الاستجابة
      if (isStoreOrder) {
        generateAndSendInvoice({
          orderId: id as number,
          orderNumber,
          customerName: customer.name,
          customerPhone: customer.phone,
          deliveryAddress,
          fulfillmentType: input.fulfillmentType,
          paymentMethod: input.paymentMethod ?? "cash",
          items: normalizedStoreItems!.map(i => ({
            name: i.name,
            qty: i.qty,
            unitPrice: i.salePrice ?? i.price,
            lineTotal: i.lineTotal ?? round3((i.salePrice ?? i.price) * i.qty),
          })),
          subtotal: subtotalNum,
          deliveryFee: deliveryFeeNum,
          couponCode: appliedCoupon?.code ?? null,
          couponDiscount: couponDiscountNum,
          grandTotal: grandTotalNum ?? subtotalNum,
          notes: input.notes ?? null,
        }).catch(err => console.warn("[Invoice] generation failed:", err));
      }
      // إنشاء إشعار للإدارة والمندوبين
      const needsApproval = approvalStatus === "pending";
      await db.createNotification({
        targetType: "admin",
        orderId: id as number,
        title: needsApproval
          ? "طلب بانتظار موافقة الإدارة"
          : isStoreOrder
            ? "طلب متجر جديد"
            : input.fulfillmentType === "pickup"
              ? "طلب جديد (استلام من المحل)"
              : "طلب جديد",
        body: isStoreOrder
          ? `${needsApproval ? "بانتظار الموافقة — " : ""}طلب متجر #${orderNumber} — ${normalizedStoreItems!.length} صنف بإجمالي ${storeTotal} د.ب — ${deliveryAddress}`
          : `طلب جديد #${orderNumber} - ${deliveryAddress}`,
      });
      // الطلب المعلّق بانتظار الموافقة أو المخصص للاستلام من المحل لا يُعلن للمناديب
      const notifyDrivers =
        !needsApproval && input.fulfillmentType !== "pickup";
      if (notifyDrivers) {
        await db.createNotification({
          targetType: "driver",
          orderId: id as number,
          title: "طلب جديد متاح",
          body: `طلب جديد #${orderNumber} - ${deliveryAddress}`,
        });
      }
      const newOrderPushTitle = needsApproval
        ? "⏳ طلب بانتظار موافقة الإدارة"
        : isStoreOrder
          ? "🛒 طلب متجر جديد"
          : input.fulfillmentType === "pickup"
            ? "طلب جديد (استلام من المحل)"
            : "طلب جديد";
      push
        .sendPushToAllAdmins({
          title: newOrderPushTitle,
          body: isStoreOrder
            ? `${needsApproval ? "بانتظار الموافقة — " : ""}طلب متجر #${orderNumber} — ${normalizedStoreItems!.length} صنف بإجمالي ${storeTotal} د.ب — ${deliveryAddress}`
            : `طلب جديد #${orderNumber} - ${deliveryAddress}`,
          url: "/orders",
          tag: `order-${id}`,
          kind: "order",
        })
        .catch(() => {});
      if (notifyDrivers) kickDriverAlerts();
      return { id, orderNumber, approvalStatus, needsApproval };
    }),

  // ==================== الموافقة الإدارية على الطلبات ====================
  /** إدارة: الطلبات المعلّقة بانتظار الموافقة (مع بيانات العميل والإيصال) */
  pendingApprovals: adminSessionProcedure.query(async () => {
    return db.getPendingApprovalOrders();
  }),
  /** إدارة: عدد الطلبات المعلّقة (لشارة التنبيه) */
  pendingApprovalsCount: adminSessionProcedure.query(async () => {
    const count = await db.countPendingApprovalOrders();
    return { count };
  }),
  /** إدارة: الموافقة على طلب معلّق — يصبح متاحاً للمناديب */
  approveOrder: adminSessionProcedure
    .input(z.object({ orderId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const order = await db.getOrderById(input.orderId);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (order.approvalStatus !== "pending") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "هذا الطلب لا ينتظر موافقة",
        });
      }
      // لا يكفي الرجوع من صفحة Tap أو وجود محاولة دفع: يلزم Webhook موثّق بـ CAPTURED
      // قبل إتاحة طلب البطاقة للمندوبين عبر اعتماد الإدارة.
      if (order.paymentMethod === "card") {
        const tapAttempt = await db.getLatestTapPaymentAttemptForOrder(
          order.id
        );
        if (
          !tapAttempt ||
          !tapAttempt.webhookVerified ||
          tapAttempt.status !== "captured"
        ) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "لا يمكن اعتماد طلب البطاقة قبل تأكيد الدفع من Tap.",
          });
        }
      }
      const admin = (ctx as { admin: { id: number; name?: string | null } })
        .admin;
      await db.approveOrder(input.orderId, admin.id);
      // إعلام العميل والمناديب بعد الموافقة
      await db
        .createNotification({
          targetType: "customer",
          targetId: order.customerId,
          orderId: order.id,
          title: "تمت الموافقة على طلبك",
          body: `تمت الموافقة على طلبك #${order.orderNumber} وجارٍ تجهيزه`,
        })
        .catch(() => {});
      // رسالة واتساب تلقائية للعميل بالموافقة (لا تعطّل العملية عند الفشل)
      const approvedCustomer = await db
        .getCustomerById(order.customerId)
        .catch(() => null);
      if (approvedCustomer?.phone) {
        const { template, enabled } = await readWaTemplate("approved").catch(
          () => ({
            template: DEFAULT_WA_APPROVED_TEMPLATE,
            enabled: true,
          })
        );
        if (enabled) {
          const message = renderWaTemplate(template, {
            customerName: approvedCustomer.name,
            orderNumber: order.orderNumber,
            total:
              order.grandTotal != null
                ? `${Number(order.grandTotal).toFixed(3)} د.ب`
                : "",
            zone: order.deliveryZoneName ?? "",
            paymentMethod: order.paymentMethod ?? "",
          });
          if (message) {
            wa.trySendWhatsAppMessage(
              approvedCustomer.phone,
              message,
              "order_approved"
            ).catch(() => {});
          }
        }
      }
      if (order.fulfillmentType !== "pickup") {
        await db
          .createNotification({
            targetType: "driver",
            orderId: order.id,
            title: "طلب جديد متاح",
            body: `طلب جديد #${order.orderNumber} - ${order.deliveryAddress}`,
          })
          .catch(() => {});
        kickDriverAlerts();
      }
      return { success: true };
    }),
  /** إدارة: رفض طلب معلّق مع سبب — يُلغى الطلب */
  rejectOrder: adminSessionProcedure
    .input(
      z.object({ orderId: z.number(), reason: z.string().min(1).max(300) })
    )
    .mutation(async ({ ctx, input }) => {
      const order = await db.getOrderById(input.orderId);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (order.approvalStatus !== "pending") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "هذا الطلب لا ينتظر موافقة",
        });
      }
      const admin = (ctx as { admin: { id: number } }).admin;
      await db.rejectOrder(input.orderId, admin.id, input.reason.trim());
      await db
        .createNotification({
          targetType: "customer",
          targetId: order.customerId,
          orderId: order.id,
          title: "تم رفض طلبك",
          body: `تم رفض الطلب #${order.orderNumber}: ${input.reason.trim()}`,
        })
        .catch(() => {});
      // رسالة واتساب تلقائية للعميل بالرفض مع توضيح السبب
      const rejectedCustomer = await db
        .getCustomerById(order.customerId)
        .catch(() => null);
      if (rejectedCustomer?.phone) {
        const { template, enabled } = await readWaTemplate("rejected").catch(
          () => ({
            template: DEFAULT_WA_REJECTED_TEMPLATE,
            enabled: true,
          })
        );
        if (enabled) {
          const message = renderWaTemplate(template, {
            customerName: rejectedCustomer.name,
            orderNumber: order.orderNumber,
            total:
              order.grandTotal != null
                ? `${Number(order.grandTotal).toFixed(3)} د.ب`
                : "",
            reason: input.reason.trim(),
            zone: order.deliveryZoneName ?? "",
            paymentMethod: order.paymentMethod ?? "",
          });
          if (message) {
            wa.trySendWhatsAppMessage(
              rejectedCustomer.phone,
              message,
              "order_rejected"
            ).catch(() => {});
          }
        }
      }
      return { success: true };
    }),

  // للعميل: طلبه الحالي
  customerActiveOrder: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") return null;
      const order = await db.getActiveOrderByCustomer(session.userId);
      if (!order) return null;
      const driver = order.driverId
        ? await db.getDriverById(order.driverId)
        : null;
      const driverRating = order.driverId
        ? await db.getDriverRatingSummary(order.driverId)
        : { average: null, count: 0 };
      return {
        ...order,
        driverName: driver?.name ?? null,
        driverPhone: driver?.phone ?? null,
        driverLat: driver?.currentLat ?? null,
        driverLng: driver?.currentLng ?? null,
        driverRatingAverage: driverRating.average,
        driverRatingCount: driverRating.count,
      };
    }),

  // للعميل: تاريخ طلباته
  myHistory: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") return [];
      return db.getOrdersByCustomerDetailed(session.userId);
    }),

  // للعميل: إلغاء طلبه (فقط بحالة new قبل قبول أي مندوب)
  customerCancel: publicProcedure
    .input(z.object({ token: z.string(), orderId: z.number() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const order = await db.getOrderById(input.orderId);
      if (!order || order.customerId !== session.userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      }
      if (order.status !== "new" || order.driverId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن إلغاء الطلب بعد قبوله من مندوب",
        });
      }
      await db.updateOrderStatus(input.orderId, "cancelled");
      await db.createNotification({
        targetType: "admin",
        orderId: order.id,
        title: "تم إلغاء طلب",
        body: `قام العميل بإلغاء الطلب #${order.orderNumber}`,
      });
      push
        .sendPushToAllAdmins({
          title: "تم إلغاء طلب",
          body: `قام العميل بإلغاء الطلب #${order.orderNumber}`,
          url: "/orders",
          tag: `order-${order.id}`,
          kind: "order",
        })
        .catch(() => {});
      return { success: true };
    }),
});

// ==================== NOTIFICATIONS ROUTER ====================
const notificationsRouter = router({
  listAdmin: adminSessionProcedure.query(async () => {
    return db.getNotificationsForAdmin(50);
  }),
  smartAlertHistory: adminSessionProcedure.query(async () => {
    return db.getSmartAlertHistory(50);
  }),
  recordSmartAlert: adminSessionProcedure
    .input(z.object({ alertKey: z.string().min(1).max(80), title: z.string().min(1).max(255), description: z.string().min(1) }))
    .mutation(async ({ input }) => {
      return db.recordSmartAlert(input);
    }),
  updateSmartAlert: adminSessionProcedure
    .input(z.object({ alertKey: z.string().min(1).max(80), status: z.enum(["in_progress", "resolved", "dismissed"]), actionType: z.string().max(80).optional() }))
    .mutation(async ({ input }) => {
      await db.updateSmartAlertStatus(input.alertKey, input.status, input.actionType);
      return { success: true };
    }),
  markRead: adminSessionProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await db.markNotificationRead(input.id);
      return { success: true };
    }),
  // إشعارات المندوب (تعليمات الإدارة والمشرفين وغيرها) — توثيق برمز الجلسة
  listForDriver: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "جلسة غير صالحة",
        });
      }
      return db.getNotificationsForDriver(session.userId, 30);
    }),
  listForCustomer: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "جلسة غير صالحة" });
      }
      return db.getNotificationsForCustomer(session.userId, 30);
    }),
  customerMarkRead: publicProcedure
    .input(z.object({ token: z.string(), id: z.number() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "جلسة غير صالحة" });
      }
      const ok = await db.markCustomerNotificationRead(input.id, session.userId);
      if (!ok) throw new TRPCError({ code: "NOT_FOUND", message: "الإشعار غير موجود" });
      return { success: true };
    }),
  // تسجيل قراءة المندوب لإشعار (يُحدّث readAt لعرضه للمشرف)
  driverMarkRead: publicProcedure
    .input(z.object({ token: z.string(), id: z.number() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "جلسة غير صالحة",
        });
      }
      const ok = await db.markDriverNotificationRead(input.id, session.userId);
      if (!ok)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "الإشعار غير موجود",
        });
      return { success: true };
    }),
  // رد سريع من المندوب على إشعار تعليمات (يسجل القراءة ضمنياً)
  replyToNotification: publicProcedure
    .input(
      z.object({
        token: z.string(),
        id: z.number(),
        reply: z.string().min(1).max(500),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "driver") {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "جلسة غير صالحة",
        });
      }
      const ok = await db.saveDriverNotificationReply(
        input.id,
        session.userId,
        input.reply.trim()
      );
      if (!ok)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "الإشعار غير موجود",
        });
      return { success: true };
    }),
  // سجل التعليمات المرسلة للمناديب مع حالة القراءة (لوحة الإدارة)
  instructionsLog: adminSessionProcedure.query(async () => {
    const rows = await db.getInstructionNotifications(50);
    const allDrivers = await db.getAllDrivers();
    return rows.map(n => ({
      id: n.id,
      driverId: n.targetId,
      driverName: allDrivers.find(d => d.id === n.targetId)?.name ?? "-",
      title: n.title,
      body: n.body,
      isRead: n.isRead,
      readAt: n.readAt,
      reply: n.reply,
      repliedAt: n.repliedAt,
      createdAt: n.createdAt,
    }));
  }),
  // سجل التعليمات لمشرف المناديب (بوابة المندوب) — يعرض تعليماته هو فقط
  supervisorInstructionsLog: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const rows = await db.getInstructionNotifications(100);
      const allDrivers = await db.getAllDrivers();
      return rows
        .filter(n => n.title.includes(supervisor.name))
        .slice(0, 50)
        .map(n => ({
          id: n.id,
          driverId: n.targetId,
          driverName: allDrivers.find(d => d.id === n.targetId)?.name ?? "-",
          body: n.body,
          isRead: n.isRead,
          readAt: n.readAt,
          reply: n.reply,
          repliedAt: n.repliedAt,
          createdAt: n.createdAt,
        }));
    }),
});

// ==================== CHAT ROUTER (محادثة مستمرة إدارة/مشرف ↔ مندوب) ====================
async function requireDriverSession(token: string) {
  const session = await db.getSession(token);
  if (!session || session.userType !== "driver") {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "جلسة غير صالحة" });
  }
  return session;
}

const chatRouter = router({
  // --- طرف الإدارة (جلسة إدارة) ---
  adminSend: adminSessionProcedure
    .input(
      z.object({ driverId: z.number(), body: z.string().min(1).max(1000) })
    )
    .mutation(async ({ input }) => {
      const target = await db.getDriverById(input.driverId);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      await db.createConversationMessage({
        driverId: input.driverId,
        senderType: "admin",
        senderId: null,
        senderName: "الإدارة",
        body: input.body.trim(),
      });
      push
        .sendPushToUser("driver", input.driverId, {
          title: "رسالة جديدة من الإدارة",
          body: input.body.trim().slice(0, 120),
          url: "/driver",
          tag: `chat-${input.driverId}`,
          kind: "message",
        })
        .catch(() => {});
      return { success: true };
    }),
  adminMessages: adminSessionProcedure
    .input(z.object({ driverId: z.number(), markRead: z.boolean().optional() }))
    .query(async ({ input }) => {
      const msgs = await db.getConversationMessages(input.driverId, 100);
      if (input.markRead)
        await db.markConversationRead(input.driverId, "staff");
      return msgs;
    }),
  adminMarkRead: adminSessionProcedure
    .input(z.object({ driverId: z.number() }))
    .mutation(async ({ input }) => {
      await db.markConversationRead(input.driverId, "staff");
      return { success: true };
    }),
  adminSummaries: adminSessionProcedure.query(async () => {
    return db.getConversationSummaries();
  }),
  // --- طرف المشرف (توكن مندوب مشرف) ---
  supervisorSend: publicProcedure
    .input(
      z.object({
        token: z.string(),
        driverId: z.number(),
        body: z.string().min(1).max(1000),
      })
    )
    .mutation(async ({ input }) => {
      const supervisor = await requireSupervisor(input.token);
      const target = await db.getDriverById(input.driverId);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المندوب غير موجود",
        });
      await db.createConversationMessage({
        driverId: input.driverId,
        senderType: "supervisor",
        senderId: supervisor.id,
        senderName: supervisor.name,
        body: input.body.trim(),
      });
      push
        .sendPushToUser("driver", input.driverId, {
          title: `رسالة جديدة من المشرف ${supervisor.name}`,
          body: input.body.trim().slice(0, 120),
          url: "/driver",
          tag: `chat-${input.driverId}`,
          kind: "message",
        })
        .catch(() => {});
      return { success: true };
    }),
  supervisorMessages: publicProcedure
    .input(
      z.object({
        token: z.string(),
        driverId: z.number(),
        markRead: z.boolean().optional(),
      })
    )
    .query(async ({ input }) => {
      await requireSupervisor(input.token);
      const msgs = await db.getConversationMessages(input.driverId, 100);
      if (input.markRead)
        await db.markConversationRead(input.driverId, "staff");
      return msgs;
    }),
  supervisorSummaries: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      await requireSupervisor(input.token);
      return db.getConversationSummaries();
    }),
  // --- طرف المندوب (توكن مندوب) ---
  driverMessages: publicProcedure
    .input(z.object({ token: z.string(), markRead: z.boolean().optional() }))
    .query(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const msgs = await db.getConversationMessages(session.userId, 100);
      if (input.markRead)
        await db.markConversationRead(session.userId, "driver");
      return msgs;
    }),
  driverSend: publicProcedure
    .input(z.object({ token: z.string(), body: z.string().min(1).max(1000) }))
    .mutation(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const driver = await db.getDriverById(session.userId);
      await db.createConversationMessage({
        driverId: session.userId,
        senderType: "driver",
        senderId: session.userId,
        senderName: driver?.name ?? null,
        body: input.body.trim(),
      });
      // إشعار الإدارة وجميع المشرفين المشتركين برسالة المندوب
      const driverMsgPayload = {
        title: `رسالة جديدة من المندوب ${driver?.name ?? ""}`.trim(),
        body: input.body.trim().slice(0, 120),
        url: "/supervision",
        tag: `chat-${session.userId}`,
        kind: "message" as const,
      };
      push.sendPushToAllAdmins(driverMsgPayload).catch(() => {});
      db.getAllDrivers()
        .then(all => {
          const supervisorIds = all
            .filter(d => d.isSupervisor && d.id !== session.userId)
            .map(d => d.id);
          if (supervisorIds.length > 0) {
            return push.sendPushToDrivers(driverMsgPayload, supervisorIds);
          }
        })
        .catch(() => {});
      return { success: true };
    }),
  driverMarkRead: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      await db.markConversationRead(session.userId, "driver");
      return { success: true };
    }),
  driverUnreadCount: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      return { count: await db.countUnreadForDriver(session.userId) };
    }),
});

// ==================== CUSTOMERS ROUTER ====================
const customerAdminAttachmentSchema = z.object({
  key: z.string().trim().min(1).max(500),
  url: z.string().trim().startsWith("/manus-storage/").max(600),
  name: z.string().trim().min(1).max(180),
  type: z.string().trim().min(1).max(120),
  size: z
    .number()
    .int()
    .nonnegative()
    .max(5 * 1024 * 1024),
});

const customerAdminProfileSchema = z.object({
  company: z.string().trim().max(200).default(""),
  branch: z.string().trim().max(160).default(""),
  driver: z.string().trim().max(160).default(""),
  salesRep: z.string().trim().max(160).default(""),
  showInWarehouses: z.boolean().default(true),
  showInPurchases: z.boolean().default(false),
  deferredEnabled: z.boolean().default(false),
  posEnabled: z.boolean().default(true),
  rewardPointsEnabled: z.boolean().default(true),
  email: z.string().trim().max(254).default(""),
  taxNumber: z.string().trim().max(120).default(""),
  commercialRegistration: z.string().trim().max(120).default(""),
  nationalId: z.string().trim().max(120).default(""),
  customerGroup: z.string().trim().max(120).default("General"),
  priceGroup: z.string().trim().max(120).default("Default"),
  postalCode: z.string().trim().max(32).default(""),
  deliveryAddress: z.string().trim().max(600).default(""),
  customFields: z.array(z.string().trim().max(1000)).max(6).default([]),
  attachments: z.array(customerAdminAttachmentSchema).max(10).default([]),
});

const customerAdminProfileSnapshotSchema = z.object({
  name: z.string().trim().min(2).max(180),
  phone: z.string().trim().min(8).max(32),
  country: z.string().trim().min(1).max(80),
  city: z.string().trim().max(120),
  area: z.string().trim().max(120),
  block: z.string().trim().max(60),
  road: z.string().trim().max(80),
  building: z.string().trim().max(80),
  flat: z.string().trim().max(80),
  locationLat: z.coerce.number().finite(),
  locationLng: z.coerce.number().finite(),
  profile: customerAdminProfileSchema,
});

const customerAdminProfileAuditBaseFields = [
  ["name", "اسم العميل"],
  ["phone", "رقم الهاتف"],
  ["country", "البلد"],
  ["city", "المدينة"],
  ["area", "المنطقة"],
  ["block", "الحي / المجمع"],
  ["road", "الطريق"],
  ["building", "المبنى"],
  ["flat", "الشقة"],
  ["locationLat", "خط العرض"],
  ["locationLng", "خط الطول"],
] as const;

const customerAdminProfileAuditProfileFields = [
  ["company", "الشركة"],
  ["branch", "الفرع"],
  ["driver", "المندوب"],
  ["salesRep", "مندوب المبيعات"],
  ["showInWarehouses", "الظهور في المخازن"],
  ["showInPurchases", "الظهور في المشتريات"],
  ["deferredEnabled", "حساب الدفع الآجل"],
  ["posEnabled", "تفعيل نقطة البيع"],
  ["rewardPointsEnabled", "تفعيل نقاط المكافآت"],
  ["email", "البريد الإلكتروني"],
  ["taxNumber", "الرقم الضريبي"],
  ["commercialRegistration", "السجل التجاري"],
  ["nationalId", "الرقم الوطني"],
  ["customerGroup", "مجموعة العملاء"],
  ["priceGroup", "مجموعة الأسعار"],
  ["postalCode", "الرمز البريدي"],
  ["deliveryAddress", "عنوان التوصيل"],
  ["customFields", "الحقول المخصصة"],
  ["attachments", "المرفقات"],
] as const;

function parseCustomerAdminProfile(raw: string | null) {
  if (!raw) return {} as Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {} as Record<string, unknown>;
  }
}

/** إرسال قالب الترحيب للعميل الجديد دون تعطيل إنشاء الحساب عند فشل الخدمة. */
export async function notifyNewCustomerWelcome(customer: {
  name: string;
  phone: string;
  preferredLanguage?: "ar" | "en" | null;
}): Promise<{ sent: boolean; reason?: string }> {
  try {
    const kind: WaTemplateKind = customer.preferredLanguage === "en" ? "welcomeEn" : "welcome";
    const { template, enabled } = await readWaTemplate(kind);
    if (!enabled) return { sent: false, reason: "disabled" };
    const message = renderWaTemplate(template, { customerName: customer.name });
    if (!message) return { sent: false, reason: "empty_message" };
    const sent = await wa.trySendWhatsAppMessage(customer.phone, message, "customer_welcome");
    return { sent, reason: sent ? undefined : "send_failed" };
  } catch (error) {
    console.error("[WA] notifyNewCustomerWelcome failed", error);
    return { sent: false, reason: "service_error" };
  }
}

/** إرسال ملخص نقاط الفاتورة بعد نجاح حفظها دون تعطيل عملية البيع عند تعذر واتساب. */
export async function notifyPosRewardWhatsApp(input: {
  customer: {
    name: string;
    phone: string;
    preferredLanguage?: "ar" | "en" | null;
  };
  invoiceNumber: string;
  earnedPoints: number;
  pointsBalance: number;
}): Promise<{ sent: boolean; reason?: string }> {
  try {
    const kind: WaTemplateKind = input.customer.preferredLanguage === "en" ? "rewardEn" : "reward";
    const { template, enabled } = await readWaTemplate(kind);
    if (!enabled) return { sent: false, reason: "disabled" };
    const message = renderWaTemplate(template, {
      customerName: input.customer.name,
      invoiceNumber: input.invoiceNumber,
      earnedPoints: input.earnedPoints,
      pointsBalance: input.pointsBalance,
    });
    if (!message) return { sent: false, reason: "empty_message" };
    const sent = await wa.trySendWhatsAppMessage(input.customer.phone, message, "pos_reward_points");
    return { sent, reason: sent ? undefined : "send_failed" };
  } catch (error) {
    console.error("[WA] notifyPosRewardWhatsApp failed", error);
    return { sent: false, reason: "service_error" };
  }
}

const customersRouter = router({
  // قائمة جميع العملاء مع عدد الطلبات (للوحة الإدارة)
  list: adminSessionProcedure.query(async () => {
    return db.listAllCustomers();
  }),
  // طلبات استرجاع كلمة المرور المعلقة (رمز ساري المفعول) لعرضها في لوحة الإدارة
  pendingPasswordResets: adminSessionProcedure.query(async () => {
    return db.listPendingPasswordResets();
  }),
  // إلغاء طلب استرجاع معلق
  cancelPasswordReset: adminSessionProcedure
    .input(z.object({ customerId: z.number() }))
    .mutation(async ({ input }) => {
      await db.clearCustomerResetCode(input.customerId);
      return { success: true };
    }),
  // إنشاء عميل جديد من لوحة الإدارة (يُستخدم من نافذة "طلب جديد")
  adminCreate: adminSessionProcedure
    .input(
      z.object({
        name: z.string().min(2),
        phone: z.string().min(8),
        preferredLanguage: z.enum(["ar", "en"]).default("ar"),
        // يبقى اختيارياً على مستوى الإجراء لأن هذا الإجراء يخدم نماذج إدارية قديمة؛
        // نافذة إنشاء العميل من شاشة الدفع تفرضه قبل الإرسال.
        nationalId: z.string().trim().max(120).optional(),
        password: z.string().min(6).optional(),
        country: z.string().min(1),
        city: z.string().min(1),
        flat: z.string().min(1),
        building: z.string().min(1),
        road: z.string().min(1),
        block: z.string().min(1),
        area: z.string().min(1),
        locationLat: z.number(),
        locationLng: z.number(),
        hasDeferredAccount: z.boolean().optional(),
        deferredBalance: z.coerce
          .number()
          .finite()
          .min(-999999999.999)
          .max(999999999.999)
          .optional(),
        deferredCreditLimit: z.coerce
          .number()
          .finite()
          .min(0)
          .max(999999999.999)
          .optional(),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مسجل مسبقاً",
        });
      }
      // نحترم كلمة المرور إن أدخلها الموظف، وإلا تُولَّد عشوائية ويعيّنها العميل أو الإدارة لاحقاً
      const passwordHash = await bcrypt.hash(input.password ?? nanoid(24), 10);
      const id = await db.createCustomer({
        name: input.name,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage,
        passwordHash,
        country: input.country,
        city: input.city,
        flat: input.flat,
        building: input.building,
        road: input.road,
        block: input.block,
        area: input.area,
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
        hasDeferredAccount: input.hasDeferredAccount ?? false,
        deferredBalance: (input.deferredBalance ?? 0).toFixed(3),
        deferredCreditLimit: (input.deferredCreditLimit ?? 0).toFixed(3),
        adminProfile: JSON.stringify({ nationalId: input.nationalId || "", source: input.nationalId ? "mpos-payment" : "admin", createdFromPayment: Boolean(input.nationalId) }),
      });
      // لا نعطل إنشاء الحساب إذا كانت خدمة واتساب غير متصلة أو غير مهيأة.
      void notifyNewCustomerWelcome({ name: input.name, phone: input.phone, preferredLanguage: input.preferredLanguage });
      return { id: id as number, name: input.name, phone: input.phone };
    }),
  // تعديل بيانات العميل من لوحة الإدارة
  update: adminSessionProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(2),
        phone: z.string().min(8),
        preferredLanguage: z.enum(["ar", "en"]).default("ar"),
        country: z.string().min(1),
        city: z.string().min(1),
        flat: z.string().min(1),
        building: z.string().min(1),
        road: z.string().min(1),
        block: z.string().min(1),
        area: z.string().min(1),
        locationLat: z.number(),
        locationLng: z.number(),
        password: z.string().min(6).optional().or(z.literal("")),
        hasDeferredAccount: z.boolean().optional(),
        deferredBalance: z.coerce
          .number()
          .finite()
          .min(-999999999.999)
          .max(999999999.999)
          .optional(),
        deferredCreditLimit: z.coerce
          .number()
          .finite()
          .min(0)
          .max(999999999.999)
          .optional(),
      })
    )
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerById(input.id);
      if (!customer) {
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      }
      // منع تكرار رقم الهاتف مع عميل آخر
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing && existing.id !== input.id) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مستخدم لعميل آخر",
        });
      }
      const updates: Parameters<typeof db.adminUpdateCustomer>[1] = {
        name: input.name,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage,
        country: input.country,
        city: input.city,
        flat: input.flat,
        building: input.building,
        road: input.road,
        block: input.block,
        area: input.area,
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
      };
      if (input.hasDeferredAccount !== undefined)
        updates.hasDeferredAccount = input.hasDeferredAccount;
      if (input.deferredBalance !== undefined)
        updates.deferredBalance = input.deferredBalance.toFixed(3);
      if (input.deferredCreditLimit !== undefined)
        updates.deferredCreditLimit = input.deferredCreditLimit.toFixed(3);
      if (input.password && input.password.length >= 6) {
        updates.passwordHash = await bcrypt.hash(input.password, 10);
      }
      await db.adminUpdateCustomer(input.id, updates);
      return { success: true };
    }),
  quickUpdate: adminSessionProcedure
    .input(z.object({ id: z.number().int().positive(), name: z.string().trim().min(2).max(180), phone: z.string().trim().min(8).max(32), city: z.string().trim().min(1).max(120), area: z.string().trim().min(1).max(120), block: z.string().trim().min(1).max(60), road: z.string().trim().min(1).max(80), building: z.string().trim().min(1).max(80), flat: z.string().trim().min(1).max(80) }))
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerById(input.id);
      if (!customer) throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing && existing.id !== input.id) throw new TRPCError({ code: "CONFLICT", message: "رقم الهاتف مستخدم لعميل آخر" });
      await db.adminUpdateCustomer(input.id, { name: input.name, phone: input.phone, city: input.city, area: input.area, block: input.block, road: input.road, building: input.building, flat: input.flat });
      return { success: true, id: input.id, name: input.name, phone: input.phone, city: input.city, area: input.area, block: input.block, road: input.road, building: input.building, flat: input.flat };
    }),
  createAdminProfile: adminSessionProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(180),
        phone: z.string().trim().min(8).max(32),
        preferredLanguage: z.enum(["ar", "en"]).default("ar"),
        country: z.string().trim().min(1).max(80).default("البحرين"),
        city: z.string().trim().max(120).default("المحرق"),
        area: z.string().trim().max(120).default(""),
        block: z.string().trim().max(60).default(""),
        road: z.string().trim().max(80).default(""),
        building: z.string().trim().max(80).default(""),
        flat: z.string().trim().max(80).default(""),
        locationLat: z.number().finite().default(26.173),
        locationLng: z.number().finite().default(50.548),
        profile: customerAdminProfileSchema,
      })
    )
    .mutation(async ({ input }) => {
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing)
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مسجل مسبقاً",
        });

      const profile = {
        ...input.profile,
        deferredEnabled: input.profile.deferredEnabled,
      };
      const id = await db.createCustomer({
        name: input.name,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage,
        passwordHash: await bcrypt.hash(nanoid(24), 10),
        country: input.country,
        city: input.city || "غير محدد",
        area: input.area || "غير محدد",
        block: input.block || "غير محدد",
        road: input.road || "غير محدد",
        building: input.building || "غير محدد",
        flat: input.flat || "غير محدد",
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
        hasDeferredAccount: profile.deferredEnabled,
        deferredBalance: "0.000",
        deferredCreditLimit: "0.000",
        adminProfile: JSON.stringify(profile),
      });
      void notifyNewCustomerWelcome({ name: input.name, phone: input.phone, preferredLanguage: input.preferredLanguage });
      return { id: Number(id), name: input.name, phone: input.phone };
    }),
  updateAdminProfile: adminSessionProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(2).max(180),
        phone: z.string().trim().min(8).max(32),
        preferredLanguage: z.enum(["ar", "en"]).default("ar"),
        country: z.string().trim().min(1).max(80).default("البحرين"),
        city: z.string().trim().max(120).default("المحرق"),
        area: z.string().trim().max(120).default(""),
        block: z.string().trim().max(60).default(""),
        road: z.string().trim().max(80).default(""),
        building: z.string().trim().max(80).default(""),
        flat: z.string().trim().max(80).default(""),
        locationLat: z.number().finite().default(26.173),
        locationLng: z.number().finite().default(50.548),
        profile: customerAdminProfileSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const customer = await db.getCustomerById(input.id);
      if (!customer)
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      const existing = await db.getCustomerByPhone(input.phone);
      if (existing && existing.id !== input.id) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "رقم الهاتف مستخدم لعميل آخر",
        });
      }
      const previousProfile = parseCustomerAdminProfile(customer.adminProfile);
      const previousSnapshot: Record<string, unknown> = {
        name: customer.name,
        phone: customer.phone,
        country: customer.country,
        city: customer.city,
        area: customer.area,
        block: customer.block,
        road: customer.road,
        building: customer.building,
        flat: customer.flat,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        profile: previousProfile,
      };
      const nextSnapshot: Record<string, unknown> = {
        name: input.name,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage,
        country: input.country,
        city: input.city || "غير محدد",
        area: input.area || "غير محدد",
        block: input.block || "غير محدد",
        road: input.road || "غير محدد",
        building: input.building || "غير محدد",
        flat: input.flat || "غير محدد",
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
        profile: input.profile,
      };
      const changedFields = [
        ...customerAdminProfileAuditBaseFields.map(([key, label]) => ({
          key,
          label,
          previous: previousSnapshot[key],
          next: nextSnapshot[key],
        })),
        ...customerAdminProfileAuditProfileFields.map(([key, label]) => ({
          key: `profile.${key}`,
          label,
          previous: previousProfile[key],
          next: input.profile[key as keyof typeof input.profile],
        })),
      ].filter(
        ({ previous, next }) =>
          JSON.stringify(previous) !== JSON.stringify(next)
      );
      await db.adminUpdateCustomer(input.id, {
        name: input.name,
        phone: input.phone,
        country: input.country,
        city: input.city || "غير محدد",
        area: input.area || "غير محدد",
        block: input.block || "غير محدد",
        road: input.road || "غير محدد",
        building: input.building || "غير محدد",
        flat: input.flat || "غير محدد",
        locationLat: String(input.locationLat),
        locationLng: String(input.locationLng),
        hasDeferredAccount: input.profile.deferredEnabled,
        adminProfile: JSON.stringify(input.profile),
      });
      if (changedFields.length > 0) {
        await db.createCustomerAdminProfileAudit({
          customerId: input.id,
          adminId: ctx.admin.id,
          adminName: ctx.admin.name,
          previousProfileJson: JSON.stringify(previousSnapshot),
          nextProfileJson: JSON.stringify(nextSnapshot),
          changedFieldsJson: JSON.stringify(changedFields),
        });
      }
      return { success: true, id: input.id };
    }),
  adminProfileAudit: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        limit: z.number().int().min(1).max(100).default(30),
      })
    )
    .query(async ({ input }) => {
      const customer = await db.getCustomerById(input.customerId);
      if (!customer)
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      return db.listCustomerAdminProfileAudits(input.customerId, input.limit);
    }),
  restoreAdminProfile: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        auditId: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const customer = await db.getCustomerById(input.customerId);
      if (!customer)
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      const sourceAudit = await db.getCustomerAdminProfileAuditById(
        input.customerId,
        input.auditId
      );
      if (!sourceAudit)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "النسخة المطلوبة غير موجودة ضمن سجل هذا العميل",
        });

      let parsedSnapshot: unknown;
      try {
        parsedSnapshot = JSON.parse(sourceAudit.nextProfileJson);
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "تعذر قراءة النسخة السابقة بشكل آمن",
        });
      }
      const restoredSnapshot =
        customerAdminProfileSnapshotSchema.safeParse(parsedSnapshot);
      if (!restoredSnapshot.success) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "النسخة السابقة غير مكتملة ولا يمكن استعادتها",
        });
      }
      const target = restoredSnapshot.data;
      const existing = await db.getCustomerByPhone(target.phone);
      if (existing && existing.id !== input.customerId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن الاستعادة لأن رقم الهاتف مستخدم لعميل آخر",
        });
      }

      const previousProfile = parseCustomerAdminProfile(customer.adminProfile);
      const previousSnapshot: Record<string, unknown> = {
        name: customer.name,
        phone: customer.phone,
        country: customer.country,
        city: customer.city,
        area: customer.area,
        block: customer.block,
        road: customer.road,
        building: customer.building,
        flat: customer.flat,
        locationLat: customer.locationLat,
        locationLng: customer.locationLng,
        profile: previousProfile,
      };
      const nextSnapshot: Record<string, unknown> = {
        name: target.name,
        phone: target.phone,
        country: target.country,
        city: target.city || "غير محدد",
        area: target.area || "غير محدد",
        block: target.block || "غير محدد",
        road: target.road || "غير محدد",
        building: target.building || "غير محدد",
        flat: target.flat || "غير محدد",
        locationLat: String(target.locationLat),
        locationLng: String(target.locationLng),
        profile: target.profile,
      };
      const changedFields = [
        ...customerAdminProfileAuditBaseFields.map(([key, label]) => ({
          key,
          label,
          previous: previousSnapshot[key],
          next: nextSnapshot[key],
        })),
        ...customerAdminProfileAuditProfileFields.map(([key, label]) => ({
          key: `profile.${key}`,
          label,
          previous: previousProfile[key],
          next: target.profile[key as keyof typeof target.profile],
        })),
      ].filter(
        ({ previous, next }) =>
          JSON.stringify(previous) !== JSON.stringify(next)
      );
      if (!changedFields.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "هذه النسخة مطابقة للبيانات الحالية بالفعل",
        });
      }

      await db.adminUpdateCustomer(input.customerId, {
        name: target.name,
        phone: target.phone,
        country: target.country,
        city: target.city || "غير محدد",
        area: target.area || "غير محدد",
        block: target.block || "غير محدد",
        road: target.road || "غير محدد",
        building: target.building || "غير محدد",
        flat: target.flat || "غير محدد",
        locationLat: String(target.locationLat),
        locationLng: String(target.locationLng),
        hasDeferredAccount: target.profile.deferredEnabled,
        adminProfile: JSON.stringify(target.profile),
      });
      await db.createCustomerAdminProfileAudit({
        customerId: input.customerId,
        adminId: ctx.admin.id,
        adminName: ctx.admin.name,
        previousProfileJson: JSON.stringify(previousSnapshot),
        nextProfileJson: JSON.stringify(nextSnapshot),
        changedFieldsJson: JSON.stringify([
          {
            key: "restore",
            label: "استعادة نسخة سابقة",
            previous: `سجل #${sourceAudit.id}`,
            next: "تم التطبيق",
          },
          ...changedFields,
        ]),
      });
      return {
        success: true,
        id: input.customerId,
        restoredFromAuditId: sourceAudit.id,
      };
    }),
  uploadAdminAttachment: adminSessionProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(180),
        mimeType: z.enum([
          "application/pdf",
          "image/png",
          "image/jpeg",
          "image/webp",
        ]),
        base64: z.string().min(1).max(7_000_000),
      })
    )
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "حجم المرفق يجب ألا يتجاوز 5 ميغابايت",
        });
      }
      const ext =
        input.mimeType === "application/pdf"
          ? "pdf"
          : input.mimeType === "image/png"
            ? "png"
            : input.mimeType === "image/jpeg"
              ? "jpg"
              : "webp";
      const uploaded = await storagePut(
        `customer-attachments/customer-${Date.now()}-${nanoid(8)}.${ext}`,
        buffer,
        input.mimeType
      );
      return {
        key: uploaded.key,
        url: uploaded.url,
        name: input.name,
        type: input.mimeType,
        size: buffer.length,
      };
    }),
  configureDeferredAccount: adminSessionProcedure
    .input(
      z.object({
        customerId: z.number().int().positive(),
        enabled: z.boolean(),
        creditLimit: z.coerce
          .number()
          .finite()
          .min(0)
          .max(999999999.999)
          .optional(),
      })
    )
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerById(input.customerId);
      if (!customer)
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      await db.adminUpdateCustomer(input.customerId, {
        hasDeferredAccount: input.enabled,
        ...(input.creditLimit !== undefined
          ? { deferredCreditLimit: input.creditLimit.toFixed(3) }
          : {}),
      });
      return {
        success: true,
        enabled: input.enabled,
        creditLimit: input.creditLimit?.toFixed(3),
      };
    }),

  // سجل طلبات عميل محدد بالتفصيل (للوحة الإدارة)
  orders: adminSessionProcedure
    .input(z.object({ customerId: z.number() }))
    .query(async ({ input }) => {
      return db.getOrdersByCustomerDetailed(input.customerId);
    }),

  // حذف عميل من لوحة الإدارة (يُمنع إن كان لديه طلب نشط)
  delete: adminSessionProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const customer = await db.getCustomerById(input.id);
      if (!customer) {
        throw new TRPCError({ code: "NOT_FOUND", message: "العميل غير موجود" });
      }
      const hasActive = await db.customerHasActiveOrder(input.id);
      if (hasActive) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن حذف العميل لأن لديه طلباً نشطاً حالياً",
        });
      }
      await db.deleteCustomerById(input.id);
      return { success: true };
    }),
});

// ==================== SETTINGS ROUTER ====================
const storeInfoSchema = z.object({
  address: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
});
const sidebarIdentitySchema = z.object({
  activeColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/),
  warningBadgeColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/),
});
const DEFAULT_SIDEBAR_ACTIVE_COLOR = "#246b9f";
const DEFAULT_SIDEBAR_WARNING_BADGE_COLOR = "#f59e0b";

const settingsRouter = router({
  // عام: بيانات المحل (عنوان + موقع) — تُعرض للعميل عند اختيار الاستلام من المحل
  storeInfo: publicProcedure.query(async () => {
    // يقرأ من الفرع الرئيسي أولاً (نظام الفروع الجديد)
    const mainBranch = await db.getMainBranch();
    if (mainBranch) {
      return {
        address: mainBranch.address,
        lat: mainBranch.lat != null ? Number(mainBranch.lat) : null,
        lng: mainBranch.lng != null ? Number(mainBranch.lng) : null,
        name: mainBranch.name,
      };
    }
    // fallback: الإعداد القديم للتوافق
    const raw = await db.getAppSetting("store_info");
    if (!raw) return null;
    try {
      const parsed = storeInfoSchema.parse(JSON.parse(raw));
      return { ...parsed, name: null as string | null };
    } catch {
      return null;
    }
  }),

  // إداري: تحديث بيانات المحل
  setStoreInfo: adminSessionProcedure
    .input(storeInfoSchema)
    .mutation(async ({ input }) => {
      await db.setAppSetting("store_info", JSON.stringify(input));
      // مزامنة الفرع الرئيسي (نظام الفروع الجديد) حتى يعكس storeInfo نفس البيانات
      const mainBranch = await db.getMainBranch();
      if (mainBranch) {
        await db.updateBranch(mainBranch.id, {
          address: input.address,
          lat: input.lat != null ? String(input.lat) : null,
          lng: input.lng != null ? String(input.lng) : null,
        });
      }
      return { success: true };
    }),

  // عام: روابط التواصل الاجتماعي (تظهر في بوابة العملاء وشاشة الدخول)
  socialLinks: publicProcedure.query(async () => {
    const raw = await db.getAppSetting("social_links");
    const defaults = {
      whatsapp: "https://chat.whatsapp.com/KwEHpLk8U3YHc4Pjdrp4yy",
      instagram: "https://www.instagram.com/masderco",
      tiktok: "https://www.tiktok.com/@masderco",
      snapchat: "",
      x: "",
      supportPhone: "",
    };
    if (!raw) return defaults;
    try {
      const parsed = JSON.parse(raw) as Partial<typeof defaults>;
      return {
        whatsapp:
          typeof parsed.whatsapp === "string" && parsed.whatsapp.trim()
            ? parsed.whatsapp.trim()
            : defaults.whatsapp,
        instagram:
          typeof parsed.instagram === "string" && parsed.instagram.trim()
            ? parsed.instagram.trim()
            : defaults.instagram,
        tiktok:
          typeof parsed.tiktok === "string" && parsed.tiktok.trim()
            ? parsed.tiktok.trim()
            : defaults.tiktok,
        snapchat:
          typeof parsed.snapchat === "string" ? parsed.snapchat.trim() : "",
        x: typeof parsed.x === "string" ? parsed.x.trim() : "",
        supportPhone:
          typeof parsed.supportPhone === "string"
            ? parsed.supportPhone.trim()
            : "",
      };
    } catch {
      return defaults;
    }
  }),
  // إداري: تحديث روابط التواصل الاجتماعي
  setSocialLinks: adminSessionProcedure
    .input(
      z.object({
        whatsapp: z.string().trim().url().max(500),
        instagram: z.string().trim().url().max(500),
        tiktok: z.string().trim().url().max(500),
        snapchat: z
          .union([z.string().trim().url().max(500), z.literal("")])
          .optional()
          .default(""),
        x: z
          .union([z.string().trim().url().max(500), z.literal("")])
          .optional()
          .default(""),
        supportPhone: z
          .union([
            z
              .string()
              .trim()
              .regex(/^\+?[0-9\s-]{7,20}$/),
            z.literal(""),
          ])
          .optional()
          .default(""),
      })
    )
    .mutation(async ({ input }) => {
      await db.setAppSetting("social_links", JSON.stringify(input));
      return { success: true };
    }),

  // عام للإدارة: مدة التأخر المسموح بها قبل التنبيه (بالدقائق)
  delayThreshold: adminSessionProcedure.query(async () => {
    const raw = await db.getAppSetting("delay_threshold_minutes");
    const parsed = raw ? parseInt(raw, 10) : NaN;
    return {
      minutes:
        Number.isFinite(parsed) && parsed >= 1 && parsed <= 180 ? parsed : 15,
    };
  }),

  // إداري: تحديث مدة التأخر المسموح بها
  setDelayThreshold: adminSessionProcedure
    .input(z.object({ minutes: z.number().int().min(1).max(180) }))
    .mutation(async ({ input }) => {
      await db.setAppSetting("delay_threshold_minutes", String(input.minutes));
      return { success: true };
    }),

  // إداري: التحكم في إنشاء طلبات إعادة التوريد تلقائياً لهذا المتجر.
  autoPurchaseOrders: adminSessionProcedure.query(async () => ({
    enabled: await db.getAutoPurchaseOrdersEnabled(),
  })),
  setAutoPurchaseOrders: adminSessionProcedure
    .input(z.object({ enabled: z.boolean() }))
    .mutation(async ({ input }) => ({
      success: true,
      enabled: await db.setAutoPurchaseOrdersEnabled(input.enabled),
    })),

  // إداري: هوية العنصر النشط في قائمة لوحة التحكم.
  sidebarIdentity: adminSessionProcedure.query(async () => {
    const activeColor = (
      await db.getAppSetting("admin_sidebar_active_color")
    )?.trim();
    const warningBadgeColor = (
      await db.getAppSetting("admin_sidebar_warning_badge_color")
    )?.trim();
    return {
      activeColor:
        activeColor && /^#[0-9a-fA-F]{6}$/.test(activeColor)
          ? activeColor
          : DEFAULT_SIDEBAR_ACTIVE_COLOR,
      warningBadgeColor:
        warningBadgeColor && /^#[0-9a-fA-F]{6}$/.test(warningBadgeColor)
          ? warningBadgeColor
          : DEFAULT_SIDEBAR_WARNING_BADGE_COLOR,
    };
  }),
  setSidebarIdentity: adminSessionProcedure
    .input(sidebarIdentitySchema)
    .mutation(async ({ input }) => {
      await db.setAppSetting("admin_sidebar_active_color", input.activeColor);
      await db.setAppSetting(
        "admin_sidebar_warning_badge_color",
        input.warningBadgeColor
      );
      return {
        success: true,
        activeColor: input.activeColor,
        warningBadgeColor: input.warningBadgeColor,
      };
    }),

  // إداري: موضع وحجم هوية MPos داخل فاتورة الدفع والسجل اليومي والإيصال الحراري.
  mposPrintBranding: adminSessionProcedure.query(async () =>
    getMposPrintBranding()
  ),
  setMposPrintBranding: adminSessionProcedure
    .input(mposPrintBrandingSchema)
    .mutation(async ({ input }) => {
      await db.setAppSetting(
        MPOS_PRINT_BRANDING_SETTING_KEY,
        JSON.stringify(input)
      );
      return { success: true, ...input };
    }),

  // عام: شعار النظام المخصص (يظهر في كافة الشاشات بدلاً من أيقونة الشاحنة)
  // يدعم نطاقات منفصلة: system (الإدارة/العام) / driver (بوابة المندوب) / customer (بوابة العملاء)
  // شعار البوابة يسقط تلقائياً لشعار النظام إن لم يُحدَّد شعار خاص بها
  logo: publicProcedure
    .input(
      z
        .object({ scope: z.enum(["system", "driver", "customer"]).optional() })
        .optional()
    )
    .query(async ({ input }) => {
      const scope = input?.scope ?? "system";
      const keyFor = (s: string) =>
        s === "system" ? "app_logo_url" : `app_logo_url_${s}`;
      const raw = await db.getAppSetting(keyFor(scope));
      if (raw && raw.trim()) return { url: raw.trim() };
      if (scope !== "system") {
        const fallback = await db.getAppSetting("app_logo_url");
        return { url: fallback && fallback.trim() ? fallback.trim() : null };
      }
      return { url: null };
    }),

  // إداري: رفع شعار مخصص (base64) إلى التخزين وحفظ الرابط
  setLogo: adminSessionProcedure
    .input(
      z.object({
        // بيانات الصورة بترميز base64 (بدون بادئة data:)
        base64: z.string().min(1).max(3_000_000),
        mimeType: z.enum([
          "image/png",
          "image/jpeg",
          "image/webp",
          "image/svg+xml",
        ]),
        scope: z.enum(["system", "driver", "customer"]).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 2 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "حجم الشعار يتجاوز 2 ميغابايت",
        });
      }
      const ext =
        input.mimeType === "image/png"
          ? "png"
          : input.mimeType === "image/jpeg"
            ? "jpg"
            : input.mimeType === "image/webp"
              ? "webp"
              : "svg";
      const scope = input.scope ?? "system";
      const fileKey = `branding/app-logo-${scope}-${Date.now()}.${ext}`;
      const { url } = await storagePut(fileKey, buffer, input.mimeType);
      const settingKey =
        scope === "system" ? "app_logo_url" : `app_logo_url_${scope}`;
      await db.setAppSetting(settingKey, url);
      return { success: true, url };
    }),

  // إداري: إزالة الشعار المخصص والعودة للأيقونة الافتراضية
  removeLogo: adminSessionProcedure
    .input(
      z
        .object({ scope: z.enum(["system", "driver", "customer"]).optional() })
        .optional()
    )
    .mutation(async ({ input }) => {
      const scope = input?.scope ?? "system";
      const settingKey =
        scope === "system" ? "app_logo_url" : `app_logo_url_${scope}`;
      await db.setAppSetting(settingKey, "");
      return { success: true };
    }),
  // عام: إعدادات شاشة البداية لبوابة معينة (لون + لون خلفية + شعار)
  portalSplash: publicProcedure
    .input(
      z.object({ portal: z.enum(["customer", "driver", "admin", "masdarpos"]) })
    )
    .query(async ({ input }) => {
      return getPortalSplash(input.portal as PortalSplashKey);
    }),
  // إداري: تخصيص لون شاشة البداية وشعارها لبوابة معينة
  setPortalSplash: adminSessionProcedure
    .input(
      z.object({
        portal: z.enum(["customer", "driver", "admin", "masdarpos"]),
        color: z.string().trim().min(4).max(9),
        backgroundColor: z.string().trim().min(4).max(9).optional(),
        // شعار مخصص (base64) اختياري — إن لم يُرسل يُحتفظ بالشعار الحالي
        logoBase64: z.string().min(1).max(3_000_000).optional(),
        logoMimeType: z
          .enum(["image/png", "image/jpeg", "image/webp", "image/svg+xml"])
          .optional(),
        // حذف الشعار المخصص والعودة لأيقونة البوابة المولّدة
        clearLogo: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      if (!isHexColor(input.color)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لون غير صالح — استخدم صيغة #RRGGBB",
        });
      }
      if (input.backgroundColor && !isHexColor(input.backgroundColor)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لون الخلفية غير صالح — استخدم صيغة #RRGGBB",
        });
      }
      const portal = input.portal as PortalSplashKey;
      const current = await getPortalSplash(portal);
      let logoUrl = current.logoUrl;
      if (input.clearLogo) {
        logoUrl = "";
      } else if (input.logoBase64 && input.logoMimeType) {
        const buffer = Buffer.from(input.logoBase64, "base64");
        if (buffer.length > 2 * 1024 * 1024) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "حجم الشعار يتجاوز 2 ميغابايت",
          });
        }
        const ext =
          input.logoMimeType === "image/png"
            ? "png"
            : input.logoMimeType === "image/jpeg"
              ? "jpg"
              : input.logoMimeType === "image/webp"
                ? "webp"
                : "svg";
        const fileKey = `branding/splash-logo-${portal}-${Date.now()}.${ext}`;
        const { url } = await storagePut(fileKey, buffer, input.logoMimeType);
        logoUrl = url;
      }
      await savePortalSplash(portal, {
        color: input.color.trim(),
        backgroundColor:
          input.backgroundColor?.trim() || shiftColor(input.color.trim(), 0.9),
        logoUrl,
      });
      // إبطال كاش الصور المولّدة حتى تُبنى بالألوان/الشعار الجديد
      clearSplashCache(portal);
      return { success: true, logoUrl };
    }),
  // إداري: إعادة شاشة بداية البوابة إلى الإعداد الافتراضي
  resetPortalSplash: adminSessionProcedure
    .input(
      z.object({ portal: z.enum(["customer", "driver", "admin", "masdarpos"]) })
    )
    .mutation(async ({ input }) => {
      const portal = input.portal as PortalSplashKey;
      await clearPortalSplash(portal);
      clearSplashCache(portal);
      return { success: true };
    }),
  // عام: شرائح البنر المتحرك النشطة (مفعّلة وضمن الجدولة) لجمهور معين
  banner: publicProcedure
    .input(z.object({ audience: z.enum(["driver", "customer"]) }))
    .query(async ({ input }) => {
      const rows = await db.listActiveBannerSlides(input.audience);
      const slides = rows
        .filter(s => s.imageUrl.trim() || s.title.trim() || s.text.trim())
        .map(s => ({
          id: s.id,
          imageUrl: s.imageUrl,
          title: s.title,
          text: s.text,
          linkUrl: s.linkUrl,
        }));
      return { enabled: slides.length > 0, slides };
    }),
  // عام: تسجيل مشاهدة شرائح البنر (تُستدعى مرة عند عرض البنر)
  bannerView: publicProcedure
    .input(z.object({ slideIds: z.array(z.number().int().positive()).max(10) }))
    .mutation(async ({ input }) => {
      await db.recordBannerViews(input.slideIds);
      return { success: true };
    }),
  // عام: تسجيل نقرة على شريحة بنر
  bannerClick: publicProcedure
    .input(z.object({ slideId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await db.recordBannerClick(input.slideId);
      return { success: true };
    }),
  // إداري: جلب جميع شرائح جمهور معين (تشمل المعطلة وخارج الجدولة + الإحصائيات)
  adminListBanner: adminSessionProcedure
    .input(z.object({ audience: z.enum(["driver", "customer"]) }))
    .query(async ({ input }) => {
      return db.listBannerSlides(input.audience);
    }),
  // إداري: حفظ شرائح البنر لجمهور معين (استبدال كامل مع الحفاظ على إحصائيات الشرائح الموجودة)
  setBanner: adminSessionProcedure
    .input(
      z.object({
        audience: z.enum(["driver", "customer"]),
        // إرسال إشعار تلقائي لجمهور البنر عند تفعيل شريحة جديدة لأول مرة
        autoNotify: z.boolean().default(true),
        slides: z
          .array(
            z.object({
              id: z.number().int().positive().optional(),
              // يقبل روابط مطلقة أو مسارات نسبية مثل /manus-storage/...
              imageUrl: z.string().trim().max(800).default(""),
              title: z.string().trim().max(100).default(""),
              text: z.string().trim().max(300).default(""),
              linkUrl: z.string().trim().max(800).default(""),
              enabled: z.boolean().default(true),
              startAt: z.number().int().positive().nullable().default(null),
              endAt: z.number().int().positive().nullable().default(null),
            })
          )
          .max(5),
      })
    )
    .mutation(async ({ input }) => {
      for (const s of input.slides) {
        if (
          s.imageUrl &&
          !s.imageUrl.startsWith("/") &&
          !/^https?:\/\//.test(s.imageUrl)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "رابط الصورة غير صالح",
          });
        }
        if (
          s.linkUrl &&
          !s.linkUrl.startsWith("/") &&
          !/^https?:\/\//.test(s.linkUrl)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "رابط الشريحة غير صالح — يجب أن يبدأ بـ https:// أو /",
          });
        }
        if (s.startAt && s.endAt && s.endAt <= s.startAt) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "تاريخ نهاية الجدولة يجب أن يكون بعد تاريخ البداية",
          });
        }
      }
      const newlyActive = await db.replaceBannerSlides(
        input.audience,
        input.slides.map(s => ({
          id: s.id,
          imageUrl: s.imageUrl,
          title: s.title,
          text: s.text,
          linkUrl: s.linkUrl,
          enabled: s.enabled ? 1 : 0,
          startAt: s.startAt,
          endAt: s.endAt,
        }))
      );
      // إشعار تلقائي لجمهور البنر عند تفعيل شرائح جديدة (لكل شريحة مرة واحدة فقط)
      let notified = 0;
      if (input.autoNotify && newlyActive.length > 0) {
        const now = Date.now();
        // فقط الشرائح الظاهرة فعلاً الآن (ضمن نطاق الجدولة إن وُجد) وذات محتوى
        const toNotify = newlyActive.filter(
          s =>
            (s.title.trim() || s.text.trim()) &&
            (!s.startAt || s.startAt <= now) &&
            (!s.endAt || s.endAt > now)
        );
        const audienceParam =
          input.audience === "customer"
            ? ("customers" as const)
            : ("drivers" as const);
        const portalUrl =
          input.audience === "customer" ? "/customer" : "/driver";
        for (const slide of toNotify) {
          try {
            await push.broadcastPush({
              audience: audienceParam,
              title: slide.title.trim() || "عرض جديد",
              body: slide.text.trim() || "اطّلع على العرض الترويجي الجديد",
              url: slide.linkUrl.trim() || portalUrl,
            });
            await db.markBannerSlidesNotified([slide.id]);
            notified++;
          } catch (err) {
            console.error(
              "[Banner] auto-notify failed for slide",
              slide.id,
              err
            );
          }
        }
      }
      return { success: true, notified };
    }),
  // إداري: رفع صورة شريحة بنر (base64) إلى التخزين وإرجاع الرابط
  uploadBannerImage: adminSessionProcedure
    .input(
      z.object({
        base64: z.string().min(1).max(4_000_000),
        mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
      })
    )
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 3 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "حجم الصورة يتجاوز 3 ميغابايت",
        });
      }
      const ext =
        input.mimeType === "image/png"
          ? "png"
          : input.mimeType === "image/jpeg"
            ? "jpg"
            : "webp";
      const fileKey = `branding/driver-banner-${Date.now()}.${ext}`;
      const { url } = await storagePut(fileKey, buffer, input.mimeType);
      return { success: true, url };
    }),
  // إداري (منطقة الخطر): حذف جميع بيانات الطلبات التجريبية — يتطلب تأكيد كلمة مرور المدير
  purgeTestData: adminSessionProcedure
    .input(z.object({ password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const valid = await bcrypt.compare(
        input.password,
        ctx.admin.passwordHash
      );
      if (!valid) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "كلمة المرور غير صحيحة",
        });
      }
      const result = await db.purgeOrdersData();
      return { success: true, deletedOrders: result.deletedOrders };
    }),

  // معاينة البيانات التجريبية القابلة للحذف (بدون تنفيذ أي حذف)
  previewTestData: adminSessionProcedure.query(async () => {
    return db.previewTestData();
  }),

  /**
   * تنظيف البيانات التجريبية فقط: الطلبات TST-/STT- (بما فيها طلبات
   * المتجر التجريبية) والعملاء المصنَّفين تجريبيين، مع الإبقاء على
   * العملاء المسجّلين فعلياً وطلباتهم الحقيقية.
   */
  purgeTestDataOnly: adminSessionProcedure
    .input(z.object({ password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const valid = await bcrypt.compare(
        input.password,
        ctx.admin.passwordHash
      );
      if (!valid) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "كلمة المرور غير صحيحة",
        });
      }
      const result = await db.purgeTestDataOnly();
      return { success: true, ...result };
    }),
});

// ==================== RATINGS ROUTER ====================
const ratingsRouter = router({
  // للعميل: آخر طلب مُسلَّم لم يُقيَّم بعد
  pendingForCustomer: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") return null;
      const order = await db.getUnratedDeliveredOrder(session.userId);
      if (!order || !order.driverId) return null;
      const driver = await db.getDriverById(order.driverId);
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        products: order.products,
        deliveredAt: order.deliveredAt,
        driverId: order.driverId,
        driverName: driver?.name ?? "المندوب",
      };
    }),

  // للعميل: إرسال تقييم للمندوب بعد التسليم
  submit: publicProcedure
    .input(
      z.object({
        token: z.string(),
        orderId: z.number(),
        stars: z.number().int().min(1).max(5),
        comment: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const order = await db.getOrderById(input.orderId);
      if (!order || order.customerId !== session.userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      }
      if (order.status !== "delivered" || !order.driverId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن تقييم طلب لم يتم تسليمه بعد",
        });
      }
      const existing = await db.getRatingByOrderId(order.id);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "تم تقييم هذا الطلب مسبقاً",
        });
      }
      const trimmedComment = input.comment?.trim();
      await db.createRating({
        orderId: order.id,
        customerId: session.userId,
        driverId: order.driverId,
        stars: input.stars,
        comment: trimmedComment ? trimmedComment : null,
      });
      return { success: true };
    }),

  // للإدارة: متوسط التقييم وعدد التقييمات لكل مندوب
  driverStats: adminSessionProcedure.query(async () => {
    return db.getDriverRatingStats();
  }),

  // للإدارة: تقييمات مندوب محدد مع أسماء العملاء
  byDriver: adminSessionProcedure
    .input(z.object({ driverId: z.number() }))
    .query(async ({ input }) => {
      const list = await db.getRatingsByDriver(input.driverId);
      return Promise.all(
        list.map(async r => {
          const customer = await db.getCustomerById(r.customerId);
          return { ...r, customerName: customer?.name ?? "عميل" };
        })
      );
    }),

  // للإدارة: تقييمات مندوب تفصيلية (اسم العميل + رقم الطلب + التعليق + التاريخ)
  driverDetails: adminSessionProcedure
    .input(z.object({ driverId: z.number() }))
    .query(async ({ input }) => {
      return db.getDriverRatingsDetailed(input.driverId);
    }),

  // للإدارة: قائمة أفضل المندوبين (متوسط التقييم + عدد الطلبات المسلمة)
  topDrivers: adminSessionProcedure.query(async () => {
    return db.getTopDrivers();
  }),
});

// ==================== USERS ROUTER (إدارة مستخدمي النظام والصلاحيات — superadmin فقط) ====================
const ALL_PERMISSIONS = [
  "dashboard",
  "orders",
  "drivers",
  "customers",
  "map",
  "store",
  "stats",
  "archive",
  "settings",
  "pos_shift_review",
  "pos_sell_negative_stock",
] as const;

const usersRouter = router({
  // قائمة مستخدمي النظام
  list: superadminProcedure.query(async () => {
    const rows = await db.listAdmins();
    return rows.map(r => ({
      ...r,
      permissions: r.permissions
        ? (JSON.parse(r.permissions) as string[])
        : null,
      posShiftApprovalBranchIds: parsePosShiftApprovalBranchIds(
        r.posShiftApprovalBranchIds
      ),
      posCashierBranchId: r.posCashierBranchId,
    }));
  }),

  // إنشاء مستخدم نظام جديد بصلاحيات محددة
  create: superadminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        username: z.string().min(3),
        password: z.string().min(6),
        permissions: z.array(z.enum(ALL_PERMISSIONS)),
        posShiftApprovalBranchIds: z
          .array(z.number().int().positive())
          .max(100)
          .optional(),
        posCashierBranchId: z.number().int().positive().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await db.getAdminByUsername(input.username);
      if (existing) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "اسم المستخدم مستخدم بالفعل",
        });
      }
      const branchScope = Array.from(
        new Set(input.posShiftApprovalBranchIds ?? [])
      );
      const branchIds = new Set(
        (await db.getAllBranches()).map(branch => branch.id)
      );
      if (branchScope.length > 0) {
        if (branchScope.some(branchId => !branchIds.has(branchId))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "يتضمن نطاق اعتماد الوردية فرعاً غير موجود",
          });
        }
      }
      if (
        input.posCashierBranchId &&
        !branchIds.has(input.posCashierBranchId)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "فرع نقطة البيع المعيّن للكاشير غير موجود",
        });
      }
      const passwordHash = await bcrypt.hash(input.password, 10);
      const id = await db.createAdmin({
        name: input.name,
        username: input.username,
        passwordHash,
        role: "staff",
        permissions: JSON.stringify(input.permissions),
        posShiftApprovalBranchIds: JSON.stringify(branchScope),
        posCashierBranchId: input.posCashierBranchId ?? null,
      });
      return { id };
    }),

  // تعديل مستخدم نظام (اسم، صلاحيات، تفعيل، كلمة مرور اختيارية)
  update: superadminProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(1).optional(),
        permissions: z.array(z.enum(ALL_PERMISSIONS)).optional(),
        posShiftApprovalBranchIds: z
          .array(z.number().int().positive())
          .max(100)
          .optional(),
        posCashierBranchId: z.number().int().positive().nullable().optional(),
        isActive: z.boolean().optional(),
        password: z.string().min(6).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const target = await db.getAdminById(input.id);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المستخدم غير موجود",
        });
      // لا يمكن تعديل صلاحيات المدير العام أو تعطيله
      if (
        target.role === "superadmin" &&
        (input.permissions || input.isActive === false)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن تعديل صلاحيات المدير العام أو تعطيله",
        });
      }
      const data: Record<string, unknown> = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.permissions !== undefined)
        data.permissions = JSON.stringify(input.permissions);
      if (input.posShiftApprovalBranchIds !== undefined) {
        const branchScope = Array.from(
          new Set(input.posShiftApprovalBranchIds)
        );
        const branchIds = new Set(
          (await db.getAllBranches()).map(branch => branch.id)
        );
        if (branchScope.some(branchId => !branchIds.has(branchId))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "يتضمن نطاق اعتماد الوردية فرعاً غير موجود",
          });
        }
        data.posShiftApprovalBranchIds = JSON.stringify(branchScope);
      }
      if (input.posCashierBranchId !== undefined) {
        if (input.posCashierBranchId) {
          const branchExists = (await db.getAllBranches()).some(
            branch => branch.id === input.posCashierBranchId
          );
          if (!branchExists)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "فرع نقطة البيع المعيّن للكاشير غير موجود",
            });
        }
        data.posCashierBranchId = input.posCashierBranchId;
      }
      if (input.isActive !== undefined) data.isActive = input.isActive;
      if (input.password)
        data.passwordHash = await bcrypt.hash(input.password, 10);
      if (Object.keys(data).length === 0) return { success: true };
      await db.updateAdminUser(input.id, data);
      // إن عُطّل المستخدم أو غُيّرت كلمة مروره تُحذف جلساته
      void ctx;
      return { success: true };
    }),

  // حذف مستخدم نظام (لا يمكن حذف المدير العام أو النفس)
  remove: superadminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const target = await db.getAdminById(input.id);
      if (!target)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "المستخدم غير موجود",
        });
      if (target.role === "superadmin") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن حذف المدير العام",
        });
      }
      if (target.id === (ctx as { admin: { id: number } }).admin.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكنك حذف حسابك الحالي",
        });
      }
      await db.deleteAdminUser(input.id);
      return { success: true };
    }),
});

// ==================== APP ROUTER ====================
// ==================== PUSH ROUTER (إشعارات Web Push للشاشة الرئيسية) ====================
const pushSubscriptionInput = z.object({
  endpoint: z.string().min(10).max(500),
  p256dh: z.string().min(1).max(255),
  auth: z.string().min(1).max(255),
});
const pushRouter = router({
  // المفتاح العام لـ VAPID — عام لجميع الأدوار
  vapidPublicKey: publicProcedure.query(async () => {
    const key = await push.ensureVapid();
    return { publicKey: key };
  }),
  // اشتراك جهاز الإدارة (جلسة إدارة)
  adminSubscribe: adminSessionProcedure
    .input(pushSubscriptionInput)
    .mutation(async ({ input, ctx }) => {
      await push.savePushSubscription({
        userType: "admin",
        userId: (ctx as unknown as { admin: { id: number } }).admin.id,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent:
          (ctx.req?.headers?.["user-agent"] as string | undefined)?.slice(
            0,
            400
          ) ?? null,
      });
      return { success: true };
    }),
  // اشتراك جهاز المندوب/المشرف (token)
  driverSubscribe: publicProcedure
    .input(pushSubscriptionInput.extend({ token: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const session = await requireDriverSession(input.token);
      await push.savePushSubscription({
        userType: "driver",
        userId: session.userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent:
          (ctx.req?.headers?.["user-agent"] as string | undefined)?.slice(
            0,
            400
          ) ?? null,
      });
      return { success: true };
    }),
  // اشتراك جهاز العميل (token)
  customerSubscribe: publicProcedure
    .input(pushSubscriptionInput.extend({ token: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      await push.savePushSubscription({
        userType: "customer",
        userId: session.userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent:
          (ctx.req?.headers?.["user-agent"] as string | undefined)?.slice(
            0,
            400
          ) ?? null,
      });
      return { success: true };
    }),
  // إلغاء اشتراك جهاز (أي دور — endpoint يحدد الجهاز)
  unsubscribe: publicProcedure
    .input(z.object({ endpoint: z.string().min(10).max(500) }))
    .mutation(async ({ input }) => {
      await push.removePushSubscription(input.endpoint);
      return { success: true };
    }),
  // تجديد اشتراك تلقائياً (يُستدعى من Service Worker عند pushsubscriptionchange)
  // آمن بدون توكن: التجديد ينجح فقط إذا كان endpoint القديم موجوداً لدينا، ويرث صاحبه
  renew: publicProcedure
    .input(
      z.object({
        oldEndpoint: z.string().min(10).max(500),
        endpoint: z.string().min(10).max(500),
        p256dh: z.string().min(1).max(255),
        auth: z.string().min(1).max(255),
      })
    )
    .mutation(async ({ input }) => {
      const renewed = await push.renewPushSubscription(input);
      return { success: renewed };
    }),
  // تأكيد من الهاتف نفسه أنه عرض الإشعار؛ لا يؤثر إلا على جهاز مسجّل لدينا
  shown: publicProcedure
    .input(z.object({ endpoint: z.string().min(10).max(500) }))
    .mutation(async ({ input }) => {
      await push.markPushShown(input.endpoint);
      return { success: true };
    }),
  // تجربة تنبيه الطلب بعد 10 ثوانٍ، ليقفل المندوب هاتفه ويراه كما سيصل فعلاً
  driverTestAlarm: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const at = new Date(Math.floor(Date.now() / 1000) * 1000);
      setTimeout(() => {
        push
          .sendPushToUser("driver", session.userId, {
            title: "🔔 تجربة: طلب جديد متاح",
            body: "هكذا يصلك تنبيه الطلب الجديد",
            url: "/driver",
            tag: "test-alarm",
            kind: "order",
            alarm: "new",
          })
          .catch(() => {});
      }, 10_000).unref();
      return { at };
    }),
  driverLastShown: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const subs = await push.getSubscriptionsForUser("driver", session.userId);
      const times = subs.flatMap(sub => (sub.lastShownAt ? [sub.lastShownAt.getTime()] : []));
      return { at: times.length ? new Date(Math.max(...times)) : null };
    }),
  // إشعار تجريبي لأجهزة المستخدم الإداري الحالي
  adminSendTest: adminSessionProcedure.mutation(async ({ ctx }) => {
    const adminId = (ctx as unknown as { admin: { id: number } }).admin.id;
    const subs = await push.getSubscriptionsForUser("admin", adminId);
    if (subs.length === 0) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "لا توجد أجهزة مشتركة بالإشعارات لهذا الحساب",
      });
    }
    await push.sendPushToUser("admin", adminId, {
      title: "إشعار تجريبي",
      body: "الإشعارات تعمل بنجاح على هذا الجهاز ✓",
      url: "/dashboard",
      tag: "test",
      kind: "general",
    });
    return { success: true, devices: subs.length };
  }),
  // إشعار تجريبي لأجهزة المندوب/المشرف الحالي (token)
  driverSendTest: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const subs = await push.getSubscriptionsForUser("driver", session.userId);
      if (subs.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا توجد أجهزة مشتركة بالإشعارات لهذا الحساب",
        });
      }
      await push.sendPushToUser("driver", session.userId, {
        title: "إشعار تجريبي",
        body: "الإشعارات تعمل بنجاح على هذا الجهاز ✓",
        url: "/driver",
        tag: "test",
        kind: "general",
      });
      return { success: true, devices: subs.length };
    }),
  // إشعار تجريبي لأجهزة العميل الحالي (token)
  customerSendTest: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const subs = await push.getSubscriptionsForUser(
        "customer",
        session.userId
      );
      if (subs.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا توجد أجهزة مشتركة بالإشعارات لهذا الحساب",
        });
      }
      await push.sendPushToUser("customer", session.userId, {
        title: "إشعار تجريبي",
        body: "الإشعارات تعمل بنجاح على هذا الجهاز ✓",
        url: "/customer",
        tag: "test",
        kind: "general",
      });
      return { success: true, devices: subs.length };
    }),
  // لوحة الإدارة: جميع الأجهزة المشتركة مع اسم المستخدم ودوره
  adminListSubscriptions: adminSessionProcedure.query(async () => {
    const [subs, allDrivers, allAdmins, allCustomers] = await Promise.all([
      push.getAllSubscriptions(),
      db.getAllDrivers(),
      db.listAdmins(),
      db.listAllCustomers(),
    ]);
    const driverMap = new Map(allDrivers.map(d => [d.id, d]));
    const adminMap = new Map(allAdmins.map(a => [a.id, a]));
    const customerMap = new Map(allCustomers.map(c => [c.id, c]));
    return subs.map(s => {
      let ownerName = `#${s.userId}`;
      let ownerRole: "admin" | "supervisor" | "driver" | "customer" =
        s.userType === "admin"
          ? "admin"
          : s.userType === "customer"
            ? "customer"
            : "driver";
      if (s.userType === "admin") {
        const a = adminMap.get(s.userId);
        if (a) ownerName = a.name || a.username;
      } else if (s.userType === "customer") {
        const c = customerMap.get(s.userId);
        if (c) ownerName = c.name;
      } else {
        const d = driverMap.get(s.userId);
        if (d) {
          ownerName = d.name;
          if (d.isSupervisor) ownerRole = "supervisor";
        }
      }
      return {
        id: s.id,
        endpoint: s.endpoint,
        userType: s.userType,
        userId: s.userId,
        ownerName,
        ownerRole,
        userAgent: s.userAgent ?? null,
        lastShownAt: s.lastShownAt,
        createdAt: s.createdAt,
      };
    });
  }),
  // لوحة الإدارة: إلغاء اشتراك جهاز محدد
  adminRemoveSubscription: adminSessionProcedure
    .input(z.object({ endpoint: z.string().min(10).max(500) }))
    .mutation(async ({ input }) => {
      await push.removePushSubscription(input.endpoint);
      return { success: true };
    }),
  // تفضيلات الإشعارات — جلب (إدارة)
  adminGetPreferences: adminSessionProcedure.query(async ({ ctx }) => {
    const adminId = (ctx as unknown as { admin: { id: number } }).admin.id;
    return push.getNotificationPrefs("admin", adminId);
  }),
  // تفضيلات الإشعارات — حفظ (إدارة)
  adminSetPreferences: adminSessionProcedure
    .input(
      z.object({
        order: z.boolean(),
        message: z.boolean(),
        instruction: z.boolean(),
        general: z.boolean(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const adminId = (ctx as unknown as { admin: { id: number } }).admin.id;
      await push.setNotificationPrefs("admin", adminId, input);
      return { success: true };
    }),
  // تفضيلات الإشعارات — جلب (مندوب/مشرف عبر token)
  driverGetPreferences: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      return push.getNotificationPrefs("driver", session.userId);
    }),
  // تفضيلات الإشعارات — حفظ (مندوب/مشرف عبر token)
  driverSetPreferences: publicProcedure
    .input(
      z.object({
        token: z.string(),
        order: z.boolean(),
        message: z.boolean(),
        instruction: z.boolean(),
        general: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await requireDriverSession(input.token);
      const { token: _t, ...prefs } = input;
      await push.setNotificationPrefs("driver", session.userId, prefs);
      return { success: true };
    }),
  // لوحة الإدارة: سجل الإشعارات المرسلة مع ترقيم صفحات وأسماء المستلمين
  adminListPushLogs: adminSessionProcedure
    .input(
      z.object({
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      const [{ logs, total }, allDrivers, allAdmins, allCustomers] =
        await Promise.all([
          push.listPushLogs(input),
          db.getAllDrivers(),
          db.listAdmins(),
          db.listAllCustomers(),
        ]);
      const driverMap = new Map(allDrivers.map(d => [d.id, d.name]));
      const adminMap = new Map(
        allAdmins.map(a => [a.id, a.name || a.username])
      );
      const customerMap = new Map(allCustomers.map(c => [c.id, c.name]));
      const nameOf = (type: string, id: number) =>
        type === "admin"
          ? (adminMap.get(id) ?? `#${id}`)
          : type === "customer"
            ? (customerMap.get(id) ?? `#${id}`)
            : (driverMap.get(id) ?? `#${id}`);
      const enriched = logs.map(l => {
        let recipients: { type: string; id: number; name: string }[] = [];
        try {
          const parsed = JSON.parse(l.recipientsSummary ?? "[]") as {
            type: string;
            id: number;
          }[];
          recipients = parsed.map(r => ({ ...r, name: nameOf(r.type, r.id) }));
        } catch {
          recipients = [];
        }
        return { ...l, recipients };
      });
      return { logs: enriched, total };
    }),
  // لوحة الإدارة: بث إشعار جماعي مخصص للعملاء أو المناديب أو الجميع
  adminBroadcast: adminSessionProcedure
    .input(
      z.object({
        audience: z.enum(["customers", "drivers", "all"]),
        title: z.string().trim().min(1).max(100),
        body: z.string().trim().min(1).max(500),
      })
    )
    .mutation(async ({ input }) => {
      const url =
        input.audience === "drivers"
          ? "/driver"
          : input.audience === "customers"
            ? "/customer"
            : "/";
      const result = await push.broadcastPush({
        audience: input.audience,
        title: input.title,
        body: input.body,
        url,
      });
      if (result.devices === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا توجد أجهزة مشتركة بالإشعارات ضمن الفئة المحددة",
        });
      }
      return { success: true, ...result };
    }),
  // لوحة الإدارة: جدولة إشعار جماعي لموعد مستقبلي
  adminScheduleBroadcast: adminSessionProcedure
    .input(
      z.object({
        audience: z.enum(["customers", "drivers", "all"]),
        title: z.string().trim().min(1).max(100),
        body: z.string().trim().min(1).max(300),
        scheduledAt: z.number().int().positive(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (input.scheduledAt <= Date.now() + 30_000) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يجب أن يكون موعد الإرسال في المستقبل (بعد دقيقة على الأقل)",
        });
      }
      const { id } = await scheduled.createScheduledBroadcast({
        audience: input.audience,
        title: input.title,
        body: input.body,
        scheduledAt: input.scheduledAt,
        createdByName: ctx.admin?.name ?? undefined,
      });
      return { success: true, id };
    }),
  // لوحة الإدارة: قائمة الإشعارات المجدولة
  adminListScheduled: adminSessionProcedure
    .input(
      z.object({
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(100).default(20),
      })
    )
    .query(async ({ input }) => {
      return scheduled.listScheduledBroadcasts(input);
    }),
  // لوحة الإدارة: إلغاء إشعار مجدول (المعلّق فقط)
  adminCancelScheduled: adminSessionProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const ok = await scheduled.cancelScheduledBroadcast(input.id);
      if (!ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن إلغاء هذا الإشعار — ربما أُرسل أو أُلغي بالفعل",
        });
      }
      return { success: true };
    }),
});

// ==================== راوتر واتساب (ربط مباشر عبر الحاسوب السحابي) ====================
function whatsappFailure(error: unknown) {
  const typed = error instanceof wa.WhatsAppServiceError ? error : null;
  const kind = typed?.kind ?? "network";
  const messages: Record<string, string> = {
    not_configured: "خدمة واتساب غير مهيأة على الخادم",
    unauthorized: "تعذر التحقق من بيانات اعتماد خدمة واتساب",
    timeout: "انتهت مهلة الاتصال بخدمة واتساب",
    network: "تعذر الوصول إلى خدمة واتساب الخارجية",
    server: "خدمة واتساب أعادت خطأ داخلياً",
    invalid_response: "خدمة واتساب أعادت استجابة غير صالحة",
  };
  return {
    kind,
    message: messages[kind] ?? "تعذر الوصول إلى خدمة واتساب",
    retryable: typed?.retryable ?? true,
  };
}

const whatsappRouter = router({
  // حالة الاتصال الحالية
  status: adminSessionProcedure.query(async () => {
    if (!wa.isWhatsAppConfigured()) {
      return {
        configured: false,
        status: "disconnected" as const,
        number: null,
        name: null,
        error: null,
        configurationError: "WhatsApp service credentials are missing",
        queueLength: 0,
      };
    }
    try {
      const s = await wa.getWhatsAppStatus();
      return { configured: true, ...s };
    } catch (err) {
      const failure = whatsappFailure(err);
      return {
        configured: true,
        status: "disconnected" as const,
        number: null,
        name: null,
        error: failure.message,
        errorCode: failure.kind,
        retryable: failure.retryable,
        configurationError: null,
        queueLength: 0,
      };
    }
  }),
  // جلب رمز QR للربط
  qr: adminSessionProcedure.query(async () => {
    try {
      return await wa.getWhatsAppQR();
    } catch (error) {
      const failure = whatsappFailure(error);
      return { status: "disconnected", qr: null, error: failure.message, errorCode: failure.kind, retryable: failure.retryable };
    }
  }),
  // بدء الاتصال (توليد QR جديد)
  connect: adminSessionProcedure.mutation(async () => {
    try {
      await wa.connectWhatsApp();
      return { success: true };
    } catch (error) {
      const failure = whatsappFailure(error);
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: failure.message,
      });
    }
  }),
  // فصل الجلسة ومسح بياناتها
  disconnect: adminSessionProcedure.mutation(async () => {
    await wa.disconnectWhatsApp();
    return { success: true };
  }),
  // إرسال رسالة اختبار/فردية
  sendTest: adminSessionProcedure
    .input(
      z.object({
        phone: z.string().min(5),
        message: z.string().min(1).max(2000),
      })
    )
    .mutation(async ({ input }) => {
      await wa.sendWhatsAppMessage(input.phone, input.message, "test");
      return { success: true };
    }),
  // إرسال رسالة تذكيرية جماعية لعملاء محددين أو الكل
  sendReminder: adminSessionProcedure
    .input(
      z.object({
        customerIds: z.array(z.number()).optional(),
        message: z.string().min(1).max(2000),
      })
    )
    .mutation(async ({ input }) => {
      const all = await db.listAllCustomers();
      const targets = input.customerIds?.length
        ? all.filter(c => input.customerIds!.includes(c.id))
        : all;
      if (targets.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يوجد عملاء مستهدفون",
        });
      }
      const recipients = targets.map(c => ({ phone: c.phone, name: c.name }));
      const result = await wa.sendWhatsAppBulk(
        recipients,
        input.message,
        "reminder"
      );
      return { success: true, queued: result.queued };
    }),
  // سجل الرسائل المرسلة من الخدمة
  log: adminSessionProcedure.query(async () => {
    try {
      const r = await wa.getWhatsAppLog();
      return r.log as {
        phone: string;
        message: string;
        status: string;
        type?: string;
        error?: string;
        at: number;
      }[];
    } catch {
      return [];
    }
  }),
  invoiceSendLog: adminSessionProcedure
    .input(
      z.object({
        invoiceNumber: z.string().trim().min(1).max(32),
        invoiceUrl: z.string().trim().url().max(1024).nullable().optional(),
        customerName: z.string().trim().max(255).nullable().optional(),
        customerPhone: z.string().trim().max(64).nullable().optional(),
        messageText: z.string().max(5000),
        channel: z.enum(["direct_link", "file_share"]),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const id = await db.createWhatsappInvoiceSendLog({
        ...input,
        adminId: ctx.admin.id,
        status: "initiated",
      });
      return { success: true, id };
    }),
  invoiceSendLogs: adminSessionProcedure.query(async () =>
    db.listWhatsappInvoiceSendLogs(200)
  ),
  // مؤشر صحة الإرسال الشامل (للوحة الإدارة)
  health: adminSessionProcedure.query(async () => {
    if (!wa.isWhatsAppConfigured())
      return { available: false as const, health: null, error: "WhatsApp service is not configured" };
    try {
      const h = await wa.getWhatsAppHealth();
      return { available: true as const, health: h, error: null };
    } catch (error) {
      return {
        available: false as const,
        health: null,
        error: error instanceof Error ? error.message : "WhatsApp service unavailable",
      };
    }
  }),
  // تنظيف فوري لملفات الجلسة القديمة (يدوي من لوحة الإدارة)
  cleanupNow: adminSessionProcedure.mutation(async () => {
    const result = await wa.cleanupWhatsAppSession(14);
    return { success: true, ...result };
  }),
});

// ==================== COUPONS ROUTER ====================
const couponsRouter = router({
  // --- معاينة فاتورة PDF (إدارة) ---
  /** توليد فاتورة معاينة ببيانات تجريبية بالشعار والألوان الحالية — لا تُرسل لأحد */
  invoicePreviewSample: adminSessionProcedure.mutation(async () => {
    const meta = await buildInvoiceStoreMeta();
    const pdf = await generateInvoicePdf({
      orderNumber: "ORD-000000000",
      createdAt: new Date(),
      ...meta,
      customerName: "عميل تجريبي",
      customerPhone: "+97300000000",
      deliveryAddress: "شقة 1 مبنى 100 طريق 10 مجمع 101 المنامة",
      fulfillmentType: "delivery",
      paymentMethod: "cash",
      items: [
        { name: "صنف تجريبي أول", qty: 2, unitPrice: 2.5, lineTotal: 5.0 },
        { name: "صنف تجريبي ثانٍ", qty: 1, unitPrice: 1.25, lineTotal: 1.25 },
      ],
      subtotal: 6.25,
      deliveryFee: 1.0,
      couponCode: "SAMPLE10",
      couponDiscount: 0.625,
      grandTotal: 6.625,
      notes: "هذه فاتورة معاينة — لا تمثل طلباً حقيقياً",
    });
    return { pdfBase64: pdf.toString("base64") };
  }),
  /** توليد معاينة فاتورة لطلب متجر موجود دون إرسالها للعميل */
  invoicePreviewForOrder: adminSessionProcedure
    .input(z.object({ orderId: z.number() }))
    .mutation(async ({ input }) => {
      const order = await db.getOrderById(input.orderId);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (!order.storeItems) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "هذا الطلب ليس طلب متجر — لا توجد أصناف لفوترتها",
        });
      }
      let items: InvoiceItem[] = [];
      try {
        const parsed = JSON.parse(order.storeItems) as Array<{
          name: string;
          qty: number;
          price: number;
          salePrice?: number | null;
          lineTotal?: number | null;
        }>;
        items = parsed.map(i => ({
          name: i.name,
          qty: i.qty,
          unitPrice: i.salePrice ?? i.price,
          lineTotal: i.lineTotal ?? round3((i.salePrice ?? i.price) * i.qty),
        }));
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "تعذر قراءة أصناف الطلب",
        });
      }
      const subtotal =
        order.subtotal != null
          ? Number(order.subtotal)
          : round3(items.reduce((s, i) => s + i.lineTotal, 0));
      const deliveryFee =
        order.deliveryFee != null ? Number(order.deliveryFee) : 0;
      const couponDiscount =
        order.couponDiscount != null ? Number(order.couponDiscount) : 0;
      const grandTotal =
        order.grandTotal != null
          ? Number(order.grandTotal)
          : round3(subtotal + deliveryFee - couponDiscount);
      const meta = await buildInvoiceStoreMeta();
      const customer = await db.getCustomerById(order.customerId);
      const pdf = await generateInvoicePdf({
        orderNumber: order.orderNumber,
        createdAt: new Date(order.createdAt),
        ...meta,
        customerName: customer?.name ?? "عميل",
        customerPhone: customer?.phone ?? "",
        deliveryAddress: order.deliveryAddress || "",
        fulfillmentType:
          (order.fulfillmentType as "delivery" | "pickup") || "delivery",
        paymentMethod: order.paymentMethod || "cash",
        items,
        subtotal,
        deliveryFee,
        couponCode: order.couponCode,
        couponDiscount,
        grandTotal,
        notes: order.notes,
      });
      return {
        pdfBase64: pdf.toString("base64"),
        orderNumber: order.orderNumber,
      };
    }),
  couponCardPreview: adminSessionProcedure
    .input(z.object({
      couponId: z.number().int().positive(),
      theme: couponCardThemeSchema.optional(),
    }))
    .mutation(async ({ input }) => {
      const coupon = await db.getCouponById(input.couponId);
      if (!coupon) throw new TRPCError({ code: "NOT_FOUND", message: "الكوبون غير موجود" });
      const meta = await buildInvoiceStoreMeta();
      const theme = input.theme ?? await getCouponCardTheme();
      const pdf = await generateCouponCardPdf({
        code: coupon.code,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        minOrderTotal: coupon.minOrderTotal != null ? Number(coupon.minOrderTotal) : null,
        expiresAt: coupon.expiresAt,
        storeName: meta.storeName,
        storePhone: meta.storePhone,
        logoBase64: meta.logoBase64,
        theme,
      });
      return { pdfBase64: pdf.toString("base64"), code: coupon.code };
    }),
  couponCardsPreview: adminSessionProcedure
    .input(z.object({
      couponIds: z.array(z.number().int().positive()).min(1).max(100),
      theme: couponCardThemeSchema.optional(),
      pageLayout: z.enum(["a4", "letter", "a5", "thermal"]).default("a4"),
      printSettings: z.object({
        pageMarginMm: z.number().min(0).max(30).default(8),
        cardGapMm: z.number().min(0).max(20).default(4),
        showCutGuides: z.boolean().default(true),
      }).optional(),
    }))
    .mutation(async ({ input }) => {
      const uniqueIds = Array.from(new Set(input.couponIds));
      const coupons = await Promise.all(uniqueIds.map((id) => db.getCouponById(id)));
      const selected = coupons.filter((coupon): coupon is NonNullable<typeof coupon> => Boolean(coupon));
      if (!selected.length) throw new TRPCError({ code: "NOT_FOUND", message: "لم يتم العثور على كوبونات محددة" });
      const meta = await buildInvoiceStoreMeta();
      const theme = input.theme ?? await getCouponCardTheme();
      const pdf = await generateCouponCardsPdf(selected.map((coupon) => ({
        code: coupon.code,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        minOrderTotal: coupon.minOrderTotal != null ? Number(coupon.minOrderTotal) : null,
        expiresAt: coupon.expiresAt,
        storeName: meta.storeName,
        storePhone: meta.storePhone,
        logoBase64: meta.logoBase64,
        theme,
      })), input.pageLayout as CouponCardPageLayout, input.printSettings as Partial<CouponCardPrintSettings> | undefined);
      return { pdfBase64: pdf.toString("base64"), count: selected.length };
    }),
  couponCardTheme: adminSessionProcedure.query(() => getCouponCardTheme()),
  couponCardTemplates: adminSessionProcedure.query(() => getCouponCardTemplates()),
  saveCouponCardTemplate: adminSessionProcedure
    .input(couponCardTemplateSchema)
    .mutation(async ({ input }) => saveCouponCardTemplate(input)),
  activateCouponCardTemplate: adminSessionProcedure
    .input(z.object({ id: z.string().min(1).max(80) }))
    .mutation(async ({ input }) => activateCouponCardTemplate(input.id)),
  deleteCouponCardTemplate: adminSessionProcedure
    .input(z.object({ id: z.string().min(1).max(80) }))
    .mutation(async ({ input }) => {
      try {
        return await deleteCouponCardTemplate(input.id);
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر حذف القالب" });
      }
    }),
  setCouponCardTheme: adminSessionProcedure
    .input(couponCardThemeSchema)
    .mutation(async ({ input }) => setCouponCardTheme(input)),
  // --- إدارة (لوحة التحكم) ---
  list: adminSessionProcedure.query(async () => {
    return db.getAllCoupons();
  }),
  create: adminSessionProcedure
    .input(
      z.object({
        code: z.string().min(2).max(50),
        description: z.string().max(200).optional(),
        discountType: z.enum(["percent", "fixed"]),
        discountValue: z.number().positive(),
        maxDiscount: z.number().positive().nullable().optional(),
        minOrderTotal: z.number().min(0).nullable().optional(),
        maxUses: z.number().int().positive().nullable().optional(),
        maxUsesPerCustomer: z.number().int().positive().nullable().optional(),
        expiresAt: z.number().nullable().optional(),
        isActive: z.boolean().default(true),
      })
    )
    .mutation(async ({ input }) => {
      const code = input.code.trim().toUpperCase();
      if (input.discountType === "percent" && input.discountValue > 100) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "نسبة الخصم لا تتجاوز 100%",
        });
      }
      const existing = await db.getCouponByCode(code);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "يوجد كوبون بهذا الرمز مسبقاً",
        });
      }
      const id = await db.createCoupon({
        code,
        description: input.description || null,
        discountType: input.discountType,
        discountValue: String(input.discountValue),
        maxDiscount:
          input.maxDiscount != null ? String(input.maxDiscount) : null,
        minOrderTotal:
          input.minOrderTotal != null ? String(input.minOrderTotal) : null,
        maxUses: input.maxUses ?? null,
        maxUsesPerCustomer: input.maxUsesPerCustomer ?? null,
        expiresAt: input.expiresAt != null ? new Date(input.expiresAt) : null,
        isActive: input.isActive,
      });
      return { id };
    }),
  update: adminSessionProcedure
    .input(
      z.object({
        id: z.number(),
        description: z.string().max(200).optional(),
        discountType: z.enum(["percent", "fixed"]).optional(),
        discountValue: z.number().positive().optional(),
        maxDiscount: z.number().positive().nullable().optional(),
        minOrderTotal: z.number().min(0).nullable().optional(),
        maxUses: z.number().int().positive().nullable().optional(),
        maxUsesPerCustomer: z.number().int().positive().nullable().optional(),
        expiresAt: z.number().nullable().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...rest } = input;
      await db.updateCoupon(id, {
        ...(rest.description !== undefined
          ? { description: rest.description || null }
          : {}),
        ...(rest.discountType !== undefined
          ? { discountType: rest.discountType }
          : {}),
        ...(rest.discountValue !== undefined
          ? { discountValue: String(rest.discountValue) }
          : {}),
        ...(rest.maxDiscount !== undefined
          ? {
              maxDiscount:
                rest.maxDiscount != null ? String(rest.maxDiscount) : null,
            }
          : {}),
        ...(rest.minOrderTotal !== undefined
          ? {
              minOrderTotal:
                rest.minOrderTotal != null ? String(rest.minOrderTotal) : null,
            }
          : {}),
        ...(rest.maxUses !== undefined ? { maxUses: rest.maxUses } : {}),
        ...(rest.maxUsesPerCustomer !== undefined
          ? { maxUsesPerCustomer: rest.maxUsesPerCustomer }
          : {}),
        ...(rest.expiresAt !== undefined
          ? {
              expiresAt:
                rest.expiresAt != null ? new Date(rest.expiresAt) : null,
            }
          : {}),
        ...(rest.isActive !== undefined ? { isActive: rest.isActive } : {}),
      });
      return { success: true };
    }),
  remove: adminSessionProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await db.deleteCoupon(input.id);
      return { success: true };
    }),
  bulkAction: adminSessionProcedure
    .input(
      z.object({
        ids: z.array(z.number().int().positive()).min(1).max(200),
        action: z.enum(["activate", "deactivate", "delete"]),
      })
    )
    .mutation(async ({ input }) => {
      const result = await db.bulkUpdateCoupons(input.ids, input.action);
      return { success: true, affected: result.affected };
    }),
  usageLog: adminSessionProcedure.query(async () => {
    return db.getCouponUsageLog(200);
  }),
  // --- العميل: التحقق من كوبون قبل إتمام الطلب ---
  validate: publicProcedure
    .input(
      z.object({
        token: z.string(),
        code: z.string().min(1).max(50),
        subtotal: z.number().min(0),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const coupon = await db.getCouponByCode(input.code);
      const result = await validateCouponForCustomer(
        coupon,
        session.userId,
        round3(input.subtotal)
      );
      if (!result.ok) return { valid: false as const, reason: result.reason };
      return {
        valid: true as const,
        code: result.coupon.code,
        description: result.coupon.description,
        discountType: result.coupon.discountType,
        discount: result.discount,
      };
    }),
  // --- العميل: معلومات إتمام الطلب (رسوم التوصيل) ---
  checkoutInfo: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer") {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const feeRaw = await db
        .getAppSetting("store_delivery_fee")
        .catch(() => null);
      const deliveryFee =
        feeRaw != null && feeRaw !== "" && !isNaN(Number(feeRaw))
          ? round3(Number(feeRaw))
          : 0;
      return { deliveryFee };
    }),
  // --- إدارة: رسوم توصيل المتجر ---
  getDeliveryFee: adminSessionProcedure.query(async () => {
    const feeRaw = await db
      .getAppSetting("store_delivery_fee")
      .catch(() => null);
    return {
      deliveryFee:
        feeRaw != null && feeRaw !== "" && !isNaN(Number(feeRaw))
          ? Number(feeRaw)
          : 0,
    };
  }),
  setDeliveryFee: adminSessionProcedure
    .input(z.object({ deliveryFee: z.number().min(0) }))
    .mutation(async ({ input }) => {
      await db.setAppSetting(
        "store_delivery_fee",
        String(round3(input.deliveryFee))
      );
      return { success: true };
    }),
});

// ==================== وسائل التوصيل والدفع (إعدادات قابلة للإدارة) ====================
/** أكواد وسائل الدفع المدعومة في متجر العملاء */
const PAYMENT_METHOD_CODES = ["cash", "card", "benefit", "deferred"] as const;
type PaymentMethodCode = (typeof PAYMENT_METHOD_CODES)[number];

const PAYMENT_METHOD_DEFAULTS: Record<
  PaymentMethodCode,
  {
    nameAr: string;
    nameEn: string;
    enabled: boolean;
    requiresReceipt: boolean;
    requiresApproval: boolean;
  }
> = {
  cash: {
    nameAr: "نقداً عند الاستلام",
    nameEn: "Cash on delivery",
    enabled: true,
    requiresReceipt: false,
    requiresApproval: false,
  },
  card: {
    nameAr: "بطاقة",
    nameEn: "Card",
    enabled: true,
    requiresReceipt: false,
    requiresApproval: false,
  },
  benefit: {
    nameAr: "بنفت (تحويل)",
    nameEn: "BenefitPay",
    enabled: true,
    requiresReceipt: true,
    requiresApproval: true,
  },
  deferred: {
    nameAr: "آجل",
    nameEn: "Deferred",
    enabled: false,
    requiresReceipt: false,
    requiresApproval: false,
  },
};

/** خيارات التوصيل الثلاثة القابلة للتفعيل من الإدارة */
const DELIVERY_OPTION_CODES = ["local", "paid_zone", "pickup"] as const;
type DeliveryOptionCode = (typeof DELIVERY_OPTION_CODES)[number];

const DELIVERY_OPTION_DEFAULTS: Record<
  DeliveryOptionCode,
  { nameAr: string; nameEn: string; enabled: boolean }
> = {
  local: {
    nameAr: "توصيل إلى عنواني في الحد",
    nameEn: "Deliver to my address in Hidd",
    enabled: true,
  },
  paid_zone: {
    nameAr: "وسائل توصيل أخرى",
    nameEn: "Other delivery options",
    enabled: true,
  },
  pickup: {
    nameAr: "استلام من المحل",
    nameEn: "Pickup from store",
    enabled: true,
  },
};

type PaymentMethodConfig =
  (typeof PAYMENT_METHOD_DEFAULTS)[PaymentMethodCode] & {
    code: PaymentMethodCode;
  };
type DeliveryOptionConfig =
  (typeof DELIVERY_OPTION_DEFAULTS)[DeliveryOptionCode] & {
    code: DeliveryOptionCode;
  };

/** قراءة إعدادات وسائل الدفع مدمجة مع القيم الافتراضية */
export async function readPaymentMethodsConfig(): Promise<
  PaymentMethodConfig[]
> {
  let stored: Record<string, Partial<PaymentMethodConfig>> = {};
  try {
    const raw = await db.getAppSetting("payment_methods_config");
    if (raw && raw.trim())
      stored = JSON.parse(raw) as Record<string, Partial<PaymentMethodConfig>>;
  } catch {
    stored = {};
  }
  return PAYMENT_METHOD_CODES.map(code => ({
    code,
    ...PAYMENT_METHOD_DEFAULTS[code],
    ...(stored[code] ?? {}),
  }));
}

/** قراءة إعدادات خيارات التوصيل مدمجة مع القيم الافتراضية */
export async function readDeliveryOptionsConfig(): Promise<
  DeliveryOptionConfig[]
> {
  let stored: Record<string, Partial<DeliveryOptionConfig>> = {};
  try {
    const raw = await db.getAppSetting("delivery_options_config");
    if (raw && raw.trim())
      stored = JSON.parse(raw) as Record<string, Partial<DeliveryOptionConfig>>;
  } catch {
    stored = {};
  }
  return DELIVERY_OPTION_CODES.map(code => ({
    code,
    ...DELIVERY_OPTION_DEFAULTS[code],
    ...(stored[code] ?? {}),
  }));
}

// ==================== قوالب رسائل واتساب لحالات الطلب ====================
/** أنواع القوالب المدعومة */
export const WA_TEMPLATE_KINDS = [
  "welcome",
  "welcomeEn",
  "reward",
  "rewardEn",
  "approved",
  "rejected",
  "accepted",
  "inDelivery",
  "delivered",
] as const;
export type WaTemplateKind = (typeof WA_TEMPLATE_KINDS)[number];

/** مفاتيح تخزين القوالب في appSettings */
export const WA_TEMPLATE_KEYS = {
  welcome: "wa_template_customer_welcome",
  welcomeEn: "wa_template_customer_welcome_en",
  reward: "wa_template_pos_reward",
  rewardEn: "wa_template_pos_reward_en",
  approved: "wa_template_order_approved",
  rejected: "wa_template_order_rejected",
  accepted: "wa_template_order_accepted",
  inDelivery: "wa_template_order_in_delivery",
  delivered: "wa_template_order_delivered",
  approvedEnabled: "wa_template_order_approved_enabled",
  rejectedEnabled: "wa_template_order_rejected_enabled",
  acceptedEnabled: "wa_template_order_accepted_enabled",
  inDeliveryEnabled: "wa_template_order_in_delivery_enabled",
  deliveredEnabled: "wa_template_order_delivered_enabled",
  welcomeEnabled: "wa_template_customer_welcome_enabled",
  welcomeEnEnabled: "wa_template_customer_welcome_en_enabled",
  rewardEnabled: "wa_template_pos_reward_enabled",
  rewardEnEnabled: "wa_template_pos_reward_en_enabled",
} as const;

/** المتغيّرات المتاحة للمديرين داخل القوالب */
export const WA_TEMPLATE_VARIABLES = [
  { key: "{{customerName}}", labelAr: "اسم العميل", labelEn: "Customer name" },
  { key: "{{orderNumber}}", labelAr: "رقم الطلب", labelEn: "Order number" },
  { key: "{{total}}", labelAr: "الإجمالي المستحق", labelEn: "Order total" },
  { key: "{{reason}}", labelAr: "سبب الرفض", labelEn: "Rejection reason" },
  { key: "{{zone}}", labelAr: "منطقة التوصيل", labelEn: "Delivery zone" },
  {
    key: "{{paymentMethod}}",
    labelAr: "وسيلة الدفع",
    labelEn: "Payment method",
  },
  { key: "{{driverName}}", labelAr: "اسم المندوب", labelEn: "Driver name" },
  { key: "{{driverPhone}}", labelAr: "هاتف المندوب", labelEn: "Driver phone" },
  {
    key: "{{invoiceNumber}}",
    labelAr: "رقم الفاتورة",
    labelEn: "Invoice number",
  },
  {
    key: "{{earnedPoints}}",
    labelAr: "النقاط المكتسبة",
    labelEn: "Earned points",
  },
  {
    key: "{{pointsBalance}}",
    labelAr: "الرصيد الإجمالي للنقاط",
    labelEn: "Total points balance",
  },
  { key: "{{status}}", labelAr: "حالة الطلب", labelEn: "Order status" },
] as const;

export const DEFAULT_WA_APPROVED_TEMPLATE =
  "مرحباً {{customerName}}، تمت الموافقة على طلبك رقم #{{orderNumber}} وجارٍ تجهيزه.\nالإجمالي: {{total}}\n\nشكراً لثقتك بنا.";

export const DEFAULT_WA_REJECTED_TEMPLATE =
  "مرحباً {{customerName}}، نعتذر — تم رفض طلبك رقم #{{orderNumber}}.\nسبب الرفض: {{reason}}\n\nيمكنك تعديل بيانات الدفع وإعادة إرسال الطلب، أو التواصل مع خدمة العملاء للمساعدة.";

export const DEFAULT_WA_ACCEPTED_TEMPLATE =
  "مرحباً {{customerName}}، تم استلام طلبك رقم #{{orderNumber}} من المندوب {{driverName}}.\nللتواصل معه: {{driverPhone}}\n\nسنبلغك عند انطلاق التوصيل.";

export const DEFAULT_WA_IN_DELIVERY_TEMPLATE =
  "مرحباً {{customerName}}، طلبك رقم #{{orderNumber}} في الطريق إليك الآن مع المندوب {{driverName}}.\nرقم الفاتورة: {{invoiceNumber}}\nالإجمالي: {{total}}\n\nيرجى التأكد من إمكانية استلام الطلب.";

export const DEFAULT_WA_DELIVERED_TEMPLATE =
  "مرحباً {{customerName}}، تم تسليم طلبك رقم #{{orderNumber}} بنجاح.\nوسيلة الدفع: {{paymentMethod}}\nالإجمالي: {{total}}\n\nنشكرك على ثقتك، ويسعدنا تقييمك لخدمة التوصيل.";

export const DEFAULT_WA_WELCOME_TEMPLATE =
  `عزيزي العميل {{customerName}}\nنرحب بكم في برنامج المكافآت من مصدر\nللاطلاع على نقاط المكافآت لديكم\nيمكنكم الدخول إلى برنامج العملاء\nالذي يحتوي على الطلبات ومتابعة الطلبات\nونقاط المكافآت المكتسبة\nمن خلال الموقع التالي :\n\n${PUBLIC_APP_URL}/customer\nلاستفسار والتواصل\nخدمة العملاء\n33030137`;

export const DEFAULT_WA_WELCOME_EN_TEMPLATE =
  `Dear customer {{customerName}}\nWelcome to Masdar Rewards Program.\nTo view your reward points,\nplease log in to the customer portal,\nwhere you can view orders, track deliveries,\nand review your earned reward points:\n\n${PUBLIC_APP_URL}/customer\nFor inquiries and support\nCustomer Service\n33030137`;

export const DEFAULT_WA_REWARD_TEMPLATE =
  `عزيزي العميل {{customerName}}،\nشكراً لإتمام فاتورتك رقم {{invoiceNumber}} من مصدر.\nتمت إضافة {{earnedPoints}} نقطة إلى حسابك.\nرصيدك الإجمالي الحالي: {{pointsBalance}} نقطة.\n\nيمكنك متابعة نقاطك وطلباتك من خلال:\n${PUBLIC_APP_URL}/customer`;

export const DEFAULT_WA_REWARD_EN_TEMPLATE =
  `Dear {{customerName}},\nThank you for completing invoice {{invoiceNumber}} with Masdar.\n{{earnedPoints}} points were added to your account.\nYour current total balance is {{pointsBalance}} points.\n\nView your points and orders at:\n${PUBLIC_APP_URL}/customer`;

/** خرائط القوالب الافتراضية ومفاتيحها لكل نوع */
export const WA_TEMPLATE_DEFAULTS: Record<WaTemplateKind, string> = {
  welcome: DEFAULT_WA_WELCOME_TEMPLATE,
  welcomeEn: DEFAULT_WA_WELCOME_EN_TEMPLATE,
  reward: DEFAULT_WA_REWARD_TEMPLATE,
  rewardEn: DEFAULT_WA_REWARD_EN_TEMPLATE,
  approved: DEFAULT_WA_APPROVED_TEMPLATE,
  rejected: DEFAULT_WA_REJECTED_TEMPLATE,
  accepted: DEFAULT_WA_ACCEPTED_TEMPLATE,
  inDelivery: DEFAULT_WA_IN_DELIVERY_TEMPLATE,
  delivered: DEFAULT_WA_DELIVERED_TEMPLATE,
};

const WA_TEMPLATE_SETTING_KEY: Record<WaTemplateKind, string> = {
  welcome: WA_TEMPLATE_KEYS.welcome,
  welcomeEn: WA_TEMPLATE_KEYS.welcomeEn,
  reward: WA_TEMPLATE_KEYS.reward,
  rewardEn: WA_TEMPLATE_KEYS.rewardEn,
  approved: WA_TEMPLATE_KEYS.approved,
  rejected: WA_TEMPLATE_KEYS.rejected,
  accepted: WA_TEMPLATE_KEYS.accepted,
  inDelivery: WA_TEMPLATE_KEYS.inDelivery,
  delivered: WA_TEMPLATE_KEYS.delivered,
};

const WA_TEMPLATE_ENABLED_KEY: Record<WaTemplateKind, string> = {
  welcome: WA_TEMPLATE_KEYS.welcomeEnabled,
  welcomeEn: WA_TEMPLATE_KEYS.welcomeEnEnabled,
  reward: WA_TEMPLATE_KEYS.rewardEnabled,
  rewardEn: WA_TEMPLATE_KEYS.rewardEnEnabled,
  approved: WA_TEMPLATE_KEYS.approvedEnabled,
  rejected: WA_TEMPLATE_KEYS.rejectedEnabled,
  accepted: WA_TEMPLATE_KEYS.acceptedEnabled,
  inDelivery: WA_TEMPLATE_KEYS.inDeliveryEnabled,
  delivered: WA_TEMPLATE_KEYS.deliveredEnabled,
};

/** استبدال متغيّرات القالب بقيم الطلب الفعلية */
export function renderWaTemplate(
  template: string,
  vars: {
    customerName?: string | null;
    orderNumber?: string | null;
    total?: string | null;
    reason?: string | null;
    zone?: string | null;
    paymentMethod?: string | null;
    driverName?: string | null;
    driverPhone?: string | null;
    invoiceNumber?: string | null;
    earnedPoints?: string | number | null;
    pointsBalance?: string | number | null;
    status?: string | null;
  }
): string {
  const map: Record<string, string> = {
    customerName: vars.customerName ?? "",
    orderNumber: vars.orderNumber ?? "",
    total: vars.total ?? "",
    reason: vars.reason ?? "",
    zone: vars.zone ?? "",
    paymentMethod: vars.paymentMethod ?? "",
    driverName: vars.driverName ?? "",
    driverPhone: vars.driverPhone ?? "",
    invoiceNumber: vars.invoiceNumber ?? "",
    earnedPoints: String(vars.earnedPoints ?? ""),
    pointsBalance: String(vars.pointsBalance ?? ""),
    status: vars.status ?? "",
  };
  return template
    .replace(
      /\{\{\s*(customerName|customer name|orderNumber|total|reason|zone|paymentMethod|driverName|driverPhone|invoiceNumber|earnedPoints|pointsBalance|status)\s*\}\}/g,
      (_m, k: string) => map[k === "customer name" ? "customerName" : k] ?? ""
    )
    .trim();
}

/** قراءة قالب مخصّص من الإعدادات مع السقوط إلى الافتراضي، وحالة التفعيل */
export async function readWaTemplate(kind: WaTemplateKind) {
  const [tpl, enabledRaw] = await Promise.all([
    db.getAppSetting(WA_TEMPLATE_SETTING_KEY[kind]).catch(() => null),
    db.getAppSetting(WA_TEMPLATE_ENABLED_KEY[kind]).catch(() => null),
  ]);
  const fallback = WA_TEMPLATE_DEFAULTS[kind];
  return {
    template: tpl && tpl.trim() !== "" ? tpl : fallback,
    enabled: enabledRaw !== "0",
  };
}

/** تسميات حالات الطلب بالعربية لاستخدام {{status}} */
const WA_STATUS_LABEL_AR: Record<string, string> = {
  new: "جديد",
  accepted: "تم استلام الطلب من المندوب",
  in_delivery: "جاري التوصيل",
  delivered: "تم التسليم بنجاح",
  cancelled: "ملغى",
};

/** تسميات وسائل الدفع بالعربية */
const WA_PAYMENT_LABEL_AR: Record<string, string> = {
  cash: "نقداً عند الاستلام",
  card: "بطاقة",
  benefit: "بنفت (تحويل)",
  deferred: "آجل",
};

/**
 * إرسال رسالة واتساب للعميل عند تغيير حالة الطلب حسب القالب المخصّص.
 * لا يرمي أي استثناء: فشل الإرسال لا يعطّل تحديث الحالة.
 */
export async function notifyCustomerOrderStage(
  orderId: number,
  kind: Extract<WaTemplateKind, "accepted" | "inDelivery" | "delivered">
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const order = await db.getOrderById(orderId);
    if (!order) return { sent: false, reason: "order_not_found" };
    const { template, enabled } = await readWaTemplate(kind);
    if (!enabled) return { sent: false, reason: "disabled" };

    const customer = order.customerId
      ? await db.getCustomerById(order.customerId)
      : null;
    const phone = customer?.phone ?? (order as any).customerPhone ?? null;
    if (!phone) return { sent: false, reason: "no_phone" };

    const driver = order.driverId
      ? await db.getDriverById(order.driverId)
      : null;
    const message = renderWaTemplate(template, {
      customerName: customer?.name ?? (order as any).customerName ?? "",
      orderNumber: order.orderNumber ?? String(order.id),
      total: order.grandTotal
        ? `${Number(order.grandTotal).toFixed(3)} د.ب`
        : "",
      zone: (order as any).deliveryZoneName ?? "",
      paymentMethod: order.paymentMethod
        ? (WA_PAYMENT_LABEL_AR[order.paymentMethod] ?? order.paymentMethod)
        : "",
      driverName: driver?.name ?? "",
      driverPhone: driver?.phone ?? "",
      invoiceNumber: order.invoiceNumber ?? "",
      status: WA_STATUS_LABEL_AR[order.status] ?? order.status,
    });
    if (!message) return { sent: false, reason: "empty_message" };
    const ok = await wa.trySendWhatsAppMessage(phone, message, `order_${kind}`);
    return { sent: ok };
  } catch (err) {
    console.error("[WA] notifyCustomerOrderStage failed", err);
    return { sent: false, reason: "error" };
  }
}

const ELECTRONIC_PAYMENT_PROVIDER_CODES = [
  "benefit_gateway",
  "tap",
  "myfatoorah",
  "paytabs",
] as const;

const DEFAULT_ELECTRONIC_PAYMENT_PROVIDERS = [
  {
    code: "benefit_gateway",
    nameAr: "بوابة بنفت",
    nameEn: "Benefit Payment Gateway",
  },
  { code: "tap", nameAr: "تاب للمدفوعات", nameEn: "Tap Payments" },
  { code: "myfatoorah", nameAr: "ماي فاتورة", nameEn: "MyFatoorah" },
  { code: "paytabs", nameAr: "باي تابس", nameEn: "PayTabs" },
] as const;

const electronicPaymentProviderSchema = z.object({
  code: z.enum(ELECTRONIC_PAYMENT_PROVIDER_CODES),
  nameAr: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  enabled: z.boolean(),
  mode: z.enum(["test", "live"]),
  merchantId: z.string().max(200),
  publicKey: z.string().max(1000),
  callbackUrl: z.string().url().max(500).or(z.literal("")),
});

type ElectronicPaymentProviderConfig = z.infer<
  typeof electronicPaymentProviderSchema
>;

async function readElectronicPaymentProvidersConfig(): Promise<
  ElectronicPaymentProviderConfig[]
> {
  const fallback = DEFAULT_ELECTRONIC_PAYMENT_PROVIDERS.map(provider => ({
    ...provider,
    enabled: false,
    mode: "test" as const,
    merchantId: "",
    publicKey: "",
    callbackUrl: "",
  }));
  const raw = await db
    .getAppSetting("electronic_payment_providers_config")
    .catch(() => null);
  if (!raw) return fallback;
  try {
    const saved = z
      .array(electronicPaymentProviderSchema)
      .safeParse(JSON.parse(raw));
    if (!saved.success) return fallback;
    return fallback.map(
      provider =>
        saved.data.find(item => item.code === provider.code) ?? provider
    );
  } catch {
    return fallback;
  }
}

function getTapCheckoutConfiguration(
  providers: ElectronicPaymentProviderConfig[]
) {
  const tap = providers.find(provider => provider.code === "tap");
  if (!tap?.enabled) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "الدفع عبر Tap غير مفعّل حالياً.",
    });
  }
  const merchantId = tap.merchantId.trim();
  if (!merchantId) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "يلزم حفظ معرّف تاجر Tap قبل بدء الدفع.",
    });
  }
  const secret = getTapSecretForEnvironment(tap.mode);
  if (!secret) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "مفتاح Tap السري غير جاهز للوضع المختار.",
    });
  }
  let webhookUrl: URL;
  try {
    webhookUrl = new URL(tap.callbackUrl);
  } catch {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "يلزم إعداد رابط Webhook آمن لـ Tap.",
    });
  }
  if (
    webhookUrl.protocol !== "https:" ||
    webhookUrl.username ||
    webhookUrl.password ||
    webhookUrl.hostname === "localhost" ||
    webhookUrl.hostname === "127.0.0.1" ||
    webhookUrl.pathname !== "/api/tap/webhook"
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "رابط Webhook لـ Tap يجب أن يكون HTTPS عاماً وينتهي بالمسار /api/tap/webhook.",
    });
  }
  const redirectUrl = new URL("/customer/payment-result", webhookUrl.origin);
  return {
    environment: tap.mode,
    merchantId,
    secret,
    webhookUrl: webhookUrl.toString(),
    redirectUrl: redirectUrl.toString(),
  };
}

function getTapApplePayConfiguration(
  providers: ElectronicPaymentProviderConfig[]
) {
  const tap = providers.find(provider => provider.code === "tap");
  if (!tap?.enabled)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "الدفع عبر Tap غير مفعّل حالياً.",
    });
  const merchantId = tap.merchantId.trim();
  const publicKey = tap.publicKey.trim();
  const secret = getTapSecretForEnvironment(tap.mode);
  const expectedPublicKeyPrefix = tap.mode === "test" ? "pk_test_" : "pk_live_";
  if (!merchantId || !publicKey || !secret)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "يلزم تفعيل Apple Pay وإضافة المفتاح العام والسري ومعرّف تاجر Tap.",
    });
  if (!publicKey.startsWith(expectedPublicKeyPrefix))
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `مفتاح Apple Pay العام غير صالح. استخدم مفتاح Tap العام الذي يبدأ بـ ${expectedPublicKeyPrefix}، ولا تستخدم المفتاح السري هنا.`,
    });
  let domain = process.env.TAP_APPLE_PAY_DOMAIN?.trim() ?? "";
  if (!domain) {
    try {
      domain = new URL(tap.callbackUrl).hostname;
    } catch {
      domain = "";
    }
  }
  if (!domain || domain === "localhost" || domain === "127.0.0.1")
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "يلزم تسجيل نطاق Apple Pay العام لدى Tap.",
    });
  return {
    environment:
      tap.mode === "test" ? ("sandbox" as const) : ("production" as const),
    merchantId,
    publicKey,
    domain,
    secret,
  };
}

const applePayDomainCheckCache = new Map<
  string,
  { ok: boolean; checkedAt: number }
>();

async function probeApplePayDomainAssociation(domain: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(
      `https://${domain}/.well-known/apple-developer-merchantid-domain-association`,
      {
        headers: { Accept: "text/plain" },
        redirect: "manual",
        signal: controller.signal,
      }
    );
    const body = await response.text();
    const contentType = response.headers.get("content-type") ?? "";
    const ok =
      response.status === 200 &&
      body.trim().length > 0 &&
      !/page not found|not configured|<html/i.test(body);
    return {
      ok,
      domain,
      status: response.status,
      contentType: contentType.slice(0, 120),
      length: body.length,
      reason: ok
        ? null
        : response.status !== 200
          ? `HTTP ${response.status}`
          : body.trim().length === 0
            ? "empty response"
            : /<html/i.test(body)
              ? "HTML response instead of plain text"
              : "invalid association response",
    } as const;
  } catch (error) {
    return {
      ok: false as const,
      domain,
      status: null,
      contentType: "",
      length: 0,
      reason:
        error instanceof Error && error.name === "AbortError"
          ? "timeout"
          : "network error",
    } as const;
  } finally {
    clearTimeout(timeout);
  }
}

async function assertApplePayDomainAssociation(domain: string) {
  const cached = applePayDomainCheckCache.get(domain);
  if (cached && Date.now() - cached.checkedAt < 60_000) {
    if (!cached.ok) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "ملف تحقق نطاق Apple Pay غير متاح. ارفع ملف Tap إلى /.well-known/apple-developer-merchantid-domain-association ثم أعد المحاولة.",
      });
    }
    return;
  }
  const probe = await probeApplePayDomainAssociation(domain);
  applePayDomainCheckCache.set(domain, { ok: probe.ok, checkedAt: Date.now() });
  if (!probe.ok) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "ملف تحقق نطاق Apple Pay غير متاح. ارفع ملف Tap إلى /.well-known/apple-developer-merchantid-domain-association ثم أعد المحاولة.",
    });
  }
}

/** لا يعرض سوى حالة الجاهزية والوضع؛ لا تمر المفاتيح أو المعرفات إلى المتصفح. */
function getPublicTapCheckoutAvailability(
  providers: ElectronicPaymentProviderConfig[]
) {
  try {
    const configuration = getTapCheckoutConfiguration(providers);
    return {
      tapHostedCheckoutAvailable: true,
      tapHostedCheckoutMode: configuration.environment,
    } as const;
  } catch {
    return {
      tapHostedCheckoutAvailable: false,
      tapHostedCheckoutMode: null,
    } as const;
  }
}

const deliveryRouter = router({
  // ---------- مناطق التوصيل المدفوعة ----------
  /** الإدارة: جميع المناطق */
  zonesList: adminSessionProcedure.query(async () => {
    return db.getDeliveryZones();
  }),
  zoneCreate: adminSessionProcedure
    .input(
      z.object({
        name: z.string().min(1).max(120),
        nameEn: z.string().max(120).optional(),
        fee: z.number().min(0),
        centerLat: z.number().min(-90).max(90).nullable().optional(),
        centerLng: z.number().min(-180).max(180).nullable().optional(),
        radiusKm: z.number().min(0.1).max(500).nullable().optional(),
        isActive: z.boolean().default(true),
        sortOrder: z.number().int().min(0).default(0),
      })
    )
    .mutation(async ({ input }) => {
      const id = await db.createDeliveryZone({
        name: input.name.trim(),
        nameEn: input.nameEn?.trim() || null,
        fee: String(round3(input.fee)),
        centerLat: input.centerLat != null ? String(input.centerLat) : null,
        centerLng: input.centerLng != null ? String(input.centerLng) : null,
        radiusKm: input.radiusKm != null ? String(input.radiusKm) : null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      });
      return { id };
    }),
  zoneUpdate: adminSessionProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().min(1).max(120).optional(),
        nameEn: z.string().max(120).nullable().optional(),
        fee: z.number().min(0).optional(),
        centerLat: z.number().min(-90).max(90).nullable().optional(),
        centerLng: z.number().min(-180).max(180).nullable().optional(),
        radiusKm: z.number().min(0.1).max(500).nullable().optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().int().min(0).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...rest } = input;
      await db.updateDeliveryZone(id, {
        ...(rest.name !== undefined ? { name: rest.name.trim() } : {}),
        ...(rest.nameEn !== undefined
          ? { nameEn: rest.nameEn?.trim() || null }
          : {}),
        ...(rest.fee !== undefined ? { fee: String(round3(rest.fee)) } : {}),
        ...(rest.centerLat !== undefined
          ? {
              centerLat: rest.centerLat != null ? String(rest.centerLat) : null,
            }
          : {}),
        ...(rest.centerLng !== undefined
          ? {
              centerLng: rest.centerLng != null ? String(rest.centerLng) : null,
            }
          : {}),
        ...(rest.radiusKm !== undefined
          ? { radiusKm: rest.radiusKm != null ? String(rest.radiusKm) : null }
          : {}),
        ...(rest.isActive !== undefined ? { isActive: rest.isActive } : {}),
        ...(rest.sortOrder !== undefined ? { sortOrder: rest.sortOrder } : {}),
      });
      return { success: true };
    }),
  zoneRemove: adminSessionProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await db.deleteDeliveryZone(input.id);
      return { success: true };
    }),
  // ---------- إعدادات خيارات التوصيل ----------
  optionsAdmin: adminSessionProcedure.query(async () => {
    const options = await readDeliveryOptionsConfig();
    const feeRaw = await db
      .getAppSetting("store_delivery_fee")
      .catch(() => null);
    const localDeliveryFee =
      feeRaw != null && feeRaw !== "" && !isNaN(Number(feeRaw))
        ? round3(Number(feeRaw))
        : 0;
    return { options, localDeliveryFee };
  }),
  setOptions: adminSessionProcedure
    .input(
      z.object({
        options: z.array(
          z.object({
            code: z.enum(DELIVERY_OPTION_CODES),
            nameAr: z.string().min(1).max(120),
            nameEn: z.string().min(1).max(120),
            enabled: z.boolean(),
          })
        ),
        localDeliveryFee: z.number().min(0).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const map: Record<
        string,
        { nameAr: string; nameEn: string; enabled: boolean }
      > = {};
      for (const o of input.options) {
        map[o.code] = {
          nameAr: o.nameAr.trim(),
          nameEn: o.nameEn.trim(),
          enabled: o.enabled,
        };
      }
      await db.setAppSetting("delivery_options_config", JSON.stringify(map));
      if (input.localDeliveryFee !== undefined) {
        await db.setAppSetting(
          "store_delivery_fee",
          String(round3(input.localDeliveryFee))
        );
      }
      return { success: true };
    }),
  // ---------- إعدادات وسائل الدفع ----------
  paymentMethodsAdmin: adminSessionProcedure.query(async () => {
    const methods = await readPaymentMethodsConfig();
    const benefitAccount =
      (await db.getAppSetting("benefit_account").catch(() => null)) ?? "";
    const benefitNote =
      (await db.getAppSetting("benefit_note").catch(() => null)) ?? "";
    return { methods, benefitAccount, benefitNote };
  }),
  setPaymentMethods: adminSessionProcedure
    .input(
      z.object({
        methods: z.array(
          z.object({
            code: z.enum(PAYMENT_METHOD_CODES),
            nameAr: z.string().min(1).max(120),
            nameEn: z.string().min(1).max(120),
            enabled: z.boolean(),
            requiresReceipt: z.boolean(),
            requiresApproval: z.boolean(),
          })
        ),
        benefitAccount: z.string().max(120).optional(),
        benefitNote: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const map: Record<string, Omit<PaymentMethodConfig, "code">> = {};
      for (const m of input.methods) {
        map[m.code] = {
          nameAr: m.nameAr.trim(),
          nameEn: m.nameEn.trim(),
          enabled: m.enabled,
          requiresReceipt: m.requiresReceipt,
          requiresApproval: m.requiresApproval,
        };
      }
      await db.setAppSetting("payment_methods_config", JSON.stringify(map));
      if (input.benefitAccount !== undefined) {
        await db.setAppSetting("benefit_account", input.benefitAccount.trim());
      }
      if (input.benefitNote !== undefined) {
        await db.setAppSetting("benefit_note", input.benefitNote.trim());
      }
      return { success: true };
    }),
  // ---------- مزودو المدفوعات الإلكترونية المباشرة ----------
  tapFailuresAdmin: adminSessionProcedure.query(async () => {
    return { failures: await db.listRecentTapPaymentFailures(12) };
  }),
  tapPaymentLogsAdmin: adminSessionProcedure
    .input(
      z
        .object({
          status: z
            .enum([
              "all",
              "pending",
              "initiated",
              "authorized",
              "captured",
              "failed",
              "cancelled",
              "expired",
            ])
            .default("all"),
          environment: z.enum(["all", "test", "live"]).default("all"),
          search: z.string().trim().max(100).default(""),
        })
        .optional()
    )
    .query(async ({ input }) => {
      return {
        transactions: await db.listRecentTapPaymentTransactions({
          limit: 50,
          status: input?.status,
          environment: input?.environment,
          search: input?.search,
        }),
      };
    }),
  tapDomainAssociationAdmin: adminSessionProcedure.query(async () => ({
    configured: Boolean(
      (
        await db
          .getAppSetting("tap_apple_pay_domain_association")
          .catch(() => null)
      )?.trim()
    ),
  })),
  tapDomainAssociationCheckAdmin: adminSessionProcedure.query(async () => {
    try {
      const configuration = getTapApplePayConfiguration(
        await readElectronicPaymentProvidersConfig()
      );
      return await probeApplePayDomainAssociation(configuration.domain);
    } catch (error) {
      return {
        ok: false as const,
        domain: null,
        status: null,
        contentType: "",
        length: 0,
        reason:
          error instanceof TRPCError
            ? error.message
            : "Apple Pay is not configured",
      };
    }
  }),
  setTapDomainAssociation: adminSessionProcedure
    .input(z.object({ content: z.string().trim().min(20).max(100_000) }))
    .mutation(async ({ input }) => {
      await db.setAppSetting(
        "tap_apple_pay_domain_association",
        input.content.trim()
      );
      applePayDomainCheckCache.clear();
      return { success: true };
    }),
  electronicProvidersAdmin: adminSessionProcedure.query(async () => {
    return {
      providers: await readElectronicPaymentProvidersConfig(),
      // Do not expose secret values or their type. The client only needs a readiness flag.
      tapReadiness: {
        test: Boolean(getTapSecretForEnvironment("test")),
        live: Boolean(getTapSecretForEnvironment("live")),
      },
    };
  }),
  testTapConnection: adminSessionProcedure
    .input(
      z.object({
        mode: z.enum(["test", "live"]),
        merchantId: z.string().trim().min(1).max(200),
        publicKey: z.string().trim().min(1).max(1000),
        callbackUrl: z.string().url().max(500),
      })
    )
    .mutation(async ({ input }) => {
      const expectedPublicKeyPrefix =
        input.mode === "test" ? "pk_test_" : "pk_live_";
      if (!input.publicKey.startsWith(expectedPublicKeyPrefix)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `المفتاح العام لا يطابق وضع ${input.mode === "live" ? "الإنتاج" : "التجربة"}. استخدم مفتاحاً يبدأ بـ ${expectedPublicKeyPrefix}.`,
        });
      }
      let webhookUrl: URL;
      try {
        webhookUrl = new URL(input.callbackUrl);
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "رابط Webhook غير صالح.",
        });
      }
      if (
        webhookUrl.protocol !== "https:" ||
        webhookUrl.hostname === "localhost" ||
        webhookUrl.hostname === "127.0.0.1" ||
        webhookUrl.pathname !== "/api/tap/webhook"
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "رابط Webhook يجب أن يكون HTTPS عاماً وينتهي بالمسار /api/tap/webhook.",
        });
      }
      const secret = getTapSecretForEnvironment(input.mode);
      if (!secret) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `مفتاح Tap السري ${input.mode === "live" ? "sk_live_" : "sk_test_"} غير جاهز عبر إدارة الأسرار.`,
        });
      }
      try {
        const result = await testTapConnection({
          secret,
          environment: input.mode,
        });
        return {
          ...result,
          merchantId: input.merchantId,
          checkedAt: new Date().toISOString(),
        };
      } catch (error) {
        if (error instanceof TapPaymentError) {
          const diagnostics = [
            error.providerCode ? `Tap code: ${error.providerCode}` : null,
            error.httpStatus ? `HTTP: ${error.httpStatus}` : null,
          ]
            .filter(Boolean)
            .join(" · ");
          throw new TRPCError({
            code:
              error.reason === "configuration"
                ? "PRECONDITION_FAILED"
                : "BAD_GATEWAY",
            message: diagnostics
              ? `${error.message} (${diagnostics})`
              : error.message,
          });
        }
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: "تعذر اختبار الاتصال بخوادم Tap.",
        });
      }
    }),
  setElectronicProviders: adminSessionProcedure
    .input(
      z.object({
        providers: z.array(electronicPaymentProviderSchema).length(4),
      })
    )
    .mutation(async ({ input }) => {
      const uniqueCodes = new Set(
        input.providers.map(provider => provider.code)
      );
      if (uniqueCodes.size !== ELECTRONIC_PAYMENT_PROVIDER_CODES.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "يجب إعداد كل مزود دفع مرة واحدة فقط.",
        });
      }
      const tap = input.providers.find(provider => provider.code === "tap");
      if (tap?.publicKey.trim()) {
        const expectedPrefix = tap.mode === "test" ? "pk_test_" : "pk_live_";
        if (!tap.publicKey.trim().startsWith(expectedPrefix)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `مفتاح Apple Pay العام غير صالح. استخدم مفتاح Tap الذي يبدأ بـ ${expectedPrefix}، ولا تحفظ مفتاحاً سرياً يبدأ بـ sk_.`,
          });
        }
      }
      if (tap?.enabled) {
        const secretReady =
          tap.mode === "test"
            ? Boolean(getTapSecretForEnvironment("test"))
            : Boolean(getTapSecretForEnvironment("live"));
        if (!secretReady) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              tap.mode === "test"
                ? "لا يمكن تفعيل Tap في وضع التجربة قبل إضافة المفتاح السري التجريبي عبر إدارة الأسرار."
                : "لا يمكن تفعيل Tap في وضع الإنتاج قبل إضافة المفتاح السري للإنتاج عبر إدارة الأسرار.",
          });
        }
      }
      await db.setAppSetting(
        "electronic_payment_providers_config",
        JSON.stringify(input.providers)
      );
      return { success: true };
    }),
  // ---------- العميل: Checkout المستضاف عبر Tap ----------
  tapCreateCheckout: publicProcedure
    .input(
      z.object({
        token: z.string().min(16).max(512),
        orderId: z.number().int().positive(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt <= new Date()
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "جلسة العميل غير صالحة أو منتهية.",
        });
      }
      const order = await db.getOrderById(input.orderId);
      if (!order || order.customerId !== session.userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود." });
      }
      const hasStoreItems = (() => {
        try {
          const items = JSON.parse(order.storeItems ?? "[]");
          return Array.isArray(items) && items.length > 0;
        } catch {
          return false;
        }
      })();
      const amount = Number(order.grandTotal);
      if (
        !hasStoreItems ||
        order.paymentMethod !== "card" ||
        order.approvalStatus !== "pending" ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        order.status !== "new"
      ) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "هذا الطلب غير مؤهل للدفع الإلكتروني.",
        });
      }
      const configuration = getTapCheckoutConfiguration(
        await readElectronicPaymentProvidersConfig()
      );
      const customer = await db.getCustomerById(session.userId);
      if (!customer)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "بيانات العميل غير موجودة.",
        });
      const idempotencyKey = `tap:${configuration.environment}:order:${order.id}`;
      const attempt = await db.createOrGetTapPaymentAttempt({
        orderId: order.id,
        orderNumber: order.orderNumber,
        idempotencyKey,
        expectedAmount: amount.toFixed(3),
        environment: configuration.environment,
      });
      if (
        attempt.providerChargeId &&
        attempt.redirectUrl &&
        attempt.status === "initiated"
      ) {
        return {
          paymentAttemptId: attempt.id,
          redirectUrl: attempt.redirectUrl,
          environment: attempt.environment,
        };
      }
      if (attempt.status !== "pending" || attempt.providerChargeId) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "لا يمكن إنشاء جلسة دفع جديدة لهذه المحاولة.",
        });
      }
      try {
        const charge = await createTapHostedCheckout({
          secret: configuration.secret,
          amount: amount.toFixed(3),
          currency: "BHD",
          customer: { name: customer.name, phone: customer.phone },
          merchantId: configuration.merchantId,
          orderNumber: order.orderNumber,
          transactionReference: `tap-${attempt.id}`,
          idempotencyKey,
          redirectUrl: `${configuration.redirectUrl}?order=${order.id}`,
          webhookUrl: configuration.webhookUrl,
        });
        const saved = await db.recordTapHostedCheckout({
          id: attempt.id,
          providerChargeId: charge.chargeId,
          redirectUrl: charge.redirectUrl,
          providerReference: charge.providerReference,
        });
        return {
          paymentAttemptId: saved.id,
          redirectUrl: saved.redirectUrl!,
          environment: saved.environment,
        };
      } catch (error) {
        if (error instanceof TapPaymentError) {
          await db.recordTapPaymentAttemptFailure({
            id: attempt.id,
            reason: error.reason,
            terminal: error.terminal,
          });
          throw new TRPCError({
            code:
              error.reason === "validation"
                ? "PRECONDITION_FAILED"
                : "BAD_GATEWAY",
            message:
              error.reason === "validation"
                ? error.message
                : "تعذر بدء الدفع الإلكتروني؛ يرجى المحاولة لاحقاً.",
          });
        }
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "تعذر حفظ جلسة الدفع الإلكترونية.",
        });
      }
    }),
  // ---------- العميل: نتيجة الدفع المقيدة بمالك الطلب ----------
  tapPaymentStatus: publicProcedure
    .input(
      z.object({
        token: z.string().min(16).max(512),
        orderId: z.number().int().positive(),
      })
    )
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt <= new Date()
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "جلسة العميل غير صالحة أو منتهية.",
        });
      }
      const order = await db.getOrderById(input.orderId);
      if (!order || order.customerId !== session.userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود." });
      }
      if (order.paymentMethod !== "card") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "هذا الطلب لا يستخدم الدفع عبر Tap.",
        });
      }
      const attempt = await db.getLatestTapPaymentAttemptForOrder(order.id);
      return {
        orderNumber: order.orderNumber,
        status: attempt?.status ?? "not_started",
        webhookVerified: attempt?.webhookVerified ?? false,
        environment: attempt?.environment ?? null,
        expectedAmount:
          attempt?.expectedAmount ?? (Number(order.grandTotal) || 0).toFixed(3),
      };
    }),
  // ---------- العميل: خيارات إتمام الطلب ----------
  /** خيارات التوصيل المفعّلة + المناطق المدفوعة + وسائل الدفع المفعّلة + بيانات البنفت */
  checkoutOptions: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (
        !session ||
        session.userType !== "customer" ||
        session.expiresAt <= new Date()
      ) {
        throw new TRPCError({ code: "UNAUTHORIZED" });
      }
      const [optionsAll, methodsAll, zones] = await Promise.all([
        readDeliveryOptionsConfig(),
        readPaymentMethodsConfig(),
        db.getActiveDeliveryZones(),
      ]);
      const feeRaw = await db
        .getAppSetting("store_delivery_fee")
        .catch(() => null);
      const localDeliveryFee =
        feeRaw != null && feeRaw !== "" && !isNaN(Number(feeRaw))
          ? round3(Number(feeRaw))
          : 0;
      const benefitAccount =
        (await db.getAppSetting("benefit_account").catch(() => null)) ?? "";
      const benefitNote =
        (await db.getAppSetting("benefit_note").catch(() => null)) ?? "";
      return {
        ...getPublicTapCheckoutAvailability(
          await readElectronicPaymentProvidersConfig()
        ),
        deliveryOptions: optionsAll.filter(o => o.enabled),
        paymentMethods: methodsAll.filter(m => m.enabled),
        zones: zones.map(z => ({
          id: z.id,
          name: z.name,
          nameEn: z.nameEn,
          fee: round3(Number(z.fee)),
          centerLat: z.centerLat != null ? Number(z.centerLat) : null,
          centerLng: z.centerLng != null ? Number(z.centerLng) : null,
          radiusKm: z.radiusKm != null ? Number(z.radiusKm) : null,
        })),
        localDeliveryFee,
        benefitAccount,
        benefitNote,
      };
    }),
  // ---------- قوالب رسائل واتساب للموافقة/الرفض ----------
  /** إدارة: جلب قوالب رسائل واتساب (مع القيم الافتراضية عند عدم التخصيص) */
  waTemplates: adminSessionProcedure.query(async () => {
    const entries = await Promise.all(
      WA_TEMPLATE_KINDS.map(async kind => {
        const { template, enabled } = await readWaTemplate(kind);
        return [
          kind,
          { template, enabled, defaultTemplate: WA_TEMPLATE_DEFAULTS[kind] },
        ] as const;
      })
    );
    const templates = Object.fromEntries(entries) as Record<
      WaTemplateKind,
      { template: string; enabled: boolean; defaultTemplate: string }
    >;
    return {
      templates,
      kinds: WA_TEMPLATE_KINDS,
      variables: WA_TEMPLATE_VARIABLES,
      // حقول متوافقة مع النسخة السابقة من الواجهة
      approvedTemplate: templates.approved.template,
      rejectedTemplate: templates.rejected.template,
      approvedEnabled: templates.approved.enabled,
      rejectedEnabled: templates.rejected.enabled,
      defaultApprovedTemplate: DEFAULT_WA_APPROVED_TEMPLATE,
      defaultRejectedTemplate: DEFAULT_WA_REJECTED_TEMPLATE,
    };
  }),
  /** إدارة: حفظ قوالب رسائل واتساب */
  setWaTemplates: adminSessionProcedure
    .input(
      z.object({
        kind: z.enum(WA_TEMPLATE_KINDS),
        template: z.string().max(1500),
        enabled: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      const trimmed = input.template.trim();
      await db.setAppSetting(
        WA_TEMPLATE_SETTING_KEY[input.kind],
        trimmed === "" ? WA_TEMPLATE_DEFAULTS[input.kind] : trimmed
      );
      await db.setAppSetting(
        WA_TEMPLATE_ENABLED_KEY[input.kind],
        input.enabled ? "1" : "0"
      );
      return { success: true };
    }),
  /** إدارة: معاينة قالب برسالة تجريبية (بدون إرسال) */
  previewWaTemplate: adminSessionProcedure
    .input(z.object({ template: z.string().max(1500) }))
    .query(({ input }) =>
      renderWaTemplate(input.template, {
        customerName: "أحمد محمد",
        orderNumber: "ORD-000001234",
        total: "5.750 د.ب",
        reason: "الإيصال غير واضح",
        zone: "مناطق المحرق",
        paymentMethod: "بنفت (تحويل)",
        driverName: "خالد العلي",
        driverPhone: "+97333000111",
        invoiceNumber: "INV-45210",
        status: "جاري التوصيل",
      })
    ),
  // ---------- سجل تدقيق الموافقة/الرفض ----------
  /** إدارة: سجل قرارات الموافقة والرفض مع اسم المدير ووقت الإجراء */
  approvalAuditLog: adminSessionProcedure
    .input(
      z
        .object({
          decision: z.enum(["approved", "rejected"]).optional(),
          limit: z.number().min(1).max(500).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const [rows, stats] = await Promise.all([
        db.getApprovalAuditLog({
          decision: input?.decision,
          limit: input?.limit ?? 100,
        }),
        db.getApprovalAuditStats(),
      ]);
      return { rows, stats };
    }),
});

const taxRouter = router({
  settings: adminSessionProcedure.query(() => db.getTaxSettings()),
  saveSettings: adminSessionProcedure
    .input(
      z.object({
        legalName: z.string().trim().max(255).nullable().optional(),
        taxRegistrationNumber: z.string().trim().max(100).nullable().optional(),
        currency: z.string().trim().length(3).optional(),
        vatEnabled: z.boolean(),
        vatRate: z.coerce.number().min(0).max(100),
        vatPricesInclusive: z.boolean(),
        vatFilingFrequency: z.enum(["monthly", "quarterly", "yearly"]),
        exciseEnabled: z.boolean(),
        exciseRate: z.coerce.number().min(0).max(100),
        excisePricesInclusive: z.boolean(),
      })
    )
    .mutation(({ input, ctx }) =>
      db.saveTaxSettings({ ...input, updatedByAdminId: ctx.admin.id })
    ),
  report: adminSessionProcedure
    .input(z.object({ from: z.coerce.date(), to: z.coerce.date() }))
    .query(({ input }) => db.getTaxReport(input)),
  payments: adminSessionProcedure
    .input(
      z
        .object({ limit: z.number().int().min(1).max(500).optional() })
        .optional()
    )
    .query(({ input }) => db.listTaxPayments(input?.limit ?? 100)),
  recordPayment: adminSessionProcedure
    .input(
      z.object({
        taxType: z.enum(["vat", "excise"]),
        periodStart: z.coerce.date(),
        periodEnd: z.coerce.date(),
        amount: z.coerce
          .number()
          .positive()
          .max(999999999)
          .transform(value => value.toFixed(3)),
        status: z.enum(["paid", "unpaid"]),
        paymentReference: z.string().trim().max(160).nullable().optional(),
        paidAt: z.coerce.date().nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      })
    )
    .mutation(({ input, ctx }) =>
      db.createTaxPayment({ ...input, createdByAdminId: ctx.admin.id })
    ),
  createDeclaration: adminSessionProcedure
    .input(
      z.object({
        taxType: z.enum(["vat", "excise"]),
        periodStart: z.coerce.date(),
        periodEnd: z.coerce.date(),
        reference: z.string().trim().max(160).nullable().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const report = await db.getTaxReport({
        from: input.periodStart,
        to: input.periodEnd,
      });
      const source = report[input.taxType];
      return db.createTaxDeclaration({
        taxType: input.taxType,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        outputTax: source.outputTax,
        inputTax: source.inputTax,
        netTax: source.netTax,
        reference: input.reference,
        createdByAdminId: ctx.admin.id,
      });
    }),
  updateDeclarationStatus: adminSessionProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: z.enum(["draft", "submitted", "accepted", "rejected"]),
        reference: z.string().trim().max(160).nullable().optional(),
      })
    )
    .mutation(({ input }) =>
      db.updateTaxDeclarationStatus(input.id, input.status, input.reference)
    ),
});

const rewardsRouter = router({
  program: adminSessionProcedure.query(() => listRewardPrograms()),
  tiers: adminSessionProcedure.query(() => listRewardTiers()),
  earningTiers: adminSessionProcedure.query(() => listRewardEarningTiers()),
  ledger: adminSessionProcedure.query(() => listRewardLedger()),
  redemptions: adminSessionProcedure.query(() => listRewardRedemptions()),
  saveProgram: adminSessionProcedure
    .input(z.object({
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(2).max(160),
      earningType: z.enum(["fixed", "invoice_total", "percent"]),
      earningBasis: z.enum(["invoice", "cumulative"]).default("invoice"),
      earningValue: z.number().min(0).max(100000),
      earningUnitAmount: z.number().positive().max(1000000),
      minimumSpend: z.number().min(0).max(1000000),
      rewardThreshold: z.number().int().positive().max(100000000),
      rewardType: z.enum(["coupon", "fixed_discount", "percent_discount", "product_discount"]),
      rewardValue: z.number().min(0).max(1000000),
      rewardProductId: z.number().int().positive().nullable().optional(),
      rewardCouponCode: z.string().trim().max(80).nullable().optional(),
      isActive: z.boolean(),
    }))
    .mutation(async ({ input }) => {
      const data = {
        name: input.name,
        earningType: input.earningType,
        earningBasis: input.earningBasis,
        earningValue: input.earningValue.toFixed(3),
        earningUnitAmount: input.earningUnitAmount.toFixed(3),
        minimumSpend: input.minimumSpend.toFixed(3),
        rewardThreshold: input.rewardThreshold,
        rewardType: input.rewardType,
        rewardValue: input.rewardValue.toFixed(3),
        rewardProductId: input.rewardProductId ?? null,
        rewardCouponCode: input.rewardCouponCode || null,
        isActive: input.isActive,
      } as const;
      if (input.id) await updateRewardProgram(input.id, data);
      else await createRewardProgram(data);
      return { success: true };
    }),
  importBalances: adminSessionProcedure
    .input(z.object({
      source: z.string().regex(/^[A-Za-z0-9-]{2,30}$/),
      rows: z.array(z.object({ customerId: z.number().int().positive(), points: z.number().int().positive().max(10_000_000) })).min(1).max(1000),
    }))
    .mutation(({ input }) => importRewardBalances(input.source, input.rows)),
  migrateHistoricalPoints: adminSessionProcedure.mutation(async () => migrateHistoricalCumulativeRewardPoints()),
  saveTiers: adminSessionProcedure
    .input(z.object({ tiers: z.array(z.object({ name: z.string().trim().min(1).max(80), minEarnedPoints: z.number().int().min(0).max(100000000), color: z.string().trim().min(1).max(20), benefitDescription: z.string().trim().max(240).nullable().optional(), discountType: z.enum(["none", "fixed", "percent"]), discountValue: z.number().min(0).max(100000000), sortOrder: z.number().int().min(0).max(1000), isActive: z.boolean() })).min(1).max(12) }))
    .mutation(async ({ input }) => {
      const sorted = [...input.tiers].sort((a, b) => a.minEarnedPoints - b.minEarnedPoints);
      for (let index = 1; index < sorted.length; index += 1) {
        if (sorted[index].minEarnedPoints <= sorted[index - 1].minEarnedPoints) throw new TRPCError({ code: "BAD_REQUEST", message: "حدود المستويات يجب أن تكون متزايدة وغير متكررة" });
      }
      await replaceRewardTiers(sorted.map((tier) => ({ ...tier, discountValue: tier.discountValue.toFixed(3) })));
      return { success: true };
    }),
  saveEarningTiers: adminSessionProcedure
    .input(z.object({ tiers: z.array(z.object({ minAmount: z.number().min(0).max(100000000), pointsMultiplier: z.number().positive().max(100000), sortOrder: z.number().int().min(0).max(1000), isActive: z.boolean() })).min(1).max(20) }))
    .mutation(async ({ input }) => {
      const sorted = [...input.tiers].sort((a, b) => a.minAmount - b.minAmount);
      for (let index = 1; index < sorted.length; index += 1) {
        if (sorted[index].minAmount <= sorted[index - 1].minAmount) throw new TRPCError({ code: "BAD_REQUEST", message: "حدود الشرائح يجب أن تكون متزايدة وغير متكررة" });
      }
      await replaceRewardEarningTiers(sorted.map(tier => ({ ...tier, minAmount: tier.minAmount.toFixed(3), pointsMultiplier: tier.pointsMultiplier.toFixed(3) })));
      return { success: true };
    }),
  customer: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .query(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer" || session.expiresAt < new Date()) return null;
      return getCustomerRewards(session.userId);
    }),
  customerForAdmin: adminSessionProcedure
    .input(z.object({ customerId: z.number().int().positive() }))
    .query(({ input }) => getCustomerRewards(input.customerId)),
  redeemForCustomer: adminSessionProcedure
    .input(z.object({ customerId: z.number().int().positive(), subtotal: z.number().min(0) }))
    .mutation(async ({ input }) => {
      try {
        const reward = await redeemCustomerReward(input.customerId);
        const discountAmount = reward.rewardType === "fixed_discount"
          ? Math.min(input.subtotal, reward.rewardValue)
          : reward.rewardType === "percent_discount"
            ? Math.min(input.subtotal, input.subtotal * reward.rewardValue / 100)
            : 0;
        return { ...reward, discountAmount };
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر استبدال المكافأة" });
      }
    }),
  applyForCustomer: adminSessionProcedure
    .input(z.object({ customerId: z.number().int().positive(), redemptionId: z.number().int().positive(), subtotal: z.number().min(0) }))
    .mutation(async ({ input }) => {
      const redemption = await getAvailableRewardRedemption(input.redemptionId, input.customerId);
      if (!redemption) throw new TRPCError({ code: "BAD_REQUEST", message: "كود المكافأة غير متاح أو تم استخدامه مسبقاً" });
      const discountAmount = redemption.rewardType === "fixed_discount"
        ? Math.min(input.subtotal, Number(redemption.rewardValue))
        : redemption.rewardType === "percent_discount"
          ? Math.min(input.subtotal, input.subtotal * Number(redemption.rewardValue) / 100)
          : 0;
      return { id: redemption.id, rewardType: redemption.rewardType, discountAmount, couponCode: redemption.couponCode };
    }),
  applyCodeForCustomer: adminSessionProcedure
    .input(z.object({ customerId: z.number().int().positive(), couponCode: z.string().trim().min(1).max(80), subtotal: z.number().min(0) }))
    .mutation(async ({ input }) => {
      const redemption = await getAvailableRewardRedemptionByCode(input.couponCode, input.customerId);
      if (!redemption) throw new TRPCError({ code: "BAD_REQUEST", message: "كود المكافأة غير موجود أو مستخدم أو لا يخص هذا العميل" });
      const discountAmount = redemption.rewardType === "fixed_discount"
        ? Math.min(input.subtotal, Number(redemption.rewardValue))
        : redemption.rewardType === "percent_discount"
          ? Math.min(input.subtotal, input.subtotal * Number(redemption.rewardValue) / 100)
          : 0;
      return { id: redemption.id, rewardType: redemption.rewardType, discountAmount, points: redemption.points, couponCode: redemption.couponCode };
    }),
  redeem: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .mutation(async ({ input }) => {
      const session = await db.getSession(input.token);
      if (!session || session.userType !== "customer" || session.expiresAt < new Date()) throw new TRPCError({ code: "UNAUTHORIZED" });
      try { return await redeemCustomerReward(session.userId); }
      catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر استبدال المكافأة" }); }
    }),
});

export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  whatsapp: whatsappRouter,
  drivers: driversRouter,
  orders: ordersRouter,
  notifications: notificationsRouter,
  customers: customersRouter,
  settings: settingsRouter,
  ratings: ratingsRouter,
  branches: branchesRouter,
  users: usersRouter,
  supervisor: supervisorRouter,
  chat: chatRouter,
  push: pushRouter,
  store: storeRouter,
  subscriptions: subscriptionsRouter,
  integration: integrationRouter,
  coupons: couponsRouter,
  delivery: deliveryRouter,
  pos: posRouter,
  taxes: taxRouter,
  rewards: rewardsRouter,
  erp: erpRouter,
  smartlife: smartlifeRouter,
  landing: router({
    requestTrial: publicProcedure
      .input(z.object({
        name: z.string().trim().min(2).max(180),
        phone: z.string().trim().min(6).max(30),
        email: z.string().trim().email().max(320).optional(),
        company: z.string().trim().max(180).optional(),
        preferredContact: z.enum(["phone", "whatsapp", "email"]).default("whatsapp"),
        message: z.string().trim().max(1000).optional(),
      }))
      .mutation(async ({ input }) => {
        const result = await db.createTrialRequest({
          name: input.name,
          phone: input.phone,
          email: input.email || null,
          company: input.company || null,
          preferredContact: input.preferredContact,
          message: input.message || null,
        });
        return { ...result, accepted: true };
      }),
  }),
});
export type AppRouter = typeof appRouter;
