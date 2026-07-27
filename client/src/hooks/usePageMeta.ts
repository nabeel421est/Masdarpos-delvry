import { useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { translations } from "@/i18n/translations";

type TranslationKey = keyof (typeof translations)["ar"];

/**
 * تحديث عنوان ووصف تبويب المتصفح ديناميكياً حسب البوابة المفتوحة ولغة الواجهة
 */
export function usePageMeta(titleKey: TranslationKey, descriptionKey?: TranslationKey) {
  const { t, language } = useLanguage();

  useEffect(() => {
    const appName = t("appName");
    const pageTitle = t(titleKey);
    document.title = pageTitle && pageTitle !== appName ? `${pageTitle} | ${appName}` : appName;

    if (descriptionKey) {
      const desc = t(descriptionKey);
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "description");
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", desc);
    }
  }, [t, language, titleKey, descriptionKey]);
}
