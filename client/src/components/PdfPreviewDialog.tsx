import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buildWhatsAppShareUrl, buildWhatsAppUrl } from "@/lib/whatsapp";
import { ArrowRight, CheckCircle2, Download, FileText, Loader2, MessageCircle, Printer, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type PdfPreviewDialogProps = {
  open: boolean;
  url: string | null;
  loading?: boolean;
  title: string;
  description: string;
  loadingLabel: string;
  displayLoadingLabel: string;
  printLabel: string;
  downloadLabel: string;
  shareLabel: string;
  directShareLabel?: string;
  messagePreviewTitle?: string;
  messagePreviewEditLabel?: string;
  messagePreviewSaveTemplateLabel?: string;
  messagePreviewTemplateSavedLabel?: string;
  messagePreviewConfirmLabel?: string;
  messagePreviewCancelLabel?: string;
  sharingLabel: string;
  shareMessage: string;
  whatsappPhone?: string | null;
  invoiceNumber?: string | null;
  discountSummary?: {
    totalDiscount: number;
    rewardDiscount?: number;
    rewardPointsUsed?: number;
    earnedPoints?: number;
    pointsBalance?: number;
  };
  onWhatsAppSend?: (data: { invoiceNumber: string; invoiceUrl: string | null; customerPhone: string | null; messageText: string; channel: "direct_link" | "file_share" }) => Promise<void> | void;
  fileName?: string;
  closeLabel: string;
  continueLabel?: string;
  unavailableLabel: string;
  dir: "rtl" | "ltr";
  onClose: () => void;
};

/**
 * معاينة PDF داخل التطبيق؛ لا تعتمد على window.open حتى تعمل في تطبيقات PWA المثبّتة.
 */
export function PdfPreviewDialog({
  open,
  url,
  loading = false,
  title,
  description,
  loadingLabel,
  displayLoadingLabel,
  printLabel,
  downloadLabel,
  shareLabel,
  directShareLabel,
  messagePreviewTitle = "WhatsApp message preview",
  messagePreviewEditLabel = "Message text",
  messagePreviewSaveTemplateLabel = "Save as default template",
  messagePreviewTemplateSavedLabel = "Default template saved",
  messagePreviewConfirmLabel = "Open WhatsApp",
  messagePreviewCancelLabel = "Cancel",
  sharingLabel,
  shareMessage,
  whatsappPhone,
  invoiceNumber,
  discountSummary,
  onWhatsAppSend,
  fileName = "invoice.pdf",
  closeLabel,
  continueLabel,
  unavailableLabel,
  dir,
  onClose,
}: PdfPreviewDialogProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const printFrameRef = useRef<HTMLIFrameElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [frameLoading, setFrameLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [messagePreviewOpen, setMessagePreviewOpen] = useState(false);
  const [editableWhatsAppMessage, setEditableWhatsAppMessage] = useState("");
  const [saveAsDefaultTemplate, setSaveAsDefaultTemplate] = useState(false);
  const [closing, setClosing] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [thermalPaperWidth, setThermalPaperWidth] = useState<"58mm" | "80mm">("80mm");
  const [previewZoom, setPreviewZoom] = useState(1);

  useEffect(() => {
    setFrameLoading(Boolean(open && url));
    if (open) setClosing(false);
  }, [open, url]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  const requestClose = () => {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 220);
  };

  const isPreparing = loading || frameLoading;
  const whatsappUrl = whatsappPhone
    ? buildWhatsAppUrl(whatsappPhone, shareMessage)
    : buildWhatsAppShareUrl(shareMessage);
  const directWhatsAppMessage = url ? `${shareMessage}\n${url}` : shareMessage;
  const getDefaultMessage = () => {
    if (typeof window === "undefined") return directWhatsAppMessage;
    try {
      const template = window.localStorage.getItem("masdarpos-whatsapp-invoice-template");
      return template ? template.replaceAll("{{invoiceUrl}}", url ?? "") : directWhatsAppMessage;
    } catch {
      return directWhatsAppMessage;
    }
  };
  const directWhatsAppUrl = whatsappPhone
    ? buildWhatsAppUrl(whatsappPhone, editableWhatsAppMessage || directWhatsAppMessage)
    : buildWhatsAppShareUrl(editableWhatsAppMessage || directWhatsAppMessage);

  const printPreview = () => {
    if (!url || isPreparing) return;
    setPreviewZoom(1);
    setPrintPreviewOpen(true);
  };

  const openSystemPrintDialog = () => {
    const frameWindow = printFrameRef.current?.contentWindow;
    if (!frameWindow) return;
    frameWindow.focus();
    frameWindow.print();
  };

  const sharePdfOnWhatsApp = async () => {
    if (!url || sharing) return;
    setSharing(true);

    try {
      if (invoiceNumber && onWhatsAppSend) {
        await onWhatsAppSend({ invoiceNumber, invoiceUrl: url, customerPhone: whatsappPhone ?? null, messageText: directWhatsAppMessage, channel: "file_share" });
      }
      const response = await fetch(url);
      const pdfBlob = await response.blob();
      const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });
      const canShareFile =
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        (typeof navigator.canShare !== "function" || navigator.canShare({ files: [pdfFile] }));

      if (canShareFile) {
        await navigator.share({
          title,
          text: shareMessage,
          files: [pdfFile],
        });
        return;
      }

      window.location.assign(whatsappUrl);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      window.location.assign(whatsappUrl);
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && requestClose()}>
      <DialogContent
        className={`flex h-[92dvh] max-h-[92dvh] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border-sky-100 bg-slate-50 p-0 shadow-2xl ${closing ? "invoice-dialog-closing" : ""}`}
        dir={dir}
      >
        <DialogHeader className="relative shrink-0 overflow-hidden border-b border-sky-100 bg-gradient-to-l from-[#164d75] via-[#216596] to-[#348dcc] px-4 py-4 text-white sm:px-6">
          <span className="pointer-events-none absolute -start-8 -top-12 h-32 w-32 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute -end-10 bottom-[-46px] h-32 w-32 rounded-full bg-emerald-300/15" />
          <DialogTitle className="relative flex items-center gap-2 text-base text-white sm:text-lg">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 shadow-inner shadow-white/20">
              <FileText className="h-4.5 w-4.5" />
            </span>
            <span>{title}</span>
            <span className="ms-auto inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-1 text-[10px] font-bold text-emerald-50"><CheckCircle2 className="h-3.5 w-3.5" />{dir === "rtl" ? "تم الحفظ" : "Saved"}</span>
          </DialogTitle>
          <DialogDescription className="relative text-xs leading-5 text-sky-50 sm:text-sm">
            {description}
          </DialogDescription>
          {invoiceNumber ? <div className="relative mt-2 inline-flex w-fit items-center rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide text-white/95" dir="ltr">{invoiceNumber}</div> : null}
          {discountSummary && (discountSummary.totalDiscount > 0 || (discountSummary.earnedPoints ?? 0) > 0) ? (
            <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[11px] text-white/95">
              <span>{dir === "rtl" ? "إجمالي الخصم" : "Total discount"}: <strong>{discountSummary.totalDiscount.toFixed(3)} {dir === "rtl" ? "د.ب" : "BHD"}</strong></span>
              {discountSummary.rewardDiscount && discountSummary.rewardDiscount > 0 ? (
                <span className="font-semibold text-emerald-100">{dir === "rtl" ? "مكافأة الولاء" : "Loyalty reward"}: {discountSummary.rewardDiscount.toFixed(3)} {dir === "rtl" ? "د.ب" : "BHD"}{discountSummary.rewardPointsUsed ? ` · ${discountSummary.rewardPointsUsed} ${dir === "rtl" ? "نقطة" : "pts"}` : ""}</span>
              ) : null}
              {discountSummary.earnedPoints && discountSummary.earnedPoints > 0 ? (
                <span className="basis-full font-bold text-emerald-100">
                  + {discountSummary.earnedPoints} {dir === "rtl" ? "نقطة مكتسبة من هذه العملية" : "points earned from this purchase"}
                  {discountSummary.pointsBalance != null ? ` · ${dir === "rtl" ? "رصيدك المحدث" : "Updated balance"}: ${discountSummary.pointsBalance} ${dir === "rtl" ? "نقطة" : "pts"}` : ""}
                  {dir === "rtl" ? " — تسوق أكثر لمكافآت قادمة" : " — keep shopping for more rewards"}
                </span>
              ) : null}
            </div>
          ) : null}
        </DialogHeader>

        <div className="relative min-h-0 flex-1 bg-slate-200 p-2 sm:p-3">
          {url && (
            <iframe
              key={url}
              ref={frameRef}
              src={url}
              title={title}
              className="h-full min-h-48 w-full rounded-xl border border-slate-300 bg-white shadow-sm"
              onLoad={() => setFrameLoading(false)}
            />
          )}
          {!url && !loading && (
            <div className="flex h-full min-h-48 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 text-center text-sm text-slate-600">
              {unavailableLabel}
            </div>
          )}
          {isPreparing && (
            <div className="absolute inset-2 flex min-h-48 flex-col items-center justify-center gap-4 rounded-xl border border-sky-100 bg-white/95 px-6 text-center backdrop-blur-sm sm:inset-3">
              <span className="relative grid h-14 w-14 place-items-center rounded-full bg-sky-50 text-sky-600 shadow-sm">
                <span className="absolute inset-0 rounded-full border-2 border-sky-200 border-t-sky-600 motion-safe:animate-spin" />
                <Loader2 className="h-5 w-5 motion-safe:animate-pulse" />
              </span>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {loading ? loadingLabel : displayLoadingLabel}
                </p>
                <div className="mx-auto flex w-40 gap-1.5" aria-hidden="true">
                  <span className="h-1.5 flex-1 rounded-full bg-sky-200 motion-safe:animate-pulse" />
                  <span className="h-1.5 flex-1 rounded-full bg-cyan-400 motion-safe:animate-pulse [animation-delay:120ms]" />
                  <span className="h-1.5 flex-1 rounded-full bg-sky-200 motion-safe:animate-pulse [animation-delay:240ms]" />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" onClick={printPreview} disabled={!url || isPreparing} className="gap-1.5 rounded-xl border-sky-200 text-[#216596] hover:bg-sky-50">
            <Printer className="h-4 w-4" />
            {printLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={sharePdfOnWhatsApp}
            disabled={!url || isPreparing || sharing}
            className="gap-1.5 rounded-xl border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
          >
            {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            {sharing ? sharingLabel : shareLabel}
          </Button>
          {directShareLabel && (
            <Button type="button" onClick={() => { setEditableWhatsAppMessage(getDefaultMessage()); setSaveAsDefaultTemplate(false); setMessagePreviewOpen(true); }} className="gap-1.5 rounded-xl bg-[#25D366] text-white shadow-[0_5px_14px_rgba(37,211,102,0.22)] hover:bg-[#1fba59]">
              <MessageCircle className="h-4 w-4" />
              {directShareLabel}
            </Button>
          )}
          {url && (
            <Button asChild type="button" variant="outline" className="gap-1.5 rounded-xl border-sky-200 text-sky-700 hover:bg-sky-50 hover:text-sky-800">
              <a href={url} download={fileName}>
                <Download className="h-4 w-4" />
                {downloadLabel}
              </a>
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={requestClose} disabled={closing} className="gap-1.5">
            <X className="h-4 w-4" />
            {closeLabel}
          </Button>
          {continueLabel ? <Button type="button" onClick={requestClose} disabled={closing} className="gap-1.5 rounded-xl bg-[#216596] text-white hover:bg-[#164d75]">
            {continueLabel}
            <ArrowRight className="h-4 w-4" />
          </Button> : null}
        </div>
      </DialogContent>
      </Dialog>
      {printPreviewOpen && url ? (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={dir === "rtl" ? "معاينة الطباعة" : "Print preview"} dir={dir}>
          <div className="flex h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
              <div><h2 className="font-bold text-[#173c5c]">{dir === "rtl" ? "معاينة الطباعة" : "Print preview"}</h2><p className="mt-0.5 text-xs text-slate-500">{dir === "rtl" ? "العرض مرن؛ يمتد طول الفاتورة تلقائياً حسب عدد الأصناف." : "The receipt height is flexible and grows with the number of items."}</p></div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600">{dir === "rtl" ? "عرض الورق" : "Paper width"}</span>
                {(["58mm", "80mm"] as const).map(size => <Button key={size} type="button" size="sm" variant={thermalPaperWidth === size ? "default" : "outline"} onClick={() => setThermalPaperWidth(size)} className="h-8 px-2.5 text-xs">{size}</Button>)}
                <Button type="button" size="sm" variant="outline" onClick={() => setPreviewZoom(value => Math.max(0.7, Number((value - 0.1).toFixed(1))))} className="h-8 w-8 px-0 text-lg" aria-label={dir === "rtl" ? "تصغير الفاتورة" : "Zoom out"}>−</Button>
                <span className="min-w-10 text-center font-mono text-[11px] text-slate-600">{Math.round(previewZoom * 100)}%</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setPreviewZoom(value => Math.min(1.6, Number((value + 0.1).toFixed(1))))} className="h-8 w-8 px-0 text-lg" aria-label={dir === "rtl" ? "تكبير الفاتورة" : "Zoom in"}>+</Button>
                <Button type="button" variant="ghost" onClick={() => setPrintPreviewOpen(false)}>{dir === "rtl" ? "إغلاق" : "Close"}</Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-slate-200 p-3 sm:p-6"><div className="mx-auto min-h-full transition-transform duration-200" style={{ width: `min(${thermalPaperWidth}, 100%)`, minWidth: thermalPaperWidth, transform: `scale(${previewZoom})`, transformOrigin: "top center" }}><iframe ref={printFrameRef} src={url} title={dir === "rtl" ? "معاينة الفاتورة للطباعة" : "Invoice print preview"} className="h-[calc(94dvh-150px)] min-h-[520px] w-full rounded-lg border border-slate-300 bg-white shadow" /></div></div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6"><Button type="button" variant="outline" onClick={() => setPrintPreviewOpen(false)}>{dir === "rtl" ? "العودة" : "Back"}</Button><Button type="button" onClick={openSystemPrintDialog} className="gap-2 rounded-xl bg-[#216596] text-white hover:bg-[#164d75]"><Printer className="h-4 w-4" />{dir === "rtl" ? "متابعة إلى الطباعة" : "Continue to print"}</Button></div>
          </div>
        </div>
      ) : null}
      {messagePreviewOpen && (
      <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/45 px-4" role="dialog" aria-modal="true" aria-labelledby="whatsapp-preview-title" dir={dir}>
        <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><MessageCircle className="h-5 w-5" /></span>
            <div><h2 id="whatsapp-preview-title" className="text-base font-bold text-slate-900">{messagePreviewTitle}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{whatsappPhone || "WhatsApp"}</p></div>
          </div>
          <label htmlFor="whatsapp-message-preview" className="mt-4 block text-sm font-semibold text-slate-700">{messagePreviewEditLabel}</label>
          <Textarea id="whatsapp-message-preview" value={editableWhatsAppMessage} onChange={(event) => setEditableWhatsAppMessage(event.target.value)} className="mt-2 min-h-32 resize-y border-emerald-200 bg-emerald-50/60 text-sm leading-6 focus-visible:ring-emerald-500" />
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={saveAsDefaultTemplate} onChange={(event) => setSaveAsDefaultTemplate(event.target.checked)} className="h-4 w-4 accent-emerald-600" />{messagePreviewSaveTemplateLabel}</label>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setMessagePreviewOpen(false)}>{messagePreviewCancelLabel}</Button>
            <Button type="button" onClick={async () => { if (saveAsDefaultTemplate) { try { window.localStorage.setItem("masdarpos-whatsapp-invoice-template", editableWhatsAppMessage.replace(url ?? "", "{{invoiceUrl}}")); } catch { /* التخزين المحلي اختياري */ } } if (invoiceNumber && onWhatsAppSend) await onWhatsAppSend({ invoiceNumber, invoiceUrl: url, customerPhone: whatsappPhone ?? null, messageText: editableWhatsAppMessage || directWhatsAppMessage, channel: "direct_link" }); setMessagePreviewOpen(false); window.location.assign(directWhatsAppUrl); }} className="gap-1.5 bg-[#25D366] text-white hover:bg-[#1fba59]"><MessageCircle className="h-4 w-4" />{messagePreviewConfirmLabel}</Button>
          </div>
        </div>
      </div>
      )}
    </>
  );
}
