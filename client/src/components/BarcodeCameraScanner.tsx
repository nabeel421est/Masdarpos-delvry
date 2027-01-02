import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { isIos, openCamera, releaseCamera, turnOffCamera } from "@/lib/scannerCamera";
import { Camera, CheckCircle2, Keyboard, Loader2, ScanLine, X, XCircle } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";

/** ما حدث للباركود بعد قراءته، ليراه الكاشير داخل القارئ نفسه. */
export type ScanOutcome = { status: "success" | "error"; title: string; detail?: string };

type ScanResult = void | "success" | "error" | ScanOutcome;
type ShownOutcome = { status: "success" | "error" | "checking"; title: string; detail?: string; barcode: string; key: number };

type BarcodeCameraScannerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (barcode: string) => ScanResult | Promise<ScanResult>;
  title?: string;
  description?: string;
  manualLabel?: string;
  placeholder?: string;
  useLabel?: string;
  continuous?: boolean;
  errorFeedbackEnabled?: boolean;
  repeatDelayMs?: number;
  /** يبقي الكاميرا جاهزة على الآيفون بعد إغلاق القارئ حتى لا يعود طلب الإذن. */
  keepCameraReady?: boolean;
  /** شريط صغير أعلى الشاشة يترك الفاتورة ظاهرة ويعرض نتيجة كل قراءة. */
  docked?: boolean;
  /** موضع أسفل الشريط على الشاشة بالبكسل، وصفر عند إغلاقه، لتُزاح الفاتورة من تحته. */
  onDockedBottomChange?: (bottom: number) => void;
};

type CameraState = "starting" | "active" | "denied" | "unavailable";
/**
 * قارئ باركود متجاوب يعتمد كاميرا الجهاز الخلفية عند توفرها.
 * تبدأ الكاميرا فور فتح القارئ. نافذة الإذن يعرضها النظام نفسه عند الحاجة، بلا خطوة إضافية من التطبيق.
 */
export default function BarcodeCameraScanner({ open, onOpenChange, onDetected, title, description, manualLabel, placeholder, useLabel, continuous = false, errorFeedbackEnabled = true, repeatDelayMs = 650, keepCameraReady = false, docked = false, onDockedBottomChange }: BarcodeCameraScannerProps) {
  const { t, dir } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const detectedHandlerRef = useRef(onDetected);
  const isOpenRef = useRef(open);
  const wasOpenRef = useRef(false);
  const lastDetectedRef = useRef<{ barcode: string; at: number } | null>(null);
  const processingDetectionRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [manualValue, setManualValue] = useState("");
  const [cameraState, setCameraState] = useState<CameraState>("starting");
  const [lastScanFeedback, setLastScanFeedback] = useState("");
  const [showPermissionHelp, setShowPermissionHelp] = useState(false);
  const [outcome, setOutcome] = useState<ShownOutcome | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [dockedPanel, setDockedPanel] = useState<HTMLDivElement | null>(null);
  const dockedBottomRef = useRef(onDockedBottomChange);
  dockedBottomRef.current = onDockedBottomChange;
  const closeTimerRef = useRef<number | undefined>(undefined);
  const outcomeKeyRef = useRef(0);
  const lastFailedRef = useRef(false);

  detectedHandlerRef.current = onDetected;

  const stopCamera = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    releaseCamera(keepCameraReady);
  };

  const triggerScanFeedback = (error = false) => {
    if (error && !errorFeedbackEnabled) return;
    // اهتزاز أطول ومختلف للباركود غير المسجل.
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(error ? 180 : 35);

    // نغمة قصيرة جداً للتأكيد أثناء العمل على الحاسوب أو الهاتف.
    try {
      const audioWindow = window as typeof window & { webkitAudioContext?: typeof AudioContext };
      const AudioContextConstructor = window.AudioContext ?? audioWindow.webkitAudioContext;
      if (!AudioContextConstructor) return;
      const audioContext = audioContextRef.current ?? new AudioContextConstructor();
      audioContextRef.current = audioContext;
      if (audioContext.state === "suspended") void audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;
      oscillator.type = error ? "square" : "sine";
      oscillator.frequency.setValueAtTime(error ? 280 : 880, now);
      oscillator.frequency.linearRampToValueAtTime(error ? 170 : 1180, now + (error ? 0.13 : 0.055));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(error ? 0.09 : 0.07, now + 0.008);
      if (error) {
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.135);
      }
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (error ? 0.3 : 0.085));
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + (error ? 0.31 : 0.09));
    } catch {
      // بعض المتصفحات تمنع الصوت التلقائي؛ تبقى القراءة ناجحة دون تعطيلها.
    }
  };

  useEffect(() => {
    isOpenRef.current = open;
    if (open) {
      wasOpenRef.current = true;
      void startCamera();
    } else if (wasOpenRef.current) {
      // قارئ لم يُفتح بعد لا يطفئ كاميرا أبقاها قارئ آخر جاهزة.
      wasOpenRef.current = false;
      stopCamera();
      setManualValue("");
      setCameraState("starting");
      setLastScanFeedback("");
      setShowPermissionHelp(false);
      setOutcome(null);
      setManualOpen(false);
      window.clearTimeout(closeTimerRef.current);
      processingDetectionRef.current = false;
      lastFailedRef.current = false;
      lastDetectedRef.current = null;
    }

    return () => {
      if (!open) return;
      isOpenRef.current = false;
      stopCamera();
    };
  }, [open]);

  useEffect(() => {
    if (!dockedPanel) return;
    // offset لا يتأثر بحركة ظهور النافذة.
    const report = () => dockedBottomRef.current?.(dockedPanel.offsetTop + dockedPanel.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(dockedPanel);
    return () => {
      observer.disconnect();
      dockedBottomRef.current?.(0);
    };
  }, [dockedPanel]);

  // القارئ الصغير: نعرض ما حدث فعلاً، ولا يُغلق تلقائياً إلا بعد نجاح القراءة.
  const handleDockedScan = async (barcode: string) => {
    if (processingDetectionRef.current) return;
    processingDetectionRef.current = true;
    const key = ++outcomeKeyRef.current;
    const isArabic = dir === "rtl";
    let result: ScanResult;
    try {
      const pending = detectedHandlerRef.current(barcode);
      if (pending instanceof Promise) setOutcome({ status: "checking", title: isArabic ? "جارِ التحقق…" : "Checking…", barcode, key });
      result = await pending;
    } catch {
      result = "error";
    }
    if (!isOpenRef.current || outcomeKeyRef.current !== key) return;
    const shown: ScanOutcome = typeof result === "object" ? result : result === "error"
      ? { status: "error", title: isArabic ? "لم يتم التعرف على الباركود" : "Barcode not recognized" }
      : { status: "success", title: isArabic ? "تمت قراءة الباركود" : "Barcode scanned" };
    const failed = shown.status === "error";
    lastFailedRef.current = failed;
    triggerScanFeedback(failed);
    setOutcome({ ...shown, barcode, key });
    if (lastDetectedRef.current) lastDetectedRef.current.at = Date.now();
    if (!failed && !continuous) {
      // تبقى النتيجة ظاهرة لحظة، ولا نقبل قراءة أخرى حتى يُغلق القارئ.
      closeTimerRef.current = window.setTimeout(() => onOpenChange(false), 1100);
      return;
    }
    processingDetectionRef.current = false;
  };

  // عند قفل الهاتف أو الانتقال لتطبيق آخر تُطفأ الكاميرا، وتعود عند الرجوع والقارئ مفتوح.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        controlsRef.current?.stop();
        controlsRef.current = null;
        turnOffCamera();
      } else if (isOpenRef.current) void startCamera();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("unavailable");
      return;
    }

    if (!videoRef.current) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    if (!videoRef.current || !isOpenRef.current) return;

    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraState("starting");

    try {
      const stream = await openCamera();
      setShowPermissionHelp(false);

      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import("@zxing/browser"),
        import("@zxing/library"),
      ]);
      const video = videoRef.current;
      if (!isOpenRef.current || !video) {
        releaseCamera(keepCameraReady);
        return;
      }
      video.srcObject = stream;

      const hints = new Map([
        [DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
        ]],
      ]);
      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 45,
        delayBetweenScanSuccess: 0,
      });
      const controls = await reader.decodeFromVideoElement(
        video,
        (result) => {
          const barcode = result?.getText().trim();
          if (!isOpenRef.current || !barcode) return;
          if (processingDetectionRef.current) return;
          if (docked) {
            const now = Date.now();
            const previous = lastDetectedRef.current;
            // باركود مرفوض ما زال أمام العدسة لا يكرر صوت الخطأ.
            const repeatDelay = lastFailedRef.current ? 2500 : Math.min(2000, Math.max(250, Number(repeatDelayMs) || 650));
            if (previous?.barcode === barcode && now - previous.at < repeatDelay) return;
            lastDetectedRef.current = { barcode, at: now };
            void handleDockedScan(barcode);
            return;
          }
          if (continuous) {
            const now = Date.now();
            const previous = lastDetectedRef.current;
            // لا نضيف نفس الباركود عدة مرات بسبب بقائه أمام العدسة، مع السماح
            // بإعادة مسحه بعد فترة قصيرة لزيادة الكمية عمداً.
            const repeatDelay = Math.min(2000, Math.max(250, Number(repeatDelayMs) || 650));
            if (previous?.barcode === barcode && now - previous.at < repeatDelay) return;
            lastDetectedRef.current = { barcode, at: now };
            processingDetectionRef.current = true;
            const detectionResult = detectedHandlerRef.current(barcode);
            processingDetectionRef.current = false;
            triggerScanFeedback(detectionResult === "error");
            setLastScanFeedback(barcode);
            window.setTimeout(() => setLastScanFeedback((current) => current === barcode ? "" : current), 700);
            return;
          }
          controlsRef.current?.stop();
          controlsRef.current = null;
          processingDetectionRef.current = true;
          const detectionResult = detectedHandlerRef.current(barcode);
          processingDetectionRef.current = false;
          const isError = detectionResult === "error";
          triggerScanFeedback(isError);
          if (!isError) {
            setLastScanFeedback(barcode);
            // نمنح المستخدم لحظة قصيرة لرؤية التأكيد قبل العودة للسلة.
            window.setTimeout(() => {
              setLastScanFeedback("");
              onOpenChange(false);
            }, 420);
          } else {
            onOpenChange(false);
          }
        }
      );

      if (!isOpenRef.current) {
        controls.stop();
        return;
      }
      controlsRef.current = controls;
      setCameraState("active");
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      setCameraState(denied ? "denied" : "unavailable");
    }
  };

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    const barcode = manualValue.trim();
    if (!barcode) return;
    if (docked) {
      void handleDockedScan(barcode);
      setManualValue("");
      return;
    }
    onDetected(barcode);
    setManualValue("");
    if (!continuous) onOpenChange(false);
  };

  const cameraProblem = (cameraState === "denied" || cameraState === "unavailable") && <div className="absolute inset-0 grid place-items-center bg-slate-950/90 px-6 text-center text-sm text-slate-100"><div><Camera className="mx-auto mb-2 h-7 w-7 text-amber-300" /><p className="font-medium">{cameraState === "denied" ? t("inventoryCameraDenied") : t("inventoryCameraUnavailable")}</p><p className="mt-1 text-xs leading-relaxed text-slate-300">{cameraState === "denied" ? t("inventoryCameraDeniedHint") : t("inventoryCameraUnavailableHint")}</p><div className="mt-3 flex flex-wrap justify-center gap-2"><Button type="button" variant="outline" className="border-slate-500 bg-white/10 text-white hover:bg-white/20 hover:text-white" onClick={() => void startCamera()}>{t("inventoryCameraRetry")}</Button><Button type="button" variant="ghost" className="text-emerald-200 hover:bg-white/10 hover:text-emerald-100" onClick={() => setShowPermissionHelp((value) => !value)}>{dir === "rtl" ? "طريقة السماح" : "How to allow"}</Button></div>{showPermissionHelp ? <p className="mt-3 rounded-lg bg-white/10 p-2 text-[11px] leading-relaxed text-slate-200">{isIos() ? (dir === "rtl" ? "من إعدادات الآيفون: التطبيقات، ثم Safari، ثم الكاميرا، واختر «سماح». ثم ارجع واضغط إعادة المحاولة." : "In iPhone Settings: Apps, Safari, Camera, choose Allow. Then return here and retry.") : dir === "rtl" ? "افتح إعدادات الموقع أو إعدادات المتصفح، فعّل الكاميرا لهذا الموقع، ثم ارجع واضغط إعادة المحاولة. لا يستطيع الموقع تغيير صلاحية سبق حظرها تلقائياً." : "Open this site or browser settings, allow camera access, return here, and retry. A site cannot change a permission that was previously blocked."}</p> : null}</div></div>;

  if (docked) {
    const isArabic = dir === "rtl";
    const problem = cameraState === "denied" || cameraState === "unavailable";
    const tone = outcome?.status === "success" ? "bg-emerald-600 text-white" : outcome?.status === "error" ? "bg-rose-600 text-white" : "bg-white text-slate-700";
    const overlayButton = "grid h-10 w-10 place-items-center rounded-full bg-slate-950/60 text-white transition-colors hover:bg-slate-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
    return (
      <Dialog open={open} onOpenChange={onOpenChange} modal={!continuous}>
        <DialogContent
          ref={setDockedPanel}
          dir={dir}
          showCloseButton={false}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="top-[max(0.5rem,env(safe-area-inset-top))] z-[90] block max-w-md translate-y-0 overflow-hidden rounded-2xl border-2 border-[#2774a9] p-0 sm:max-w-md sm:p-0"
        >
          <div className={`relative overflow-hidden bg-slate-950 ${problem ? "h-64" : "h-36"}`}>
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline autoPlay />
            {cameraState === "active" ? <div className="pointer-events-none absolute inset-x-14 bottom-4 top-12 rounded-xl border-2 border-emerald-300/90 shadow-[0_0_0_999px_rgba(15,23,42,.3)]"><div className="absolute inset-x-3 top-1/2 h-px bg-emerald-300" /></div> : null}
            {cameraState === "starting" ? <div className="absolute inset-0 grid place-items-center bg-slate-950/75 text-sm text-white"><span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{t("inventoryCameraStarting")}</span></div> : null}
            {cameraProblem}
            <div className="absolute inset-x-2 top-1.5 flex items-center justify-between gap-2">
              <DialogTitle className="flex min-w-0 items-center gap-1.5 rounded-full bg-slate-950/60 px-3 py-2 text-[13px] font-bold leading-none text-white"><ScanLine className="h-4 w-4 shrink-0" /><span className="truncate">{title ?? t("inventoryBarcodeScanner")}</span></DialogTitle>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => setManualOpen((value) => !value)} className={overlayButton} aria-expanded={manualOpen} aria-label={manualLabel ?? t("inventoryBarcodeManual")}><Keyboard className="h-5 w-5" /></button>
                <DialogClose className={overlayButton} aria-label={isArabic ? "إغلاق القارئ" : "Close scanner"}><X className="h-5 w-5" /></DialogClose>
              </div>
            </div>
            <DialogDescription className="sr-only">{description ?? t("inventoryBarcodeScannerHint")}</DialogDescription>
          </div>

          <div className={`flex min-h-16 items-center gap-3 px-3 py-2 ${tone}`} role="status" aria-live="polite">
            {outcome ? <>
              {outcome.status === "checking" ? <Loader2 className="h-8 w-8 shrink-0 animate-spin text-[#2774a9]" /> : outcome.status === "success" ? <CheckCircle2 key={outcome.key} className="h-8 w-8 shrink-0 animate-in zoom-in-50 duration-200" /> : <XCircle key={outcome.key} className="h-8 w-8 shrink-0 animate-in zoom-in-50 duration-200" />}
              <div className="min-w-0 flex-1 text-start">
                <p className="line-clamp-2 text-[16px] font-bold leading-snug">{outcome.title}</p>
                <p className="mt-0.5 truncate text-[13px] font-medium leading-snug">{outcome.detail ?? <bdi dir="ltr">{outcome.barcode}</bdi>}</p>
              </div>
            </> : <p className="w-full text-center text-[14px] font-semibold">{description ?? t("inventoryBarcodeScannerHint")}</p>}
          </div>

          {manualOpen ? <form onSubmit={submitManual} className="flex gap-2 border-t border-slate-200 bg-white p-2">
            <Input autoFocus aria-label={manualLabel ?? t("inventoryBarcodeManual")} value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder={placeholder ?? t("inventoryBarcodePlaceholder")} inputMode="numeric" autoComplete="off" />
            <Button type="submit" className="shrink-0 bg-emerald-600 hover:bg-emerald-700" disabled={!manualValue.trim()}>{useLabel ?? t("inventoryUseBarcode")}</Button>
          </form> : null}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden p-0" dir={dir}>
        <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 p-6 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl text-white">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><ScanLine className="h-5 w-5" /></span>
              {title ?? t("inventoryBarcodeScanner")}
            </DialogTitle>
            <DialogDescription className="text-emerald-50">{description ?? t("inventoryBarcodeScannerHint")}</DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-5 p-5">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950 shadow-inner">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline autoPlay />
            {cameraState === "active" && <><div className={`pointer-events-none absolute inset-x-8 top-1/2 h-20 -translate-y-1/2 rounded-xl border-2 ${lastScanFeedback ? "border-emerald-200 shadow-[0_0_0_999px_rgba(16,185,129,.18),0_0_24px_6px_rgba(110,231,183,.9)]" : "border-emerald-300/90 shadow-[0_0_0_999px_rgba(15,23,42,.3)]"}`} /><div className="pointer-events-none absolute inset-x-12 top-1/2 h-px -translate-y-1/2 bg-emerald-300 shadow-[0_0_12px_3px_rgba(110,231,183,.8)]" />{continuous && lastScanFeedback ? <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500/95 px-3 py-1 text-[11px] font-bold text-white shadow-lg" dir="ltr" aria-live="polite">✓ {lastScanFeedback}</span> : null}</>}
            {lastScanFeedback && !continuous ? <div className="absolute inset-0 grid place-items-center bg-emerald-500/25" role="status" aria-live="polite"><div className="rounded-2xl bg-emerald-500 px-5 py-3 text-center text-white shadow-[0_8px_30px_rgba(16,185,129,.45)]"><div className="text-2xl font-black">✓</div><p className="mt-1 text-sm font-bold">{dir === "rtl" ? "تمت قراءة الباركود" : "Barcode scanned"}</p><p className="mt-0.5 max-w-52 truncate font-mono text-[11px]" dir="ltr">{lastScanFeedback}</p></div></div> : null}
            {cameraState === "starting" && <div className="absolute inset-0 grid place-items-center bg-slate-950/75 text-white"><div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{t("inventoryCameraStarting")}</div></div>}
            {cameraProblem}
          </div>

          <form onSubmit={submitManual} className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
            <Label htmlFor="manual-barcode" className="flex items-center gap-2 font-semibold text-emerald-900"><Keyboard className="h-4 w-4" />{manualLabel ?? t("inventoryBarcodeManual")}</Label>
            <div className="mt-2 flex gap-2">
              <Input id="manual-barcode" value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder={placeholder ?? t("inventoryBarcodePlaceholder")} inputMode="numeric" autoComplete="off" />
              <Button type="submit" className="shrink-0 bg-emerald-600 hover:bg-emerald-700" disabled={!manualValue.trim()}>{useLabel ?? t("inventoryUseBarcode")}</Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
