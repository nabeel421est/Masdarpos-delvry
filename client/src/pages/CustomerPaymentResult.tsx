import AppLogo from "@/components/AppLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCustomerAuth } from "@/hooks/useCustomerAuth";
import { trpc } from "@/lib/trpc";
import { AlertCircle, CheckCircle2, Clock3, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { useLocation } from "wouter";

const FAILURE_STATUSES = new Set(["failed", "cancelled", "expired"]);

function readNumericOrderId() {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("order");
  if (!value || !/^\d+$/.test(value)) return null;
  const orderId = Number(value);
  return Number.isSafeInteger(orderId) && orderId > 0 ? orderId : null;
}

export default function CustomerPaymentResult() {
  const { t, language } = useLanguage();
  const { token, isAuthenticated, loading } = useCustomerAuth();
  const [, navigate] = useLocation();
  const orderId = useMemo(readNumericOrderId, []);
  const statusQuery = trpc.delivery.tapPaymentStatus.useQuery(
    { token: token ?? "", orderId: orderId ?? 0 },
    {
      enabled: Boolean(!loading && isAuthenticated && token && orderId),
      refetchInterval: (query) =>
        FAILURE_STATUSES.has(query.state.data?.status ?? "") || query.state.data?.status === "captured"
          ? false
          : 4000,
    }
  );

  const retryCheckout = trpc.delivery.tapCreateCheckout.useMutation({
    onSuccess: ({ redirectUrl }) => { window.location.assign(redirectUrl); },
  });
  const payment = statusQuery.data;
  const paymentVerified = payment?.webhookVerified === true && payment.status === "captured";
  const failed = FAILURE_STATUSES.has(payment?.status ?? "");
  const notStarted = payment?.status === "not_started";
  const isEnglish = language === "en";

  const content = paymentVerified
    ? {
        icon: CheckCircle2,
        iconClass: "bg-emerald-100 text-emerald-600",
        title: t("tapResultSuccessTitle"),
        body: t("tapResultSuccessBody"),
      }
    : failed
      ? {
          icon: AlertCircle,
          iconClass: "bg-rose-100 text-rose-600",
          title: t("tapResultFailedTitle"),
          body: t("tapResultFailedBody"),
        }
      : notStarted
        ? {
            icon: AlertCircle,
            iconClass: "bg-amber-100 text-amber-600",
            title: t("tapResultNotStartedTitle"),
            body: t("tapResultNotStartedBody"),
          }
        : {
            icon: Clock3,
            iconClass: "bg-indigo-100 text-indigo-600",
            title: t("tapResultPendingTitle"),
            body: t("tapResultPendingBody"),
          };
  const StatusIcon = content.icon;

  return (
    <main className="min-h-screen bg-gradient-to-b from-violet-50 via-white to-slate-50 px-4 py-10" dir={isEnglish ? "ltr" : "rtl"}>
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex justify-center">
          <AppLogo
            scope="customer"
            className="h-14 w-14"
            imgClassName="h-full w-full"
            fallbackClassName="h-14 w-14"
            iconClassName="h-7 w-7"
          />
        </div>
        <Card className="overflow-hidden border-violet-100 shadow-lg shadow-violet-100/60">
          <div className="h-1.5 bg-gradient-to-r from-violet-600 via-indigo-500 to-fuchsia-500" />
          <CardHeader className="pb-3 text-center">
            <CardTitle className="text-xl text-slate-900">{t("tapResultTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 text-center">
            {!orderId ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-5 text-sm font-medium text-rose-800">
                {t("tapResultInvalid")}
              </div>
            ) : loading || statusQuery.isLoading ? (
              <div className="space-y-3 py-5" role="status">
                <Loader2 className="mx-auto h-9 w-9 animate-spin text-violet-600" />
                <p className="text-sm text-slate-600">{t("tapResultPendingBody")}</p>
              </div>
            ) : !isAuthenticated ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-5 text-sm font-medium text-amber-800">
                {t("tapResultSignIn")}
              </div>
            ) : statusQuery.isError ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-5 text-sm font-medium text-rose-800">
                {statusQuery.error.message}
              </div>
            ) : (
              <>
                <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${content.iconClass}`}>
                  <StatusIcon className="h-8 w-8" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-lg font-bold text-slate-900">{content.title}</h1>
                  <p className="text-sm leading-6 text-slate-600">{content.body}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-start text-sm">
                  <div className="flex items-center justify-between gap-4"><span className="text-slate-500">{t("tapResultOrder")}</span><strong className="text-slate-800">#{payment?.orderNumber}</strong></div>
                  <div className="mt-2 flex items-center justify-between gap-4"><span className="text-slate-500">{t("tapResultAmount")}</span><strong className="text-slate-800" dir="ltr">{Number(payment?.expectedAmount ?? 0).toFixed(3)} BHD</strong></div>
                </div>
                {failed ? (
                  <div className="space-y-2">
                    <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-6 text-rose-800">{isEnglish ? "Tap declined or cancelled this payment. No successful payment was recorded." : "تم رفض أو إلغاء عملية الدفع عبر Tap. لم يتم تسجيل دفعة ناجحة."}</p>
                    <Button type="button" className="w-full bg-rose-600 hover:bg-rose-700" disabled={retryCheckout.isPending || !token || !orderId} onClick={() => retryCheckout.mutate({ token: token!, orderId: orderId! })}>
                      {retryCheckout.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      {isEnglish ? "Retry payment" : "إعادة محاولة الدفع"}
                    </Button>
                    {retryCheckout.error ? <p className="text-xs font-medium text-rose-700">{retryCheckout.error.message}</p> : null}
                  </div>
                ) : null}
                {payment?.environment === "test" && (
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700"><ShieldCheck className="h-3.5 w-3.5" />{t("tapResultTestMode")}</p>
                )}
              </>
            )}
            <Button className="w-full bg-violet-600 hover:bg-violet-700" onClick={() => navigate("/customer?tab=track")}>
              {t("tapResultBack")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
