import { Headphones, MessageCircle, Phone } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  InstagramIcon,
  SnapchatIcon,
  TikTokIcon,
  WhatsAppIcon,
  XIcon,
} from "@/components/SocialLinksCards";
import { trpc } from "@/lib/trpc";

/**
 * تذييل موحّد يظهر أسفل جميع صفحات النظام (الهبوط، العملاء، المناديب،
 * الإدارة): زر اتصال مباشر بالدعم الفني، رابط واتساب، وأيقونات تواصل
 * اجتماعي دائرية تفاعلية تتلوّن بألوان منصاتها عند التمرير.
 * ضعه كآخر عنصر داخل حاوية `flex flex-col min-h-screen` مع `mt-auto`.
 */
export default function SiteFooter() {
  const { t } = useLanguage();
  const { data: socialLinks } = trpc.settings.socialLinks.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  return (
    <footer className="mt-auto border-t border-indigo-200/60 bg-white/85 shadow-[0_-8px_28px_rgba(79,70,229,0.06)] backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-2 text-indigo-800">
          <Headphones className="h-4 w-4 text-indigo-500" />
          <span className="text-sm font-medium">{t("footerSupportTitle")}</span>
          {socialLinks?.supportPhone ? (
            <a
              href={`tel:${socialLinks.supportPhone.replace(/[\s-]/g, "")}`}
              aria-label={t("footerSupportCall")}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-indigo-500 hover:bg-indigo-600 rounded-full px-3 py-1.5 shadow-md shadow-indigo-200 transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
            >
              <Phone className="h-3.5 w-3.5" />
              <span dir="ltr">{socialLinks.supportPhone}</span>
            </a>
          ) : null}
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
        {/* أيقونات تواصل دائرية تفاعلية: تتلون بلون المنصة عند التمرير */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {socialLinks?.whatsapp ? (
            <a
              href={socialLinks.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              title="WhatsApp"
              className="group inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 transition-all duration-200 hover:bg-[#25D366] hover:shadow-lg hover:shadow-emerald-200 hover:-translate-y-0.5 active:scale-95"
            >
              <WhatsAppIcon className="w-4.5 h-4.5 fill-current transition-colors duration-200 group-hover:fill-white" />
            </a>
          ) : null}
          {socialLinks?.instagram ? (
            <a
              href={socialLinks.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              title="Instagram"
              className="group inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 transition-all duration-200 hover:bg-gradient-to-tr hover:from-[#FEDA75] hover:via-[#D62976] hover:to-[#962FBF] hover:shadow-lg hover:shadow-pink-200 hover:-translate-y-0.5 active:scale-95"
            >
              <InstagramIcon className="w-4.5 h-4.5 fill-current transition-colors duration-200 group-hover:fill-white" />
            </a>
          ) : null}
          {socialLinks?.tiktok ? (
            <a
              href={socialLinks.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              title="TikTok"
              className="group inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 transition-all duration-200 hover:bg-black hover:shadow-lg hover:shadow-slate-300 hover:-translate-y-0.5 active:scale-95"
            >
              <TikTokIcon className="w-4.5 h-4.5 fill-current transition-colors duration-200 group-hover:fill-white" />
            </a>
          ) : null}
          {socialLinks?.snapchat ? (
            <a
              href={socialLinks.snapchat}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Snapchat"
              title="Snapchat"
              className="group inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 transition-all duration-200 hover:bg-[#FFFC00] hover:shadow-lg hover:shadow-yellow-200 hover:-translate-y-0.5 active:scale-95"
            >
              <SnapchatIcon className="w-4.5 h-4.5 fill-current transition-colors duration-200 group-hover:fill-black" />
            </a>
          ) : null}
          {socialLinks?.x ? (
            <a
              href={socialLinks.x}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X"
              title="X"
              className="group inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 transition-all duration-200 hover:bg-black hover:shadow-lg hover:shadow-neutral-300 hover:-translate-y-0.5 active:scale-95"
            >
              <XIcon className="w-4 h-4 fill-current transition-colors duration-200 group-hover:fill-white" />
            </a>
          ) : null}
        </div>
        <p className="text-center text-xs text-indigo-600/70 sm:max-w-xs">
          {t("systemDescription")}
        </p>
        <span className="text-[10px] font-semibold tracking-wide text-slate-400" dir="ltr">MASDAR · 2026</span>
      </div>
    </footer>
  );
}
