import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { customers, rewardLedger, rewardPrograms, rewardRedemptions } from "../drizzle/schema";

export async function getActiveRewardProgram() {
  const db = await getDb();
  if (!db) return null;
  const [program] = await db.select().from(rewardPrograms).where(eq(rewardPrograms.isActive, true)).orderBy(desc(rewardPrograms.id)).limit(1);
  return program ?? null;
}

export function calculateRewardPoints(program: { earningType: "fixed" | "percent"; earningValue: string | number }, amount: number) {
  if (amount <= 0) return 0;
  const value = Number(program.earningValue);
  return Math.max(0, Math.floor(program.earningType === "percent" ? amount * value / 100 : amount * value));
}

export async function awardRewardPoints(input: { customerId?: number | null; amount: number; referenceKey: string; referenceLabel: string }) {
  if (!input.customerId || input.amount <= 0) return { points: 0, alreadyAwarded: false };
  const db = await getDb();
  if (!db) return { points: 0, alreadyAwarded: false };
  const program = await getActiveRewardProgram();
  if (!program || input.amount < Number(program.minimumSpend)) return { points: 0, alreadyAwarded: false };
  const points = calculateRewardPoints(program, input.amount);
  if (!points) return { points: 0, alreadyAwarded: false };
  const existing = await db.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, input.referenceKey)).limit(1);
  if (existing.length) return { points: 0, alreadyAwarded: true };
  try {
    await db.insert(rewardLedger).values({ customerId: input.customerId, points, entryType: "earned", referenceKey: input.referenceKey, referenceLabel: input.referenceLabel, amount: input.amount.toFixed(3), note: `منح ${points} نقطة` });
    await db.update(customers).set({ rewardPoints: sql`${customers.rewardPoints} + ${points}` }).where(eq(customers.id, input.customerId));
    return { points, alreadyAwarded: false };
  } catch (error) {
    // إعادة المحاولة المتزامنة لا تمنح نقاطاً مرتين عند اصطدام القيد الفريد.
    const duplicate = await db.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, input.referenceKey)).limit(1);
    if (duplicate.length) return { points: 0, alreadyAwarded: true };
    throw error;
  }
}

export async function getCustomerRewards(customerId: number) {
  const db = await getDb();
  if (!db) return { points: 0, program: null, ledger: [], redemptions: [] };
  const [customer] = await db.select({ rewardPoints: customers.rewardPoints }).from(customers).where(eq(customers.id, customerId)).limit(1);
  const program = await getActiveRewardProgram();
  const ledger = await db.select().from(rewardLedger).where(eq(rewardLedger.customerId, customerId)).orderBy(desc(rewardLedger.createdAt)).limit(50);
  const redemptions = await db.select().from(rewardRedemptions).where(and(eq(rewardRedemptions.customerId, customerId), eq(rewardRedemptions.status, "available"))).orderBy(desc(rewardRedemptions.createdAt));
  return { points: customer?.rewardPoints ?? 0, program, ledger, redemptions };
}

export async function redeemCustomerReward(customerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const program = await getActiveRewardProgram();
  if (!program) throw new Error("برنامج المكافآت غير مفعّل");
  const [customer] = await db.select({ rewardPoints: customers.rewardPoints }).from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!customer || customer.rewardPoints < program.rewardThreshold) throw new Error("لا يملك العميل نقاطاً كافية لاستبدال المكافأة");
  const couponCode = program.rewardCouponCode ? `${program.rewardCouponCode}-${customerId}-${Date.now()}` : null;
  await db.update(customers).set({ rewardPoints: sql`${customers.rewardPoints} - ${program.rewardThreshold}` }).where(eq(customers.id, customerId));
  await db.insert(rewardLedger).values({ customerId, points: -program.rewardThreshold, entryType: "redeemed", referenceKey: `redeem-${customerId}-${Date.now()}`, referenceLabel: "استبدال مكافأة", note: program.name });
  const result = await db.insert(rewardRedemptions).values({ customerId, programId: program.id, points: program.rewardThreshold, rewardType: program.rewardType, rewardValue: String(program.rewardValue), productId: program.rewardProductId, couponCode });
  return { id: Number(result[0].insertId), pointsRemaining: customer.rewardPoints - program.rewardThreshold, rewardType: program.rewardType, rewardValue: Number(program.rewardValue), couponCode };
}
