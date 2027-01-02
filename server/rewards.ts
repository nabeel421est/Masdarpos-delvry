import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "./db";
import { customers, notifications, posSales, rewardEarningTiers, rewardLedger, rewardPrograms, rewardRedemptions, rewardTiers } from "../drizzle/schema";
import * as push from "./push";
import * as wa from "./whatsappService";

export function resolveRewardTier<T extends { minEarnedPoints: number }>(tiers: T[], earnedPoints: number) {
  return [...tiers].sort((a, b) => b.minEarnedPoints - a.minEarnedPoints).find((tier) => earnedPoints >= tier.minEarnedPoints) ?? null;
}

async function getCustomerTier(customerId: number) {
  const db = await getDb();
  if (!db) return { earnedPoints: 0, tier: null };
  const [earned] = await db
    .select({ total: sql<number>`COALESCE(SUM(CASE WHEN ${rewardLedger.points} > 0 AND ${rewardLedger.entryType} IN ('earned', 'adjustment') THEN ${rewardLedger.points} ELSE 0 END), 0)` })
    .from(rewardLedger)
    .where(eq(rewardLedger.customerId, customerId));
  const tiers = await db.select().from(rewardTiers).where(eq(rewardTiers.isActive, true)).orderBy(desc(rewardTiers.minEarnedPoints));
  return { earnedPoints: Number(earned?.total ?? 0), tier: resolveRewardTier(tiers, Number(earned?.total ?? 0)) };
}

async function getRewardLedgerBalance(customerId: number) {
  const db = await getDb();
  if (!db) return 0;
  const [balance] = await db
    .select({ total: sql<number>`COALESCE(SUM(${rewardLedger.points}), 0)` })
    .from(rewardLedger)
    .where(eq(rewardLedger.customerId, customerId));
  return Math.max(0, Number(balance?.total ?? 0));
}

export async function listRewardTiers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardTiers).orderBy(rewardTiers.sortOrder, rewardTiers.minEarnedPoints);
}

export async function replaceRewardTiers(tiers: Array<typeof rewardTiers.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(rewardTiers);
  if (tiers.length) await db.insert(rewardTiers).values(tiers);
}

export async function listRewardEarningTiers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardEarningTiers).orderBy(rewardEarningTiers.minAmount);
}

export async function replaceRewardEarningTiers(tiers: Array<typeof rewardEarningTiers.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(rewardEarningTiers);
  if (tiers.length) await db.insert(rewardEarningTiers).values(tiers);
}

export async function getActiveRewardProgram() {
  const db = await getDb();
  if (!db) return null;
  const [program] = await db.select().from(rewardPrograms).where(eq(rewardPrograms.isActive, true)).orderBy(desc(rewardPrograms.id)).limit(1);
  return program ?? null;
}

export function resolveRewardEarningMultiplier<T extends { minAmount: number | string; pointsMultiplier: number | string }>(tiers: T[], amount: number) {
  return [...tiers]
    .filter(tier => Number(tier.minAmount) <= amount)
    .sort((a, b) => Number(b.minAmount) - Number(a.minAmount))[0]
    ? Number([...tiers].filter(tier => Number(tier.minAmount) <= amount).sort((a, b) => Number(b.minAmount) - Number(a.minAmount))[0].pointsMultiplier)
    : 1;
}

async function getActiveRewardEarningTiers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardEarningTiers).where(eq(rewardEarningTiers.isActive, true)).orderBy(rewardEarningTiers.minAmount);
}

export function calculateRewardPoints(program: { earningType: "fixed" | "invoice_total" | "percent"; earningValue: string | number; earningUnitAmount?: string | number }, amount: number, multiplier = 1) {
  if (amount <= 0) return 0;
  const value = Number(program.earningValue);
  const unitAmount = Math.max(0.001, Number(program.earningUnitAmount ?? 1));
  return Math.max(0, Math.floor((program.earningType === "percent" ? amount * value / 100 : amount / unitAmount * value) * Math.max(0, multiplier)));
}

export function calculateCumulativeRewardPointDelta(program: { earningType: "fixed" | "invoice_total" | "percent"; earningValue: string | number; earningUnitAmount?: string | number }, previousAmount: number, cumulativeAmount: number, previousMultiplier = 1, cumulativeMultiplier = 1, minimumSpend = 0) {
  const previousPoints = previousAmount >= minimumSpend ? calculateRewardPoints(program, previousAmount, previousMultiplier) : 0;
  const cumulativePoints = cumulativeAmount >= minimumSpend ? calculateRewardPoints(program, cumulativeAmount, cumulativeMultiplier) : 0;
  return Math.max(0, cumulativePoints - previousPoints);
}

export function buildRewardPointsNotification(change: "earned" | "redeemed", points: number, balance: number, referenceLabel?: string) {
  const safePoints = Math.abs(Number(points) || 0);
  const safeBalance = Math.max(0, Number(balance) || 0);
  if (change === "earned") {
    return { title: "تمت إضافة نقاط مكافآت", body: `تمت إضافة ${safePoints} نقطة إلى حسابك${referenceLabel ? ` مقابل ${referenceLabel}` : ""}. رصيدك الحالي: ${safeBalance} نقطة.`, tag: `reward-earned-${referenceLabel || safePoints}` };
  }
  return { title: "تم خصم نقاط مكافآت", body: `تم خصم ${safePoints} نقطة من حسابك مقابل استبدال مكافأة. رصيدك الحالي: ${safeBalance} نقطة.`, tag: `reward-redeemed-${referenceLabel || safePoints}` };
}

async function dbCreateCustomerNotification(customerId: number, title: string, body: string) {
  const db = await getDb();
  if (!db) return;
  await db.insert(notifications).values({ targetType: "customer", targetId: customerId, orderId: null, title, body });
}

async function notifyRewardPointsChange(input: { customerId: number; change: "earned" | "redeemed"; points: number; balance: number; referenceLabel?: string }) {
  const notification = buildRewardPointsNotification(input.change, input.points, input.balance, input.referenceLabel);
  await Promise.allSettled([
    dbCreateCustomerNotification(input.customerId, notification.title, notification.body),
    push.sendPushToCustomer(input.customerId, { title: notification.title, body: notification.body, url: "/customer?tab=rewards", tag: notification.tag, kind: "general" }),
  ]);
}

export async function awardRewardPoints(input: { customerId?: number | null; amount?: number; subtotal?: number; total?: number; referenceKey: string; referenceLabel: string }) {
  if (!input.customerId) return { points: 0, alreadyAwarded: false };
  const db = await getDb();
  if (!db) return { points: 0, alreadyAwarded: false };
  const program = await getActiveRewardProgram();
  if (!program) return { points: 0, alreadyAwarded: false };
  const saleAmount = program.earningType === "invoice_total"
    ? Number(input.total ?? input.amount ?? 0)
    : Number(input.subtotal ?? input.amount ?? 0);
  const earningTiers = await getActiveRewardEarningTiers();
  let calculationAmount = saleAmount;
  let points = 0;
  if (program.earningBasis === "cumulative") {
    const [aggregate] = await db
      .select({ amount: sql<string>`COALESCE(SUM(${program.earningType === "invoice_total" ? posSales.total : posSales.subtotal}), 0)` })
      .from(posSales)
      .where(and(eq(posSales.customerId, input.customerId), isNull(posSales.returnedAt)));
    calculationAmount = Number(aggregate?.amount ?? saleAmount);
    const previousAmount = Math.max(0, calculationAmount - saleAmount);
    points = calculateCumulativeRewardPointDelta(
      program,
      previousAmount,
      calculationAmount,
      resolveRewardEarningMultiplier(earningTiers, previousAmount),
      resolveRewardEarningMultiplier(earningTiers, calculationAmount),
      // في الوضع التراكمي يبدأ العميل باكتساب النقاط من أول فاتورة؛
      // الحد الأدنى للفوترة المنفردة لا يمنع تراكم نقاط العميل الجديد.
      0,
    );
  } else {
    if (saleAmount < Number(program.minimumSpend)) return { points: 0, alreadyAwarded: false };
    points = calculateRewardPoints(program, saleAmount, resolveRewardEarningMultiplier(earningTiers, saleAmount));
  }
  if (!points) return { points: 0, alreadyAwarded: false };
  const existing = await db.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, input.referenceKey)).limit(1);
  if (existing.length) return { points: 0, alreadyAwarded: true };
  const previousTier = await getCustomerTier(input.customerId);
  try {
    await db.insert(rewardLedger).values({ customerId: input.customerId, points, entryType: "earned", referenceKey: input.referenceKey, referenceLabel: input.referenceLabel, amount: calculationAmount.toFixed(3), note: `منح ${points} نقطة` });
    await db.update(customers).set({ rewardPoints: sql`${customers.rewardPoints} + ${points}` }).where(eq(customers.id, input.customerId));
    const nextTier = await getCustomerTier(input.customerId);
    const upgraded = Boolean(nextTier.tier && nextTier.tier.id !== previousTier.tier?.id && nextTier.tier.minEarnedPoints > (previousTier.tier?.minEarnedPoints ?? -1));
    if (upgraded && nextTier.tier) {
      const [customer] = await db.select({ name: customers.name, phone: customers.phone }).from(customers).where(eq(customers.id, input.customerId)).limit(1);
      const title = "ترقية مستوى الولاء";
      const body = `تهانينا ${customer?.name ?? ""}! تمت ترقيتك إلى المستوى ${nextTier.tier.name} بعد وصول إجمالي نقاطك المكتسبة إلى ${nextTier.earnedPoints} نقطة.`;
      await db.insert(notifications).values({ targetType: "customer", targetId: input.customerId, orderId: null, title, body });
      await Promise.allSettled([
        push.sendPushToCustomer(input.customerId, { title, body, url: "/customer", tag: `loyalty-tier-${nextTier.tier.id}`, kind: "general" }),
        customer?.phone && wa.isWhatsAppConfigured() ? wa.trySendWhatsAppMessage(customer.phone, body, "loyalty_tier_upgrade") : Promise.resolve(false),
      ]);
    }
    const pointsBalance = await getRewardLedgerBalance(input.customerId);
    await db.update(customers).set({ rewardPoints: pointsBalance }).where(eq(customers.id, input.customerId));
    await notifyRewardPointsChange({ customerId: input.customerId, change: "earned", points, balance: pointsBalance, referenceLabel: input.referenceLabel });
    return {
      points,
      pointsBalance,
      alreadyAwarded: false,
      upgraded,
      tier: nextTier.tier?.name ?? null,
    };
  } catch (error) {
    // إعادة المحاولة المتزامنة لا تمنح نقاطاً مرتين عند اصطدام القيد الفريد.
    const duplicate = await db.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, input.referenceKey)).limit(1);
    if (duplicate.length) return { points: 0, alreadyAwarded: true };
    throw error;
  }
}

/** ترحيل أرصدة نقاط من نظام سابق كقيد تسوية واحد لكل عميل؛ الإعادة لا تضيف الرصيد مرتين ولا ترسل إشعاراً. */
export async function importRewardBalances(source: string, rows: Array<{ customerId: number; points: number }>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  let imported = 0;
  for (const { customerId, points } of rows) {
    const referenceKey = `import-${source}-${customerId}`;
    await db.transaction(async tx => {
      const [customer] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).limit(1);
      if (!customer) throw new Error(`العميل ${customerId} غير موجود`);
      const [existing] = await tx.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, referenceKey)).limit(1);
      if (existing) return;
      await tx.insert(rewardLedger).values({ customerId, points, entryType: "adjustment", referenceKey, referenceLabel: `رصيد منقول من ${source}`, note: `رصيد نقاط منقول من ${source}` });
      await tx.update(customers).set({ rewardPoints: sql`${customers.rewardPoints} + ${points}` }).where(eq(customers.id, customerId));
      imported += 1;
    });
  }
  return { imported, skipped: rows.length - imported };
}

export async function getCustomerRewards(customerId: number) {
  const db = await getDb();
  if (!db) return { points: 0, earnedPoints: 0, tier: null, tiers: [], program: null, ledger: [], redemptions: [] };
  const [customer] = await db.select({ rewardPoints: customers.rewardPoints }).from(customers).where(eq(customers.id, customerId)).limit(1);
  const program = await getActiveRewardProgram();
  const tiers = await db.select().from(rewardTiers).where(eq(rewardTiers.isActive, true)).orderBy(rewardTiers.minEarnedPoints);
  const ledger = await db.select().from(rewardLedger).where(eq(rewardLedger.customerId, customerId)).orderBy(desc(rewardLedger.createdAt)).limit(50);
  const redemptions = await db.select().from(rewardRedemptions).where(and(eq(rewardRedemptions.customerId, customerId), eq(rewardRedemptions.status, "available"))).orderBy(desc(rewardRedemptions.createdAt));
  const tier = await getCustomerTier(customerId);
  const points = await getRewardLedgerBalance(customerId);
  if (customer && Number(customer.rewardPoints) !== points) {
    await db.update(customers).set({ rewardPoints: points }).where(eq(customers.id, customerId));
  }
  return { points, program, tiers, ledger, redemptions, ...tier };
}

export async function migrateHistoricalCumulativeRewardPoints() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const program = await getActiveRewardProgram();
  if (!program || program.earningBasis !== "cumulative") throw new Error("فعّل وضع احتساب النقاط التراكمي أولاً");
  const earningTiers = await getActiveRewardEarningTiers();
  const amountColumn = program.earningType === "invoice_total" ? posSales.total : posSales.subtotal;
  const salesTotals = await db
    .select({ customerId: posSales.customerId, amount: sql<string>`COALESCE(SUM(${amountColumn}), 0)` })
    .from(posSales)
    .where(and(isNotNull(posSales.customerId), isNull(posSales.returnedAt)))
    .groupBy(posSales.customerId);
  let pointsAwarded = 0;
  let customersAwarded = 0;
  let skipped = 0;
  for (const row of salesTotals) {
    const customerId = Number(row.customerId);
    const cumulativeAmount = Number(row.amount ?? 0);
    if (!customerId || cumulativeAmount < Number(program.minimumSpend)) {
      skipped += 1;
      continue;
    }
    const [earned] = await db
      .select({ total: sql<number>`COALESCE(SUM(CASE WHEN ${rewardLedger.points} > 0 AND ${rewardLedger.entryType} IN ('earned', 'adjustment') THEN ${rewardLedger.points} ELSE 0 END), 0)` })
      .from(rewardLedger)
      .where(eq(rewardLedger.customerId, customerId));
    const expectedPoints = calculateRewardPoints(program, cumulativeAmount, resolveRewardEarningMultiplier(earningTiers, cumulativeAmount));
    const points = Math.max(0, expectedPoints - Number(earned?.total ?? 0));
    const referenceKey = `reward-migration-${program.id}-${customerId}`;
    const [existing] = await db.select({ id: rewardLedger.id }).from(rewardLedger).where(eq(rewardLedger.referenceKey, referenceKey)).limit(1);
    if (existing || points <= 0) {
      skipped += 1;
      continue;
    }
    await db.insert(rewardLedger).values({ customerId, points, entryType: "adjustment", referenceKey, referenceLabel: "ترحيل المبيعات السابقة", amount: cumulativeAmount.toFixed(3), note: `ترحيل ${points} نقطة من إجمالي مشتريات تراكمي ${cumulativeAmount.toFixed(3)}` });
    await db.update(customers).set({ rewardPoints: sql`${customers.rewardPoints} + ${points}` }).where(eq(customers.id, customerId));
    pointsAwarded += points;
    customersAwarded += 1;
  }
  return { customersProcessed: salesTotals.length, customersAwarded, pointsAwarded, skipped };
}

export async function redeemCustomerReward(customerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const program = await getActiveRewardProgram();
  if (!program) throw new Error("برنامج المكافآت غير مفعّل");
  const pointsBalance = await getRewardLedgerBalance(customerId);
  const [reserved] = await db.select({ total: sql<number>`COALESCE(SUM(${rewardRedemptions.points}), 0)` }).from(rewardRedemptions).where(and(eq(rewardRedemptions.customerId, customerId), eq(rewardRedemptions.status, "available")));
  const availablePoints = pointsBalance - Number(reserved?.total ?? 0);
  if (availablePoints < program.rewardThreshold) throw new Error("لا يملك العميل نقاطاً كافية لاستبدال المكافأة");
  const couponCode = `${program.rewardCouponCode?.trim() || "REWARD"}-${customerId}-${Date.now()}`;
  const result = await db.insert(rewardRedemptions).values({ customerId, programId: program.id, points: program.rewardThreshold, rewardType: program.rewardType, rewardValue: String(program.rewardValue), productId: program.rewardProductId, couponCode });
  return { id: Number(result[0].insertId), pointsRemaining: pointsBalance, pointsUsed: program.rewardThreshold, rewardType: program.rewardType, rewardValue: Number(program.rewardValue), couponCode };
}

export async function getAvailableRewardRedemption(id: number, customerId: number) {
  const db = await getDb();
  if (!db) return null;
  const [redemption] = await db.select().from(rewardRedemptions).where(and(
    eq(rewardRedemptions.id, id),
    eq(rewardRedemptions.customerId, customerId),
    eq(rewardRedemptions.status, "available"),
  )).limit(1);
  return redemption ?? null;
}

export async function getAvailableRewardRedemptionByCode(couponCode: string, customerId: number) {
  const db = await getDb();
  if (!db) return null;
  const [redemption] = await db.select().from(rewardRedemptions).where(and(
    eq(rewardRedemptions.customerId, customerId),
    eq(rewardRedemptions.couponCode, couponCode.trim()),
    eq(rewardRedemptions.status, "available"),
  )).limit(1);
  return redemption ?? null;
}

export async function markRewardRedemptionUsed(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(rewardRedemptions).set({ status: "used", usedAt: new Date() }).where(and(eq(rewardRedemptions.id, id), eq(rewardRedemptions.status, "available")));
}

/** اعتماد الاستبدال بعد نجاح البيع فقط؛ إنشاء الكود لا يخصم النقاط. */
export async function consumeRewardRedemption(id: number, customerId: number, referenceKey: string, referenceLabel: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const redemption = await getAvailableRewardRedemption(id, customerId);
  if (!redemption) throw new Error("مكافأة العميل غير متاحة أو تم استخدامها مسبقاً");
  await db.insert(rewardLedger).values({ customerId, points: -redemption.points, entryType: "redeemed", referenceKey: `reward-use-${referenceKey}-${id}`, referenceLabel, note: "استخدام كود مكافأة" });
  await markRewardRedemptionUsed(id);
  const pointsRemaining = await getRewardLedgerBalance(customerId);
  await db.update(customers).set({ rewardPoints: pointsRemaining }).where(eq(customers.id, customerId));
  await notifyRewardPointsChange({ customerId, change: "redeemed", points: redemption.points, balance: pointsRemaining, referenceLabel });
  return { pointsUsed: redemption.points, pointsRemaining };
}
