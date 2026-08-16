import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePageMeta } from "@/hooks/usePageMeta";
import SocialLinksCards from "@/components/SocialLinksCards";
import AppLogo from "@/components/AppLogo";
import SiteFooter from "@/components/SiteFooter";
import { trpc } from "@/lib/trpc";
import { PORTAL_ICON_URLS } from "@/components/ManifestPortalSync";

export default function Landing() {
  const { t, dir } = useLanguage();
  usePageMeta("landingTitle", "landingMetaDesc");
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  const portals = [
    {
      href: "/customer",
      iconUrl: PORTAL_ICON_URLS.customer,
      title: t("customerPortal"),
      desc: t("landingCustomerDesc"),
      color: "bg-emerald-500",
      shadow: "shadow-emerald-200",
      hover: "hover:border-emerald-300",
    },
    {
      href: "/driver",
      iconUrl: PORTAL_ICON_URLS.driver,
      title: t("driverPortal"),
      desc: t("landingDriverDesc"),
      color: "bg-amber-500",
      shadow: "shadow-amber-200",
      hover: "hover:border-amber-300",
    },
    {
      href: "/admin",
      iconUrl: PORTAL_ICON_URLS.admin,
      title: t("adminPanel"),
      desc: t("landingAdminDesc"),
      color: "bg-sky-500",
      shadow: "shadow-sky-200",
      hover: "hover:border-sky-300",
    },
    {
      href: "/masdar-pos",
      iconUrl: PORTAL_ICON_URLS.masdarpos,
      title: t("masdarPosPortal"),
      desc: t("landingMasdarPosDesc"),
      color: "bg-[#216596]",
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
          <AppLogo
            className="w-24 h-24 mb-4"
            imgClassName="max-w-full max-h-full drop-shadow-md"
            fallbackClassName="w-20 h-20 mb-4"
            iconClassName="h-10 w-10"
          />
          <h1 className="text-3xl md:text-4xl font-bold text-sky-900">{t("landingHeroTitle")}</h1>
          <p className="text-sky-600 mt-2">{t("landingSubtitle")}</p>
        </div>

        {/* بطاقات البوابات */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {portals.map((p) => (
            <Link key={p.href} href={p.href}>
              <Card
                className={`border border-transparent bg-white/90 backdrop-blur shadow-xl shadow-sky-100/50 ${p.hover} transition-all hover:-translate-y-1 cursor-pointer h-full`}
              >
                <CardContent className="p-6 flex flex-col items-center text-center gap-3 h-full">
                  <div
                    className={`inline-flex items-center justify-center w-16 h-16 overflow-hidden rounded-2xl ${p.color} shadow-lg ${p.shadow}`}
                  >
                    <img
                      src={p.iconUrl}
                      alt={p.title}
                      className="h-full w-full object-cover"
                      draggable={false}
                      decoding="async"
                    />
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
      <SiteFooter />
    </div>
  );
}
