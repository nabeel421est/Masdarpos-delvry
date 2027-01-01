import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { rewardPrograms, rewardLedger, rewardRedemptions } from "../drizzle/schema";

export async function listRewardPrograms() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardPrograms).orderBy(desc(rewardPrograms.id));
}
export async function createRewardProgram(data: typeof rewardPrograms.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(rewardPrograms).set({ isActive: false });
  const result = await db.insert(rewardPrograms).values(data).returning({ insertId: rewardPrograms.id });
  return Number(result[0].insertId);
}
export async function updateRewardProgram(id: number, data: Partial<typeof rewardPrograms.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (data.isActive) await db.update(rewardPrograms).set({ isActive: false });
  await db.update(rewardPrograms).set(data).where(eq(rewardPrograms.id, id));
}
export async function listRewardLedger(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardLedger).orderBy(desc(rewardLedger.createdAt)).limit(limit);
}
export async function listRewardRedemptions(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(rewardRedemptions).orderBy(desc(rewardRedemptions.createdAt)).limit(limit);
}
