import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { beforeAll, expect, it } from "vitest";
import * as db from "./db";
import { appRouter } from "./routers";
import { assertBranchAllows } from "./routers/branches";

const suffix = nanoid(6);
const base = { name: `فرع ${suffix}`, address: "عنوان" };
const ctx = (token?: string) => ({ user: null, req: { protocol: "https", headers: token ? { authorization: `AdminToken ${token}` } : {} }, res: { clearCookie() {}, cookie() {} } }) as any;
const signIn = async (permissions?: string) => {
  const id = (await db.createAdmin({ name: "مدير", username: `b_${nanoid(8)}`, passwordHash: await bcrypt.hash(nanoid(), 4), role: permissions ? "admin" : "superadmin", permissions } as any)) as number;
  const token = nanoid(64);
  await db.createSession(token, "admin", id);
  return appRouter.createCaller(ctx(token));
};
let admin: Awaited<ReturnType<typeof signIn>>;
beforeAll(async () => { admin = await signIn(); });
const find = async (id: number) => (await admin.branches.manage()).find(branch => branch.id === id)!;

it("يحفظ كل إعدادات الفرع، ولا يكشف للعموم إلا بيانات التواصل", async () => {
  const code = `C${suffix}`;
  const { id } = await admin.branches.create({ ...base, code, email: "a@b.co", commercialRegistration: "123-1", displayOrder: 4, details: { deferPercent: 50, costCenter: { id: "1", label: "مركز" } } });
  expect(await find(id)).toMatchObject({ code, commercialRegistration: "123-1", displayOrder: 4, isActive: true, canSell: true, isPos: true, details: { deferPercent: 50, costCenter: { label: "مركز" } } });
  const open = (await appRouter.createCaller(ctx()).branches.list()).find(branch => branch.id === id)!;
  expect(open).not.toHaveProperty("email");
  expect(open).not.toHaveProperty("details");
  await expect(admin.branches.create({ ...base, code })).rejects.toThrow("مستخدم لفرع آخر");
  // تعديل قديم لا يرسل الحقول الجديدة لا يمحوها
  await admin.branches.update({ id, ...base });
  expect(await find(id)).toMatchObject({ code, email: "a@b.co", displayOrder: 4 });
});

it("فرع رئيسي واحد دائماً، ولا يُحذف ولا يُوقف", async () => {
  const before = (await admin.branches.manage()).find(branch => branch.isMain);
  const { id } = await admin.branches.create({ ...base, isMain: true });
  expect((await admin.branches.manage()).filter(branch => branch.isMain).map(branch => branch.id)).toEqual([id]);
  await expect(admin.branches.delete({ id })).rejects.toThrow("الرئيسي");
  await expect(admin.branches.update({ id, ...base, isActive: false })).rejects.toThrow("نشطاً");
  await expect(admin.branches.update({ id, ...base, isMain: false })).rejects.toThrow("رئيسياً");
  if (before) await admin.branches.update({ id: before.id, name: before.name, address: before.address, isMain: true });
});

it("الفرع الموقوف أو الممنوع من البيع يوقف كاشيراته", async () => {
  const { id } = await admin.branches.create(base);
  const { terminal } = await admin.pos.createTerminal({ code: `T-${suffix.replace(/[^A-Za-z0-9]/g, "x")}`, name: "كاشير الفرع", branchId: id });
  await expect(assertBranchAllows("sell", id)).resolves.toBeUndefined();
  await admin.branches.update({ id, ...base, isPos: false });
  await expect(assertBranchAllows("sell", id)).resolves.toBeUndefined();
  await expect(admin.pos.openCashRegister({ terminalId: terminal!.id, openingBalance: 0 })).rejects.toThrow("نقطة البيع");
  await admin.branches.update({ id, ...base, isPos: true, canSell: false });
  await expect(assertBranchAllows("sell", id)).rejects.toThrow("البيع");
  await admin.branches.update({ id, ...base, canSell: true, isActive: false });
  await expect(assertBranchAllows("sell", id)).rejects.toThrow("موقوف");
  expect((await admin.branches.list()).some(branch => branch.id === id)).toBe(false);
  await expect(admin.branches.delete({ id })).rejects.toThrow("محطات الكاشير");
});

it("من لا يملك صلاحية الإعدادات لا يغيّر الفروع", async () => {
  const staff = await signIn('["pos"]');
  await expect(staff.branches.create(base)).rejects.toThrow("صلاحية");
  await expect(staff.branches.manage()).rejects.toThrow("صلاحية");
  expect(Array.isArray(await staff.branches.list())).toBe(true);
});
