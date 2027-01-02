import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { expect, it } from "vitest";
import { customerAccountEntries, orders, posSales } from "../drizzle/schema";
import * as db from "./db";
import { saveErpRecord } from "./erp";
import { appRouter } from "./routers";

it("تقرير السجل: النقد بعد الباقي والمرتجعات والمصروفات، وطلبات كل مندوب", async () => {
  const code = nanoid(8).replace(/[^A-Za-z0-9]/g, "x");
  const adminId = (await db.createAdmin({ name: "كاشير التقرير", username: `r_${code}`, passwordHash: await bcrypt.hash("x", 4), role: "superadmin" } as any)) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", adminId);
  const admin = appRouter.createCaller({ user: null, req: { protocol: "https", headers: { authorization: `AdminToken ${token}` } }, res: { clearCookie() {}, cookie() {} } } as any);
  const { terminal } = await admin.pos.createTerminal({ code: `R-${code}`, name: "كاشير التقرير" });
  const terminalId = terminal!.id;
  expect(await admin.pos.registerReport({ terminalId })).toBeNull();
  await admin.pos.openCashRegister({ terminalId, openingBalance: 10 });
  const shiftId = (await db.getOpenPosCashRegisterShift(terminalId))!.id;
  const conn = (await db.getDb())!;

  const addSale = async (values: Partial<typeof posSales.$inferInsert>) => {
    const total = values.total!;
    const [row] = await conn.insert(posSales).values({ invoiceNumber: `T${nanoid(12)}`, terminalId, shiftId, cashierAdminId: adminId, paymentMethod: "cash", subtotal: total, itemsJson: "[]", ...values } as typeof posSales.$inferInsert);
    return Number(row.insertId);
  };
  const lines = (...items: Array<[string, number]>) => JSON.stringify(items.map(([method, amount]) => ({ method, amount })));
  const addDelivery = async (driverId: number | null, status: "delivered" | "accepted" | "cancelled") => {
    const [row] = await conn.insert(orders).values({ orderNumber: nanoid(12), customerId: 1, driverId, products: "x", deliveryAddress: "x", pickupAddress: "x", status });
    return Number(row.insertId);
  };
  const driver = async (name: string, digit: number) => (await admin.drivers.create({ name, phone: `97${digit}3${Math.floor(1e5 + Math.random() * 8e5)}`, username: `d${digit}${code}`, password: "driver123" })).id as number;
  const [ali, omar] = [await driver(`علي ${code}`, 1), await driver(`عمر ${code}`, 2)];

  // استلم 5 نقداً لفاتورة 3.500 وأعاد 1.500
  await addSale({ total: "3.500", discount: "0.500", changeAmount: "1.500", paymentLinesJson: lines(["cash", 5]), orderId: await addDelivery(ali, "delivered") });
  await addSale({ total: "4.000", paymentMethod: "mixed", paymentLinesJson: lines(["cash", 1], ["benefit", 3]), orderId: await addDelivery(ali, "accepted") });
  const credit = await addSale({ total: "6.000", paymentMethod: "deferred", deferredAmount: "6.000", paymentLinesJson: lines(["deferred", 6]), orderId: await addDelivery(omar, "delivered") });
  // إرجاع جزئي على مرتين، ثم فاتورة مرتجعة كاملة لا تُحسب ولا يُحسب توصيلها
  await addSale({ total: "1.000", paymentLinesJson: lines(["cash", 1]), returnStatus: "partial", returnedItemsJson: JSON.stringify([{ batch: 1, batchTotal: 2, lineTotal: 1 }, { batch: 1, batchTotal: 2, lineTotal: 1 }, { batch: 2, batchTotal: 0.5, lineTotal: 0.5 }]) });
  await addSale({ total: "0.000", returnStatus: "full", returnedAt: new Date(), returnedItemsJson: JSON.stringify([{ batch: 1, batchTotal: 7 }]), orderId: await addDelivery(omar, "accepted") });
  await addSale({ total: "1.000", paymentLinesJson: lines(["benefit", 1]), orderId: await addDelivery(ali, "cancelled") });
  await conn.insert(customerAccountEntries).values({ customerId: 1, posSaleId: credit, entryType: "payment", creditAmount: "2.000", balanceAfter: "4.000" });
  const method = await saveErpRecord({ section: "payment-methods", data: { name: `نقد ${code}`, kind: "cash", status: "active" }, adminId }) as { id: number };
  const category = { id: "1", label: "نثريات" };
  const expense = { date: "2027-01-01", category, status: "completed" };
  await saveErpRecord({ section: "expenses", data: { ...expense, amount: 1, tax: 0.25, payStatus: "paid", method: { id: String(method.id), label: "نقد" } }, adminId });
  await saveErpRecord({ section: "expenses", data: { ...expense, amount: 9, payStatus: "due" }, adminId });
  await saveErpRecord({ section: "expenses", data: { ...expense, status: "pending", amount: 50, payStatus: "paid" }, adminId });

  const { report, shift, cashier } = (await admin.pos.registerReport({ terminalId }))!;
  expect([shift.id, cashier]).toEqual([shiftId, "كاشير التقرير"]);
  expect(report).toMatchObject({
    opening: 10, total: 15.5, discount: 0.5, deferred: 6, cash: 5.5, card: 4, collected: 2, cashPayments: 7.5, payments: 11.5,
    refunds: 9.5, expenses: 10.25, cashExpenses: 1.25, netCash: 6.25, expectedCash: 16.25, paymentsCount: 6,
    counts: { sales: 5, refunds: 3, collected: 1, expenses: 2, cashExpenses: 1 },
  });
  expect(report.taxed + report.untaxed).toBeCloseTo(report.total);
  const mine = report.drivers.filter(row => row.name?.includes(code));
  expect(mine).toEqual([{ name: `علي ${code}`, orders: 2, delivered: 1, total: 7.5 }, { name: `عمر ${code}`, orders: 1, delivered: 1, total: 6 }]);
  // ملخص الوردية القديم يتفق مع التقرير في النقد
  expect((await db.getShiftSalesSummary(shiftId)).cashTotal).toBe("5.500");

  await admin.pos.closeCashRegister({ terminalId, closingBalance: 16.25 });
  expect(await admin.pos.registerReport({ terminalId })).toBeNull();
});
