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

self.addEventListener("push", (event) => {
  let data = { title: "إشعار جديد", body: "", url: "/", tag: undefined, kind: "general" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  const kind = VIBRATION_PATTERNS[data.kind] ? data.kind : "general";
  const options = {
    body: data.body,
    dir: "rtl",
    lang: "ar",
    icon: "/pwa-icon-192.png",
    badge: "/pwa-badge.png",
    tag: data.tag,
    renotify: true,
    requireInteraction: false,
    silent: false,
    vibrate: VIBRATION_PATTERNS[kind],
    data: { url: data.url || "/", kind },
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, options),
      // إبلاغ النوافذ المفتوحة لتشغيل الصوت المخصص حسب نوع الحدث
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({ type: "push-received", kind, title: data.title });
          }
        })
        .catch(() => {}),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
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
