import fs from "node:fs";
import vm from "node:vm";
import { expect, it, vi } from "vitest";
import { pushMessageFor } from "./push";

const payload = { title: "🔔 طلب جديد", body: "طلب #5", url: "/driver", tag: "order-5", kind: "order" as const, alarm: "new" as const };

it("أجهزة Apple تأخذ الصيغة التي يعرضها النظام بنفسه، وغيرها الصيغة المعتادة", () => {
  const apple = JSON.parse(pushMessageFor("https://web.push.apple.com/abc", payload));
  expect(apple).toMatchObject({ ...payload, web_push: 8030, mutable: true, notification: { title: payload.title, silent: false, data: payload } });
  expect(apple.notification.navigate).toMatch(/^https:\/\/.+\/driver$/);
  expect(JSON.parse(pushMessageFor("https://fcm.googleapis.com/abc", payload))).toEqual(payload);
});

function worker() {
  const handlers: Record<string, (event: any) => void> = {};
  const shown: { title: string; tag: string; data: any; close: () => void }[] = [];
  const fetch = vi.fn(async () => ({}));
  const self: any = {
    addEventListener: (name: string, fn: any) => (handlers[name] = fn),
    location: { origin: "https://x.test" }, navigator: {}, skipWaiting() {},
    clients: { matchAll: async () => [] },
    registration: {
      pushManager: { getSubscription: async () => ({ endpoint: "https://web.push.apple.com/abc" }) },
      showNotification: async (title: string, options: any) => {
        const item: any = { title, tag: options.tag, data: options.data };
        item.close = () => shown.splice(shown.indexOf(item), 1);
        shown.push(item);
      },
      getNotifications: async () => [...shown],
    },
  };
  vm.runInNewContext(fs.readFileSync("client/public/sw.js", "utf8"), { self, fetch, URL, Promise, Date, JSON });
  const push = async (event: any) => {
    let done: Promise<unknown> | undefined;
    handlers.push({ ...event, waitUntil: (promise: Promise<unknown>) => (done = promise) });
    await done;
    await new Promise(resolve => setTimeout(resolve, 3));
    return done;
  };
  return { push, shown, fetch, self };
}

it("يعرض التنبيه بالصيغتين، ويؤكد العرض، ويستبدل تذكير الطلب نفسه", async () => {
  const sw = worker();
  await sw.push({ data: { json: () => payload } });
  await sw.push({ data: null, notification: { data: payload } });
  expect(sw.shown).toHaveLength(1);
  expect(sw.fetch).toHaveBeenCalledTimes(2);
  await sw.push({ data: { json: () => ({ ...payload, tag: "order-6" }) } });
  expect(sw.shown).toHaveLength(2);
  // تعذّر إغلاق السابق لا يمنع عرض الجديد
  sw.self.registration.getNotifications = () => new Promise(() => {});
  void sw.push({ data: { json: () => payload } });
  await new Promise(resolve => setTimeout(resolve, 5));
  expect(sw.shown).toHaveLength(3);
});

it("يترك العرض للنظام إن لم يستطع قراءة الإشعار", async () => {
  const sw = worker();
  expect(await sw.push({ data: null })).toBeUndefined();
  expect(sw.shown).toHaveLength(0);
});
