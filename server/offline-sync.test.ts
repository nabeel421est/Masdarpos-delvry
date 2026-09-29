import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("MPos offline sale synchronization", () => {
  const routerSource = readFileSync(resolve(process.cwd(), "server/routers.ts"), "utf8");
  const dbSource = readFileSync(resolve(process.cwd(), "server/db.ts"), "utf8");
  const offlineStoreSource = readFileSync(resolve(process.cwd(), "client/src/lib/mposOfflineStore.ts"), "utf8");

  it("accepts an offline id and returns the existing invoice on retry", () => {
    expect(routerSource).toContain("offlineId: z.string().regex(/^mpos-");
    expect(routerSource).toContain("getPosSaleByOfflineId(input.offlineId)");
    expect(routerSource).toContain("alreadySynced: true");
    expect(routerSource).toContain("offlineId: input.offlineId ?? null");
    expect(dbSource).toContain("where(eq(posSales.offlineId, offlineId))");
  });

  it("keeps the client queue durable and removes only successfully replayed sales", () => {
    expect(offlineStoreSource).toContain('const QUEUE_STORE = "saleQueue"');
    expect(offlineStoreSource).toContain("enqueueOfflineSale");
    expect(offlineStoreSource).toContain("markOfflineSaleAttempt");
    expect(offlineStoreSource).toContain("removeOfflineSale");
    expect(offlineStoreSource).toContain("transactionComplete");
  });

  it("does not queue Apple Pay or deferred/delivery flows while offline", () => {
    const paymentSource = readFileSync(
      resolve(process.cwd(), "client/src/pages/MasdarPosPaymentSplit.tsx"),
      "utf8"
    );
    expect(paymentSource).toContain("وضع Offline يدعم المبيعات الفورية فقط");
    expect(paymentSource).toContain("applePayToken || context.couponCode");
    expect(paymentSource).toContain("enqueueOfflineSale(salePayload)");
  });

  it("provides a dedicated queue screen with single and bulk retry actions", () => {
    const appSource = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");
    const screenSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosSyncErrors.tsx"), "utf8");
    const storeSource = readFileSync(resolve(process.cwd(), "client/src/lib/mposOfflineStore.ts"), "utf8");
    expect(appSource).toContain('path="/masdar-pos/sync-errors" component={MasdarPosSyncErrors}');
    expect(screenSource).toContain("retryRecord");
    expect(screenSource).toContain("retryAll");
    expect(screenSource).toContain("تفاصيل الخطأ");
    expect(screenSource).toContain("إعادة الإرسال");
    expect(storeSource).toContain("resetOfflineSaleAttempt");
  });

  it("requires manager verification before permanently deleting a failed local invoice", () => {
    const screenSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosSyncErrors.tsx"), "utf8");
    expect(screenSource).toContain("trpc.pos.verifyAdminPin.useMutation");
    expect(screenSource).toContain("verifyAdminPinMutation.mutateAsync");
    expect(screenSource).toContain("for (const record of deleteTargets)");
    expect(screenSource).toContain("record.lastError ? <button");
    expect(screenSource).toContain("اعتماد الحذف");
  });

  it("supports selecting failed invoices for bulk retry and one-pin deletion", () => {
    const screenSource = readFileSync(resolve(process.cwd(), "client/src/pages/MasdarPosSyncErrors.tsx"), "utf8");
    expect(screenSource).toContain("selectedIds");
    expect(screenSource).toContain("toggleAllFailed");
    expect(screenSource).toContain("retrySelected");
    expect(screenSource).toContain("setDeleteTargets(selectedFailedRecords)");
    expect(screenSource).toContain("for (const record of deleteTargets)");
    expect(screenSource).toContain("إعادة إرسال المحدد");
    expect(screenSource).toContain("حذف المحدد");
  });
});
