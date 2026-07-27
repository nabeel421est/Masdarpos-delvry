import { describe, expect, it } from "vitest";

// اختبارات عقد منطق شريط "أضِف إلى الشاشة الرئيسية" (A2HS)
// المنطق نفسه يعمل في المتصفح — هنا نتحقق من ثوابت العقد المستخدمة في المكوّن

// نفس الدوال المساعدة في client/src/components/AddToHomeScreenBanner.tsx
function isMobileUA(ua: string, opts: { maxTouchPoints?: number; smallViewport?: boolean } = {}): boolean {
  const { maxTouchPoints = 0, smallViewport = false } = opts;
  const uaMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const ipadAsMac = /Macintosh/i.test(ua) && maxTouchPoints > 1;
  return uaMobile || smallViewport || (ipadAsMac && smallViewport !== false && smallViewport);
}

function isIOSUA(ua: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
}

// محاكاة قرار الظهور: يظهر فقط على جوال، غير مثبت، وغير مؤجل في الجلسة
function shouldShowBanner(opts: {
  mobile: boolean;
  standalone: boolean;
  installedFlag: boolean;
  sessionDismissed: boolean;
}): boolean {
  if (!opts.mobile) return false;
  if (opts.standalone) return false;
  if (opts.installedFlag) return false;
  if (opts.sessionDismissed) return false;
  return true;
}

describe("A2HS banner contract", () => {
  it("detects mobile user agents", () => {
    expect(isMobileUA("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(true);
    expect(isMobileUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
    expect(isMobileUA("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
    // iPadOS 13+ يعرّف نفسه كـ Mac لكن بلمس متعدد + شاشة صغيرة
    expect(isMobileUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", { maxTouchPoints: 5, smallViewport: true })).toBe(true);
    // سطح مكتب بلمس متعدد لكن شاشة كبيرة — لا يُعد جوالاً
    expect(isMobileUA("Mozilla/5.0 (X11; Linux x86_64)", { maxTouchPoints: 10, smallViewport: false })).toBe(false);
    // شاشة صغيرة تكفي وحدها
    expect(isMobileUA("Mozilla/5.0 (X11; Linux x86_64)", { smallViewport: true })).toBe(true);
  });

  it("detects iOS devices including iPadOS-as-Mac", () => {
    expect(isIOSUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
    expect(isIOSUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIOSUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIOSUA("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(false);
  });

  it("shows banner only on mobile, not installed, not dismissed", () => {
    expect(shouldShowBanner({ mobile: true, standalone: false, installedFlag: false, sessionDismissed: false })).toBe(true);
  });

  it("hides banner permanently when app is installed (standalone or flag)", () => {
    expect(shouldShowBanner({ mobile: true, standalone: true, installedFlag: false, sessionDismissed: false })).toBe(false);
    expect(shouldShowBanner({ mobile: true, standalone: false, installedFlag: true, sessionDismissed: false })).toBe(false);
  });

  it("hides banner for current session only when dismissed manually", () => {
    // مؤجل في هذه الجلسة
    expect(shouldShowBanner({ mobile: true, standalone: false, installedFlag: false, sessionDismissed: true })).toBe(false);
    // زيارة جديدة (sessionStorage يُمسح) — يعاود الظهور
    expect(shouldShowBanner({ mobile: true, standalone: false, installedFlag: false, sessionDismissed: false })).toBe(true);
  });

  it("never shows on desktop", () => {
    expect(shouldShowBanner({ mobile: false, standalone: false, installedFlag: false, sessionDismissed: false })).toBe(false);
  });
});
