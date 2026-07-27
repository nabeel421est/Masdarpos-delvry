import { trpc } from "@/lib/trpc";

/**
 * بطاقات التواصل الاجتماعي (واتساب، إنستغرام، تيك توك + سناب شات وX اختيارياً)
 * تقرأ الروابط ديناميكياً من إعدادات النظام (قابلة للتعديل من لوحة الإدارة)
 * البطاقات الاختيارية (سناب شات/X) تظهر فقط عند تعبئة روابطها
 */

export function WhatsAppIcon({ className = "w-7 h-7 fill-white" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

export function InstagramIcon({ className = "w-7 h-7 fill-white" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zm0 10.162a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
    </svg>
  );
}

export function TikTokIcon({ className = "w-7 h-7 fill-white" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  );
}

export function SnapchatIcon({ className = "w-7 h-7 fill-white" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12.031.503c3.4 0 6.174 2.729 6.174 6.093 0 .845-.029 1.607-.055 2.318l-.005.13c-.008.204-.015.402-.021.596.106.058.278.111.537.111.31-.014.66-.11 1.017-.283a.94.94 0 01.409-.088c.16 0 .32.03.466.086.427.15.7.48.708.858.01.472-.404.88-1.235 1.211-.093.037-.205.073-.323.11-.442.14-1.11.353-1.291.78-.093.219-.055.5.11.836l.008.017c.06.135 1.5 3.315 4.703 3.843.25.041.43.263.42.517a.61.61 0 01-.05.212c-.24.561-1.252.973-3.096 1.258-.062.084-.126.383-.166.567-.038.177-.078.36-.134.55-.078.267-.275.4-.582.4h-.026c-.14 0-.34-.025-.598-.075a6.89 6.89 0 00-1.383-.148c-.328 0-.667.028-1.008.085-.674.112-1.24.517-1.895.986-.936.669-1.997 1.428-3.612 1.428-.07 0-.14-.002-.194-.005a2.865 2.865 0 01-.219.005c-1.615 0-2.675-.758-3.61-1.427-.656-.47-1.222-.874-1.896-.986a6.148 6.148 0 00-1.008-.086c-.556 0-1.024.087-1.383.157-.244.048-.443.072-.588.072-.412 0-.545-.252-.601-.463-.055-.187-.096-.376-.135-.558-.04-.185-.104-.489-.166-.572-1.845-.286-2.856-.697-3.096-1.262a.618.618 0 01-.051-.211.51.51 0 01.42-.517c3.203-.528 4.643-3.708 4.703-3.843l.009-.019c.164-.334.202-.616.109-.834-.181-.427-.85-.64-1.291-.78a4.312 4.312 0 01-.324-.111c-1.12-.443-1.273-.951-1.208-1.298.09-.48.674-.802 1.15-.802.14 0 .264.026.372.077.402.189.775.284 1.109.284.34 0 .544-.09.652-.152l-.019-.316-.021-.412c-.026-.712-.055-1.473-.055-2.318 0-3.364 2.771-6.093 6.171-6.093z" />
    </svg>
  );
}

export function XIcon({ className = "w-6 h-6 fill-white" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

type SocialCard = {
  key: string;
  href: string;
  label: string;
  gradient: string;
  shadow: string;
  icon: React.ReactNode;
};

export default function SocialLinksCards({ className = "" }: { className?: string }) {
  const { data: links } = trpc.settings.socialLinks.useQuery(undefined, {
    staleTime: 60_000,
  });

  const whatsapp = links?.whatsapp || "https://chat.whatsapp.com/KwEHpLk8U3YHc4Pjdrp4yy";
  const instagram = links?.instagram || "https://www.instagram.com/masderco";
  const tiktok = links?.tiktok || "https://www.tiktok.com/@masderco";
  const snapchat = (links as { snapchat?: string } | undefined)?.snapchat || "";
  const xLink = (links as { x?: string } | undefined)?.x || "";

  const cards: SocialCard[] = [
    {
      key: "whatsapp",
      href: whatsapp,
      label: "WhatsApp",
      gradient: "from-emerald-600 via-emerald-500 to-green-400",
      shadow: "shadow-emerald-200",
      icon: <WhatsAppIcon />,
    },
    {
      key: "instagram",
      href: instagram,
      label: "Instagram",
      gradient: "from-purple-600 via-pink-500 to-orange-400",
      shadow: "shadow-pink-200",
      icon: <InstagramIcon />,
    },
    {
      key: "tiktok",
      href: tiktok,
      label: "TikTok",
      gradient: "from-slate-900 via-slate-800 to-slate-600",
      shadow: "shadow-slate-300",
      icon: <TikTokIcon />,
    },
  ];
  if (snapchat) {
    cards.push({
      key: "snapchat",
      href: snapchat,
      label: "Snapchat",
      gradient: "from-yellow-400 via-yellow-400 to-amber-500",
      shadow: "shadow-yellow-200",
      icon: <SnapchatIcon />,
    });
  }
  if (xLink) {
    cards.push({
      key: "x",
      href: xLink,
      label: "X",
      gradient: "from-neutral-900 via-neutral-800 to-neutral-700",
      shadow: "shadow-neutral-300",
      icon: <XIcon />,
    });
  }

  // شبكة مرنة: 3 أعمدة، والبطاقات الإضافية (سناب/X) تلتف لصف ثانٍ تلقائياً
  return (
    <div className={`grid grid-cols-3 gap-3 ${className}`}>
      {cards.map((c) => (
        <a
          key={c.key}
          href={c.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`relative overflow-hidden rounded-2xl border-0 bg-gradient-to-br ${c.gradient} text-white shadow-lg ${c.shadow} transition-transform hover:-translate-y-0.5 active:scale-[0.97]`}
        >
          <div className="absolute -top-6 -end-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />
          <div className="relative p-4 flex flex-col items-center justify-center gap-1.5">
            {c.icon}
            <span className="text-xs font-bold">{c.label}</span>
          </div>
        </a>
      ))}
    </div>
  );
}
