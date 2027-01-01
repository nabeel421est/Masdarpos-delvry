// hook مشترك لإدارة اشتراك إشعارات Web Push (إدارة أو مندوب/مشرف أو عميل)
import { trpc } from "@/lib/trpc";
import {
  getCurrentSubscription,
  getNotificationPermission,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/webPush";
import { useCallback, useEffect, useRef, useState } from "react";

/** زر الإشعارات والشريط يعرضان الحالة نفسها في الصفحة الواحدة. */
const PUSH_CHANGED = "push-subscription-changed";

export type PushStatus = "unsupported" | "denied" | "off" | "on" | "loading";

/**
 * @param role "admin" لجلسة الإدارة (كوكي) أو "driver" لتوكن المندوب/المشرف أو "customer" لتوكن العميل
 * @param token التوكن — مطلوب عند role="driver" أو "customer"
 * @param enabled فعّل المنطق فقط بعد تسجيل الدخول
 */
export function usePushNotifications(
  role: "admin" | "driver" | "customer",
  token?: string | null,
  enabled = true,
) {
  const [status, setStatus] = useState<PushStatus>("loading");
  const vapidQuery = trpc.push.vapidPublicKey.useQuery(undefined, {
    enabled: enabled && isPushSupported(),
    staleTime: Infinity,
  });
  const adminSubscribe = trpc.push.adminSubscribe.useMutation();
  const driverSubscribe = trpc.push.driverSubscribe.useMutation();
  const customerSubscribe = trpc.push.customerSubscribe.useMutation();
  const unsubscribeMutation = trpc.push.unsubscribe.useMutation();
  const autoTriedRef = useRef(false);

  // تحديد الحالة الأولية
  useEffect(() => {
    if (!enabled) return;
    if (!isPushSupported()) {
      setStatus("unsupported");
      return;
    }
    const perm = getNotificationPermission();
    if (perm === "denied") {
      setStatus("denied");
      return;
    }
    const read = () => void getCurrentSubscription().then((sub) => setStatus(sub ? "on" : "off"));
    read();
    window.addEventListener(PUSH_CHANGED, read);
    return () => window.removeEventListener(PUSH_CHANGED, read);
  }, [enabled]);

  const sendSubscriptionToServer = useCallback(
    async (sub: { endpoint: string; p256dh: string; auth: string }) => {
      if (role === "admin") {
        await adminSubscribe.mutateAsync(sub);
      } else if (role === "customer") {
        if (!token) return false;
        await customerSubscribe.mutateAsync({ ...sub, token });
      } else {
        if (!token) return false;
        await driverSubscribe.mutateAsync({ ...sub, token });
      }
      return true;
    },
    [role, token, adminSubscribe, driverSubscribe, customerSubscribe],
  );

  /** تفعيل الإشعارات: طلب الإذن + الاشتراك + الإرسال للخادم */
  const enable = useCallback(async (): Promise<boolean> => {
    if (!isPushSupported() || !vapidQuery.data?.publicKey) return false;
    setStatus("loading");
    try {
      const sub = await subscribeToPush(vapidQuery.data.publicKey);
      if (!sub) {
        setStatus(getNotificationPermission() === "denied" ? "denied" : "off");
        return false;
      }
      const ok = await sendSubscriptionToServer(sub);
      setStatus(ok ? "on" : "off");
      window.dispatchEvent(new Event(PUSH_CHANGED));
      return !!ok;
    } catch {
      setStatus("off");
      return false;
    }
  }, [vapidQuery.data?.publicKey, sendSubscriptionToServer]);

  /** إيقاف الإشعارات على هذا الجهاز */
  const disable = useCallback(async () => {
    setStatus("loading");
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) await unsubscribeMutation.mutateAsync({ endpoint });
    } catch {
      // تجاهل
    }
    setStatus("off");
    window.dispatchEvent(new Event(PUSH_CHANGED));
  }, [unsubscribeMutation]);

  // إعادة مزامنة تلقائية صامتة: إن كان الإذن ممنوحاً واشتراك المتصفح قائماً، أعد إرساله للخادم
  // (يغطي تغيّر الحساب على نفس الجهاز أو تنظيف قاعدة البيانات)
  useEffect(() => {
    if (!enabled || autoTriedRef.current) return;
    if (!vapidQuery.data?.publicKey) return;
    if (getNotificationPermission() !== "granted") return;
    if ((role === "driver" || role === "customer") && !token) return;
    autoTriedRef.current = true;
    getCurrentSubscription().then((sub) => {
      if (sub) {
        sendSubscriptionToServer(sub)
          .then(() => setStatus("on"))
          .catch(() => {});
      }
    });
  }, [enabled, vapidQuery.data?.publicKey, role, token, sendSubscriptionToServer]);

  return { status, enable, disable, supported: isPushSupported() };
}
