import AdminLayout from "@/components/AdminLayout";
import CouponsManager from "@/components/CouponsManager";
import { TicketPercent } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export default function AdminDiscountCoupons() {
  const { t } = useLanguage();

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <TicketPercent className="h-5 w-5 text-sky-600" />
            {t("adminDiscountCouponsNav")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("adminDiscountCouponsList")}
          </p>
        </div>
        <CouponsManager />
      </div>
    </AdminLayout>
  );
}
