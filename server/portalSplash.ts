import type { Express, Request, Response } from "express";
import * as db from "./db";
import { PORTALS, PORTAL_ICONS } from "./pwaManifest";

/**
 * شاشة البداية (Splash) لكل بوابة:
 * 1) إعداد قابل للتخصيص من لوحة الإدارة (لون + شعار) يُحفظ في app_settings
 *    بالمفتاح `portal_splash_<portal>` كـ JSON.
 * 2) توليد صور شاشة بداية بمقاسات أجهزة iOS الشائعة على المسار
 *    `/splash-<portal>-<w>x<h>.png` — iOS لا يقرأ manifest، بل يحتاج وسوم
 *    `apple-touch-startup-image` بمقاس الجهاز بالبكسل الفعلي، وإلا يظهر
 *    وميض أبيض عند الإقلاع بدل شاشة بداية شبيهة بالتطبيقات الأصلية.
 */

export type PortalSplashKey = "customer" | "driver" | "admin" | "masdarpos";
export const PORTAL_SPLASH_KEYS: readonly PortalSplashKey[] = [
  "customer",
  "driver",
  "admin",
  "masdarpos",
] as const;

export type PortalSplashSettings = {
  /** لون البوابة الأساسي (تدرّج شاشة البداية + theme color) */
  color: string;
  /** لون خلفية الإقلاع الفاتح (background_color في manifest) */
  backgroundColor: string;
  /** شعار شاشة البداية — فارغ يعني استخدام أيقونة البوابة المولّدة */
  logoUrl: string;
  /** هل القيم مخصّصة من الإدارة أم افتراضية */
  custom: boolean;
};

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isHexColor(value: string): boolean {
  return HEX_RE.test(value.trim());
}

export function settingKeyForSplash(portal: PortalSplashKey): string {
  return `portal_splash_${portal}`;
}

export function defaultSplashSettings(
  portal: PortalSplashKey,
): PortalSplashSettings {
  const config = PORTALS[portal];
  return {
    color: config.themeColor,
    backgroundColor: config.backgroundColor,
    logoUrl: "",
    custom: false,
  };
}

/** يحوّل hex إلى RGB (يدعم الصيغة المختصرة #abc) */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

/** سطوع نسبي مبسّط (0..255) لتحديد لون شريط الحالة على iOS */
export function colorLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** iOS: شريط حالة فاتح على الخلفيات الداكنة والعكس */
export function statusBarStyleForColor(hex: string): string {
  return colorLuminance(hex) < 150 ? "black-translucent" : "default";
}

/** يفتّح/يعتّم لوناً بنسبة (amount موجب = أفتح) لتوليد التدرّج */
export function shiftColor(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const mix = (v: number) =>
    amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
  const toHex = (v: number) => clamp(mix(v)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function parseSplashRaw(
  portal: PortalSplashKey,
  raw: string | null,
): PortalSplashSettings {
  const defaults = defaultSplashSettings(portal);
  if (!raw || !raw.trim()) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<PortalSplashSettings>;
    const color =
      typeof parsed.color === "string" && isHexColor(parsed.color)
        ? parsed.color.trim()
        : defaults.color;
    const backgroundColor =
      typeof parsed.backgroundColor === "string" &&
      isHexColor(parsed.backgroundColor)
        ? parsed.backgroundColor.trim()
        : shiftColor(color, 0.9);
    const logoUrl =
      typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : "";
    return { color, backgroundColor, logoUrl, custom: true };
  } catch {
    return defaults;
  }
}

export async function getPortalSplash(
  portal: PortalSplashKey,
): Promise<PortalSplashSettings> {
  try {
    const raw = await db.getAppSetting(settingKeyForSplash(portal));
    return parseSplashRaw(portal, raw ?? null);
  } catch {
    return defaultSplashSettings(portal);
  }
}

export async function setPortalSplash(
  portal: PortalSplashKey,
  value: { color: string; backgroundColor: string; logoUrl: string },
): Promise<void> {
  await db.setAppSetting(
    settingKeyForSplash(portal),
    JSON.stringify({
      color: value.color,
      backgroundColor: value.backgroundColor,
      logoUrl: value.logoUrl,
    }),
  );
}

export async function resetPortalSplash(portal: PortalSplashKey): Promise<void> {
  await db.setAppSetting(settingKeyForSplash(portal), "");
}

/**
 * مقاسات شاشات البداية لأجهزة iOS الشائعة (بالبكسل الفعلي = نقاط × كثافة).
 * media query لكل مقاس هو ما يستخدمه iOS لاختيار الصورة المناسبة.
 */
export type IosSplashSize = {
  /** عرض الصورة بالبكسل */
  width: number;
  /** ارتفاع الصورة بالبكسل */
  height: number;
  /** عرض الجهاز بالنقاط */
  deviceWidth: number;
  /** ارتفاع الجهاز بالنقاط */
  deviceHeight: number;
  /** كثافة البكسل */
  ratio: number;
  orientation: "portrait" | "landscape";
  /** وصف الأجهزة المشمولة (للتوثيق) */
  devices: string;
};

// أزواج (نقاط، كثافة) للأجهزة الشائعة — يُشتق منها المقاسان الطولي والعرضي
const IOS_DEVICE_POINTS: Array<{
  w: number;
  h: number;
  ratio: number;
  devices: string;
}> = [
  { w: 320, h: 568, ratio: 2, devices: "iPhone SE 1st gen, 5s" },
  { w: 375, h: 667, ratio: 2, devices: "iPhone SE 2nd/3rd gen, 8, 7, 6s" },
  { w: 414, h: 736, ratio: 3, devices: "iPhone 8 Plus, 7 Plus, 6s Plus" },
  { w: 375, h: 812, ratio: 3, devices: "iPhone 13 mini, 12 mini, 11 Pro, XS, X" },
  { w: 390, h: 844, ratio: 3, devices: "iPhone 14, 13, 13 Pro, 12, 12 Pro" },
  { w: 393, h: 852, ratio: 3, devices: "iPhone 16, 15, 15 Pro, 14 Pro" },
  { w: 414, h: 896, ratio: 2, devices: "iPhone 11, XR" },
  { w: 414, h: 896, ratio: 3, devices: "iPhone 11 Pro Max, XS Max" },
  { w: 428, h: 926, ratio: 3, devices: "iPhone 14 Plus, 13 Pro Max, 12 Pro Max" },
  { w: 430, h: 932, ratio: 3, devices: "iPhone 16 Plus, 15 Plus, 15 Pro Max, 14 Pro Max" },
  { w: 440, h: 956, ratio: 3, devices: "iPhone 16 Pro Max" },
  { w: 402, h: 874, ratio: 3, devices: "iPhone 16 Pro" },
  { w: 768, h: 1024, ratio: 2, devices: "iPad Mini, Air, 9.7\"" },
  { w: 810, h: 1080, ratio: 2, devices: "iPad 10.2\"" },
  { w: 820, h: 1180, ratio: 2, devices: "iPad Air 10.9\"" },
  { w: 834, h: 1194, ratio: 2, devices: "iPad Pro 11\"" },
  { w: 1024, h: 1366, ratio: 2, devices: "iPad Pro 12.9\"" },
];

export const IOS_SPLASH_SIZES: IosSplashSize[] = IOS_DEVICE_POINTS.flatMap(
  ({ w, h, ratio, devices }) => [
    {
      width: w * ratio,
      height: h * ratio,
      deviceWidth: w,
      deviceHeight: h,
      ratio,
      orientation: "portrait" as const,
      devices,
    },
    {
      width: h * ratio,
      height: w * ratio,
      deviceWidth: w,
      deviceHeight: h,
      ratio,
      orientation: "landscape" as const,
      devices,
    },
  ],
);

/** استعلام media الذي يعتمده iOS لاختيار صورة شاشة البداية */
export function splashMediaQuery(size: IosSplashSize): string {
  return `(device-width: ${size.deviceWidth}px) and (device-height: ${size.deviceHeight}px) and (-webkit-device-pixel-ratio: ${size.ratio}) and (orientation: ${size.orientation})`;
}

export function splashImagePath(
  portal: PortalSplashKey,
  size: IosSplashSize,
): string {
  return `/splash-${portal}-${size.width}x${size.height}.png`;
}

/** الحد الأقصى لعدد الصور المسموح توليدها (حماية من مقاسات عشوائية) */
export function isAllowedSplashSize(width: number, height: number): boolean {
  return IOS_SPLASH_SIZES.some(
    (s) => s.width === width && s.height === height,
  );
}

const PORTAL_TITLES: Record<PortalSplashKey, string> = {
  customer: "مصدر سوبرماركت",
  driver: "مصدر مناديب",
  admin: "مصدر الادارة",
  masdarpos: "masdarPos",
};

/**
 * يبني SVG شاشة البداية: تدرّج بلون البوابة + بطاقة بيضاء للشعار + اسم البوابة.
 * الشعار يُدمج كـ data URI حتى تكون الصورة مكتفية بذاتها عند التحويل إلى PNG.
 */
export function buildSplashSvg(options: {
  width: number;
  height: number;
  color: string;
  title: string;
  logoDataUri: string | null;
}): string {
  const { width, height, color, title, logoDataUri } = options;
  const light = shiftColor(color, 0.25);
  const dark = shiftColor(color, -0.3);
  const short = Math.min(width, height);
  const cardSize = Math.round(short * 0.28);
  const cardRadius = Math.round(cardSize * 0.24);
  const cardX = Math.round((width - cardSize) / 2);
  const cardY = Math.round(height / 2 - cardSize * 0.85);
  const pad = Math.round(cardSize * 0.1);
  const fontSize = Math.round(short * 0.062);
  const titleY = cardY + cardSize + Math.round(short * 0.11);
  const barWidth = Math.round(short * 0.28);
  const barHeight = Math.max(4, Math.round(short * 0.012));
  const barX = Math.round((width - barWidth) / 2);
  const barY = titleY + Math.round(short * 0.075);
  const logoNode = logoDataUri
    ? `<image href="${logoDataUri}" x="${cardX + pad}" y="${cardY + pad}" width="${cardSize - pad * 2}" height="${cardSize - pad * 2}" preserveAspectRatio="xMidYMid meet" />`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${dark}" />
      <stop offset="55%" stop-color="${color}" />
      <stop offset="100%" stop-color="${light}" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)" />
  <rect x="${cardX}" y="${cardY}" width="${cardSize}" height="${cardSize}" rx="${cardRadius}" fill="#ffffff" fill-opacity="0.96" />
  ${logoNode}
  <text x="${Math.round(width / 2)}" y="${titleY}" text-anchor="middle" font-family="Cairo, 'Noto Sans Arabic', 'Segoe UI', sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${title}</text>
  <rect x="${barX}" y="${barY}" width="${barWidth}" height="${barHeight}" rx="${barHeight / 2}" fill="#ffffff" fill-opacity="0.35" />
  <rect x="${barX}" y="${barY}" width="${Math.round(barWidth * 0.45)}" height="${barHeight}" rx="${barHeight / 2}" fill="#ffffff" />
</svg>`;
}

/** يحوّل رابط شعار (مطلق أو /manus-storage/...) إلى data URI للتضمين في SVG */
async function fetchLogoDataUri(
  logoUrl: string,
  origin: string,
): Promise<string | null> {
  if (!logoUrl) return null;
  const absolute = /^https?:\/\//.test(logoUrl)
    ? logoUrl
    : `${origin}${logoUrl.startsWith("/") ? "" : "/"}${logoUrl}`;
  try {
    // redirect: "follow" مطلوب لأن /manus-storage يعيد 307 إلى رابط CDN موقّع
    const upstream = await fetch(absolute, { redirect: "follow" });
    if (!upstream.ok) return null;
    const raw = Buffer.from(await upstream.arrayBuffer());
    // sharp داخل SVG يقبل PNG/JPEG فقط بموثوقية، لذا نطبّع كل الصيغ
    // (webp/svg/…) إلى PNG قبل التضمين كـ data URI
    const { default: sharp } = await import("sharp");
    const png = await sharp(raw)
      .resize(512, 512, {
        fit: "inside",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch (err) {
    console.warn("[splash] logo fetch/convert failed:", err);
    return null;
  }
}

/** كاش بسيط في الذاكرة للصور المولّدة (يُبطل عند تغيير الإعدادات) */
const splashCache = new Map<string, Buffer>();

export function clearSplashCache(portal?: PortalSplashKey) {
  if (!portal) {
    splashCache.clear();
    return;
  }
  const keys: string[] = [];
  splashCache.forEach((_value, key) => {
    if (key.startsWith(`${portal}:`)) keys.push(key);
  });
  for (const key of keys) splashCache.delete(key);
}

export function registerSplashRoutes(app: Express) {
  app.get(
    /^\/splash-(customer|driver|admin)-(\d{2,5})x(\d{2,5})\.png$/,
    async (req: Request, res: Response) => {
      const match = /^\/splash-(customer|driver|admin)-(\d{2,5})x(\d{2,5})\.png$/.exec(
        req.path,
      );
      if (!match) return res.status(404).end();
      const portal = match[1] as PortalSplashKey;
      const width = Number(match[2]);
      const height = Number(match[3]);
      if (!isAllowedSplashSize(width, height)) {
        return res.status(404).end();
      }
      const settings = await getPortalSplash(portal);
      const cacheKey = `${portal}:${width}x${height}:${settings.color}:${settings.logoUrl}`;
      const cached = splashCache.get(cacheKey);
      if (cached) {
        return res
          .set("Content-Type", "image/png")
          .set("Cache-Control", "public, max-age=3600")
          .send(cached);
      }
      const origin = `${req.protocol}://${req.get("host") ?? "localhost"}`;
      const logoSource = settings.logoUrl || PORTAL_ICONS[portal];
      const logoDataUri = await fetchLogoDataUri(logoSource, origin);
      const svg = buildSplashSvg({
        width,
        height,
        color: settings.color,
        title: PORTAL_TITLES[portal],
        logoDataUri,
      });
      try {
        const { default: sharp } = await import("sharp");
        const png = await sharp(Buffer.from(svg)).png().toBuffer();
        splashCache.set(cacheKey, png);
        res
          .set("Content-Type", "image/png")
          .set("Cache-Control", "public, max-age=3600")
          .send(png);
      } catch (err) {
        console.error("[splash] failed to render", err);
        res.status(500).end();
      }
    },
  );
}
