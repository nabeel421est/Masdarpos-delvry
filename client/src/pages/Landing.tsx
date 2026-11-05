import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Gift,
  HardDriveDownload,
  Loader2,
  Mail,
  MessageCircle,
  Monitor,
  Phone,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
  Users,
  WalletCards,
  Zap,
} from "lucide-react";
import { Link } from "wouter";
import { useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePageMeta } from "@/hooks/usePageMeta";
import SocialLinksCards from "@/components/SocialLinksCards";
import AppLogo from "@/components/AppLogo";
import SiteFooter from "@/components/SiteFooter";
import { PORTAL_ICON_URLS } from "@/components/ManifestPortalSync";
import { trpc } from "@/lib/trpc";

const VIDEO_URL = "/manus-storage/Masdar_120s_Intro_AR_Final_a5a4878d.mp4";
const VIDEO_POSTER_URL = "/manus-storage/Masdar-landing-poster_af72de7a.jpg";

type Icon = typeof BarChart3;

type Copy = {
  eyebrow: string;
  heroTitle: string;
  heroLead: string;
  watch: string;
  explore: string;
  duration: string;
  videoLabel: string;
  connected: string;
  portalsEyebrow: string;
  portalsTitle: string;
  portalsLead: string;
  featuresEyebrow: string;
  featuresTitle: string;
  featuresLead: string;
  techEyebrow: string;
  techTitle: string;
  techLead: string;
  ctaTitle: string;
  ctaLead: string;
  trialEyebrow: string;
  trialTitle: string;
  trialLead: string;
  trialName: string;
  trialPhone: string;
  trialEmail: string;
  trialCompany: string;
  trialMessage: string;
  trialContact: string;
  trialContactPhone: string;
  trialContactWhatsapp: string;
  trialContactEmail: string;
  trialSubmit: string;
  trialSubmitting: string;
  trialSuccessTitle: string;
  trialSuccessLead: string;
  trialAgain: string;
  trialRequired: string;
  open: string;
  footerNote: string;
};

const copy: Record<"ar" | "en", Copy> = {
  ar: {
    eyebrow: "منظومة مترابطة للأعمال الحديثة",
    heroTitle: "مصدر يجعل الإدارة والتوصيل يعملان كمنظومة واحدة",
    heroLead:
      "إدارة الطلبات، المتجر، المناديب، نقطة البيع والعملاء في تجربة واحدة واضحة — من أول طلب حتى آخر تحديث.",
    watch: "شاهد الفيديو التعريفي",
    explore: "استكشف البوابات",
    duration: "فيديو تعريفي • 120 ثانية",
    videoLabel: "فيديو منظومة مصدر",
    connected: "كل الأطراف متصلة لحظياً",
    portalsEyebrow: "بوابات مصممة لكل دور",
    portalsTitle: "واجهة مناسبة لكل شخص في دورة الطلب",
    portalsLead: "اختر المسار المناسب، وابدأ من المكان الذي يهمك دون تعقيد.",
    featuresEyebrow: "ما الذي يجعل مصدر مختلفاً؟",
    featuresTitle: "تفاصيل تشغيلية تبني تجربة أسرع وأكثر ثقة",
    featuresLead: "مزايا عملية صممت لتقلل الخطوات، تحمي البيانات، وتمنح فريقك رؤية واضحة.",
    techEyebrow: "بنية تقنية جاهزة للنمو",
    techTitle: "سرعة الويب مع مرونة العمل على الهاتف والكمبيوتر",
    techLead: "تقنيات حديثة، اتصال آمن، وتجربة تستمر حتى عند ضعف الاتصال.",
    ctaTitle: "اجعل كل طلب جزءاً من صورة أكبر",
    ctaLead: "ابدأ من البوابة المناسبة واستكشف كيف يعمل مصدر مع فريقك وعملائك.",
    trialEyebrow: "ابدأ بخطوة بسيطة",
    trialTitle: "اطلب نسختك التجريبية المجانية",
    trialLead: "اترك بياناتك وسيتواصل معك فريق مصدر لشرح النظام وتجهيز تجربة مناسبة لنشاطك.",
    trialName: "الاسم الكامل",
    trialPhone: "رقم الهاتف",
    trialEmail: "البريد الإلكتروني (اختياري)",
    trialCompany: "اسم المنشأة (اختياري)",
    trialMessage: "ما الذي ترغب في معرفته؟ (اختياري)",
    trialContact: "طريقة التواصل المفضلة",
    trialContactPhone: "مكالمة هاتفية",
    trialContactWhatsapp: "واتساب",
    trialContactEmail: "البريد الإلكتروني",
    trialSubmit: "اطلب التجربة المجانية",
    trialSubmitting: "جارٍ إرسال الطلب…",
    trialSuccessTitle: "تم استلام طلبك بنجاح",
    trialSuccessLead: "شكراً لاهتمامك بمصدر. سيتواصل معك فريقنا قريباً لتنسيق النسخة التجريبية.",
    trialAgain: "إرسال طلب آخر",
    trialRequired: "الحقول المعلّمة بنجمة مطلوبة",
    open: "فتح البوابة",
    footerNote: "مصدر — إدارة أذكى، توصيل أسرع",
  },
  en: {
    eyebrow: "One connected operating system for modern business",
    heroTitle: "Masdar connects management and delivery in one clear system",
    heroLead:
      "Orders, storefront, drivers, point of sale, and customers — connected from the first click to the final update.",
    watch: "Watch the overview",
    explore: "Explore portals",
    duration: "Product overview • 120 seconds",
    videoLabel: "Masdar platform overview",
    connected: "Every role stays in sync",
    portalsEyebrow: "Portals built for every role",
    portalsTitle: "The right workspace for every step of the order",
    portalsLead: "Choose a path and start exactly where your team or customers need you.",
    featuresEyebrow: "Why Masdar?",
    featuresTitle: "Operational details that make every interaction faster",
    featuresLead: "Practical features that reduce steps, protect data, and give teams a clearer view.",
    techEyebrow: "A technology foundation built to scale",
    techTitle: "Web speed with the flexibility of mobile and desktop",
    techLead: "Modern technology, secure connectivity, and continuity when the network is weak.",
    ctaTitle: "Make every order part of a bigger picture",
    ctaLead: "Open the right portal and discover how Masdar works with your team and customers.",
    trialEyebrow: "Start with one simple step",
    trialTitle: "Request your free trial",
    trialLead: "Share your details and the Masdar team will help you explore the system for your business.",
    trialName: "Full name",
    trialPhone: "Phone number",
    trialEmail: "Email address (optional)",
    trialCompany: "Company name (optional)",
    trialMessage: "What would you like to know? (optional)",
    trialContact: "Preferred contact method",
    trialContactPhone: "Phone call",
    trialContactWhatsapp: "WhatsApp",
    trialContactEmail: "Email",
    trialSubmit: "Request free trial",
    trialSubmitting: "Sending request…",
    trialSuccessTitle: "Your request was received",
    trialSuccessLead: "Thanks for your interest in Masdar. Our team will contact you shortly to arrange the trial.",
    trialAgain: "Send another request",
    trialRequired: "Fields marked with an asterisk are required",
    open: "Open portal",
    footerNote: "Masdar — smarter operations, faster delivery",
  },
};

export default function Landing() {
  const { t, dir, language } = useLanguage();
  usePageMeta("landingTitle", "landingMetaDesc");
  const text = copy[language];
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const [trialSubmitted, setTrialSubmitted] = useState(false);
  const [trialForm, setTrialForm] = useState({
    name: "",
    phone: "",
    email: "",
    company: "",
    preferredContact: "whatsapp" as "phone" | "whatsapp" | "email",
    message: "",
  });
  const trialMutation = trpc.landing.requestTrial.useMutation({
    onSuccess: () => {
      setTrialSubmitted(true);
      setTrialForm({ name: "", phone: "", email: "", company: "", preferredContact: "whatsapp", message: "" });
    },
  });

  const updateTrialField = (field: keyof typeof trialForm, value: string) => {
    setTrialForm(current => ({ ...current, [field]: value }));
  };

  const submitTrialRequest = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    trialMutation.mutate({
      name: trialForm.name.trim(),
      phone: trialForm.phone.trim(),
      email: trialForm.email.trim() || undefined,
      company: trialForm.company.trim() || undefined,
      preferredContact: trialForm.preferredContact,
      message: trialForm.message.trim() || undefined,
    });
  };

  const portals = [
    {
      href: "/admin",
      iconUrl: PORTAL_ICON_URLS.admin,
      title: t("adminPanel"),
      desc: t("landingAdminDesc"),
      tone: "from-[#14518b] to-[#168fc4]",
      icon: BarChart3,
      stat: language === "ar" ? "تحكم شامل" : "Full control",
    },
    {
      href: "/customer",
      iconUrl: PORTAL_ICON_URLS.customer,
      title: t("customerPortal"),
      desc: t("landingCustomerDesc"),
      tone: "from-[#5c21a8] to-[#dc3b96]",
      icon: Users,
      stat: language === "ar" ? "تجربة العميل" : "Customer journey",
    },
    {
      href: "/driver",
      iconUrl: PORTAL_ICON_URLS.driver,
      title: t("driverPortal"),
      desc: t("landingDriverDesc"),
      tone: "from-[#d97706] to-[#f5b51b]",
      icon: Truck,
      stat: language === "ar" ? "توصيل أسرع" : "Faster delivery",
    },
    {
      href: "/masdar-pos",
      iconUrl: PORTAL_ICON_URLS.masdarpos,
      title: t("masdarPosPortal"),
      desc: t("landingMasdarPosDesc"),
      tone: "from-[#075985] to-[#1eb5a4]",
      icon: Smartphone,
      stat: language === "ar" ? "نقطة بيع متنقلة" : "Mobile POS",
    },
  ];

  const features: Array<{ icon: Icon; title: string; desc: string; tone: string }> = language === "ar"
    ? [
        { icon: Barcode, title: "باركود ووحدات بذكاء", desc: "مسح تلقائي، زيادة الكمية بالتكرار، ودعم الوحدات البديلة والعروض الخاصة بها.", tone: "bg-emerald-50 text-emerald-700" },
        { icon: WalletCards, title: "دفع مرن ومكافآت", desc: "نقدي، آجل أو مختلط، مع رصيد ائتماني واضح ونقاط تُحتسب من أول فاتورة.", tone: "bg-violet-50 text-violet-700" },
        { icon: FileText, title: "فاتورة جاهزة للطباعة", desc: "معاينة داخلية، مقاس 58 أو 80 مم، وطول مرن حسب عدد الأصناف.", tone: "bg-amber-50 text-amber-700" },
        { icon: CloudOff, title: "استمر دون إنترنت", desc: "حفظ محلي آمن للعمليات ثم مزامنة تلقائية عند عودة الاتصال.", tone: "bg-sky-50 text-sky-700" },
        { icon: Send, title: "واتساب تلقائي", desc: "رسالة ترحيب ورسالة نقاط بقوالب عربية أو إنجليزية حسب لغة العميل.", tone: "bg-green-50 text-green-700" },
        { icon: ShieldCheck, title: "صلاحيات وتدقيق", desc: "صلاحيات واضحة، اعتماد المدير، وسجل يساعدك على متابعة كل خطوة.", tone: "bg-rose-50 text-rose-700" },
      ]
    : [
        { icon: Barcode, title: "Smart barcode & units", desc: "Automatic scanning, repeat-scan quantity increments, and alternative units with their own offers.", tone: "bg-emerald-50 text-emerald-700" },
        { icon: WalletCards, title: "Flexible payments & rewards", desc: "Cash, credit, or mixed payments with clear limits and first-invoice rewards.", tone: "bg-violet-50 text-violet-700" },
        { icon: FileText, title: "Print-ready invoices", desc: "In-app preview, 58 or 80mm paper, and flexible length based on item count.", tone: "bg-amber-50 text-amber-700" },
        { icon: CloudOff, title: "Keep working offline", desc: "Secure local operations followed by automatic sync when the connection returns.", tone: "bg-sky-50 text-sky-700" },
        { icon: Send, title: "Automatic WhatsApp", desc: "Welcome and rewards messages with Arabic or English templates for each customer.", tone: "bg-green-50 text-green-700" },
        { icon: ShieldCheck, title: "Permissions & audit", desc: "Clear roles, manager approval, and a traceable history for every critical step.", tone: "bg-rose-50 text-rose-700" },
      ];

  const stack = [
    { icon: Zap, label: "React 19", detail: language === "ar" ? "واجهة سريعة وتفاعلية" : "Fast, interactive UI" },
    { icon: RefreshCw, label: "tRPC 11", detail: language === "ar" ? "عقود بيانات typed" : "Typed data contracts" },
    { icon: Database, label: "MySQL + Drizzle", detail: language === "ar" ? "بيانات منظمة وقابلة للتوسع" : "Structured, scalable data" },
    { icon: Monitor, label: "Electron 22", detail: language === "ar" ? "تطبيق سطح مكتب متوافق" : "Compatible desktop app" },
    { icon: HardDriveDownload, label: "PWA + Offline", detail: language === "ar" ? "استمرارية ومزامنة" : "Continuity and sync" },
    { icon: CreditCard, label: "Secure payments", detail: language === "ar" ? "مرونة مع حماية" : "Flexible and protected" },
  ];

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <main dir={dir} className="landing-page min-h-screen overflow-hidden bg-[#f7fbff] text-slate-900">
      <section className="relative isolate tech-grid bg-[#071c34] text-white">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-32 top-0 h-[460px] w-[460px] rounded-full bg-cyan-400/15 blur-3xl" />
          <div className="absolute -right-36 bottom-[-140px] h-[560px] w-[560px] rounded-full bg-emerald-400/15 blur-3xl" />
          <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(#a9e6ff_1px,transparent_1px)] [background-size:42px_42px]" />
        </div>

        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12" aria-label={language === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
          <a href="#top" className="flex items-center gap-3" aria-label="Masdar">
            <AppLogo className="h-12 w-12" imgClassName="h-full w-full object-contain" fallbackClassName="h-12 w-12 rounded-2xl bg-white/10" iconClassName="h-6 w-6" />
            <span className="hidden text-sm font-semibold tracking-[0.18em] text-white/80 sm:inline">MASDAR</span>
          </a>
          <div className="flex items-center gap-3">
            <button onClick={() => scrollTo("portals")} className="hidden rounded-full px-4 py-2 text-sm text-white/70 transition hover:bg-white/10 hover:text-white sm:inline-flex">{text.portalsTitle}</button>
            <button onClick={() => scrollTo("features")} className="hidden rounded-full px-4 py-2 text-sm text-white/70 transition hover:bg-white/10 hover:text-white sm:inline-flex">{text.featuresTitle}</button>
            <LanguageSwitcher variant="outline" />
          </div>
        </nav>

        <div id="top" className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:px-12 lg:pb-28 lg:pt-16">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-4 py-2 text-sm text-cyan-100 backdrop-blur">
              <Sparkles className="h-4 w-4 text-cyan-300" />
              {text.eyebrow}
            </div>
            <h1 className="max-w-xl text-4xl font-black leading-[1.18] tracking-tight sm:text-5xl lg:text-6xl">{text.heroTitle}</h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300 sm:text-xl">{text.heroLead}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button onClick={() => scrollTo("video")} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-bold text-[#0b416a] shadow-xl shadow-cyan-950/30 transition hover:-translate-y-0.5 hover:bg-cyan-50 active:scale-[0.98]">
                <Play className="h-4 w-4 fill-current" />
                {text.watch}
              </button>
              <button onClick={() => scrollTo("portals")} className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white/10 active:scale-[0.98]">
                {text.explore}
                <Arrow className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-10 grid max-w-xl grid-cols-3 gap-3 border-t border-white/10 pt-6">
              {[
                ["04", language === "ar" ? "بوابات مترابطة" : "Connected portals"],
                ["24/7", language === "ar" ? "تشغيل مستمر" : "Always on"],
                ["01", language === "ar" ? "منظومة واحدة" : "One system"],
              ].map(([value, label]) => (
                <div key={label}>
                  <div className="text-2xl font-black text-cyan-300">{value}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-400">{label}</div>
                </div>
              ))}
            </div>
          </div>

          <div id="video" className="relative">
            <div className="absolute -inset-4 rounded-[2rem] bg-cyan-400/15 blur-2xl" />
            <div className="relative overflow-hidden rounded-[1.75rem] border border-cyan-200/20 bg-slate-950/70 p-2 shadow-2xl shadow-cyan-950/50 backdrop-blur-xl premium-hover">
              <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-400" dir="ltr">
                <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" /> LIVE SYSTEM TOUR</span>
                <span>{text.duration}</span>
              </div>
              <div className="relative overflow-hidden rounded-2xl bg-black">
                <video className="aspect-video w-full object-cover" controls preload="metadata" playsInline poster={VIDEO_POSTER_URL} aria-label={text.videoLabel}>
                  <source src={VIDEO_URL} type="video/mp4" />
                  {language === "ar" ? "المتصفح لا يدعم تشغيل الفيديو." : "Your browser does not support video playback."}
                </video>
                <div className="pointer-events-none absolute bottom-4 start-4 inline-flex items-center gap-2 rounded-full bg-black/55 px-3 py-2 text-xs text-white backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  {text.connected}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="absolute bottom-0 left-1/2 hidden -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#0c2c4c] p-3 text-cyan-200 shadow-lg lg:flex"><ChevronDown className="h-5 w-5" /></div>
      </section>

      <section id="portals" className="scroll-mt-8 bg-white px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-700">{text.portalsEyebrow}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{text.portalsTitle}</h2>
            <p className="mt-4 text-lg leading-8 text-slate-500">{text.portalsLead}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {portals.map((portal) => {
              const PortalIcon = portal.icon;
              return (
                <Link key={portal.href} href={portal.href}>
                  <article className="group relative h-full overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white p-6 shadow-[0_16px_50px_-28px_rgba(15,54,86,0.45)] transition duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_24px_60px_-30px_rgba(15,54,86,0.6)]">
                    <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${portal.tone}`} />
                    <div className="flex items-start justify-between gap-4">
                      <div className={`flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${portal.tone} shadow-lg`}>
                        <img src={portal.iconUrl} alt="" className="h-full w-full object-cover" draggable={false} />
                      </div>
                      <PortalIcon className="h-5 w-5 text-slate-300 transition group-hover:text-cyan-600" />
                    </div>
                    <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-slate-400">{portal.stat}</p>
                    <h3 className="mt-2 text-xl font-bold text-slate-950">{portal.title}</h3>
                    <p className="mt-3 min-h-14 text-sm leading-6 text-slate-500">{portal.desc}</p>
                    <span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-cyan-700">{text.open}<Arrow className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
                  </article>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-8 bg-[#f4f9fc] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-700">{text.featuresEyebrow}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{text.featuresTitle}</h2>
            <p className="mt-4 text-lg leading-8 text-slate-500">{text.featuresLead}</p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {features.map((feature) => {
              const FeatureIcon = feature.icon;
              return (
                <article key={feature.title} className="rounded-[1.5rem] border border-white bg-white p-6 shadow-[0_14px_44px_-28px_rgba(15,54,86,0.5)] transition hover:-translate-y-0.5 hover:shadow-[0_22px_50px_-30px_rgba(15,54,86,0.6)]">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${feature.tone}`}><FeatureIcon className="h-6 w-6" /></div>
                  <h3 className="mt-5 text-lg font-bold text-slate-950">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-500">{feature.desc}</p>
                  <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-emerald-700"><Check className="h-4 w-4" /> {language === "ar" ? "مصمم للاستخدام اليومي" : "Built for daily operations"}</div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-white px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-700">{text.techEyebrow}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{text.techTitle}</h2>
            <p className="mt-4 max-w-xl text-lg leading-8 text-slate-500">{text.techLead}</p>
            <div className="mt-7 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700"><ShieldCheck className="h-4 w-4" /> {language === "ar" ? "بنية آمنة وقابلة للتوسع" : "Secure, scalable foundation"}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {stack.map((item) => {
              const StackIcon = item.icon;
              return (
                <div key={item.label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 transition hover:border-cyan-200 hover:bg-cyan-50/50">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-cyan-700 shadow-sm"><StackIcon className="h-5 w-5" /></div>
                  <div><div className="font-bold text-slate-900">{item.label}</div><div className="mt-1 text-xs text-slate-500">{item.detail}</div></div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8 lg:px-12 lg:pb-28">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#0b416a] px-6 py-14 text-center text-white shadow-2xl shadow-cyan-900/20 sm:px-12">
          <div className="mx-auto max-w-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10"><Sparkles className="h-7 w-7 text-cyan-200" /></div>
            <h2 className="mt-6 text-3xl font-black sm:text-4xl">{text.ctaTitle}</h2>
            <p className="mt-4 text-lg leading-8 text-cyan-100/80">{text.ctaLead}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/admin" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-bold text-[#0b416a] transition hover:-translate-y-0.5 hover:bg-cyan-50">{t("adminPanel")}<Arrow className="h-4 w-4" /></Link>
              <Link href="/customer" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-3 font-semibold transition hover:-translate-y-0.5 hover:bg-white/10">{t("customerPortal")}<ExternalLink className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>
      </section>

      <section id="trial" className="scroll-mt-8 bg-[#f4f9fc] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-start gap-10 lg:grid-cols-[0.72fr_1.28fr]">
          <div className="lg:sticky lg:top-8">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-cyan-700">{text.trialEyebrow}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{text.trialTitle}</h2>
            <p className="mt-4 text-lg leading-8 text-slate-500">{text.trialLead}</p>
            <div className="mt-7 space-y-3 text-sm text-slate-600">
              {[t("adminPanel"), t("customerPortal"), t("driverPortal"), t("masdarPosPortal")].map((item) => (
                <div key={item} className="flex items-center gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-4 w-4" /></span>{item}</div>
              ))}
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-[0_22px_70px_-34px_rgba(15,54,86,0.45)] sm:p-8">
            {trialSubmitted ? (
              <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-8 w-8" /></div>
                <h3 className="mt-6 text-2xl font-black text-slate-950">{text.trialSuccessTitle}</h3>
                <p className="mt-3 max-w-md text-base leading-7 text-slate-500">{text.trialSuccessLead}</p>
                <button type="button" onClick={() => setTrialSubmitted(false)} className="mt-7 rounded-full border border-cyan-200 bg-cyan-50 px-5 py-3 text-sm font-bold text-cyan-800 transition hover:bg-cyan-100">{text.trialAgain}</button>
              </div>
            ) : (
              <form onSubmit={submitTrialRequest} className="space-y-5" noValidate={false}>
                <div className="grid gap-5 sm:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-sm font-bold text-slate-800">{text.trialName} <span className="text-rose-500">*</span></span>
                    <input required minLength={2} maxLength={180} value={trialForm.name} onChange={(event) => updateTrialField("name", event.target.value)} autoComplete="name" placeholder={language === "ar" ? "مثال: أحمد محمد" : "e.g. Alex Morgan"} className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10" />
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-bold text-slate-800">{text.trialPhone} <span className="text-rose-500">*</span></span>
                    <div className="relative"><Phone className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input required minLength={6} maxLength={30} value={trialForm.phone} onChange={(event) => updateTrialField("phone", event.target.value)} autoComplete="tel" dir="ltr" placeholder="+973 3303 0137" className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-11 pe-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10" /></div>
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-bold text-slate-800">{text.trialEmail}</span>
                    <div className="relative"><Mail className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="email" maxLength={320} value={trialForm.email} onChange={(event) => updateTrialField("email", event.target.value)} autoComplete="email" dir="ltr" placeholder="name@company.com" className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-11 pe-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10" /></div>
                  </label>
                  <label className="space-y-2">
                    <span className="text-sm font-bold text-slate-800">{text.trialCompany}</span>
                    <div className="relative"><Monitor className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input maxLength={180} value={trialForm.company} onChange={(event) => updateTrialField("company", event.target.value)} autoComplete="organization" placeholder={language === "ar" ? "اسم المتجر أو الشركة" : "Store or company name"} className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-11 pe-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10" /></div>
                  </label>
                </div>
                <div className="grid gap-5 sm:grid-cols-[1fr_1fr]">
                  <label className="space-y-2">
                    <span className="text-sm font-bold text-slate-800">{text.trialContact}</span>
                    <div className="relative"><MessageCircle className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><select value={trialForm.preferredContact} onChange={(event) => updateTrialField("preferredContact", event.target.value)} className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-11 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10"><option value="whatsapp">{text.trialContactWhatsapp}</option><option value="phone">{text.trialContactPhone}</option><option value="email">{text.trialContactEmail}</option></select></div>
                  </label>
                  <div className="flex items-end text-xs leading-6 text-slate-400">{text.trialRequired}</div>
                </div>
                <label className="block space-y-2">
                  <span className="text-sm font-bold text-slate-800">{text.trialMessage}</span>
                  <textarea maxLength={1000} value={trialForm.message} onChange={(event) => updateTrialField("message", event.target.value)} rows={4} placeholder={language === "ar" ? "اكتب نوع نشاطك أو أي أسئلة لديك…" : "Tell us about your business or questions…"} className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-500/10" />
                </label>
                {trialMutation.error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-6 text-rose-700">{language === "ar" ? "تعذر إرسال الطلب حالياً. تحقق من البيانات وحاول مرة أخرى." : "We could not send your request right now. Please check the details and try again."}</div> : null}
                <button type="submit" disabled={trialMutation.isPending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0b416a] px-5 text-sm font-bold text-white shadow-lg shadow-cyan-900/15 transition hover:-translate-y-0.5 hover:bg-[#0d527f] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70">{trialMutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />{text.trialSubmitting}</> : <><Send className="h-4 w-4" />{text.trialSubmit}</>}</button>
              </form>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 pb-4 sm:px-8 lg:px-12"><SocialLinksCards /></div>
      <SiteFooter />
      <div className="border-t border-slate-200 bg-white px-5 py-5 text-center text-xs text-slate-400">{text.footerNote}</div>
    </main>
  );
}
