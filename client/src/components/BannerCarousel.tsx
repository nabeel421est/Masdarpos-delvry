import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";

export type BannerCarouselSlide = {
  id: number;
  imageUrl: string;
  title: string;
  text: string;
  linkUrl: string;
};

/**
 * بنر إعلاني متحرك مشترك لبوابتي المندوب والعميل.
 * - تقدّم تلقائي كل 5 ثوانٍ مع نقاط تنقل
 * - تسجيل مشاهدة واحدة لكل شريحة عند أول عرض للبنر
 * - عند وجود رابط للشريحة: النقر يسجّل نقرة ويفتح الرابط
 */
export function BannerCarousel({ audience }: { audience: "driver" | "customer" }) {
  const { data } = trpc.settings.banner.useQuery(
    { audience },
    { refetchInterval: 60_000, refetchOnWindowFocus: false },
  );
  const slides = data?.slides ?? [];
  const [current, setCurrent] = useState(0);
  const viewedRef = useRef(false);
  const viewMutation = trpc.settings.bannerView.useMutation();
  const clickMutation = trpc.settings.bannerClick.useMutation();

  // تسجيل المشاهدات مرة واحدة عند أول ظهور للشرائح
  useEffect(() => {
    if (viewedRef.current || slides.length === 0) return;
    viewedRef.current = true;
    viewMutation.mutate({ slideIds: slides.map((s) => s.id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length]);

  // تقدّم تلقائي كل 5 ثوانٍ
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrent((c) => (c + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (!data?.enabled || slides.length === 0) return null;

  const handleSlideClick = (slide: BannerCarouselSlide) => {
    if (!slide.linkUrl) return;
    clickMutation.mutate({ slideId: slide.id });
    if (slide.linkUrl.startsWith("/")) {
      window.location.href = slide.linkUrl;
    } else {
      window.open(slide.linkUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <Card className="border-0 shadow-sm mb-4 overflow-hidden">
      <div className="relative">
        <div
          className="flex transition-transform duration-500"
          style={{ transform: `translateX(${document.dir === "rtl" ? "" : "-"}${current * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <div
              key={slide.id}
              className={`w-full shrink-0 ${slide.linkUrl ? "cursor-pointer" : ""}`}
              role={slide.linkUrl ? "link" : undefined}
              tabIndex={slide.linkUrl ? 0 : undefined}
              onClick={() => handleSlideClick(slide)}
              onKeyDown={(e) => {
                if (slide.linkUrl && (e.key === "Enter" || e.key === " ")) handleSlideClick(slide);
              }}
            >
              {slide.imageUrl ? (
                <div className="relative aspect-[5/2] min-h-36 w-full overflow-hidden bg-slate-100 sm:min-h-44">
                  <img
                    src={slide.imageUrl}
                    alt={slide.title || `slide-${i + 1}`}
                    loading={i === current ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-contain bg-white p-1 sm:p-2"
                  />
                  {(slide.title || slide.text) && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-white">
                      {slide.title && <p className="font-bold text-sm">{slide.title}</p>}
                      {slide.text && <p className="text-xs opacity-90">{slide.text}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-36 sm:h-44 w-full bg-gradient-to-br from-violet-500 via-fuchsia-500 to-indigo-600 flex flex-col items-center justify-center text-white p-4 text-center">
                  {slide.title && <p className="font-bold text-base mb-1">{slide.title}</p>}
                  {slide.text && <p className="text-sm opacity-90">{slide.text}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
        {slides.length > 1 && (
          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === current ? "w-5 bg-white" : "w-1.5 bg-white/60"
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrent(i);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
