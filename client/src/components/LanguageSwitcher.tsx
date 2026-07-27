import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

// مبدل اللغة: AR <-> ENG (اختصارات)
export function LanguageSwitcher({ variant = "ghost" }: { variant?: "ghost" | "outline" }) {
  const { language, setLanguage } = useLanguage();

  return (
    <Button
      variant={variant}
      size="sm"
      onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
      className="font-semibold tracking-wide"
    >
      {language === "ar" ? "ENG" : "AR"}
    </Button>
  );
}
