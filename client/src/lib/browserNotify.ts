// إشعارات المتصفح (Web Notifications) — تظهر حتى لو كانت نافذة اللوحة في الخلفية
// تُستخدم في صفحات الإدارة (الإشراف والطلبات) وبوابة المندوب

export function browserNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!browserNotificationsSupported()) return "unsupported";
  return Notification.permission;
}

// طلب إذن الإشعارات (يجب استدعاؤه من حدث مستخدم مثل النقر)
export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!browserNotificationsSupported()) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

// إظهار إشعار متصفح؛ يعمل حتى مع نافذة بالخلفية. يعيد true عند النجاح.
export function showBrowserNotification(
  title: string,
  options?: { body?: string; tag?: string; onClick?: () => void }
): boolean {
  if (!browserNotificationsSupported()) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const n = new Notification(title, {
      body: options?.body,
      tag: options?.tag,
      icon: "/favicon.ico",
      dir: "auto",
    });
    n.onclick = () => {
      try {
        window.focus();
        options?.onClick?.();
        n.close();
      } catch {
        /* ignore */
      }
    };
    return true;
  } catch {
    return false;
  }
}
