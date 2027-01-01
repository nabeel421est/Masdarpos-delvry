/* Service Worker — إشعارات Web Push المرئية والصوتية على الشاشة الرئيسية */
self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// أنماط اهتزاز مختلفة حسب نوع الحدث
const VIBRATION_PATTERNS = {
  order: [300, 100, 300, 100, 500],
  message: [150, 80, 150],
  instruction: [200, 100, 200, 100, 200, 100, 400],
  general: [200, 100, 200],
};

// clients.navigate/openWindow يتطلبان رابطاً صالحاً؛ حوّل مسارات التطبيق النسبية
// مثل /customer?tab=rewards إلى رابط مطلق قبل تمريره إلى Web Push.
function normalizeNotificationUrl(value) {
  try {
    return new URL(typeof value === "string" && value.trim() ? value : "/", self.location.origin).toString();
  } catch {
    return `${self.location.origin}/`;
  }
}

// يخبر الخادم أن الهاتف عرض الإشعار فعلاً؛ قبول Apple أو Google له لا يثبت ذلك.
async function reportShown() {
  const sub = await self.registration.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/trpc/push.shown", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: { endpoint: sub.endpoint } }),
  });
}

function readPush(event) {
  if (event.data) {
    try {
      return event.data.json();
    } catch {
      return { body: event.data.text() };
    }
  }
  // آيفون 18.4 فما فوق يسلّم الإشعار المقترح بدل البيانات الخام
  const proposed = event.notification || event.proposedNotification;
  return proposed && proposed.data && proposed.data.title ? proposed.data : null;
}

self.addEventListener("push", (event) => {
  const received = readPush(event);
  // دون بيانات نقرؤها يعرض النظام إشعاره المقترح بنفسه
  if (!received) return;
  const data = { title: "إشعار جديد", body: "", url: "/", kind: "general", ...received };
  const kind = VIBRATION_PATTERNS[data.kind] ? data.kind : "general";
  // كل تذكير إشعار جديد بوسم خاص حتى يرنّ، ثم يُغلق ما قبله للطلب نفسه
  const tag = data.alarm ? `${data.tag}-${Date.now()}` : data.tag;
  const options = {
    body: data.body,
    dir: "rtl",
    lang: "ar",
    icon: "/pwa-icon-192.png",
    badge: "/pwa-badge.png",
    tag,
    renotify: Boolean(tag),
    requireInteraction: data.alarm === "new",
    silent: data.alarm === "done",
    vibrate: data.alarm === "done" ? undefined : data.alarm === "new" ? [600, 200, 600, 200, 600, 200, 900] : VIBRATION_PATTERNS[kind],
    data: { url: normalizeNotificationUrl(data.url), kind, group: data.tag },
  };
  // العرض أولاً ودون انتظار أي شيء قبله
  const shown = self.registration.showNotification(data.title, options);
  const after = shown.then(() =>
    Promise.allSettled([
      reportShown(),
      data.alarm
        ? self.registration.getNotifications().then((list) =>
            list.forEach((item) => {
              if (item.data && item.data.group === data.tag && item.tag !== tag) item.close();
            }),
          )
        : undefined,
      // رقم على أيقونة التطبيق في الشاشة الرئيسية
      data.alarm === "new" && self.navigator.setAppBadge ? self.navigator.setAppBadge(1) : undefined,
      data.alarm === "done" && self.navigator.clearAppBadge ? self.navigator.clearAppBadge() : undefined,
      // إبلاغ النوافذ المفتوحة لتشغيل الصوت المخصص حسب نوع الحدث
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: "push-received", kind, title: data.title, alarm: data.alarm });
        }
      }),
    ]),
  );
  event.waitUntil(after);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = normalizeNotificationUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        // إن كانت هناك نافذة مفتوحة للتطبيق ركّز عليها وانتقل للرابط
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && targetUrl !== "/") {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    }),
  );
});

// تجديد الاشتراك تلقائياً عند تغييره من متصفح/نظام التشغيل (انتهاء صلاحية المفاتيح مثلاً)
// دون أي تدخل من المستخدم: نعيد الاشتراك بنفس مفتاح VAPID ونبلّغ الخادم بالاستبدال
self.addEventListener("pushsubscriptionchange", (event) => {
  const oldEndpoint =
    (event.oldSubscription && event.oldSubscription.endpoint) || null;
  const applicationServerKey =
    (event.oldSubscription && event.oldSubscription.options
      ? event.oldSubscription.options.applicationServerKey
      : null) ||
    (event.newSubscription && event.newSubscription.options
      ? event.newSubscription.options.applicationServerKey
      : null);

  const renew = async () => {
    try {
      // استخدم الاشتراك الجديد إن وفّره المتصفح، وإلا أعد الاشتراك بنفس المفتاح
      let sub = event.newSubscription || null;
      if (!sub) {
        if (!applicationServerKey) return;
        sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }
      if (!sub) return;
      const json = sub.toJSON();
      if (!json.endpoint || !json.keys || !json.keys.p256dh || !json.keys.auth) return;
      // أبلغ الخادم باستبدال الاشتراك القديم بالجديد (tRPC mutation عبر HTTP POST)
      await fetch("/api/trpc/push.renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          json: {
            oldEndpoint: oldEndpoint || json.endpoint,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        }),
      });
    } catch (e) {
      // صامت — ستُعاد المزامنة عند فتح التطبيق التالي عبر usePushNotifications
    }
  };

  event.waitUntil(renew());
});
