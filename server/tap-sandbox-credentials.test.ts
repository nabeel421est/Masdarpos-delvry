import { describe, expect, it } from "vitest";

const TAP_LIST_CHARGES_URL = "https://api.tap.company/v2/charges?limit=1";

describe("اعتماد Tap التجريبي", () => {
  it("يتحقق من صيغة مفتاح Sandbox السري دون إجراء أي تحصيل", () => {
    const secretKey = process.env.TAP_SECRET_KEY?.trim();
    expect(secretKey, "أدخل مفتاح Tap Sandbox السري عبر بطاقة الأسرار قبل اختبار التكامل").toMatch(/^sk_test_/);
  });

  it.skipIf(process.env.RUN_TAP_SANDBOX_CREDENTIAL_CHECK !== "true")(
    "يتحقق اختيارياً من المفتاح عبر واجهة قراءة فقط دون إنشاء تحصيل",
    async () => {
      const secretKey = process.env.TAP_SECRET_KEY?.trim();

      const response = await fetch(TAP_LIST_CHARGES_URL, {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      });

      expect(response.status, "رفضت Tap مفتاح Sandbox؛ تحقّق من أنه مفتاح sk_test_ صالح").not.toBe(401);
      expect(response.status, "المفتاح لا يملك صلاحية الوصول إلى بيئة Tap Sandbox").not.toBe(403);
      expect(response.status, "تعذّر الوصول إلى Tap؛ أعد الاختبار لاحقاً من دون تغيير المفتاح").toBeLessThan(500);
    },
    15_000,
  );
});
