import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("بند قائمة العملاء في لوحة الإدارة", () => {
  const layoutSource = readFileSync(
    resolve(process.cwd(), "client/src/components/AdminLayout.tsx"),
    "utf8"
  );
  const modalSource = readFileSync(
    resolve(process.cwd(), "client/src/components/AdminCustomerCreateModal.tsx"),
    "utf8"
  );
  const customersSource = readFileSync(
    resolve(process.cwd(), "client/src/pages/AdminCustomers.tsx"),
    "utf8"
  );

  it("يربط قائمة العملاء بصفحة العملاء الفعلية", () => {
    expect(layoutSource).toContain('adminUsersCustomers: "/customers"');
  });

  it("يعرض لوحة إضافة يسارية بعلامة + داخل بند قائمة العملاء", () => {
    expect(layoutSource).toContain('const isCustomerList = labelKey === "adminUsersCustomers"');
    expect(layoutSource).toContain("absolute inset-y-0 left-0 flex w-10");
    expect(layoutSource).toContain('<Plus className="h-4 w-4 stroke-[3]" />');
    expect(layoutSource).toContain("bg-[linear-gradient(90deg,#4c728b_0%,#36627d_100%)]");
  });

  it("يفتح نموذج الإضافة المستقل عند اختيار لوحة العملاء", () => {
    expect(layoutSource).toContain('import { AdminCustomerCreateModal } from "@/components/AdminCustomerCreateModal"');
    expect(layoutSource).toContain("const [showCreateCustomer, setShowCreateCustomer] = useState(false)");
    expect(layoutSource).toContain("event.preventDefault();");
    expect(layoutSource).toContain("setShowCreateCustomer(true);");
    expect(layoutSource).toContain("<AdminCustomerCreateModal");
  });

  it("يبني نموذجاً بأربعة تبويبات ويحفظه بعقد الملف الإداري", () => {
    expect(modalSource).toContain('"basic", "details", "custom", "files"');
    expect(modalSource).toContain("trpc.customers.createAdminProfile.useMutation");
    expect(modalSource).toContain("trpc.customers.uploadAdminAttachment.useMutation");
    expect(modalSource).toContain("customFields:");
    expect(modalSource).toContain("attachments,");
    expect(modalSource).toContain("deferredEnabled,");
    expect(modalSource).toContain("rewardPointsEnabled,");
  });

  it("يدعم تعديل الملف الإداري بالتبويبات الأربعة نفسها", () => {
    expect(modalSource).toContain("trpc.customers.updateAdminProfile.useMutation");
    expect(modalSource).toContain("splitPhone(customer.phone)");
    expect(modalSource).toContain('"تعديل الملف الإداري"');
    expect(modalSource).toContain('"حفظ التعديلات"');
    expect(customersSource).toContain("setProfileCustomer(c)");
    expect(customersSource).toContain("customer={profileCustomer}");
  });

  it("يعرض الحقول المخصصة والمرفقات برابط وصول سريع في الجدول", () => {
    expect(customersSource).toContain("profileSummary(c.adminProfile)");
    expect(customersSource).toContain("summary.fields.slice(0, 2)");
    expect(customersSource).toContain("href={attachment.url}");
    expect(customersSource).toContain('target="_blank"');
  });

  it("يوفر سجلاً زمنياً لتدقيق تغييرات الملف الإداري", () => {
    expect(customersSource).toContain("setProfileAuditCustomer(c)");
    expect(customersSource).toContain("سجل تدقيق الملف الإداري");
    expect(customersSource).toContain("trpc.customers.adminProfileAudit.useQuery");
    expect(customersSource).toContain("entry.adminName");
    expect(customersSource).toContain("entry.changedAt");
    expect(customersSource).toContain("entry.changedFieldsJson");
  });

  it("يوفر استعادة نسخة سابقة مع تأكيد صريح للمدير", () => {
    expect(customersSource).toContain("trpc.customers.restoreAdminProfile.useMutation");
    expect(customersSource).toContain("استعادة هذه النسخة");
    expect(customersSource).toContain("تأكيد استعادة النسخة السابقة");
    expect(customersSource).toContain("تأكيد الاستعادة");
    expect(customersSource).toContain("ستُسجّل عملية الاستعادة باسمك ووقتها في سجل التدقيق");
  });
});
