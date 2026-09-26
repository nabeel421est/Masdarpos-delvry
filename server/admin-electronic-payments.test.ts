import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const readProjectFile = (path: string) =>
  readFileSync(resolve(root, path), "utf8");

describe("قسم المدفوعات الإلكترونية الإداري", () => {
  const routerSource = readProjectFile("server/routers.ts");
  const pageSource = readProjectFile(
    "client/src/pages/AdminElectronicPayments.tsx"
  );
  const layoutSource = readProjectFile("client/src/components/AdminLayout.tsx");
  const appSource = readProjectFile("client/src/App.tsx");

  it("يوفر عقود قراءة وحفظ محمية لإعدادات مزودي الدفع", () => {
    expect(routerSource).toContain("electronicProvidersAdmin");
    expect(routerSource).toContain("setElectronicProviders");
    expect(routerSource).toContain("adminSessionProcedure");
    expect(routerSource).toContain("benefit_gateway");
    expect(routerSource).toContain("myfatoorah");
    expect(routerSource).toContain("paytabs");
  });

  it("يعرض واجهة إعداد لا تسمح بإدخال أو حفظ مفاتيح مزودي الدفع السرية", () => {
    expect(pageSource).toContain("تُحفظ هنا الإعدادات غير الحساسة فقط");
    expect(pageSource).toContain("لا تضع المفتاح السري هنا");
    expect(pageSource).toContain("Secret keys are managed outside this page");
    expect(pageSource).toContain(
      "trpc.delivery.electronicProvidersAdmin.useQuery"
    );
    expect(pageSource).toContain(
      "trpc.delivery.setElectronicProviders.useMutation"
    );
    expect(pageSource).toContain("trpc.delivery.testTapConnection.useMutation");
    expect(pageSource).toContain(
      "تم الاتصال بخوادم Tap بنجاح دون إنشاء عملية دفع"
    );
    expect(pageSource).toContain("setTapDomainAssociation.useMutation");
    expect(pageSource).toContain("فشل اختبار الاتصال بخوادم Tap");
  });

  it("يوفر مزودي الدفع المستهدفين وحالات التفعيل ووضع الاختبار أو الإنتاج", () => {
    expect(pageSource).toContain(
      '"benefit_gateway" | "tap" | "myfatoorah" | "paytabs"'
    );
    expect(pageSource).toContain('mode: "test" | "live"');
    expect(pageSource).toContain("تفعيل المزود");
    expect(pageSource).toContain("وضع الربط");
    expect(pageSource).toContain("رابط Webhook / Callback");
    expect(pageSource).toContain("مفتاح الإنتاج Live");
    expect(pageSource).toContain("سجل عمليات Tap الأخيرة");
    expect(pageSource).toContain("جارِ حفظ الإعدادات…");
    expect(pageSource).toContain("مسح الفلاتر");
    expect(routerSource).toContain('getTapSecretForEnvironment("live")');
    expect(routerSource).toContain("tapPaymentLogsAdmin");
    expect(routerSource).toContain("tapDomainAssociationAdmin");
    expect(routerSource).toContain("status: z.enum");
  });

  it("يسجل صفحة المدفوعات الإلكترونية في المسارات والقائمة الإدارية", () => {
    expect(appSource).toContain("AdminElectronicPayments");
    expect(appSource).toContain("/electronic-payments");
    expect(layoutSource).toContain("/electronic-payments");
    expect(layoutSource).toContain("electronicPaymentsNav");
    expect(layoutSource).toContain('path === "/electronic-payments"');
    expect(layoutSource).toContain('return "settings"');
  });
});
