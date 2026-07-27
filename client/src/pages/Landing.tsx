import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Headphones, MessageCircle, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePageMeta } from "@/hooks/usePageMeta";
import SocialLinksCards from "@/components/SocialLinksCards";
import { trpc } from "@/lib/trpc";

export default function Landing() {
  const { t, dir } = useLanguage();
  usePageMeta("landingTitle", "landingMetaDesc");
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const { data: socialLinks } = trpc.settings.socialLinks.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  const portals = [
    {
      href: "/customer",
      icon: ShoppingBag,
      title: t("customerPortal"),
      desc: t("landingCustomerDesc"),
      color: "bg-emerald-500",
      shadow: "shadow-emerald-200",
      hover: "hover:border-emerald-300",
    },
    {
      href: "/driver",
      icon: Truck,
      title: t("driverPortal"),
      desc: t("landingDriverDesc"),
      color: "bg-amber-500",
      shadow: "shadow-amber-200",
      hover: "hover:border-amber-300",
    },
    {
      href: "/admin",
      icon: ShieldCheck,
      title: t("adminPanel"),
      desc: t("landingAdminDesc"),
      color: "bg-sky-500",
      shadow: "shadow-sky-200",
      hover: "hover:border-sky-300",
    },
  ];

  return (
    <div
      className="min-h-screen flex flex-col bg-gradient-to-br from-sky-100 via-blue-50 to-sky-200 relative"
      dir={dir}
    >
      <div className="absolute top-4 end-4">
        <LanguageSwitcher variant="outline" />
      </div>
      <div className="flex-1 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl py-10">
        {/* الشعار */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-sky-500 shadow-lg shadow-sky-200 mb-4">
            <Truck className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-sky-900">{t("landingHeroTitle")}</h1>
          <p className="text-sky-600 mt-2">{t("landingSubtitle")}</p>
        </div>

        {/* بطاقات البوابات الثلاث */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {portals.map((p) => (
            <Link key={p.href} href={p.href}>
              <Card
                className={`border border-transparent bg-white/90 backdrop-blur shadow-xl shadow-sky-100/50 ${p.hover} transition-all hover:-translate-y-1 cursor-pointer h-full`}
              >
                <CardContent className="p-6 flex flex-col items-center text-center gap-3 h-full">
                  <div
                    className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl ${p.color} shadow-lg ${p.shadow}`}
                  >
                    <p.icon className="h-7 w-7 text-white" />
                  </div>
                  <h2 className="text-lg font-semibold text-foreground">{p.title}</h2>
                  <p className="text-sm text-muted-foreground flex-1">{p.desc}</p>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-sky-600">
                    {t("landingEnter")}
                    <Arrow className="h-4 w-4" />
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* بطاقات التواصل الاجتماعي */}
        <div className="mt-8">
          <SocialLinksCards />
        </div>
      </div>
      </div>

      {/* التذييل: الدعم الفني وروابط التواصل */}
      <footer className="border-t border-sky-200/60 bg-white/70 backdrop-blur">
        <div className="max-w-3xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center gap-2 text-sky-800">
            <Headphones className="h-4 w-4 text-sky-500" />
            <span className="text-sm font-medium">{t("footerSupportTitle")}</span>
            {socialLinks?.whatsapp ? (
              <a
                href={socialLinks.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
              >
                <MessageCircle className="h-4 w-4" />
                {t("footerSupportWhatsapp")}
              </a>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {socialLinks?.instagram ? (
              <a href={socialLinks.instagram} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-sky-600 hover:underline">
                Instagram
              </a>
            ) : null}
            {socialLinks?.tiktok ? (
              <a href={socialLinks.tiktok} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-sky-600 hover:underline">
                TikTok
              </a>
            ) : null}
            {socialLinks?.snapchat ? (
              <a href={socialLinks.snapchat} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-sky-600 hover:underline">
                Snapchat
              </a>
            ) : null}
            {socialLinks?.x ? (
              <a href={socialLinks.x} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-sky-600 hover:underline">
                X
              </a>
            ) : null}
          </div>
          <p className="text-xs text-sky-600/70 text-center">{t("systemDescription")}</p>
        </div>
      </footer>
    </div>
  );
}
