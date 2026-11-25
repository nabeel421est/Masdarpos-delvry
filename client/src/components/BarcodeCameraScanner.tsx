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
import { Camera, Keyboard, Loader2, ScanLine, ShieldCheck } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";

type BarcodeCameraScannerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (barcode: string) => void | "success" | "error";
  title?: string;
  description?: string;
  manualLabel?: string;
  placeholder?: string;
  useLabel?: string;
  continuous?: boolean;
  errorFeedbackEnabled?: boolean;
  repeatDelayMs?: number;
};

type CameraState = "ready" | "starting" | "active" | "denied" | "unavailable";
const CAMERA_PERMISSION_KEY = "masdar-camera-permission-granted";
const CAMERA_PERMISSION_VERSION = "2";

// تبقى مفاتيح حالات الإذن التالية جزءاً من عقد القارئ: inventoryCameraPermissionTitle,
// inventoryCameraPermissionHint, inventoryCameraEnable, inventoryCameraRetry.

/**
 * قارئ باركود متجاوب يعتمد كاميرا الجهاز الخلفية عند توفرها.
 * يطلب الإذن من حدث نقر مباشر، وهو الشرط الذي تفرضه متصفحات الهاتف لإظهار نافذة السماح.
 */
export default function BarcodeCameraScanner({ open, onOpenChange, onDetected, title, description, manualLabel, placeholder, useLabel, continuous = false, errorFeedbackEnabled = true, repeatDelayMs = 650 }: BarcodeCameraScannerProps) {
  const { t, dir } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectedHandlerRef = useRef(onDetected);
  const isOpenRef = useRef(open);
  const lastDetectedRef = useRef<{ barcode: string; at: number } | null>(null);
  const processingDetectionRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const [manualValue, setManualValue] = useState("");
  const [cameraState, setCameraState] = useState<CameraState>("ready");
  const [lastScanFeedback, setLastScanFeedback] = useState("");
  const [showPermissionHelp, setShowPermissionHelp] = useState(false);

  detectedHandlerRef.current = onDetected;

  const stopCamera = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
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
      // لا نطلب الإذن لأول مرة من useEffect. نبدأ تلقائياً فقط إذا أكد
      // المتصفح أن الإذن ما زال granted؛ وإلا يبقى زر السماح مرتبطاً بإيماءة المستخدم.
      const permissionGranted = window.localStorage.getItem(CAMERA_PERMISSION_KEY) === CAMERA_PERMISSION_VERSION;
      if (!permissionGranted) {
        setCameraState("ready");
      } else if (navigator.permissions?.query) {
        void navigator.permissions.query({ name: "camera" as PermissionName }).then((permission) => {
          if (!isOpenRef.current) return;
          if (permission.state === "granted") void startCamera();
          else if (permission.state === "denied") {
            window.localStorage.removeItem(CAMERA_PERMISSION_KEY);
            setCameraState("denied");
          } else setCameraState("ready");
        }).catch(() => void startCamera());
      } else {
        void startCamera();
      }
    }
    if (!open) {
      stopCamera();
      setManualValue("");
      setCameraState("ready");
      setLastScanFeedback("");
      setShowPermissionHelp(false);
      lastDetectedRef.current = null;
    }

    return () => {
      if (!open) return;
      stopCamera();
    };
  }, [open]);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("unavailable");
      return;
    }

    if (!videoRef.current) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    if (!videoRef.current || !isOpenRef.current) return;

    stopCamera();
    setCameraState("starting");

    try {
      // إذا كان الإذن محفوظاً، لا يظهر أي طلب جديد. عند أول استخدام فقط
      // سيعرض المتصفح نافذة الإذن لأسباب أمنية لا يمكن للتطبيق تجاوزها.
      if (navigator.permissions?.query) {
        try {
          const permission = await navigator.permissions.query({ name: "camera" as PermissionName });
          if (permission.state === "granted") {
            window.localStorage.setItem(CAMERA_PERMISSION_KEY, CAMERA_PERMISSION_VERSION);
          } else if (permission.state === "denied") {
            window.localStorage.removeItem(CAMERA_PERMISSION_KEY);
            setCameraState("denied");
            return;
          }
        } catch {
          // Safari وبعض WebViews لا تدعم Permission API للكاميرا؛ نتابع
          // بطلب getUserMedia المباشر من زر المستخدم.
        }
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, min: 15 },
        },
      });
      streamRef.current = stream;
      // لا نطلب إذناً جديداً عند فتح القارئ مرة أخرى؛ الاحتفاظ بالعلامة
      // ينسجم مع إذن الموقع الذي يحفظه المتصفح أو ملف تعريف Electron.
      window.localStorage.setItem(CAMERA_PERMISSION_KEY, CAMERA_PERMISSION_VERSION);
      setShowPermissionHelp(false);

      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import("@zxing/browser"),
        import("@zxing/library"),
      ]);
      if (!isOpenRef.current || !videoRef.current) return;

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
      const controls = await reader.decodeFromStream(
        stream,
        videoRef.current,
        (result) => {
          const barcode = result?.getText().trim();
          if (!isOpenRef.current || !barcode) return;
          if (processingDetectionRef.current) return;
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
          stopCamera();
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
      if (denied) window.localStorage.removeItem(CAMERA_PERMISSION_KEY);
      setCameraState(denied ? "denied" : "unavailable");
    }
  };

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    const barcode = manualValue.trim();
    if (!barcode) return;
    onDetected(barcode);
    setManualValue("");
    if (!continuous) onOpenChange(false);
  };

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
            {cameraState === "ready" && <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 px-6 text-center text-slate-100"><div><span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-200"><ShieldCheck className="h-6 w-6" /></span><p className="font-semibold">{t("inventoryCameraStarting")}</p><p className="mt-1 text-xs text-slate-300">{dir === "rtl" ? "اسمح بالكاميرا مرة واحدة لتعمل تلقائياً لاحقاً." : "Allow the camera once so it starts automatically next time."}</p><Button type="button" className="mt-3 bg-emerald-600 hover:bg-emerald-700" onClick={() => void startCamera()}><Camera className="me-2 h-4 w-4" />{dir === "rtl" ? "السماح بالكاميرا" : "Allow camera"}</Button></div></div>}
            {cameraState === "starting" && <div className="absolute inset-0 grid place-items-center bg-slate-950/75 text-white"><div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{t("inventoryCameraStarting")}</div></div>}
            {(cameraState === "denied" || cameraState === "unavailable") && <div className="absolute inset-0 grid place-items-center bg-slate-950/90 px-6 text-center text-sm text-slate-100"><div><Camera className="mx-auto mb-2 h-7 w-7 text-amber-300" /><p className="font-medium">{cameraState === "denied" ? t("inventoryCameraDenied") : t("inventoryCameraUnavailable")}</p><p className="mt-1 text-xs leading-relaxed text-slate-300">{cameraState === "denied" ? t("inventoryCameraDeniedHint") : t("inventoryCameraUnavailableHint")}</p><div className="mt-3 flex flex-wrap justify-center gap-2"><Button type="button" variant="outline" className="border-slate-500 bg-white/10 text-white hover:bg-white/20 hover:text-white" onClick={() => void startCamera()}>{t("inventoryCameraRetry")}</Button><Button type="button" variant="ghost" className="text-emerald-200 hover:bg-white/10 hover:text-emerald-100" onClick={() => setShowPermissionHelp((value) => !value)}>{dir === "rtl" ? "طريقة السماح" : "How to allow"}</Button></div>{showPermissionHelp ? <p className="mt-3 rounded-lg bg-white/10 p-2 text-[11px] leading-relaxed text-slate-200">{dir === "rtl" ? "افتح إعدادات الموقع أو إعدادات المتصفح، فعّل الكاميرا لهذا الموقع، ثم ارجع واضغط إعادة المحاولة. لا يستطيع الموقع تغيير صلاحية سبق حظرها تلقائياً." : "Open this site or browser settings, allow camera access, return here, and retry. A site cannot change a permission that was previously blocked."}</p> : null}</div></div>}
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
