import { useEffect, useRef, useState } from "react";
import { Menu, Minus, Plus } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";

const MPOS_LOGO_URL = "/manus-storage/mpos-logo_95975785.png";
const MPOS_TERMINAL_STORAGE_KEY = "masdar-pos-terminal-id";
const MPOS_LEGACY_TERMINAL_STORAGE_KEY = "masdar-pos-cashier-id";

function normalizeCashValue(value: string) {
  const numeric = Number(value.replace(",", "."));
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
}

export default function MasdarPosCashDrawer() {
  const { t, dir } = useLanguage();
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const [openingBalance, setOpeningBalance] = useState("0.000");
  const [terminalId, setTerminalId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const savedTerminalId = Number(window.localStorage.getItem(MPOS_TERMINAL_STORAGE_KEY) ?? window.localStorage.getItem(MPOS_LEGACY_TERMINAL_STORAGE_KEY));
    return Number.isInteger(savedTerminalId) && savedTerminalId > 0 ? savedTerminalId : null;
  });
  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  const terminalsQuery = trpc.pos.terminals.useQuery(undefined, { enabled: isAuthenticated });
  const terminals = terminalsQuery.data ?? [];
  const hasInitializedTerminal = useRef(false);
  const selectedTerminal = terminals.find((terminal) => terminal.id === terminalId);
  const openOperatingTerminal = terminals.find((terminal) => terminal.isActive && terminal.canOperate && terminal.hasOpenShift);
  const cashRegisterQuery = trpc.pos.cashRegister.useQuery(
    { terminalId: terminalId ?? 0 },
    { enabled: isAuthenticated && terminalId !== null },
  );
  const hasOpenCashRegister = Boolean(cashRegisterQuery.data?.openShift && cashRegisterQuery.data.canOperate);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/masdar-pos/login");
  }, [isAuthenticated, loading, navigate]);

  useEffect(() => {
    if (terminals.length === 0) return;
    // لا نحتفظ بمحطة قديمة نشطة لكنها بلا وردية إذا كانت هناك محطة تشغيلية مفتوحة.
    if (openOperatingTerminal && (!selectedTerminal?.isActive || !selectedTerminal.canOperate || !selectedTerminal.hasOpenShift)) {
      setTerminalId(openOperatingTerminal.id);
      return;
    }
    if (selectedTerminal?.isActive && selectedTerminal.canOperate) return;
    if (terminals.length === 1) setTerminalId(terminals[0].id);
    else setTerminalId(null);
  }, [openOperatingTerminal, selectedTerminal, terminals]);

  useEffect(() => {
    if (terminalId !== null) {
      window.localStorage.setItem(MPOS_TERMINAL_STORAGE_KEY, String(terminalId));
      // توافق رجعي مع نسخ MPos السابقة التي استخدمت اسم المفتاح القديم للمحطة.
      window.localStorage.setItem(MPOS_LEGACY_TERMINAL_STORAGE_KEY, String(terminalId));
    }
  }, [terminalId]);

  useEffect(() => {
    if (!hasOpenCashRegister || terminalId === null) return;
    toast.info(t("posCashDrawerOpened"));
    navigate(`/masdar-pos/sale?terminalId=${terminalId}`);
  }, [hasOpenCashRegister, navigate, t, terminalId]);

  const openRegisterMutation = trpc.pos.openCashRegister.useMutation({
    onSuccess: () => {
      toast.success(t("posCashDrawerOpened"));
      if (terminalId !== null) navigate(`/masdar-pos/sale?terminalId=${terminalId}`);
    },
    onError: (error) => toast.error(error.message || t("posCashDrawerOpenError")),
  });

  const updateOpeningBalance = (adjustment: number) => {
    setOpeningBalance(Math.max(0, normalizeCashValue(openingBalance) + adjustment).toFixed(3));
  };

  const submit = () => {
    const targetTerminalId = terminalId ?? (terminals.length === 1 ? terminals[0].id : null);
    if (!targetTerminalId) {
      toast.error(t("posCashDrawerTerminalRequired"));
      return;
    }
    openRegisterMutation.mutate({ terminalId: targetTerminalId, openingBalance: normalizeCashValue(openingBalance).toFixed(3) });
  };

  if (loading || !isAuthenticated || (terminalId !== null && (cashRegisterQuery.isLoading || hasOpenCashRegister))) {
    return <div className="min-h-[100dvh] bg-[#f4f4f4]" dir={dir} />;
  }

  return (
    <div className="min-h-[100dvh] bg-[#f4f4f4] text-slate-900" dir={dir}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-[#f4f4f4] shadow-[0_0_38px_rgba(15,23,42,0.08)]">
        <header className="flex h-[76px] shrink-0 flex-row-reverse items-center justify-between border-b border-sky-800/20 bg-[#216596] px-3 shadow-[0_3px_0_rgba(11,77,120,0.12)]">
          <button
            type="button"
            onClick={() => navigate("/masdar-pos")}
            className="flex items-center gap-2.5 rounded-lg text-white transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t("posPortalHome")}
          >
            <img src={MPOS_LOGO_URL} alt="MPos" className="h-12 w-12 rounded-xl object-cover shadow-[0_5px_14px_rgba(0,0,0,0.18)] ring-1 ring-white/20" />
            <span className="text-sm font-extrabold tracking-tight">MPos</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/masdar-pos")}
            className="inline-flex h-12 w-12 items-center justify-center rounded-lg text-white transition-transform duration-150 hover:bg-white/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={t("posPortalHome")}
          >
            <Menu className="h-9 w-9" strokeWidth={2.7} />
          </button>
        </header>

        <main className="flex flex-1 flex-col justify-end px-5 pb-10 pt-10 sm:px-8">
          <section className="mx-auto w-full max-w-[478px] pb-2" aria-labelledby="cash-drawer-title">
            <h1 id="cash-drawer-title" className="mb-3 text-center text-[25px] font-medium tracking-tight text-slate-800">
              {t("posCashDrawerTitle")}
            </h1>

            {terminals.length > 1 ? (
              <label className="mb-3 block text-sm font-medium text-slate-600">
                {dir === "rtl" ? "الكاشير" : "Cashier"}
                <select
                  value={terminalId ?? ""}
                  onChange={(event) => setTerminalId(Number(event.target.value))}
                  className="mt-1 h-11 w-full rounded border border-slate-300 bg-white px-3 text-base outline-none focus:border-[#216596] focus:ring-2 focus:ring-[#216596]/20"
                >
                  <option value="" disabled>{t("posCashDrawerSelectTerminal")}</option>
                  {terminals.map((terminal) => <option key={terminal.id} value={terminal.id}>{terminal.name}</option>)}
                </select>
              </label>
            ) : null}

            <div className="grid h-[92px] grid-cols-[64px_1fr_64px] overflow-hidden border border-slate-400 bg-white">
              <button type="button" onClick={() => updateOpeningBalance(1)} className="inline-flex items-center justify-center border-e border-slate-400 text-3xl font-medium transition-colors hover:bg-slate-50 active:bg-slate-100" aria-label={t("posCashDrawerIncrease")}>
                <Plus className="h-7 w-7" strokeWidth={2.8} />
              </button>
              <input
                autoFocus
                inputMode="decimal"
                value={openingBalance}
                onChange={(event) => setOpeningBalance(event.target.value)}
                onBlur={() => setOpeningBalance(normalizeCashValue(openingBalance).toFixed(3))}
                className="min-w-0 bg-white text-center text-[34px] font-light tracking-[0.05em] text-[#216596] outline-none focus:ring-2 focus:ring-inset focus:ring-[#216596]"
                aria-label={t("posCashDrawerTitle")}
              />
              <button type="button" onClick={() => updateOpeningBalance(-1)} className="inline-flex items-center justify-center border-s border-slate-400 text-3xl font-medium transition-colors hover:bg-slate-50 active:bg-slate-100" aria-label={t("posCashDrawerDecrease")}>
                <Minus className="h-7 w-7" strokeWidth={2.8} />
              </button>
            </div>

            <button
              type="button"
              onClick={submit}
              disabled={openRegisterMutation.isPending || terminalsQuery.isLoading || terminals.length === 0}
              className="mt-4 h-[62px] w-full rounded-lg bg-[#348dcc] px-5 text-[25px] font-medium text-white shadow-[inset_0_-2px_0_rgba(12,85,137,0.36)] transition-all duration-150 hover:bg-[#287ebd] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#216596] focus-visible:ring-offset-2"
            >
              {openRegisterMutation.isPending ? t("loading") : t("posCashDrawerOpenRegister")}
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
