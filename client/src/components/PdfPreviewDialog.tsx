import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download, FileText, Loader2, Printer, X } from "lucide-react";
import { useRef } from "react";

type PdfPreviewDialogProps = {
  open: boolean;
  url: string | null;
  loading?: boolean;
  title: string;
  description: string;
  loadingLabel: string;
  printLabel: string;
  downloadLabel: string;
  closeLabel: string;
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
  printLabel,
  downloadLabel,
  closeLabel,
  unavailableLabel,
  dir,
  onClose,
}: PdfPreviewDialogProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  const printPreview = () => {
    const frameWindow = frameRef.current?.contentWindow;
    if (!frameWindow) return;
    frameWindow.focus();
    frameWindow.print();
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        className="flex h-[92dvh] max-h-[92dvh] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border-sky-100 bg-slate-50 p-0 shadow-2xl"
        dir={dir}
      >
        <DialogHeader className="shrink-0 border-b border-sky-100 bg-gradient-to-l from-sky-700 via-sky-600 to-cyan-500 px-4 py-3 text-white sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-base text-white sm:text-lg">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15">
              <FileText className="h-4 w-4" />
            </span>
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs leading-5 text-sky-50 sm:text-sm">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 bg-slate-200 p-2 sm:p-3">
          {loading ? (
            <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-sky-200 bg-white text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-sky-50 text-sky-600">
                <Loader2 className="h-6 w-6 animate-spin" />
              </span>
              <p className="text-sm font-medium text-slate-700">{loadingLabel}</p>
            </div>
          ) : url ? (
            <iframe
              ref={frameRef}
              src={url}
              title={title}
              className="h-full min-h-48 w-full rounded-xl border border-slate-300 bg-white shadow-sm"
            />
          ) : (
            <div className="flex h-full min-h-48 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 text-center text-sm text-slate-600">
              {unavailableLabel}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" onClick={printPreview} disabled={!url || loading} className="gap-1.5">
            <Printer className="h-4 w-4" />
            {printLabel}
          </Button>
          {url && (
            <Button asChild type="button" variant="outline" className="gap-1.5 border-sky-200 text-sky-700 hover:bg-sky-50 hover:text-sky-800">
              <a href={url} download="invoice.pdf">
                <Download className="h-4 w-4" />
                {downloadLabel}
              </a>
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose} className="gap-1.5">
            <X className="h-4 w-4" />
            {closeLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
