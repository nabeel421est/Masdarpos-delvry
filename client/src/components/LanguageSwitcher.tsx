import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { Languages } from "lucide-react";

// مبدل اللغة: AR <-> ENG (اختصارات)
export function LanguageSwitcher({ variant = "ghost" }: { variant?: "ghost" | "outline" }) {
  const { language, setLanguage } = useLanguage();

  return (
    <Button
      variant={variant}
      size="sm"
      onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
      className="gap-2 font-semibold tracking-wide"
    >
      <Languages className="h-4 w-4" />
      {language === "ar" ? "ENG" : "AR"}
    </Button>
  );
}
