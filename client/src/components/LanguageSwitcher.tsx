import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { Languages } from "lucide-react";

// مبدل اللغة: عربي <-> English
export function LanguageSwitcher({ variant = "ghost" }: { variant?: "ghost" | "outline" }) {
  const { language, setLanguage } = useLanguage();

  return (
    <Button
      variant={variant}
      size="sm"
      onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
      className="gap-2"
    >
      <Languages className="h-4 w-4" />
      {language === "ar" ? "English" : "عربي"}
    </Button>
  );
}

