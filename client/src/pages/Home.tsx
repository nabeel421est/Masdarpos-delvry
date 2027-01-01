import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Github, Loader2, Lock, ShoppingBag, Truck, User } from "lucide-react";
import AppLogo from "@/components/AppLogo";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function Home() {
  const [, navigate] = useLocation();
  const { isAuthenticated, loading } = useAdminAuth();
  const { t, dir } = useLanguage();
  usePageMeta("adminPanel", "metaDescAdmin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const utils = trpc.useUtils();

  const loginMutation = trpc.auth.adminLogin.useMutation({
    onSuccess: async (data) => {
      try {
        localStorage.setItem("admin_token", data.token);
      } catch {}
      await utils.auth.adminMe.invalidate();
      toast.success(`${t("welcomeBack")} ${data.admin.name}`);
      navigate("/dashboard");
    },
    onError: (err) => {
      toast.error(err.message || t("loginFailed"));
    },
  });

  const githubLogin = trpc.auth.githubLoginEnabled.useQuery(undefined, {
    staleTime: Infinity,
  });

  // رسالة الخطأ بعد العودة من GitHub
  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("githubError");
    if (!error) return;
    toast.error(t(error === "denied" ? "githubLoginDenied" : "githubLoginFailed"));
    window.history.replaceState(null, "", window.location.pathname);
  }, [t]);

  // إذا كان مسجل دخول بالفعل، انتقل للوحة التحكم
  useEffect(() => {
    if (!loading && isAuthenticated) navigate("/dashboard");
  }, [loading, isAuthenticated, navigate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error(t("fillAllFields"));
      return;
    }
    loginMutation.mutate({ username: username.trim(), password });
  };

  return (
    <div className="login-shell tech-grid min-h-screen flex items-center justify-center bg-gradient-to-br from-[#e6f7ff] via-[#f8fbff] to-[#dbeafe] p-4 relative" dir={dir}>
      {/* مبدل اللغة */}
      <div className="absolute top-4 end-4">
        <LanguageSwitcher variant="outline" />
      </div>
      <div className="w-full max-w-md">
        {/* الشعار */}
        <div className="text-center mb-8">
          <AppLogo
            className="w-24 h-24 mb-4"
            imgClassName="max-w-full max-h-full drop-shadow-md"
            fallbackClassName="w-20 h-20 mb-4"
            iconClassName="h-10 w-10"
          />
          <h1 className="text-3xl font-bold text-sky-900">{t("appName")}</h1>
          <p className="text-sky-600 mt-2">{t("adminPanel")}</p>
        </div>

        <Card className="login-card glass-surface premium-hover border-0 shadow-xl shadow-sky-100/50">
          <CardContent className="p-8">
            <h2 className="text-xl font-semibold text-center mb-6 text-foreground">{t("login")}</h2>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="username">{t("username")}</Label>
                <div className="relative">
                  <User className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="username"
                    type="text"
                    placeholder={t("enterUsername")}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="ps-10"
                    autoComplete="username"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t("password")}</Label>
                <div className="relative">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder={t("enterPassword")}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ps-10"
                    autoComplete="current-password"
                  />
                </div>
              </div>
              <Button
                type="submit"
                className="w-full bg-sky-500 hover:bg-sky-600 text-white h-11 text-base"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin me-2" />
                    {t("loggingIn")}
                  </>
                ) : (
                  t("login")
                )}
              </Button>
            </form>
            {githubLogin.data && (
              <Button asChild variant="outline" className="w-full h-11 text-base mt-3">
                <a href="/api/auth/github">
                  <Github className="h-4 w-4 me-2" />
                  {t("loginWithGithub")}
                </a>
              </Button>
            )}
          </CardContent>
        </Card>

        {/* روابط الدخول إلى بوابتي العملاء والمناديب */}
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Link href="/customer">
            <span className="flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white/80 backdrop-blur px-4 py-3 text-sm font-medium text-sky-700 shadow-sm hover:bg-sky-50 hover:border-sky-300 transition-colors cursor-pointer">
              <ShoppingBag className="h-4 w-4" />
              {t("customerPortal")}
            </span>
          </Link>
          <Link href="/driver">
            <span className="flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white/80 backdrop-blur px-4 py-3 text-sm font-medium text-sky-700 shadow-sm hover:bg-sky-50 hover:border-sky-300 transition-colors cursor-pointer">
              <Truck className="h-4 w-4" />
              {t("driverPortal")}
            </span>
          </Link>
        </div>

        <p className="text-center text-sm text-sky-600/70 mt-6">
          {t("systemDescription")}
        </p>
      </div>
    </div>
  );
}
