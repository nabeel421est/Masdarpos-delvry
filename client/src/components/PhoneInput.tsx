// مكوّن موحد لحقل الهاتف بمفتاح الدولة والعلم — يُستخدم في التسجيل والدخول ولوحة الإدارة
import { useEffect, useState } from "react";
import { Phone, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { COUNTRIES, DIAL_CODES, countryFlag, dialCodeFor } from "@/lib/countries";
import { useLanguage } from "@/contexts/LanguageContext";

/** تركيب الرقم الدولي الكامل من مفتاح الدولة والرقم المحلي */
export function composePhone(dialCountry: string, local: string): string {
  let digits = local.replace(/\D/g, "");
  const dial = dialCodeFor(dialCountry);
  if (local.trim().startsWith("+")) return "+" + digits;
  if (digits.startsWith("00")) return "+" + digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return "+" + dial + digits;
}

/** تفكيك رقم دولي مخزن (+973...) إلى دولة مفتاح ورقم محلي للتعبئة المسبقة في نماذج التعديل */
export function splitPhone(full: string): { dial: string; local: string } {
  const digits = (full || "").replace(/\D/g, "");
  if (!full?.trim().startsWith("+") && !digits.startsWith("00")) {
    return { dial: "BH", local: full || "" };
  }
  const clean = digits.startsWith("00") ? digits.slice(2) : digits;
  // مطابقة أطول مفتاح أولاً (4 ثم 3 ثم 2 ثم 1 خانات)
  for (let len = 4; len >= 1; len--) {
    const prefix = clean.slice(0, len);
    const entry = Object.entries(DIAL_CODES).find(([, d]) => d === prefix);
    if (entry) return { dial: entry[0], local: clean.slice(len) };
  }
  return { dial: "BH", local: clean };
}

/** كشف دولة المستخدم من عنوان IP (يُستدعى مرة واحدة) */
export function useDetectedCountry(enabled: boolean, onDetect: (code: string) => void) {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("https://ipapi.co/json/")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const cc = data?.country_code;
        if (!cancelled && typeof cc === "string" && DIAL_CODES[cc.toUpperCase()]) {
          onDetect(cc.toUpperCase());
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}

export interface PhoneInputProps {
  /** رمز دولة المفتاح ISO مثل BH */
  dialCountry: string;
  onDialCountryChange: (code: string) => void;
  /** الرقم المحلي بدون مفتاح */
  value: string;
  onChange: (v: string) => void;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  /** إظهار تلميح "أدخل رقمك المحلي..." */
  showHint?: boolean;
  inputClassName?: string;
}

export default function PhoneInput({
  dialCountry,
  onDialCountryChange,
  value,
  onChange,
  id,
  placeholder,
  disabled,
  showHint = false,
  inputClassName,
}: PhoneInputProps) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-1">
      <div className="flex gap-2" dir="ltr">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className="numeric-field shrink-0 px-2.5 bg-white font-normal gap-1"
            >
              <span className="text-base leading-none">{countryFlag(dialCountry)}</span>
              <span className="text-sm tabular-nums">+{dialCodeFor(dialCountry)}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="start">
            <Command
              filter={(val, search) => {
                const c = COUNTRIES.find((x) => x.code === val);
                if (!c) return 0;
                const q = search.toLowerCase();
                const dial = dialCodeFor(c.code);
                return c.ar.includes(search) ||
                  c.en.toLowerCase().includes(q) ||
                  dial.includes(q.replace("+", ""))
                  ? 1
                  : 0;
              }}
            >
              <CommandInput placeholder={t("searchCountry")} />
              <CommandList>
                <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
                <CommandGroup>
                  {COUNTRIES.filter((c) => dialCodeFor(c.code)).map((c) => (
                    <CommandItem
                      key={c.code}
                      value={c.code}
                      onSelect={(val) => {
                        onDialCountryChange(val.toUpperCase());
                        setOpen(false);
                      }}
                    >
                      <span className="me-2">{countryFlag(c.code)}</span>
                      {language === "ar" ? c.ar : c.en}
                      <span className="ms-auto text-xs text-muted-foreground tabular-nums" dir="ltr">
                        +{dialCodeFor(c.code)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <div className="relative flex-1">
          <Phone className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            id={id}
            type="tel"
            dir="ltr"
            className={`numeric-field ps-9 ${inputClassName ?? ""}`}
            placeholder={placeholder ?? t("localPhonePlaceholder")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="tel-national"
            disabled={disabled}
          />
        </div>
      </div>
      {showHint && <p className="text-[11px] text-muted-foreground">{t("localPhoneHint")}</p>}
    </div>
  );
}
