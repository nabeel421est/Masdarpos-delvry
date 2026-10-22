import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import {
  Check,
  Copy,
  Gift,
  Loader2,
  MessageSquareText,
  PackageCheck,
  Plus,
  RotateCcw,
  Save,
  ThumbsUp,
  Truck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

/** أنواع قوالب رسائل واتساب المدعومة (مطابقة لـ WA_TEMPLATE_KINDS في الخادم) */
export const WA_KINDS = ["welcome", "welcomeEn", "reward", "rewardEn", "approved", "rejected", "accepted", "inDelivery", "delivered"] as const;
export type WaKind = (typeof WA_KINDS)[number];

/** إعدادات العرض لكل نوع قالب: عنوان، أيقونة، ألوان، والمتغيّرات غير المناسبة */
const WA_KIND_META: Record<
  WaKind,
  {
    labelKey:
      | "waWelcomeTemplate"
      | "waWelcomeEnTemplate"
      | "waRewardTemplate"
      | "waRewardEnTemplate"
      | "waApprovedTemplate"
      | "waRejectedTemplate"
      | "waAcceptedTemplate"
      | "waInDeliveryTemplate"
      | "waDeliveredTemplate";
    hintKey:
      | "waStageWelcomeHint"
      | "waStageWelcomeEnHint"
      | "waStageRewardHint"
      | "waStageRewardEnHint"
      | "waStageApprovedHint"
      | "waStageRejectedHint"
      | "waStageAcceptedHint"
      | "waStageInDeliveryHint"
      | "waStageDeliveredHint";
    icon: typeof Check;
    wrap: string;
    iconColor: string;
    iconBg: string;
    hiddenVars: string[];
  }
> = {
  welcome: {
    labelKey: "waWelcomeTemplate",
    hintKey: "waStageWelcomeHint",
    icon: Gift,
    wrap: "border-violet-200 bg-violet-50/40",
    iconColor: "text-violet-600",
    iconBg: "bg-violet-100",
    hiddenVars: ["{{orderNumber}}", "{{total}}", "{{reason}}", "{{zone}}", "{{paymentMethod}}", "{{driverName}}", "{{driverPhone}}", "{{invoiceNumber}}", "{{status}}"],
  },
  welcomeEn: {
    labelKey: "waWelcomeEnTemplate",
    hintKey: "waStageWelcomeEnHint",
    icon: Gift,
    wrap: "border-indigo-200 bg-indigo-50/40",
    iconColor: "text-indigo-600",
    iconBg: "bg-indigo-100",
    hiddenVars: ["{{orderNumber}}", "{{total}}", "{{reason}}", "{{zone}}", "{{paymentMethod}}", "{{driverName}}", "{{driverPhone}}", "{{invoiceNumber}}", "{{status}}"],
  },
  reward: {
    labelKey: "waRewardTemplate",
    hintKey: "waStageRewardHint",
    icon: Gift,
    wrap: "border-amber-200 bg-amber-50/40",
    iconColor: "text-amber-600",
    iconBg: "bg-amber-100",
    hiddenVars: ["{{orderNumber}}", "{{total}}", "{{reason}}", "{{zone}}", "{{paymentMethod}}", "{{driverName}}", "{{driverPhone}}", "{{status}}"],
  },
  rewardEn: {
    labelKey: "waRewardEnTemplate",
    hintKey: "waStageRewardEnHint",
    icon: Gift,
    wrap: "border-orange-200 bg-orange-50/40",
    iconColor: "text-orange-600",
    iconBg: "bg-orange-100",
    hiddenVars: ["{{orderNumber}}", "{{total}}", "{{reason}}", "{{zone}}", "{{paymentMethod}}", "{{driverName}}", "{{driverPhone}}", "{{status}}"],
  },
  approved: {
    labelKey: "waApprovedTemplate",
    hintKey: "waStageApprovedHint",
    icon: Check,
    wrap: "border-emerald-200 bg-emerald-50/40",
    iconColor: "text-emerald-600",
    iconBg: "bg-emerald-100",
    hiddenVars: ["{{reason}}", "{{driverName}}", "{{driverPhone}}", "{{invoiceNumber}}"],
  },
  rejected: {
    labelKey: "waRejectedTemplate",
    hintKey: "waStageRejectedHint",
    icon: X,
    wrap: "border-rose-200 bg-rose-50/40",
    iconColor: "text-rose-600",
    iconBg: "bg-rose-100",
    hiddenVars: ["{{driverName}}", "{{driverPhone}}", "{{invoiceNumber}}"],
  },
  accepted: {
    labelKey: "waAcceptedTemplate",
    hintKey: "waStageAcceptedHint",
    icon: ThumbsUp,
    wrap: "border-sky-200 bg-sky-50/40",
    iconColor: "text-sky-600",
    iconBg: "bg-sky-100",
    hiddenVars: ["{{reason}}", "{{invoiceNumber}}"],
  },
  inDelivery: {
    labelKey: "waInDeliveryTemplate",
    hintKey: "waStageInDeliveryHint",
    icon: Truck,
    wrap: "border-amber-200 bg-amber-50/40",
    iconColor: "text-amber-600",
    iconBg: "bg-amber-100",
    hiddenVars: ["{{reason}}"],
  },
  delivered: {
    labelKey: "waDeliveredTemplate",
    hintKey: "waStageDeliveredHint",
    icon: PackageCheck,
    wrap: "border-teal-200 bg-teal-50/40",
    iconColor: "text-teal-600",
    iconBg: "bg-teal-100",
    hiddenVars: ["{{reason}}"],
  },
};

/**
 * لوحة إدارة قوالب رسائل واتساب لمراحل الطلب.
 * تُستخدم في صفحة «ربط واتساب» بلوحة الإدارة.
 */
export default function WaTemplatesPanel() {
  const { t } = useLanguage();
  const utils = trpc.useUtils();

  const { data: waTpl, isLoading: waTplLoading } = trpc.delivery.waTemplates.useQuery();
  const [waDrafts, setWaDrafts] = useState<Record<WaKind, { template: string; enabled: boolean }>>(
    {} as Record<WaKind, { template: string; enabled: boolean }>
  );
  const [activeKind, setActiveKind] = useState<WaKind>("approved");

  useEffect(() => {
    if (waTpl?.templates) {
      const next = {} as Record<WaKind, { template: string; enabled: boolean }>;
      for (const kind of WA_KINDS) {
        const row = waTpl.templates[kind];
        next[kind] = { template: row?.template ?? "", enabled: row?.enabled ?? true };
      }
      setWaDrafts(next);
    }
  }, [waTpl]);

  const setWaTemplatesMutation = trpc.delivery.setWaTemplates.useMutation({
    onSuccess: () => {
      toast.success(t("settingsSavedToast"));
      utils.delivery.waTemplates.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const sampleVars = useMemo(
    () => ({
      customerName: "أحمد محمد",
      orderNumber: "ORD-000001234",
      total: `5.750 ${t("currencyBHD")}`,
      reason: t("waSampleReason"),
      zone: "مناطق المحرق",
      paymentMethod: "بنفت",
      driverName: "خالد العلي",
      driverPhone: "+97333000111",
      invoiceNumber: "INV-45210",
      earnedPoints: "25",
      pointsBalance: "180",
      status: t("waStageInDelivery"),
    }),
    [t]
  );

  const renderPreview = (tpl: string) =>
    tpl
      .replace(/\{\{\s*customerName\s*\}\}/g, sampleVars.customerName)
      .replace(/\{\{\s*orderNumber\s*\}\}/g, sampleVars.orderNumber)
      .replace(/\{\{\s*total\s*\}\}/g, sampleVars.total)
      .replace(/\{\{\s*reason\s*\}\}/g, sampleVars.reason)
      .replace(/\{\{\s*zone\s*\}\}/g, sampleVars.zone)
      .replace(/\{\{\s*paymentMethod\s*\}\}/g, sampleVars.paymentMethod)
      .replace(/\{\{\s*driverName\s*\}\}/g, sampleVars.driverName)
      .replace(/\{\{\s*driverPhone\s*\}\}/g, sampleVars.driverPhone)
      .replace(/\{\{\s*invoiceNumber\s*\}\}/g, sampleVars.invoiceNumber)
      .replace(/\{\{\s*earnedPoints\s*\}\}/g, sampleVars.earnedPoints)
      .replace(/\{\{\s*pointsBalance\s*\}\}/g, sampleVars.pointsBalance)
      .replace(/\{\{\s*status\s*\}\}/g, sampleVars.status);

  const setDraft = (kind: WaKind, patch: Partial<{ template: string; enabled: boolean }>) =>
    setWaDrafts((prev) => ({
      ...prev,
      [kind]: { template: prev[kind]?.template ?? "", enabled: prev[kind]?.enabled ?? true, ...patch },
    }));

  const insertVariable = (kind: WaKind, token: string) =>
    setWaDrafts((prev) => {
      const cur = prev[kind]?.template ?? "";
      return {
        ...prev,
        [kind]: {
          template: `${cur}${cur.endsWith(" ") || cur === "" ? "" : " "}${token}`,
          enabled: prev[kind]?.enabled ?? true,
        },
      };
    });

  const isDirty = (kind: WaKind) => {
    const draft = waDrafts[kind];
    if (!draft) return false;
    return (
      draft.template !== (waTpl?.templates?.[kind]?.template ?? "") ||
      draft.enabled !== (waTpl?.templates?.[kind]?.enabled ?? true)
    );
  };

  const meta = WA_KIND_META[activeKind];
  const ActiveIcon = meta.icon;
  const draft = waDrafts[activeKind] ?? { template: "", enabled: true };
  const defaultTpl = waTpl?.templates?.[activeKind]?.defaultTemplate ?? "";
  const dirty = isDirty(activeKind);

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquareText className="h-5 w-5 text-emerald-600" />
          {t("waTemplatesTitle")}
        </CardTitle>
        <CardDescription>{t("waTemplatesDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {waTplLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : (
          <>
            {/* شرائح اختيار المرحلة */}
            <div className="flex flex-wrap gap-2">
              {WA_KINDS.map((kind) => {
                const m = WA_KIND_META[kind];
                const Icon = m.icon;
                const active = kind === activeKind;
                const enabled = waDrafts[kind]?.enabled ?? true;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setActiveKind(kind)}
                    className={`group inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                      active
                        ? `${m.wrap} border-current/20 shadow-sm ${m.iconColor}`
                        : "bg-background hover:bg-muted/60 text-muted-foreground"
                    }`}
                  >
                    <span className={`grid h-6 w-6 place-items-center rounded-lg ${active ? m.iconBg : "bg-muted"}`}>
                      <Icon className={`h-3.5 w-3.5 ${active ? m.iconColor : ""}`} />
                    </span>
                    <span className="max-w-[130px] truncate">{t(m.labelKey)}</span>
                    {!enabled ? (
                      <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                        {t("inactive")}
                      </Badge>
                    ) : null}
                    {isDirty(kind) ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
                  </button>
                );
              })}
            </div>

            {/* المتغيّرات المتاحة */}
            <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
              <p className="text-xs font-semibold">{t("waTemplateVariables")}</p>
              <div className="flex flex-wrap gap-1.5">
                {(waTpl?.variables ?? []).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(v.key).catch(() => {});
                      toast.success(t("benefitCopied"));
                    }}
                    className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-mono transition-transform active:scale-[0.97] hover:border-emerald-400"
                    title={t("waTemplateCopyVar")}
                  >
                    <Copy className="w-3 h-3 opacity-60" />
                    <span dir="ltr">{v.key}</span>
                    <span className="opacity-60 font-sans">{v.labelAr}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* محرّر القالب النشط */}
            <div className={`space-y-3 rounded-xl border p-4 ${meta.wrap}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${meta.iconBg}`}>
                    <ActiveIcon className={`w-4 h-4 ${meta.iconColor}`} />
                  </span>
                  <div className="min-w-0">
                    <Label className="text-sm font-semibold block truncate">{t(meta.labelKey)}</Label>
                    <p className="text-[11px] text-muted-foreground">{t(meta.hintKey)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-muted-foreground">{t("waTemplateEnabled")}</span>
                  <Switch
                    checked={draft.enabled}
                    onCheckedChange={(v) => setDraft(activeKind, { enabled: v })}
                  />
                </div>
              </div>

              <Textarea
                rows={6}
                value={draft.template}
                onChange={(e) => setDraft(activeKind, { template: e.target.value })}
                className="bg-background text-sm"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {(waTpl?.variables ?? [])
                  .filter((v) => !meta.hiddenVars.includes(v.key))
                  .map((v) => (
                    <Button
                      key={v.key}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px] bg-background"
                      onClick={() => insertVariable(activeKind, v.key)}
                    >
                      <Plus className="w-3 h-3 me-0.5" />
                      <span dir="ltr">{v.key}</span>
                    </Button>
                  ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[10px]"
                  onClick={() => setDraft(activeKind, { template: defaultTpl })}
                >
                  <RotateCcw className="w-3 h-3 me-0.5" />
                  {t("waTemplateReset")}
                </Button>
              </div>

              {/* معاينة على هيئة فقاعة واتساب */}
              <div className="rounded-xl bg-[#e6ded2] p-3">
                <div className="ms-auto max-w-[92%] rounded-xl rounded-se-sm bg-[#dcf8c6] p-2.5 text-xs text-slate-800 whitespace-pre-wrap shadow-sm">
                  {renderPreview(draft.template) || t("waTemplateEmptyPreview")}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={setWaTemplatesMutation.isPending || !dirty}
                  onClick={() =>
                    setWaTemplatesMutation.mutate({
                      kind: activeKind,
                      template: draft.template,
                      enabled: draft.enabled,
                    })
                  }
                >
                  {setWaTemplatesMutation.isPending ? (
                    <Loader2 className="w-4 h-4 me-1 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 me-1" />
                  )}
                  {t("save")}
                </Button>
                {dirty ? <span className="text-[11px] text-amber-600">{t("waTemplateUnsaved")}</span> : null}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
