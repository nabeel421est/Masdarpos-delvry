import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePageMeta } from "@/hooks/usePageMeta";
import { trpc } from "@/lib/trpc";
import { AlertCircle, Loader2, LockKeyhole, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";

/** شاشة دخول مخصصة لكاشير masdarPos؛ تستخدم جلسة الإدارة الموثوقة نفسها. */
export default function MasdarPosCashierLogin() {
  const { language, dir } = useLanguage();
  const { isAuthenticated, loading } = useAdminAuth();
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");
  const isArabic = language === "ar";
  const tr = (ar: string, en: string) => (isArabic ? ar : en);

  usePageMeta("masdarPosPortal", "metaDescMasdarPos");

  useEffect(() => {
    if (!loading && isAuthenticated) navigate("/masdar-pos");
  }, [isAuthenticated, loading, navigate]);

  const loginMutation = trpc.auth.adminLogin.useMutation({
    onSuccess: async (data) => {
      try {
        localStorage.setItem("admin_token", data.token);
      } catch {
        // تعمل جلسة ملف الارتباط حتى عندما لا يتاح التخزين المحلي.
      }
      await utils.auth.adminMe.invalidate();
      navigate("/masdar-pos");
    },
    onError: (error) => {
      setFormError(error.message || tr("بيانات الدخول غير صحيحة أو الحساب غير نشط.", "The credentials are invalid or the account is inactive."));
    },
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedUsername = username.trim();
    if (!normalizedUsername || !password.trim()) {
      setFormError(tr("أدخل اسم المستخدم وكلمة المرور للمتابعة.", "Enter your username and password to continue."));
      return;
    }
    setFormError("");
    loginMutation.mutate({ username: normalizedUsername, password });
  };

  if (loading || isAuthenticated) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#f4f8fb]" dir={dir}>
        <Loader2 className="h-7 w-7 animate-spin text-[#216596]" aria-label={tr("جارٍ التحقق من الجلسة", "Checking session")} />
      </div>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#f4f8fb] text-slate-800" dir={dir}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col overflow-hidden bg-white shadow-[0_0_38px_rgba(15,23,42,0.08)]">
        <header className="flex h-[76px] items-center justify-between border-b border-sky-800/20 bg-[#216596] px-4 shadow-[0_3px_0_rgba(11,77,120,0.12)]">
          <div className="flex items-center gap-2.5 text-white">
            <img
              src="/manus-storage/mpos-logo_95975785.png"
              alt="MPos"
              className="h-12 w-12 rounded-xl object-cover shadow-[0_5px_14px_rgba(0,0,0,0.18)] ring-1 ring-white/20"
            />
            <div className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight">MPos</span>
              <span className="block text-[10px] font-semibold tracking-wide text-white/70">POINT OF SALE</span>
            </div>
          </div>
          <span className="rounded-full bg-white/12 px-3 py-1 text-xs font-semibold text-white/90">
            {tr("دخول الكاشير", "Cashier login")}
          </span>
        </header>

        <section className="flex flex-1 items-center px-5 py-10 sm:px-8" aria-labelledby="cashier-login-title">
          <div className="w-full">
            <div className="mb-8 text-center">
              <img
                src="/manus-storage/mpos-logo_95975785.png"
                alt="MPos"
                className="mx-auto mb-4 h-20 w-20 rounded-[1.35rem] object-cover shadow-[0_10px_24px_rgba(33,101,150,0.18)] ring-1 ring-sky-100"
              />
              <h1 id="cashier-login-title" className="text-2xl font-extrabold tracking-tight text-slate-800">
                {tr("تسجيل دخول الكاشير", "Cashier sign in")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {tr("أدخل بيانات حسابك المصرح به للوصول إلى تشغيل نقطة البيع.", "Use your authorized account to access point-of-sale operations.")}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_16px_34px_rgba(15,23,42,0.08)] sm:p-6" noValidate>
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="masdar-pos-username" className="text-sm font-bold text-slate-700">
                    {tr("اسم المستخدم", "Username")}
                  </Label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <Input
                      id="masdar-pos-username"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder={tr("أدخل اسم المستخدم", "Enter username")}
                      className="h-12 border-slate-200 bg-slate-50 ps-11 text-base shadow-none focus-visible:ring-[#216596]"
                      autoComplete="username"
                      autoCapitalize="none"
                      disabled={loginMutation.isPending}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="masdar-pos-password" className="text-sm font-bold text-slate-700">
                    {tr("كلمة المرور", "Password")}
                  </Label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <Input
                      id="masdar-pos-password"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={tr("أدخل كلمة المرور", "Enter password")}
                      className="h-12 border-slate-200 bg-slate-50 ps-11 text-base shadow-none focus-visible:ring-[#216596]"
                      autoComplete="current-password"
                      disabled={loginMutation.isPending}
                    />
                  </div>
                </div>

                {formError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-700" role="alert">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                ) : null}

                <Button type="submit" disabled={loginMutation.isPending} className="h-12 w-full bg-[#216596] text-base font-bold text-white shadow-[0_8px_18px_rgba(33,101,150,0.22)] hover:bg-[#184d75] active:scale-[0.98]">
                  {loginMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {tr("جارٍ التحقق...", "Verifying...")}</>
                  ) : (
                    tr("دخول إلى نقطة البيع", "Enter point of sale")
                  )}
                </Button>
              </div>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
