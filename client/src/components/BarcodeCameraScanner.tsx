import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { Camera, Keyboard, Loader2, ScanLine } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";

type BarcodeCameraScannerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (barcode: string) => void;
};

/**
 * قارئ باركود متجاوب يعتمد كاميرا الجهاز الخلفية عند توفرها.
 * يبقى الإدخال اليدوي متاحاً دوماً عند عدم منح الإذن أو عدم دعم الكاميرا.
 */
export default function BarcodeCameraScanner({ open, onOpenChange, onDetected }: BarcodeCameraScannerProps) {
  const { t, dir } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const detectedHandlerRef = useRef(onDetected);
  const [manualValue, setManualValue] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  detectedHandlerRef.current = onDetected;

  useEffect(() => {
    if (!open) {
      controlsRef.current?.stop();
      controlsRef.current = null;
      setManualValue("");
      setCameraError(false);
      setIsStarting(false);
      return;
    }

    let active = true;
    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !videoRef.current) {
        setCameraError(true);
        return;
      }

      setIsStarting(true);
      setCameraError(false);
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (!active || !videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoRef.current,
          (result) => {
            const barcode = result?.getText().trim();
            if (!active || !barcode) return;
            active = false;
            controlsRef.current?.stop();
            controlsRef.current = null;
            detectedHandlerRef.current(barcode);
            onOpenChange(false);
          }
        );
        if (!active) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
      } catch {
        if (active) setCameraError(true);
      } finally {
        if (active) setIsStarting(false);
      }
    };

    startCamera();
    return () => {
      active = false;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, [open, onOpenChange]);

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    const barcode = manualValue.trim();
    if (!barcode) return;
    onDetected(barcode);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden p-0" dir={dir}>
        <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 p-6 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl text-white">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><ScanLine className="h-5 w-5" /></span>
              {t("inventoryBarcodeScanner")}
            </DialogTitle>
            <DialogDescription className="text-emerald-50">{t("inventoryBarcodeScannerHint")}</DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-5 p-5">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950 shadow-inner">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-20 -translate-y-1/2 rounded-xl border-2 border-emerald-300/90 shadow-[0_0_0_999px_rgba(15,23,42,.3)]" />
            <div className="pointer-events-none absolute inset-x-12 top-1/2 h-px -translate-y-1/2 bg-emerald-300 shadow-[0_0_12px_3px_rgba(110,231,183,.8)]" />
            {isStarting && <div className="absolute inset-0 grid place-items-center bg-slate-950/60 text-white"><div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{t("inventoryCameraStarting")}</div></div>}
            {cameraError && <div className="absolute inset-0 grid place-items-center bg-slate-950/85 px-6 text-center text-sm text-slate-100"><div><Camera className="mx-auto mb-2 h-7 w-7 text-amber-300" /><p className="font-medium">{t("inventoryCameraUnavailable")}</p><p className="mt-1 text-xs text-slate-300">{t("inventoryCameraUnavailableHint")}</p></div></div>}
          </div>

          <form onSubmit={submitManual} className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
            <Label htmlFor="manual-barcode" className="flex items-center gap-2 font-semibold text-emerald-900"><Keyboard className="h-4 w-4" />{t("inventoryBarcodeManual")}</Label>
            <div className="mt-2 flex gap-2">
              <Input id="manual-barcode" value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder={t("inventoryBarcodePlaceholder")} inputMode="numeric" autoComplete="off" />
              <Button type="submit" className="shrink-0 bg-emerald-600 hover:bg-emerald-700" disabled={!manualValue.trim()}>{t("inventoryUseBarcode")}</Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
