import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { trpc } from "@/lib/trpc";
import { Banknote, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, FileSpreadsheet, FileText, History, Minus, MonitorSmartphone, Pencil, Plus, Power, Printer, ReceiptText, RefreshCw, Settings2, ShieldCheck, Store, TriangleAlert, UserRound, WalletCards, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

const BALANCE_STEP = 1;

type TerminalForm = {
  terminalId: number | null;
  code: string;
  name: string;
  nameEn: string;
  isActive: boolean;
  branchId: string;
  assignedCashierAdminId: string;
  openShiftAlertMinutes: string;
};

const emptyForm = (): TerminalForm => ({ terminalId: null, code: "", name: "", nameEn: "", isActive: true, branchId: "none", assignedCashierAdminId: "unassigned", openShiftAlertMinutes: "480" });

export default function AdminPOSTerminals() {
  const { isAuthenticated, loading } = useAdminAuth();
  const { language, dir } = useLanguage();
  const [, navigate] = useLocation();
  const isArabic = language === "ar";
  const tr = (ar: string, en: string) => (isArabic ? ar : en);
  const utils = trpc.useUtils();
  const [terminalId, setTerminalId] = useState<number | null>(null);
  const [openingBalance, setOpeningBalance] = useState("0.000");
  const [closingBalance, setClosingBalance] = useState("");
  const [closingNote, setClosingNote] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [terminalForm, setTerminalForm] = useState<TerminalForm>(emptyForm);
  const [reportShiftId, setReportShiftId] = useState<number | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{ shiftId: number; terminalName: string; terminalCode: string; openingBalance: string | number | null; closingBalance: string | number | null; difference: string } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [exportingExcel, setExportingExcel] = useState(false);
  const [archiveFrom, setArchiveFrom] = useState("");
  const [archiveTo, setArchiveTo] = useState("");
  const [archiveTerminalId, setArchiveTerminalId] = useState("all");
  const [archiveApprovalStatus, setArchiveApprovalStatus] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [archiveState, setArchiveState] = useState<"active" | "archived" | "all">("all");

  const activeTerminalsQuery = trpc.pos.terminals.useQuery(undefined, { enabled: isAuthenticated });
  const managedTerminalsQuery = trpc.pos.manageTerminals.useQuery(undefined, { enabled: isAuthenticated });
  const branchesQuery = trpc.branches.list.useQuery(undefined, { enabled: isAuthenticated });
  const cashiersQuery = trpc.pos.cashiers.useQuery(undefined, { enabled: isAuthenticated });
  const overdueShiftsQuery = trpc.pos.overdueCashShifts.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 60_000 });
  const terminalStatusBoardQuery = trpc.pos.terminalStatusBoard.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 30_000 });
  const pendingReviewsQuery = trpc.pos.pendingShiftReviews.useQuery({ limit: 24 }, { enabled: isAuthenticated, refetchInterval: 30_000 });
  const archiveFilters = useMemo(() => ({
    terminalId: archiveTerminalId === "all" ? undefined : Number(archiveTerminalId),
    approvalStatus: archiveApprovalStatus === "all" ? undefined : archiveApprovalStatus,
    from: archiveFrom ? new Date(`${archiveFrom}T00:00:00`) : undefined,
    to: archiveTo ? new Date(`${archiveTo}T23:59:59.999`) : undefined,
    archiveState,
    limit: 100,
  }), [archiveApprovalStatus, archiveFrom, archiveState, archiveTerminalId, archiveTo]);
  const shiftArchiveQuery = trpc.pos.shiftCloseoutArchive.useQuery(archiveFilters, { enabled: isAuthenticated, refetchInterval: 60_000 });
  const registerQuery = trpc.pos.cashRegister.useQuery(
    { terminalId: terminalId ?? 0 },
    { enabled: isAuthenticated && terminalId !== null },
  );
  const closeoutReportQuery = trpc.pos.shiftCloseoutReport.useQuery(
    { terminalId: terminalId ?? 0, shiftId: reportShiftId ?? 0 },
    { enabled: isAuthenticated && terminalId !== null && reportShiftId !== null },
  );
  const openRegisterMutation = trpc.pos.openCashRegister.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.pos.cashRegister.invalidate({ terminalId: terminalId ?? 0 }), utils.pos.overdueCashShifts.invalidate(), utils.pos.terminalStatusBoard.invalidate()]);
      toast.success(tr("تم فتح سجل المحطة وبدء ورديتها بنجاح.", "The terminal register was opened and its shift started."));
      if (terminalId !== null) navigate(`/point-of-sale/register?terminalId=${terminalId}`);
    },
    onError: (error) => toast.error(error.message || tr("تعذر فتح السجل النقدي.", "Unable to open the cash register.")),
  });
  const closeRegisterMutation = trpc.pos.closeCashRegister.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.pos.cashRegister.invalidate({ terminalId: terminalId ?? 0 }), utils.pos.overdueCashShifts.invalidate(), utils.pos.terminalStatusBoard.invalidate(), utils.pos.pendingShiftReviews.invalidate()]);
      setClosingBalance("");
      setClosingNote("");
      toast.success(tr("تم إغلاق سجل المحطة وتوثيق الرصيد الفعلي.", "The terminal register was closed and the actual balance was recorded."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر إغلاق السجل النقدي.", "Unable to close the cash register.")),
  });
  const createTerminalMutation = trpc.pos.createTerminal.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.pos.terminals.invalidate(), utils.pos.manageTerminals.invalidate()]);
      setEditorOpen(false);
      toast.success(tr("تمت إضافة محطة العمل.", "Workstation added."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر إضافة المحطة.", "Unable to add the terminal.")),
  });
  const updateTerminalMutation = trpc.pos.updateTerminal.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.pos.terminals.invalidate(), utils.pos.manageTerminals.invalidate(), utils.pos.cashRegister.invalidate(), utils.pos.terminalStatusBoard.invalidate()]);
      setEditorOpen(false);
      toast.success(tr("تم تحديث محطة العمل.", "Workstation updated."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر تحديث المحطة.", "Unable to update the terminal.")),
  });
  const reviewShiftMutation = trpc.pos.reviewShiftCloseout.useMutation({
    onSuccess: async (_, variables) => {
      await Promise.all([
        utils.pos.pendingShiftReviews.invalidate(),
        utils.pos.terminalStatusBoard.invalidate(),
        utils.pos.cashRegister.invalidate(),
        utils.pos.shiftCloseoutReport.invalidate(),
        utils.pos.shiftCloseoutArchive.invalidate(),
      ]);
      setReviewTarget(null);
      setReviewNote("");
      toast.success(variables.decision === "approved" ? tr("تم اعتماد تقرير الإغلاق وتثبيته.", "The closeout report was approved and finalized.") : tr("تم رفض تقرير الإغلاق مع حفظ الملاحظة.", "The closeout report was rejected and the note was saved."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر حفظ قرار المراجعة.", "Unable to save the review decision.")),
  });
  const archiveShiftMutation = trpc.pos.archiveShiftCloseout.useMutation({
    onSuccess: async (_, variables) => {
      await Promise.all([utils.pos.shiftCloseoutArchive.invalidate(), utils.pos.terminalStatusBoard.invalidate()]);
      toast.success(variables.archived ? tr("تمت أرشفة التقرير مع الإبقاء على بياناته المالية.", "The report was archived while keeping its financial data.") : tr("تمت إعادة التقرير إلى السجل النشط.", "The report was restored to the active register."));
    },
    onError: (error) => toast.error(error.message || tr("تعذر تحديث أرشفة التقرير.", "Unable to update report archiving.")),
  });

  const selectedTerminal = registerQuery.data?.terminal ?? activeTerminalsQuery.data?.find((terminal) => terminal.id === terminalId) ?? null;
  const openShift = registerQuery.data?.openShift ?? null;
  const canOperate = registerQuery.data?.canOperate ?? true;
  const selectedOverdueShift = overdueShiftsQuery.data?.find((entry) => entry.terminal.id === terminalId) ?? null;
  const balanceNumber = Number.parseFloat(openingBalance) || 0;
  const shiftDate = useMemo(() => new Intl.DateTimeFormat(isArabic ? "ar-BH" : "en-GB", { dateStyle: "full", timeStyle: "short" }).format(new Date()), [isArabic]);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/admin");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    const terminals = activeTerminalsQuery.data;
    if (!terminals?.length) {
      setTerminalId(null);
      return;
    }
    setTerminalId((current) => (current && terminals.some((terminal) => terminal.id === current) ? current : terminals[0].id));
  }, [activeTerminalsQuery.data]);

  useEffect(() => {
    if (openShift) setOpeningBalance(formatMoney(openShift.openingBalance));
  }, [openShift]);

  const updateBalance = (nextValue: number) => setOpeningBalance(Math.max(0, nextValue).toFixed(3));
  const openRegister = () => {
    if (terminalId === null) return toast.error(tr("اختر محطة عمل أولاً.", "Choose a workstation first."));
    openRegisterMutation.mutate({ terminalId, openingBalance: openingBalance || "0" });
  };
  const closeRegister = () => {
    if (terminalId === null) return;
    if (closingBalance.trim() === "") return toast.error(tr("أدخل الرصيد الفعلي عند الإغلاق.", "Enter the actual closing balance."));
    closeRegisterMutation.mutate({ terminalId, closingBalance, closingNote: closingNote || undefined });
  };
  const startNewTerminal = () => {
    setTerminalForm(emptyForm());
    setEditorOpen(true);
  };
  const editTerminal = (terminal: { id: number; code: string; name: string; nameEn: string | null; isActive: boolean; branchId: number | null; assignedCashierAdminId: number | null; openShiftAlertMinutes: number }) => {
    setTerminalForm({ terminalId: terminal.id, code: terminal.code, name: terminal.name, nameEn: terminal.nameEn ?? "", isActive: terminal.isActive, branchId: terminal.branchId?.toString() ?? "none", assignedCashierAdminId: terminal.assignedCashierAdminId?.toString() ?? "unassigned", openShiftAlertMinutes: terminal.openShiftAlertMinutes?.toString() ?? "480" });
    setEditorOpen(true);
  };
  const saveTerminal = () => {
    if (!terminalForm.code.trim() || !terminalForm.name.trim()) {
      toast.error(tr("أدخل رمز المحطة واسمها.", "Enter the terminal code and name."));
      return;
    }
    const payload = {
      code: terminalForm.code.trim(),
      name: terminalForm.name.trim(),
      nameEn: terminalForm.nameEn.trim() || null,
      branchId: terminalForm.branchId === "none" ? null : Number(terminalForm.branchId),
      assignedCashierAdminId: terminalForm.assignedCashierAdminId === "unassigned" ? null : Number(terminalForm.assignedCashierAdminId),
      openShiftAlertMinutes: Math.min(1440, Math.max(30, Number(terminalForm.openShiftAlertMinutes) || 480)),
    };
    if (terminalForm.terminalId === null) createTerminalMutation.mutate(payload);
    else updateTerminalMutation.mutate({ ...payload, terminalId: terminalForm.terminalId, isActive: terminalForm.isActive });
  };
  const formatDuration = (minutes: number) => minutes >= 60 ? tr(`${Math.floor(minutes / 60)} س ${minutes % 60} د`, `${Math.floor(minutes / 60)}h ${minutes % 60}m`) : tr(`${minutes} دقيقة`, `${minutes} min`);
  const openReviewDialog = (report: NonNullable<typeof pendingReviewsQuery.data>[number]) => {
    setReviewTarget({
      shiftId: report.shift.id,
      terminalName: isArabic ? report.terminal.name : report.terminal.nameEn || report.terminal.name,
      terminalCode: report.terminal.code,
      openingBalance: report.shift.openingBalance,
      closingBalance: report.shift.closingBalance,
      difference: report.difference,
    });
    setReviewNote("");
  };
  const exportCloseoutExcel = async () => {
    const report = closeoutReportQuery.data;
    if (!report) return;
    setExportingExcel(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        { [tr("البيان", "Item")]: tr("المحطة", "Terminal"), [tr("القيمة", "Value")]: `${isArabic ? report.terminal.name : report.terminal.nameEn || report.terminal.name} · ${report.terminal.code}` },
        { [tr("البيان", "Item")]: tr("حالة التقرير", "Report status"), [tr("القيمة", "Value")]: approvalStatusLabel(report.shift.approvalStatus, isArabic) },
        { [tr("البيان", "Item")]: tr("وقت الافتتاح", "Opened at"), [tr("القيمة", "Value")]: formatDate(report.shift.openedAt, isArabic) },
        { [tr("البيان", "Item")]: tr("وقت الإغلاق", "Closed at"), [tr("القيمة", "Value")]: report.shift.closedAt ? formatDate(report.shift.closedAt, isArabic) : "—" },
        { [tr("البيان", "Item")]: tr("الرصيد الافتتاحي", "Opening balance"), [tr("القيمة", "Value")]: `${formatMoney(report.shift.openingBalance)} BHD` },
        { [tr("البيان", "Item")]: tr("الرصيد عند الإغلاق", "Closing balance"), [tr("القيمة", "Value")]: `${formatMoney(report.shift.closingBalance)} BHD` },
        { [tr("البيان", "Item")]: tr("الفرق النقدي", "Cash difference"), [tr("القيمة", "Value")]: `${report.difference} BHD` },
        { [tr("البيان", "Item")]: tr("فتح بواسطة", "Opened by"), [tr("القيمة", "Value")]: report.openedByName },
        { [tr("البيان", "Item")]: tr("أغلق بواسطة", "Closed by"), [tr("القيمة", "Value")]: report.closedByName },
        { [tr("البيان", "Item")]: tr("راجع بواسطة", "Reviewed by"), [tr("القيمة", "Value")]: report.reviewedByName ?? "—" },
        { [tr("البيان", "Item")]: tr("ملاحظة الإغلاق", "Closing note"), [tr("القيمة", "Value")]: report.shift.closingNote ?? "—" },
        { [tr("البيان", "Item")]: tr("ملاحظة المراجعة", "Review note"), [tr("القيمة", "Value")]: report.shift.reviewNote ?? "—" },
      ];
      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet["!cols"] = [{ wch: 24 }, { wch: 52 }];
      const workbook = XLSX.utils.book_new();
      if (isArabic) workbook.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(workbook, worksheet, tr("إغلاق الوردية", "Shift closeout").slice(0, 30));
      XLSX.writeFile(workbook, `pos-shift-closeout-${report.terminal.code}-${report.shift.id}.xlsx`);
      toast.success(tr("تم تجهيز ملف Excel للتنزيل.", "The Excel file is ready for download."));
    } catch {
      toast.error(tr("تعذر تصدير ملف Excel.", "Unable to export the Excel file."));
    } finally {
      setExportingExcel(false);
    }
  };
  const exportCloseoutPdf = () => {
    const report = closeoutReportQuery.data;
    if (!report) return;
    const popup = window.open("", "_blank", "noopener,noreferrer");
    if (!popup) {
      toast.error(tr("تعذر فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.", "Unable to open the print window. Allow pop-ups and try again."));
      return;
    }
    const safe = (value: string | number | null | undefined) => String(value ?? "—").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] ?? character);
    const terminalName = isArabic ? report.terminal.name : report.terminal.nameEn || report.terminal.name;
    const rows = [
      [tr("المحطة", "Terminal"), `${terminalName} · ${report.terminal.code}`],
      [tr("حالة التقرير", "Report status"), approvalStatusLabel(report.shift.approvalStatus, isArabic)],
      [tr("وقت الافتتاح", "Opened at"), formatDate(report.shift.openedAt, isArabic)],
      [tr("وقت الإغلاق", "Closed at"), report.shift.closedAt ? formatDate(report.shift.closedAt, isArabic) : "—"],
      [tr("الرصيد الافتتاحي", "Opening balance"), `${formatMoney(report.shift.openingBalance)} BHD`],
      [tr("الرصيد عند الإغلاق", "Closing balance"), `${formatMoney(report.shift.closingBalance)} BHD`],
      [tr("الفرق النقدي", "Cash difference"), `${report.difference} BHD`],
      [tr("فتح بواسطة", "Opened by"), report.openedByName],
      [tr("أغلق بواسطة", "Closed by"), report.closedByName],
      [tr("راجع بواسطة", "Reviewed by"), report.reviewedByName ?? "—"],
    ];
    popup.document.write(`<!doctype html><html lang="${isArabic ? "ar" : "en"}" dir="${dir}"><head><meta charset="utf-8" /><title>${safe(tr("تقرير إغلاق الوردية", "Shift closeout report"))}</title><style>@font-face{font-family:Tajawal;src:url("/manus-storage/Tajawal-Bold_30f4a9a0.ttf") format("truetype");font-style:normal;font-weight:700;font-display:block}body{font-family:Tajawal,Arial,sans-serif;font-weight:700;color:#0f172a;margin:32px;background:#fff}header{border-bottom:3px solid #0284c7;padding-bottom:16px;margin-bottom:24px}.eyebrow{color:#0284c7;font-size:12px;font-weight:700;letter-spacing:.08em}.title{font-size:24px;margin:8px 0}.sub{color:#475569;font-size:14px}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{border:1px solid #dbeafe;padding:11px 12px;text-align:${isArabic ? "right" : "left"};vertical-align:top}th{width:35%;background:#f0f9ff;color:#0c4a6e}td{font-weight:600}.note{margin-top:18px;border:1px solid #e2e8f0;border-radius:8px;padding:12px;background:#f8fafc}.footer{margin-top:28px;border-top:1px solid #e2e8f0;padding-top:12px;color:#64748b;font-size:11px}@media print{body{margin:18px}}</style></head><body><header><div class="eyebrow">${safe(tr("نقاط البيع", "POINT OF SALE"))}</div><h1 class="title">${safe(tr("تقرير إغلاق الوردية", "Shift closeout report"))}</h1><div class="sub">${safe(terminalName)} · ${safe(report.terminal.code)} · #${report.shift.id}</div></header><table><tbody>${rows.map(([label, value]) => `<tr><th>${safe(label)}</th><td>${safe(value)}</td></tr>`).join("")}</tbody></table>${report.shift.closingNote ? `<div class="note"><b>${safe(tr("ملاحظة الإغلاق", "Closing note"))}:</b><br/>${safe(report.shift.closingNote)}</div>` : ""}${report.shift.reviewNote ? `<div class="note"><b>${safe(tr("ملاحظة المراجعة", "Review note"))}:</b><br/>${safe(report.shift.reviewNote)}</div>` : ""}<div class="footer">${safe(tr("تم إنشاء التقرير من نظام مصدر لنقاط البيع", "Generated by Masdar point of sale"))}</div><script>window.onload=()=>window.print()<\/script></body></html>`);
    popup.document.close();
  };
  const submitReview = (decision: "approved" | "rejected") => {
    if (!reviewTarget) return;
    if (decision === "rejected" && !reviewNote.trim()) {
      toast.error(tr("أضف سبب الرفض قبل حفظ القرار.", "Add a rejection reason before saving the decision."));
      return;
    }
    reviewShiftMutation.mutate({ shiftId: reviewTarget.shiftId, decision, reviewNote: reviewNote.trim() || undefined });
  };
  const resetArchiveFilters = () => {
    setArchiveFrom("");
    setArchiveTo("");
    setArchiveTerminalId("all");
    setArchiveApprovalStatus("all");
    setArchiveState("all");
  };
  const openArchiveReport = (report: NonNullable<typeof shiftArchiveQuery.data>[number]) => {
    setTerminalId(report.terminal.id);
    setReportShiftId(report.shift.id);
    setReportOpen(true);
  };

  if (loading) return <AdminLayout><div className="p-6 text-center text-muted-foreground">{tr("جارٍ تحميل نقطة البيع...", "Loading point of sale...")}</div></AdminLayout>;
  if (!isAuthenticated) return null;

  return (
    <AdminLayout>
      <main className="min-h-full bg-slate-50/70 p-4 sm:p-6" dir={dir}>
        <section className="section-hero relative overflow-hidden p-5 sm:p-6" style={{ ["--section-grad" as string]: "var(--grad-store)" }}>
          <div className="absolute -top-12 -start-10 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sky-100"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 ring-1 ring-white/20"><MonitorSmartphone className="h-4 w-4" /></span><span className="text-xs font-semibold tracking-wide">{tr("نقاط البيع", "Point of sale")}</span></div>
              <h1 className="text-xl font-bold text-white sm:text-2xl">{tr("السجل النقدي ومحطات العمل", "Cash registers & workstations")}</h1>
              <p className="mt-1 text-sm text-sky-100">{tr("كل وردية ورصيد مالي مرتبطان بالمحطة المختارة فقط.", "Every shift and cash balance belongs only to the selected workstation.")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={`border px-3 py-1.5 ${openShift ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : "border-white/25 bg-white/10 text-white hover:bg-white/10"}`}><span className={`me-2 h-2 w-2 rounded-full ${openShift ? "bg-emerald-500" : "bg-amber-300"}`} />{openShift ? tr("وردية مفتوحة", "Shift open") : tr("لا توجد وردية مفتوحة", "No open shift")}</Badge>
              <Button onClick={startNewTerminal} className="bg-white text-sky-800 hover:bg-sky-50"><Plus className="me-1.5 h-4 w-4" />{tr("محطة جديدة", "New terminal")}</Button>
            </div>
          </div>
        </section>

        {overdueShiftsQuery.data?.length ? <Alert className="mt-5 border-amber-200 bg-amber-50 text-amber-950 shadow-sm"><TriangleAlert className="h-4 w-4 text-amber-600" /><AlertTitle className="font-bold">{tr("تنبيه: ورديات مفتوحة تحتاج مراجعة", "Alert: open shifts need review")}</AlertTitle><AlertDescription className="mt-1 text-amber-800">{tr(`هناك ${overdueShiftsQuery.data.length} وردية تجاوزت مدة التشغيل المسموحة. راجع المحطات وأغلق الوردية بعد مطابقة الرصيد الفعلي.`, `${overdueShiftsQuery.data.length} shift(s) exceeded the allowed duration. Review the terminals and close each shift after reconciling the actual cash.`)}</AlertDescription></Alert> : null}
        {pendingReviewsQuery.data?.length ? <Alert id="shift-review-center" className="mt-3 border-violet-200 bg-violet-50 text-violet-950 shadow-sm" aria-live="polite"><ShieldCheck className="h-4 w-4 text-violet-600" /><AlertTitle className="font-bold">{tr("تنبيه اعتماد: تقارير ورديات بانتظار المراجعة", "Approval alert: shift reports await review")}</AlertTitle><AlertDescription className="mt-1 flex flex-col gap-3 text-violet-800 sm:flex-row sm:items-center sm:justify-between"><span>{tr(`يوجد ${pendingReviewsQuery.data.length} تقرير إغلاق معلّق. يقتصر العرض والاعتماد على الفروع المسندة للمدير.`, `${pendingReviewsQuery.data.length} closeout report(s) are pending. Visibility and approval are limited to the manager's assigned branches.`)}</span><Button size="sm" variant="outline" className="shrink-0 border-violet-200 bg-white text-violet-800 hover:bg-violet-100" onClick={() => document.getElementById("shift-review-panel")?.scrollIntoView({ behavior: "smooth", block: "center" })}>{tr("مراجعة الآن", "Review now")}</Button></AlertDescription></Alert> : null}

        <section className="mt-5 grid gap-5 2xl:grid-cols-[minmax(0,1.5fr)_minmax(330px,.75fr)]">
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-l from-sky-50/80 to-white sm:flex-row sm:items-center sm:justify-between">
              <div><CardTitle className="flex items-center gap-2 text-base text-slate-800"><MonitorSmartphone className="h-4 w-4 text-sky-600" />{tr("لوحة حالة محطات العمل", "Workstation status board")}</CardTitle><CardDescription>{tr("تتحدث كل 30 ثانية لإظهار الوردية الحالية والتنبيهات ومراجعات الإغلاق.", "Refreshes every 30 seconds with current shifts, alerts, and closeout reviews.")}</CardDescription></div>
              <Button variant="outline" size="sm" className="border-sky-200 text-sky-700 hover:bg-sky-50" onClick={() => terminalStatusBoardQuery.refetch()} disabled={terminalStatusBoardQuery.isFetching}><RefreshCw className={`me-1.5 h-3.5 w-3.5 ${terminalStatusBoardQuery.isFetching ? "animate-spin" : ""}`} />{tr("تحديث", "Refresh")}</Button>
            </CardHeader>
            <CardContent className="p-4">
              {terminalStatusBoardQuery.isLoading ? <div className="py-8 text-center text-sm text-slate-500">{tr("جارٍ تحميل حالة المحطات...", "Loading terminal status...")}</div> : terminalStatusBoardQuery.data?.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{terminalStatusBoardQuery.data.map((entry) => {
                const tone = !entry.terminal.isActive ? "border-slate-200 bg-slate-50" : entry.isOverdue ? "border-rose-200 bg-rose-50/80" : entry.openShift ? "border-emerald-200 bg-emerald-50/70" : "border-sky-100 bg-sky-50/60";
                const dot = !entry.terminal.isActive ? "bg-slate-400" : entry.isOverdue ? "bg-rose-500" : entry.openShift ? "bg-emerald-500" : "bg-sky-500";
                const state = !entry.terminal.isActive ? tr("معطلة", "Inactive") : entry.isOverdue ? tr("وردية متأخرة", "Overdue shift") : entry.openShift ? tr("وردية مفتوحة", "Shift open") : tr("جاهزة", "Ready");
                return <button type="button" key={entry.terminal.id} onClick={() => {
                  if (!entry.terminal.isActive) return;
                  setTerminalId(entry.terminal.id);
                  if (entry.openShift) navigate(`/point-of-sale/register?terminalId=${entry.terminal.id}`);
                }} className={`rounded-2xl border p-4 text-start transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${tone}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-800">{isArabic ? entry.terminal.name : entry.terminal.nameEn || entry.terminal.name}</p><p className="mt-1 font-mono text-xs text-slate-500">{entry.terminal.code}</p></div><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} /></div><div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-600"><span>{state}</span>{entry.openShift ? <span className="font-semibold" dir="ltr">{formatDuration(entry.elapsedMinutes)}</span> : <span>{tr("لا توجد وردية", "No active shift")}</span>}</div><div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs"><span className={entry.pendingReviewCount ? "font-bold text-amber-700" : "text-slate-500"}>{entry.pendingReviewCount ? tr(`${entry.pendingReviewCount} تقرير بانتظار الاعتماد`, `${entry.pendingReviewCount} pending review`) : tr("لا توجد مراجعات معلقة", "No pending reviews")}</span>{entry.isOverdue ? <TriangleAlert className="h-4 w-4 text-rose-600" /> : entry.openShift ? <Clock3 className="h-4 w-4 text-emerald-600" /> : <CheckCircle2 className="h-4 w-4 text-sky-600" />}</div></button>;
              })}</div> : <div className="py-8 text-center text-sm text-slate-500">{tr("لا توجد محطات عمل بعد.", "No workstations yet.")}</div>}
            </CardContent>
          </Card>

          <Card id="shift-review-panel" className="overflow-hidden border-amber-200 shadow-sm">
            <CardHeader className="border-b border-amber-100 bg-gradient-to-l from-amber-50 to-white"><CardTitle className="flex items-center gap-2 text-base text-slate-800"><ShieldCheck className="h-4 w-4 text-amber-600" />{tr("مركز اعتماد الإغلاقات", "Closeout approval center")}</CardTitle><CardDescription>{tr("تُثبت التقارير بعد مراجعة المدير وإضافة الملاحظة عند الرفض.", "Reports are finalized after manager review; a note is required when rejected.")}</CardDescription></CardHeader>
            <CardContent className="space-y-3 p-4">{pendingReviewsQuery.isLoading ? <div className="py-6 text-center text-sm text-slate-500">{tr("جارٍ تحميل المراجعات...", "Loading reviews...")}</div> : pendingReviewsQuery.data?.length ? pendingReviewsQuery.data.map((report) => <div key={report.shift.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{isArabic ? report.terminal.name : report.terminal.nameEn || report.terminal.name}</p><p className="mt-1 font-mono text-xs text-slate-500">{report.terminal.code} · #{report.shift.id}</p></div><Badge className="border-amber-200 bg-amber-100 text-amber-800 hover:bg-amber-100">{tr("بانتظار الاعتماد", "Pending")}</Badge></div><div className="mt-3 flex items-center justify-between text-xs text-slate-600"><span>{tr("الفرق", "Difference")}</span><b dir="ltr" className="font-mono text-slate-800">{report.difference} BHD</b></div><Button variant="outline" size="sm" className="mt-3 w-full border-amber-200 bg-white text-amber-800 hover:bg-amber-100" onClick={() => openReviewDialog(report)}><ShieldCheck className="me-1.5 h-3.5 w-3.5" />{tr("مراجعة التقرير", "Review report")}</Button></div>) : <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 p-6 text-center"><CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" /><p className="mt-2 text-sm font-semibold text-slate-700">{tr("لا توجد تقارير بانتظار الاعتماد", "No reports awaiting approval")}</p><p className="mt-1 text-xs text-slate-500">{tr("ستظهر هنا تقارير الورديات فور إغلاقها.", "Closed shift reports will appear here.")}</p></div>}</CardContent>
          </Card>
        </section>

        <Card className="mt-5 overflow-hidden border-violet-100 shadow-sm">
          <CardHeader className="border-b border-violet-100 bg-gradient-to-l from-violet-50/90 to-white">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"><div><CardTitle className="flex items-center gap-2 text-base text-slate-800"><History className="h-4 w-4 text-violet-600" />{tr("أرشيف تقارير إغلاق الورديات", "Shift closeout archive")}</CardTitle><CardDescription>{tr("ابحث في التقارير القديمة حسب الفترة والمحطة وحالة الاعتماد. تظهر نتائج المدير ضمن نطاق فروعه فقط.", "Search historical reports by period, terminal, and approval status. Manager results are limited to assigned branches.")}</CardDescription></div><Button variant="outline" size="sm" className="border-violet-200 text-violet-700 hover:bg-violet-50" onClick={() => shiftArchiveQuery.refetch()} disabled={shiftArchiveQuery.isFetching}><RefreshCw className={`me-1.5 h-3.5 w-3.5 ${shiftArchiveQuery.isFetching ? "animate-spin" : ""}`} />{tr("تحديث النتائج", "Refresh results")}</Button></div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <div className="grid gap-3 rounded-2xl border border-violet-100 bg-violet-50/40 p-3 sm:grid-cols-2 xl:grid-cols-6">
              <div><Label htmlFor="archive-from" className="text-xs text-slate-600">{tr("من تاريخ", "From date")}</Label><Input id="archive-from" type="date" value={archiveFrom} onChange={(event) => setArchiveFrom(event.target.value)} className="mt-1.5 bg-white" /></div>
              <div><Label htmlFor="archive-to" className="text-xs text-slate-600">{tr("إلى تاريخ", "To date")}</Label><Input id="archive-to" type="date" value={archiveTo} onChange={(event) => setArchiveTo(event.target.value)} className="mt-1.5 bg-white" /></div>
              <div><Label className="text-xs text-slate-600">{tr("المحطة", "Terminal")}</Label><Select value={archiveTerminalId} onValueChange={setArchiveTerminalId}><SelectTrigger className="mt-1.5 bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{tr("كل المحطات", "All terminals")}</SelectItem>{managedTerminalsQuery.data?.map((terminal) => <SelectItem key={terminal.id} value={terminal.id.toString()}>{isArabic ? terminal.name : terminal.nameEn || terminal.name} · {terminal.code}</SelectItem>)}</SelectContent></Select></div>
              <div><Label className="text-xs text-slate-600">{tr("الاعتماد", "Approval")}</Label><Select value={archiveApprovalStatus} onValueChange={(value) => setArchiveApprovalStatus(value as typeof archiveApprovalStatus)}><SelectTrigger className="mt-1.5 bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{tr("كل الحالات", "All statuses")}</SelectItem><SelectItem value="pending">{tr("بانتظار الاعتماد", "Pending")}</SelectItem><SelectItem value="approved">{tr("معتمد", "Approved")}</SelectItem><SelectItem value="rejected">{tr("مرفوض", "Rejected")}</SelectItem></SelectContent></Select></div>
              <div><Label className="text-xs text-slate-600">{tr("السجل", "Register")}</Label><Select value={archiveState} onValueChange={(value) => setArchiveState(value as typeof archiveState)}><SelectTrigger className="mt-1.5 bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{tr("النشط والأرشيف", "Active & archived")}</SelectItem><SelectItem value="active">{tr("النشط فقط", "Active only")}</SelectItem><SelectItem value="archived">{tr("الأرشيف فقط", "Archived only")}</SelectItem></SelectContent></Select></div>
              <div className="flex items-end"><Button variant="outline" className="w-full border-violet-200 bg-white text-violet-700 hover:bg-violet-100" onClick={resetArchiveFilters}>{tr("إعادة ضبط", "Reset")}</Button></div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3"><p className="text-xs text-slate-500">{shiftArchiveQuery.data ? tr(`${shiftArchiveQuery.data.length} تقرير مطابق للفلترة`, `${shiftArchiveQuery.data.length} matching report(s)`) : tr("جارٍ جلب التقارير...", "Loading reports...")}</p>{shiftArchiveQuery.data?.some((report) => report.shift.archivedAt) ? <Badge className="border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-100">{tr("التقارير المؤرشفة محفوظة ولا تُحذف", "Archived reports are retained")}</Badge> : null}</div>
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {shiftArchiveQuery.isLoading ? <div className="p-8 text-center text-sm text-slate-500">{tr("جارٍ تحميل الأرشيف...", "Loading archive...")}</div> : shiftArchiveQuery.data?.length ? <div className="divide-y divide-slate-100">{shiftArchiveQuery.data.map((report) => {
                const statusLabel = report.shift.approvalStatus === "approved" ? tr("معتمد", "Approved") : report.shift.approvalStatus === "rejected" ? tr("مرفوض", "Rejected") : tr("بانتظار الاعتماد", "Pending");
                const statusTone = report.shift.approvalStatus === "approved" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : report.shift.approvalStatus === "rejected" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700";
                return <div key={report.shift.id} className={`flex flex-col gap-3 p-4 transition sm:flex-row sm:items-center sm:justify-between ${report.shift.archivedAt ? "bg-slate-50/80" : "bg-white"}`}><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-bold text-slate-800">{isArabic ? report.terminal.name : report.terminal.nameEn || report.terminal.name}</p><Badge className={statusTone}>{statusLabel}</Badge>{report.shift.archivedAt ? <Badge className="border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-100">{tr("مؤرشف", "Archived")}</Badge> : null}</div><p className="mt-1 font-mono text-xs text-slate-500">{report.terminal.code} · #{report.shift.id} · {report.shift.closedAt ? new Date(report.shift.closedAt).toLocaleString(isArabic ? "ar-BH" : "en-GB") : "—"}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span>{tr("الإقفال", "Closing")}: <b dir="ltr">{formatMoney(report.shift.closingBalance)} BHD</b></span><span>{tr("الفرق", "Difference")}: <b dir="ltr">{report.difference} BHD</b></span>{report.reviewedByName ? <span>{tr("راجعه", "Reviewed by")}: <b>{report.reviewedByName}</b></span> : null}</div></div><div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" variant="outline" className="border-sky-200 text-sky-700 hover:bg-sky-50" onClick={() => openArchiveReport(report)}><FileText className="me-1.5 h-3.5 w-3.5" />{tr("عرض", "View")}</Button>{report.shift.approvalStatus !== "pending" ? <Button size="sm" variant="outline" className={report.shift.archivedAt ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50" : "border-slate-200 text-slate-700 hover:bg-slate-50"} onClick={() => archiveShiftMutation.mutate({ shiftId: report.shift.id, archived: !Boolean(report.shift.archivedAt) })} disabled={archiveShiftMutation.isPending}>{report.shift.archivedAt ? tr("استعادة", "Restore") : tr("أرشفة", "Archive")}</Button> : null}</div></div>;
              })}</div> : <div className="p-8 text-center"><History className="mx-auto h-7 w-7 text-violet-300" /><p className="mt-2 text-sm font-semibold text-slate-700">{tr("لا توجد تقارير مطابقة", "No matching reports")}</p><p className="mt-1 text-xs text-slate-500">{tr("غيّر نطاق التاريخ أو الحالة أو المحطة للوصول إلى تقارير أخرى.", "Change the date range, status, or terminal to find other reports.")}</p></div>}
            </div>
          </CardContent>
        </Card>

        <Card className="mt-5 border-sky-100 bg-gradient-to-l from-white to-sky-50/70 shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-sm font-semibold text-slate-800">{tr("المحطة المحددة", "Selected workstation")}</p><p className="mt-1 text-xs text-slate-500">{tr("تُعرض هنا وردية الصندوق وحركات هذه المحطة فقط.", "Only this terminal’s cash shift and history are shown here.")}</p></div>
            <div className="w-full sm:w-80"><Select value={terminalId?.toString() ?? ""} onValueChange={(value) => setTerminalId(Number(value))} disabled={activeTerminalsQuery.isLoading || !activeTerminalsQuery.data?.length}><SelectTrigger className="h-11 border-sky-200 bg-white text-start"><SelectValue placeholder={tr("اختر محطة العمل", "Select workstation")} /></SelectTrigger><SelectContent>{activeTerminalsQuery.data?.map((terminal) => <SelectItem key={terminal.id} value={terminal.id.toString()}>{isArabic ? terminal.name : terminal.nameEn || terminal.name} · {terminal.code}</SelectItem>)}</SelectContent></Select></div>
          </CardContent>
        </Card>

        <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-l from-sky-50/80 to-white"><CardTitle className="flex items-center gap-2 text-base text-slate-800"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><WalletCards className="h-4 w-4" /></span>{openShift ? tr("إغلاق السجل النقدي", "Close cash register") : tr("فتح السجل النقدي", "Open cash register")}</CardTitle><CardDescription>{openShift ? tr("سجّل الرصيد الفعلي لإقفال وردية هذه المحطة فقط.", "Record the actual balance to close this terminal’s shift only.") : tr("سيُسجل المبلغ كرأس مال افتتاحي لوردية المحطة المحددة.", "This amount will be recorded as the opening cash for the selected terminal.")}</CardDescription></CardHeader>
            <CardContent className="p-5 sm:p-6">
              {!openShift ? <div className="mx-auto max-w-xl"><Label htmlFor="opening-balance" className="mb-2 block text-sm font-bold text-slate-700">{tr("الرصيد الافتتاحي للصندوق", "Opening cash balance")}</Label><div className="flex items-stretch overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm ring-4 ring-sky-50/80"><Button type="button" variant="ghost" className="h-16 w-16 shrink-0 rounded-none border-e border-sky-100 text-sky-700 hover:bg-sky-50" onClick={() => updateBalance(balanceNumber - BALANCE_STEP)} disabled={openRegisterMutation.isPending || balanceNumber <= 0}><Minus className="h-5 w-5" /></Button><div className="relative flex min-w-0 flex-1 items-center"><Input id="opening-balance" dir="ltr" type="number" min="0" step="0.001" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} className="h-16 border-0 bg-transparent pe-16 text-center font-mono text-2xl font-bold text-slate-800 shadow-none focus-visible:ring-0" /><span className="absolute end-4 text-sm font-bold text-slate-500">BHD</span></div><Button type="button" variant="ghost" className="h-16 w-16 shrink-0 rounded-none border-s border-sky-100 text-sky-700 hover:bg-sky-50" onClick={() => updateBalance(balanceNumber + BALANCE_STEP)} disabled={openRegisterMutation.isPending}><Plus className="h-5 w-5" /></Button></div><Button onClick={openRegister} disabled={!selectedTerminal || openRegisterMutation.isPending} className="mt-6 h-12 w-full bg-sky-600 text-base font-bold text-white shadow-sm hover:bg-sky-700"><Banknote className="me-2 h-5 w-5" />{openRegisterMutation.isPending ? tr("جارٍ فتح السجل...", "Opening register...") : tr("فتح السجل / بدء الوردية", "Open register / start shift")}</Button></div> : <div className="mx-auto max-w-xl space-y-4"><div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-800"><CheckCircle2 className="h-6 w-6 shrink-0" /><div><p className="font-bold">{tr("الوردية مفتوحة", "Shift is open")}</p><p className="mt-0.5 text-sm text-emerald-700">{tr("الرصيد الافتتاحي", "Opening balance")}: <b dir="ltr">{formatMoney(openShift.openingBalance)} BHD</b></p></div></div><div><Label htmlFor="closing-balance">{tr("الرصيد الفعلي عند الإغلاق", "Actual closing balance")}</Label><Input id="closing-balance" dir="ltr" type="number" min="0" step="0.001" value={closingBalance} onChange={(event) => setClosingBalance(event.target.value)} placeholder="0.000" className="mt-2 h-12 font-mono" /></div><div><Label htmlFor="closing-note">{tr("ملاحظة الإغلاق (اختياري)", "Closing note (optional)")}</Label><Textarea id="closing-note" value={closingNote} onChange={(event) => setClosingNote(event.target.value)} placeholder={tr("ملاحظة للمراجعة المالية...", "Note for financial review...")} className="mt-2 min-h-20" /></div><Button onClick={closeRegister} disabled={closeRegisterMutation.isPending} className="h-12 w-full bg-rose-600 text-base font-bold text-white hover:bg-rose-700"><Power className="me-2 h-5 w-5" />{closeRegisterMutation.isPending ? tr("جارٍ الإغلاق...", "Closing...") : tr("إغلاق السجل وتوثيق الرصيد", "Close register & record balance")}</Button></div>}
            </CardContent>
          </Card>

          <div className="space-y-5"><Card className="border-slate-200 shadow-sm"><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base text-slate-800"><ReceiptText className="h-4 w-4 text-sky-600" />{tr("بيانات المحطة", "Terminal details")}</CardTitle></CardHeader><CardContent className="space-y-3"><InfoRow icon={Store} label={tr("اسم المحطة", "Terminal name")} value={selectedTerminal ? (isArabic ? selectedTerminal.name : selectedTerminal.nameEn || selectedTerminal.name) : "—"} /><InfoRow icon={MonitorSmartphone} label={tr("رمز المحطة", "Terminal code")} value={selectedTerminal?.code ?? "—"} /><InfoRow icon={CalendarDays} label={tr("الوقت", "Time")} value={shiftDate} /><InfoRow icon={Clock3} label={tr("حالة الوردية", "Shift status")} value={openShift ? tr("مفتوحة", "Open") : tr("غير مفتوحة", "Not open")} /></CardContent></Card>{selectedOverdueShift ? <Alert className="border-amber-200 bg-amber-50 text-amber-950"><TriangleAlert className="h-4 w-4 text-amber-600" /><AlertTitle className="font-bold">{tr("وردية هذه المحطة متأخرة", "This terminal's shift is overdue")}</AlertTitle><AlertDescription className="text-amber-800">{tr("تم تجاوز الحد الزمني المحدد لهذه المحطة. طابق الرصيد وأغلق الوردية لتوثيق تقرير الإغلاق.", "This terminal exceeded its time limit. Reconcile the balance and close the shift to document the closeout report.")}</AlertDescription></Alert> : null}<Card className="border-sky-100 bg-gradient-to-br from-sky-50 to-white shadow-sm"><CardContent className="p-4"><div className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700"><Settings2 className="h-4 w-4" /></span><div><p className="font-semibold text-sky-950">{tr("عزل مالي بحسب المحطة", "Financial isolation by terminal")}</p><p className="mt-1 text-sm leading-6 text-sky-800">{tr("لا يمكن فتح ورديتين للمحطة نفسها، وسجل الإغلاق يبقى مرتبطاً برمزها للعملية والتدقيق.", "A terminal cannot have two open shifts; its closeout history stays attached to its code for operations and audit.")}</p></div></div></CardContent></Card></div>
        </section>

        <section className="mt-5 grid gap-4 sm:grid-cols-3"><StatusTile icon={Clock3} label={tr("حالة الوردية", "Shift status")} value={openShift ? tr("مفتوحة", "Open") : tr("لم تبدأ", "Not started")} tone={openShift ? "emerald" : "amber"} /><StatusTile icon={CircleDollarSign} label={tr("الرصيد الافتتاحي", "Opening balance")} value={`${openShift ? formatMoney(openShift.openingBalance) : openingBalance} BHD`} tone="sky" /><StatusTile icon={MonitorSmartphone} label={tr("محطة البيع", "Sales terminal")} value={selectedTerminal?.code ?? "—"} tone="violet" /></section>

        <Card className="mt-5 border-slate-200 shadow-sm"><CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100"><div><CardTitle className="flex items-center gap-2 text-base text-slate-800"><History className="h-4 w-4 text-sky-600" />{tr("سجل ورديات المحطة", "Terminal shift history")}</CardTitle><CardDescription>{tr("آخر الإغلاقات والورديات للمحطة المحددة.", "Most recent closures and shifts for the selected workstation.")}</CardDescription></div></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[730px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">{tr("الحالة", "Status")}</th><th className="px-4 py-3">{tr("الافتتاح", "Opened")}</th><th className="px-4 py-3">{tr("رصيد الافتتاح", "Opening")}</th><th className="px-4 py-3">{tr("الإغلاق", "Closed")}</th><th className="px-4 py-3">{tr("رصيد الإغلاق", "Closing")}</th><th className="px-4 py-3 text-end">{tr("التقرير", "Report")}</th></tr></thead><tbody>{registerQuery.data?.shifts?.length ? registerQuery.data.shifts.map((shift) => <tr key={shift.id} className="border-t border-slate-100 text-slate-700"><td className="px-4 py-3"><Badge className={shift.status === "open" ? "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-50"}>{shift.status === "open" ? tr("مفتوحة", "Open") : tr("مغلقة", "Closed")}</Badge></td><td className="px-4 py-3">{formatDate(shift.openedAt, isArabic)}</td><td className="px-4 py-3 font-mono" dir="ltr">{formatMoney(shift.openingBalance)} BHD</td><td className="px-4 py-3">{shift.closedAt ? formatDate(shift.closedAt, isArabic) : "—"}</td><td className="px-4 py-3 font-mono" dir="ltr">{shift.closingBalance ? `${formatMoney(shift.closingBalance)} BHD` : "—"}</td><td className="px-4 py-3 text-end">{shift.status === "closed" ? <Button variant="outline" size="sm" className="border-sky-200 text-sky-700 hover:bg-sky-50" onClick={() => { setReportShiftId(shift.id); setReportOpen(true); }}><ReceiptText className="me-1.5 h-3.5 w-3.5" />{tr("تقرير", "Report")}</Button> : <span className="text-xs text-slate-400">{tr("بعد الإغلاق", "After closing")}</span>}</td></tr>) : <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">{tr("لا توجد ورديات مسجلة لهذه المحطة بعد.", "No shifts have been recorded for this terminal yet.")}</td></tr>}</tbody></table></div></CardContent></Card>

        <Card className="mt-5 border-slate-200 shadow-sm"><CardHeader className="flex flex-col gap-3 border-b border-slate-100 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="flex items-center gap-2 text-base text-slate-800"><MonitorSmartphone className="h-4 w-4 text-sky-600" />{tr("إدارة محطات العمل", "Manage workstations")}</CardTitle><CardDescription>{tr("أضف المحطات وعدّل تسمياتها وحالة تفعيلها من مكان واحد.", "Add terminals and edit their names and activation status in one place.")}</CardDescription></div><Button onClick={startNewTerminal} className="bg-sky-600 text-white hover:bg-sky-700"><Plus className="me-1.5 h-4 w-4" />{tr("إضافة محطة", "Add terminal")}</Button></CardHeader><CardContent className="p-0"><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">{tr("الرمز", "Code")}</th><th className="px-4 py-3">{tr("اسم المحطة", "Terminal")}</th><th className="px-4 py-3">{tr("الحالة", "Status")}</th><th className="px-4 py-3 text-end">{tr("إجراء", "Action")}</th></tr></thead><tbody>{managedTerminalsQuery.data?.map((terminal) => <tr key={terminal.id} className="border-t border-slate-100 text-slate-700"><td className="px-4 py-3 font-mono text-sky-700">{terminal.code}</td><td className="px-4 py-3"><p className="font-semibold">{isArabic ? terminal.name : terminal.nameEn || terminal.name}</p><p className="mt-0.5 text-xs text-slate-400">{isArabic ? terminal.nameEn || "" : terminal.name}</p></td><td className="px-4 py-3"><Badge className={terminal.isActive ? "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : "border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-50"}>{terminal.isActive ? tr("نشطة", "Active") : tr("معطلة", "Inactive")}</Badge></td><td className="px-4 py-3 text-end"><Button variant="outline" size="sm" className="border-slate-200" onClick={() => editTerminal(terminal)}><Pencil className="me-1.5 h-3.5 w-3.5" />{tr("تعديل", "Edit")}</Button></td></tr>)}</tbody></table></div></CardContent></Card>
      </main>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}><DialogContent dir={dir} className="sm:max-w-lg"><DialogHeader className="pe-12 text-start sm:text-start"><DialogTitle>{terminalForm.terminalId === null ? tr("إضافة محطة عمل", "Add workstation") : tr("تعديل محطة العمل", "Edit workstation")}</DialogTitle><DialogDescription>{tr("رمز المحطة فريد ويُستخدم لفصل الإعدادات والورديات المالية.", "The terminal code is unique and separates settings and financial shifts.")}</DialogDescription></DialogHeader><div className="grid gap-4 py-2"><div className="grid gap-2"><Label htmlFor="terminal-code">{tr("رمز المحطة", "Terminal code")}</Label><Input id="terminal-code" dir="ltr" value={terminalForm.code} onChange={(event) => setTerminalForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))} placeholder="POS-002" /></div><div className="grid gap-2"><Label htmlFor="terminal-name">{tr("اسم المحطة بالعربية", "Arabic terminal name")}</Label><Input id="terminal-name" value={terminalForm.name} onChange={(event) => setTerminalForm((current) => ({ ...current, name: event.target.value }))} /></div><div className="grid gap-2"><Label htmlFor="terminal-name-en">{tr("اسم المحطة بالإنجليزية", "English terminal name")}</Label><Input id="terminal-name-en" dir="ltr" value={terminalForm.nameEn} onChange={(event) => setTerminalForm((current) => ({ ...current, nameEn: event.target.value }))} /></div><div className="grid gap-2"><Label htmlFor="terminal-branch">{tr("الفرع", "Branch")}</Label><Select value={terminalForm.branchId} onValueChange={(value) => setTerminalForm((current) => ({ ...current, branchId: value }))}><SelectTrigger id="terminal-branch"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{tr("بدون فرع", "No branch")}</SelectItem>{branchesQuery.data?.map((branch) => <SelectItem key={branch.id} value={branch.id.toString()}>{branch.name}</SelectItem>)}{terminalForm.branchId !== "none" && branchesQuery.data && !branchesQuery.data.some((branch) => branch.id.toString() === terminalForm.branchId) && <SelectItem value={terminalForm.branchId}>{tr("فرع موقوف", "Inactive branch")}</SelectItem>}</SelectContent></Select><p className="text-xs text-slate-500">{tr("فواتير المحطة تحمل عنوان هذا الفرع وهاتفه، وتتبع إعدادات البيع فيه.", "Invoices from this till carry the branch's address and phone, and follow its sales settings.")}</p></div><div className="grid gap-2"><Label>{tr("الكاشير المصرح له", "Authorized cashier")}</Label><Select value={terminalForm.assignedCashierAdminId} onValueChange={(value) => setTerminalForm((current) => ({ ...current, assignedCashierAdminId: value }))}><SelectTrigger><SelectValue placeholder={tr("اختر كاشيراً", "Select a cashier")} /></SelectTrigger><SelectContent><SelectItem value="unassigned">{tr("بدون تعيين", "Unassigned")}</SelectItem>{cashiersQuery.data?.map((cashier) => <SelectItem key={cashier.id} value={cashier.id.toString()}>{cashier.name} · {cashier.username}</SelectItem>)}</SelectContent></Select><p className="text-xs text-slate-500">{tr("عند التعيين، لا يمكن فتح أو إغلاق السجل إلا بواسطة هذا الكاشير أو مدير مصرح له.", "When assigned, only this cashier or an authorized manager can open or close the register.")}</p></div><div className="grid gap-2"><Label htmlFor="terminal-alert-minutes">{tr("حد تنبيه الوردية المفتوحة (دقيقة)", "Open-shift alert limit (minutes)")}</Label><Input id="terminal-alert-minutes" type="number" min="30" max="1440" value={terminalForm.openShiftAlertMinutes} onChange={(event) => setTerminalForm((current) => ({ ...current, openShiftAlertMinutes: event.target.value }))} /><p className="text-xs text-slate-500">{tr("يتلقى المديرون تنبيهاً مرئياً عند تجاوز الوردية هذا الحد.", "Managers see a visual alert when a shift exceeds this limit.")}</p></div>{terminalForm.terminalId !== null ? <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3"><span><span className="block text-sm font-semibold text-slate-700">{tr("حالة المحطة", "Terminal status")}</span><span className="mt-0.5 block text-xs text-slate-500">{terminalForm.isActive ? tr("المحطة متاحة للبيع والوردية.", "Terminal is available for sales and shifts.") : tr("لن تظهر المحطة في التشغيل.", "Terminal will not be available for operations.")}</span></span><Button type="button" variant="outline" size="sm" onClick={() => setTerminalForm((current) => ({ ...current, isActive: !current.isActive }))}>{terminalForm.isActive ? tr("نشطة", "Active") : tr("معطلة", "Inactive")}</Button></label> : null}</div><DialogFooter><Button variant="outline" onClick={() => setEditorOpen(false)}>{tr("إلغاء", "Cancel")}</Button><Button onClick={saveTerminal} disabled={createTerminalMutation.isPending || updateTerminalMutation.isPending} className="bg-sky-600 text-white hover:bg-sky-700">{terminalForm.terminalId === null ? tr("إضافة المحطة", "Add terminal") : tr("حفظ التعديل", "Save changes")}</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent dir={dir} className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ReceiptText className="h-5 w-5 text-sky-600" />{tr("تقرير إغلاق الوردية", "Shift closeout report")}</DialogTitle>
            <DialogDescription>{tr("ملخص مالي قابل للتصدير والمشاركة لوردية المحطة المحددة.", "A financial summary ready to export and share for the selected terminal shift.")}</DialogDescription>
          </DialogHeader>
          {closeoutReportQuery.isLoading ? <div className="py-10 text-center text-sm text-slate-500">{tr("جارٍ إعداد التقرير...", "Preparing report...")}</div> : closeoutReportQuery.data ? <div className="space-y-5 py-2">
            <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4"><div className="flex items-start justify-between gap-4"><div><p className="text-base font-bold text-slate-900">{isArabic ? closeoutReportQuery.data.terminal.name : closeoutReportQuery.data.terminal.nameEn || closeoutReportQuery.data.terminal.name}</p><p className="mt-1 font-mono text-sm text-sky-700">{closeoutReportQuery.data.terminal.code} · #{closeoutReportQuery.data.shift.id}</p></div><Badge className={closeoutReportQuery.data.shift.approvalStatus === "approved" ? "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-50" : closeoutReportQuery.data.shift.approvalStatus === "rejected" ? "border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-50" : "border-amber-100 bg-amber-50 text-amber-700 hover:bg-amber-50"}>{approvalStatusLabel(closeoutReportQuery.data.shift.approvalStatus, isArabic)}</Badge></div></div>
            <div className="grid grid-cols-2 gap-3 text-sm"><ReportMetric label={tr("الرصيد الافتتاحي", "Opening balance")} value={`${formatMoney(closeoutReportQuery.data.shift.openingBalance)} BHD`} /><ReportMetric label={tr("الرصيد عند الإغلاق", "Closing balance")} value={`${formatMoney(closeoutReportQuery.data.shift.closingBalance)} BHD`} /><ReportMetric label={tr("الفرق النقدي", "Cash difference")} value={`${closeoutReportQuery.data.difference} BHD`} /><ReportMetric label={tr("الكاشير المعيّن", "Assigned cashier")} value={closeoutReportQuery.data.assignedCashierName ?? "—"} /><ReportMetric label={tr("فتح بواسطة", "Opened by")} value={closeoutReportQuery.data.openedByName} /><ReportMetric label={tr("أغلق بواسطة", "Closed by")} value={closeoutReportQuery.data.closedByName} /><ReportMetric label={tr("راجع بواسطة", "Reviewed by")} value={closeoutReportQuery.data.reviewedByName ?? "—"} /><ReportMetric label={tr("تاريخ المراجعة", "Reviewed at")} value={closeoutReportQuery.data.shift.reviewedAt ? formatDate(closeoutReportQuery.data.shift.reviewedAt, isArabic) : "—"} /></div>
            {closeoutReportQuery.data.shift.closingNote ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><b>{tr("ملاحظة الإغلاق:", "Closing note:")}</b> {closeoutReportQuery.data.shift.closingNote}</div> : null}
            {closeoutReportQuery.data.shift.reviewNote ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>{tr("ملاحظة المراجعة:", "Review note:")}</b> {closeoutReportQuery.data.shift.reviewNote}</div> : null}
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={exportCloseoutExcel} disabled={exportingExcel} className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="me-1.5 h-4 w-4" />{exportingExcel ? tr("جارٍ التصدير...", "Exporting...") : tr("تصدير Excel", "Export Excel")}</Button><Button variant="outline" onClick={exportCloseoutPdf} className="border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"><FileText className="me-1.5 h-4 w-4" />{tr("تصدير PDF", "Export PDF")}</Button><Button variant="outline" onClick={() => window.print()} className="border-sky-200 text-sky-700 hover:bg-sky-50"><Printer className="me-1.5 h-4 w-4" />{tr("طباعة", "Print")}</Button><Button variant="outline" onClick={() => setReportOpen(false)}>{tr("إغلاق", "Close")}</Button></div>
          </div> : <div className="py-10 text-center text-sm text-rose-600">{tr("تعذر تحميل تقرير الإغلاق.", "Unable to load the closeout report.")}</div>}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(open) => { if (!open && !reviewShiftMutation.isPending) { setReviewTarget(null); setReviewNote(""); } }}>
        <DialogContent dir={dir} className="sm:max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-amber-600" />{tr("مراجعة تقرير إغلاق الوردية", "Review shift closeout report")}</DialogTitle><DialogDescription>{tr("اعتمد التقرير لتثبيته نهائياً، أو ارفضه مع توضيح الملاحظة للكاشير.", "Approve to finalize the report, or reject it with a clear note for the cashier.")}</DialogDescription></DialogHeader>
          {reviewTarget ? <div className="space-y-4 py-2"><div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4"><div className="flex items-start justify-between"><div><p className="font-bold text-slate-900">{reviewTarget.terminalName}</p><p className="mt-1 font-mono text-xs text-amber-800">{reviewTarget.terminalCode} · #{reviewTarget.shiftId}</p></div><Badge className="border-amber-200 bg-amber-100 text-amber-800 hover:bg-amber-100">{tr("معلّق", "Pending")}</Badge></div><div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs"><div><p className="text-slate-500">{tr("افتتاح", "Opening")}</p><b dir="ltr" className="mt-1 block text-slate-800">{formatMoney(reviewTarget.openingBalance)}</b></div><div><p className="text-slate-500">{tr("إغلاق", "Closing")}</p><b dir="ltr" className="mt-1 block text-slate-800">{formatMoney(reviewTarget.closingBalance)}</b></div><div><p className="text-slate-500">{tr("الفرق", "Difference")}</p><b dir="ltr" className="mt-1 block text-slate-800">{reviewTarget.difference}</b></div></div></div><div><Label htmlFor="review-note">{tr("ملاحظة المراجعة", "Review note")}</Label><Textarea id="review-note" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={500} className="mt-2 min-h-24" placeholder={tr("اختيارية عند الاعتماد، ومطلوبة عند الرفض...", "Optional on approval; required when rejecting...")} /><p className="mt-1 text-xs text-slate-500">{tr(`${reviewNote.length}/500 حرف`, `${reviewNote.length}/500 characters`)}</p></div></div> : null}
          <DialogFooter className="gap-2 sm:gap-0"><Button variant="outline" onClick={() => { setReviewTarget(null); setReviewNote(""); }} disabled={reviewShiftMutation.isPending}>{tr("إلغاء", "Cancel")}</Button><Button variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" onClick={() => submitReview("rejected")} disabled={reviewShiftMutation.isPending}><XCircle className="me-1.5 h-4 w-4" />{tr("رفض التقرير", "Reject report")}</Button><Button className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => submitReview("approved")} disabled={reviewShiftMutation.isPending}><CheckCircle2 className="me-1.5 h-4 w-4" />{reviewShiftMutation.isPending ? tr("جارٍ الحفظ...", "Saving...") : tr("اعتماد التقرير", "Approve report")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Store; label: string; value: string }) {
  return <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-sky-600 shadow-sm"><Icon className="h-4 w-4" /></span><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-0.5 text-sm font-bold leading-5 text-slate-800">{value}</p></div></div>;
}

function StatusTile({ icon: Icon, label, value, tone }: { icon: typeof Clock3; label: string; value: string; tone: "sky" | "emerald" | "amber" | "violet" }) {
  const tones = { sky: "bg-sky-50 text-sky-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", violet: "bg-violet-50 text-violet-600" };
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}><Icon className="h-5 w-5" /></span><Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">{label}</Badge></div><p className="mt-4 font-mono text-lg font-bold text-slate-800" dir="ltr">{value}</p></div>;
}

function ReportMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-bold text-slate-800">{value}</p></div>;
}

function formatMoney(value: string | number | null | undefined) {
  return Number(value ?? 0).toFixed(3);
}

function formatDate(value: Date | string, isArabic: boolean) {
  return new Intl.DateTimeFormat(isArabic ? "ar-BH" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function approvalStatusLabel(status: "not_required" | "pending" | "approved" | "rejected", isArabic: boolean) {
  const labels = isArabic
    ? { not_required: "لا يحتاج اعتماداً", pending: "بانتظار الاعتماد", approved: "معتمد", rejected: "مرفوض" }
    : { not_required: "Not required", pending: "Pending approval", approved: "Approved", rejected: "Rejected" };
  return labels[status];
}
