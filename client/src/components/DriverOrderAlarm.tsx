import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BellOff, BellRing, CheckCircle2, Loader2, MapPin } from "lucide-react";
import { DRIVER_ALERT_WINDOW_MS } from "@shared/driverAlerts";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { playNewOrderTone, stopNewOrderTone, unlockNewOrderTone } from "@/lib/newOrderSound";

type WaitingOrder = { id: number; orderNumber: string; products: string; deliveryAddress: string; fulfillmentType: string; updatedAt: Date | string };

/** شاشة كاملة ترنّ عند المندوب حتى يستلم الطلب هو أو غيره، أو يوقف التنبيه عنده. */
export function DriverOrderAlarm({ orders, soundOn, accepting, canAccept, onAccept }: {
  orders: WaitingOrder[];
  soundOn: boolean;
  accepting: boolean;
  canAccept: boolean;
  onAccept: (orderId: number) => void;
}) {
  const { language } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const [muted, setMuted] = useState<number[]>([]);
  const ringing = orders.filter((order) => order.fulfillmentType === "delivery" && !muted.includes(order.id) && Date.now() - new Date(order.updatedAt).getTime() < DRIVER_ALERT_WINDOW_MS);
  const order = ringing[0];
  const active = Boolean(order);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockNewOrderTone, { once: true });
    return () => window.removeEventListener("pointerdown", unlockNewOrderTone);
  }, []);

  useEffect(() => {
    if (!active) return;
    const ring = () => {
      if (soundOn) playNewOrderTone();
      navigator.vibrate?.([500, 200, 500]);
    };
    ring();
    const timer = window.setInterval(ring, 6_000);
    return () => { window.clearInterval(timer); stopNewOrderTone(); };
  }, [active, soundOn]);

  // الرقم على أيقونة التطبيق في الشاشة الرئيسية
  const waiting = orders.length;
  useEffect(() => {
    const badge = navigator as Navigator & { setAppBadge?: (count: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    void (waiting ? badge.setAppBadge?.(waiting) : badge.clearAppBadge?.())?.catch(() => {});
  }, [waiting]);

  if (!order) return null;
  // فوق كل الصفحة، ومنها شريط «أضِف إلى الشاشة الرئيسية»
  return createPortal(
    <div role="alertdialog" dir={language === "ar" ? "rtl" : "ltr"} aria-modal="true" aria-labelledby="driver-alarm-title" className="fixed inset-0 z-[80] flex flex-col bg-foreground px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] text-background">
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col">
        <div className="text-center">
          <span className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-primary text-primary-foreground"><span aria-hidden className="absolute inset-0 rounded-full bg-primary opacity-60 motion-safe:animate-ping" /><BellRing className="relative h-10 w-10" /></span>
          <h2 id="driver-alarm-title" className="mt-6 text-[1.75rem] font-bold leading-tight">{tr("طلب جديد", "New order")}</h2>
          <p className="mt-1 text-base text-stone-300" dir="ltr">#{order.orderNumber}</p>
          {ringing.length > 1 ? <p className="mt-1 text-base font-semibold">{tr(`ومعه ${ringing.length - 1} طلبات أخرى تنتظر`, `and ${ringing.length - 1} more waiting`)}</p> : null}
        </div>
        <div className="my-6 min-h-0 overflow-y-auto rounded-2xl bg-card p-4 text-card-foreground">
          <p className="flex items-start gap-2 text-xl font-semibold leading-relaxed"><MapPin className="mt-1 size-6 shrink-0 text-primary" />{order.deliveryAddress}</p>
          <p className="mt-3 whitespace-pre-line border-t pt-3 text-base">{order.products}</p>
        </div>
        <div className="mt-auto grid gap-3">
          <Button type="button" disabled={accepting || !canAccept} onClick={() => onAccept(order.id)} className="h-16 w-full rounded-xl text-xl font-bold">
            {accepting ? <Loader2 className="size-6 animate-spin" /> : <CheckCircle2 className="size-6" />}{canAccept ? tr("استلام الطلب", "Accept order") : tr("لديك 10 طلبات نشطة", "You have 10 active orders")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMuted((ids) => [...ids, ...ringing.map((item) => item.id)])} className="h-12 w-full rounded-xl border border-stone-500 text-base text-background hover:bg-white/10 hover:text-background">
            <BellOff className="size-5" />{tr("إيقاف التنبيه عندي", "Silence for me")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** تجربة التنبيه كما يصل والهاتف مقفل، مع إعدادات الهاتف التي قد تمنع ظهوره. */
function DriverAlarmTest({ token }: { token: string }) {
  const { language } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const test = trpc.push.driverTestAlarm.useMutation();
  const sentAt = test.data ? new Date(test.data.at).getTime() : 0;
  const lastShown = trpc.push.driverLastShown.useQuery({ token }, {
    enabled: Boolean(sentAt),
    refetchInterval: (query) => (query.state.data?.at && new Date(query.state.data.at).getTime() >= sentAt ? false : 5_000),
  });
  const arrived = Boolean(sentAt && lastShown.data?.at && new Date(lastShown.data.at).getTime() >= sentAt);
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  return (
    <div className="mb-4 rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <BellRing className="size-5 shrink-0 text-[var(--driver-ok)]" />
        <p className="min-w-0 flex-1 text-base font-medium">{tr("تنبيهات الطلبات مفعّلة", "Order alerts are on")}</p>
        <Button type="button" variant="secondary" disabled={test.isPending} className="h-11 rounded-xl px-4 text-base" onClick={() => test.mutate({ token })}>{tr("جرّب التنبيه", "Test the alert")}</Button>
      </div>
      {test.isError ? <p className="mt-3 text-sm font-semibold text-destructive">{tr("لم تُرسل التجربة. حاول مرة أخرى.", "The test was not sent. Please try again.")}</p> : null}
      {sentAt ? (
        <div role="status" className="mt-3 border-t pt-3 text-sm">
          <p className="text-base font-semibold">{arrived ? tr("وصل التنبيه إلى هاتفك", "The alert reached your phone") : tr("اخرج من التطبيق أو اقفل الهاتف الآن. يصل التنبيه خلال 10 ثوانٍ.", "Leave the app or lock the phone now. The alert arrives within 10 seconds.")}</p>
          <p className="mt-2 font-semibold">{tr("لم تره أو لم تسمعه؟", "Didn't see or hear it?")}</p>
          <ol className="mt-1 list-decimal space-y-1 ps-5">
            {(isIos ? [
              tr("افتح إعدادات الآيفون، ثم الإشعارات، ثم تطبيق المناديب.", "Open iPhone Settings, then Notifications, then the driver app."),
              tr("فعّل السماح بالإشعارات والأصوات، واختر شاشة القفل والمركز والأشرطة.", "Turn on Allow Notifications and Sounds, and select Lock Screen, Notification Center and Banners."),
              tr("اجعل نمط الأشرطة «دائم» ليبقى التنبيه على الشاشة حتى تلمسه.", "Set Banner Style to Persistent so the alert stays until you touch it."),
              tr("أوقف «عدم الإزعاج» والوضع الصامت.", "Turn off Do Not Disturb and silent mode."),
            ] : [
              tr("افتح إعدادات الهاتف، ثم التطبيقات، ثم تطبيق المناديب أو Chrome، ثم الإشعارات.", "Open phone Settings, then Apps, then the driver app or Chrome, then Notifications."),
              tr("اسمح بالإشعارات مع الصوت والظهور المنبثق على الشاشة وشاشة القفل.", "Allow notifications with sound, pop on screen and lock screen."),
              tr("أوقف «عدم الإزعاج» وتوفير البطارية لهذا التطبيق.", "Turn off Do Not Disturb and battery saving for this app."),
            ]).map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

/** يظهر للمندوب ما دام هاتفه لا يستقبل التنبيهات والتطبيق مغلق. warningOnly يخفي زر التجربة حين تكون التنبيهات مفعّلة. */
export function DriverPushBanner({ token, warningOnly = false }: { token: string; warningOnly?: boolean }) {
  const { language } = useLanguage();
  const tr = (ar: string, en: string) => (language === "ar" ? ar : en);
  const { status, enable } = usePushNotifications("driver", token);
  const [failed, setFailed] = useState(false);
  if (status === "on") return <div hidden={warningOnly}><DriverAlarmTest token={token} /></div>;
  if ((status === "loading" && !failed)) return null;
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const text = status === "denied"
    ? tr("الإشعارات مرفوضة على هذا الهاتف. افتح إعدادات الهاتف ← الإشعارات ← تطبيق المناديب واسمح بها مع الصوت.", "Notifications are blocked on this phone. Allow them, with sound, in the phone's notification settings.")
    : status === "unsupported"
      ? isIos
        ? tr("على الآيفون: افتح الصفحة في Safari، اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من أيقونته لتفعيل التنبيهات.", "On iPhone: open this page in Safari, tap Share, then Add to Home Screen, and open the app from its icon to turn on alerts.")
        : tr("هذا المتصفح لا يدعم الإشعارات. افتح التطبيق في Chrome.", "This browser doesn't support notifications. Open the app in Chrome.")
      : tr("لن يصلك صوت الطلب الجديد والتطبيق مغلق حتى تفعّل التنبيهات.", "You won't hear new orders while the app is closed until you turn on alerts.");
  return (
    <div role="status" className="mb-4 rounded-2xl border-2 border-primary bg-card p-4">
      <div className="flex items-start gap-3">
      <BellOff className="mt-0.5 size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1"><p className="text-base font-semibold">{tr("تنبيهات الطلبات متوقفة", "Order alerts are off")}</p><p className="mt-1 text-sm text-muted-foreground">{text}</p>{failed ? <p className="mt-1 text-sm font-semibold text-destructive">{tr("لم يكتمل التفعيل. حاول مرة أخرى.", "That didn't work. Please try again.")}</p> : null}</div>
      </div>
      {status === "off" ? <Button type="button" className="mt-4 h-12 w-full rounded-xl text-base font-semibold" onClick={async () => { setFailed(false); setFailed(!(await enable())); }}>{tr("تفعيل التنبيهات", "Turn on alerts")}</Button> : null}
    </div>
  );
}
