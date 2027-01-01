import { nanoid } from "nanoid";
import { expect, it, vi } from "vitest";
import * as db from "./db";
import { alertDriversTick } from "./driverOrderAlerts";
import { sendPushToDrivers } from "./push";
import { appRouter } from "./routers";

vi.mock("./push", async original => ({ ...(await original<typeof import("./push")>()), sendPushToDrivers: vi.fn(async () => {}) }));
const send = vi.mocked(sendPushToDrivers);

const code = nanoid(8).replace(/[^A-Za-z0-9]/g, "x");
const caller = appRouter.createCaller({ user: null, req: { protocol: "https", headers: {} }, res: { clearCookie() {}, cookie() {} } } as any);
const driver = async (name: string, digit: number, values = {}) => {
  const id = (await db.createDriver({ name, phone: `97${digit}${Math.floor(1e8 + Math.random() * 8e8)}`, username: `al${digit}${code}`, passwordHash: "x", ...values } as any)) as number;
  const token = nanoid(64);
  await db.createSession(token, "driver", id);
  return { id, token };
};
const order = async (values = {}) => (await db.createOrder({ orderNumber: nanoid(12), customerId: 1, products: "حليب", deliveryAddress: "المنامة", pickupAddress: "المحل", status: "new", ...values } as any)) as number;
const sentFor = (id: number) => send.mock.calls.filter(([payload]) => payload.tag === `order-${id}`);

it("يرنّ عند كل المتاحين ويتكرر حتى يستلم مندوب واحد، ثم يخبر الباقين", async () => {
  const ali = await driver("علي", 1);
  const omar = await driver("عمر", 2);
  const off = await driver("غير متاح", 3, { isAvailable: false });
  const id = await order();
  const pending = await order({ approvalStatus: "pending" });
  const pickup = await order({ fulfillmentType: "pickup" });
  const now = Date.now();

  // نسختان من الخادم في اللحظة نفسها: تنبيه واحد
  await Promise.all([alertDriversTick(now), alertDriversTick(now)]);
  expect(sentFor(id)).toHaveLength(1);
  const [payload, ids, options] = sentFor(id)[0];
  expect(payload).toMatchObject({ alarm: "new", kind: "order", url: "/driver" });
  expect(ids).toEqual(expect.arrayContaining([ali.id, omar.id]));
  expect(ids).not.toContain(off.id);
  expect(options).toMatchObject({ log: true });
  expect([...sentFor(pending), ...sentFor(pickup)]).toHaveLength(0);

  await alertDriversTick(now + 20_000);
  expect(sentFor(id)).toHaveLength(1);
  await alertDriversTick(now + 31_000);
  expect(sentFor(id)).toHaveLength(2);

  const results = await Promise.allSettled([ali, omar].map(({ token }) => caller.orders.driverAccept({ token, orderId: id })));
  expect(results.map(result => result.status).sort()).toEqual(["fulfilled", "rejected"]);
  const taker = results[0].status === "fulfilled" ? ali : omar;
  expect((await db.getOrderById(id))!.driverId).toBe(taker.id);

  await alertDriversTick(now + 62_000);
  await alertDriversTick(now + 95_000);
  expect(sentFor(id)).toHaveLength(3);
  const [done, others] = sentFor(id)[2];
  expect(done.alarm).toBe("done");
  expect(others).toContain(taker === ali ? omar.id : ali.id);
  expect(others).not.toContain(taker.id);
});

it("لا يرنّ لطلب متروك منذ أكثر من نصف ساعة", async () => {
  const id = await order();
  await alertDriversTick(Date.now() + 31 * 60_000);
  expect(sentFor(id)).toHaveLength(0);
});
