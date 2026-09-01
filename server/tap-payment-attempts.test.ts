import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { paymentTransactions } from "../drizzle/schema";
import { getDb, createOrGetTapPaymentAttempt } from "./db";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const idempotencyKey = `tap-test-${suffix}`;
let createdId: number | undefined;

afterAll(async () => {
  const database = await getDb();
  if (database && createdId) {
    await database.delete(paymentTransactions).where(eq(paymentTransactions.id, createdId));
  }
});

describe("Tap payment attempt persistence", () => {
  it("يعيد المحاولة السابقة عند استخدام مفتاح منع التكرار نفسه", async () => {
    const input = {
      orderId: 0,
      orderNumber: `TAP-TEST-${suffix}`,
      idempotencyKey,
      expectedAmount: "1.250",
      environment: "test" as const,
    };

    const first = await createOrGetTapPaymentAttempt(input);
    createdId = first.id;
    const second = await createOrGetTapPaymentAttempt(input);

    expect(second.id).toBe(first.id);
    expect(second.status).toBe("pending");
    expect(second.expectedAmount).toBe("1.250");
    expect(second.providerChargeId).toBeNull();
    expect(second.webhookVerified).toBe(false);
  });
});
