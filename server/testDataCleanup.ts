/**
 * تصنيف البيانات التجريبية وتنظيفها.
 *
 * الفلسفة: التصنيف **محافظ**. نحذف فقط ما يطابق نمط اختبار صريح،
 * ونحمي أي عميل يبدو مسجَّلاً فعلياً من بوابة التسجيل (مثل "نبيل اليافعي"
 * أو "ام محسن"). العميل الذي يملك طلباً حقيقياً (ORD-/ST-) محمي دائماً.
 */

/** أنماط أسماء العملاء التجريبيين المولّدة من الاختبارات الآلية */
const TEST_NAME_PATTERNS: RegExp[] = [
  // "عميل اختبار" / "عميل إلغاء" / "عميل تقييم" / "عميل استرجاع k-Gb" / "عميل توفر 781708" ...
  /^عميل\s+(اختبار|إلغاء|الغاء|آخر|اخر|معدَّل|معدل|تقييم|عنوان|فاتورة|تحويل|فروع|توفر|مراحل|استرجاع|كوبون|خصم|دفع|موافقة|إشعار|اشعار|متجر|سلة|تجريبي|مؤقت)/,
  // أسماء تقنية إنجليزية: extras_cust_xxx, test_customer_1, e2e-user
  /^(test|tst|e2e|qa|demo|dummy|sample|extras|seed|fixture|preview)[\s_-]/i,
  /^(test|tst|e2e|qa|demo|dummy|sample)$/i,
  // "Test Preview" وما شابه
  /^test\s/i,
  // اسم يحتوي معرّفاً عشوائياً بأحرف وأرقام مختلطة بطول 6+ بلا معنى
  /_[a-z0-9]{8,}$/i,
];

/** أنماط أسماء المناديب التجريبيين */
const TEST_DRIVER_NAME_PATTERNS: RegExp[] = [
  /^مندوب\s+(اختبار|تجريبي|إلغاء|الغاء|آخر|اخر|تقييم|مؤقت|موقع|مراحل|أرشيف|ارشيف|فرع|فاتورة|توفر|تحويل|محادثة|قراءة|رد|إشعار|اشعار|طلب|متجر|مخزون|شراء|استلام|مسافة|مسار|توصيل|إعادة|اعادة)/,
  /^(test|tst|e2e|qa|demo|dummy|sample|seed|fixture|extras|rate|arch|avl|br|inv|path|dist|chat|notif|order|store|stock)[\s_-]/i,
  /^(test|tst|e2e|qa|demo|dummy|sample)$/i,
];

const TEST_ACCOUNT_PATTERNS: RegExp[] = [
  /^(test|tst|e2e|qa|demo|dummy|sample|seed|fixture|preview)[\s_-]/i,
  /^(test|tst|e2e|qa|demo|dummy|sample)$/i,
  /اختبار|تجريبي|تجربة|تجريبية/i,
];

/** بادئة حسابات المناديب التي تنشئها بيانات الاختبار الآلية. */
const TEST_DRIVER_USERNAME_PATTERNS: RegExp[] = [/^rsgdrva\d*$/i];

/** هل اسم العميل يطابق نمط اختبار صريح؟ */
export function isTestCustomerName(name: string): boolean {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return false;
  return TEST_NAME_PATTERNS.some((re) => re.test(trimmed));
}

/** هل اسم المندوب يطابق نمط اختبار صريح؟ */
export function isTestDriverName(name: string): boolean {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return false;
  return TEST_DRIVER_NAME_PATTERNS.some((re) => re.test(trimmed));
}

/** هل الحساب الإداري/المستخدم يبدو حساباً تجريبياً صريحاً؟ */
export function isTestAccount(value: string): boolean {
  const trimmed = (value ?? "").trim();
  return Boolean(trimmed) && TEST_ACCOUNT_PATTERNS.some((re) => re.test(trimmed));
}

/** يميز حسابات المناديب التجريبية فقط؛ لا يشمل rsgdrvb الخاص بالطلبات الخارجية. */
export function isTestDriverUsername(username: string): boolean {
  const trimmed = (username ?? "").trim();
  return Boolean(trimmed) && TEST_DRIVER_USERNAME_PATTERNS.some((re) => re.test(trimmed));
}

/**
 * هل رقم الهاتف يبدو مُصطنعاً من الاختبارات؟
 * الأرقام الحقيقية في النظام تُخزَّن بصيغة دولية `+973…` بطول 11–15،
 * أما مولّدات الاختبارات فتنتج أرقاماً محلية طويلة تبدأ بـ 07/059 أو
 * أرقاماً دولية بطول غير منطقي.
 */
export function isTestPhone(phone: string): boolean {
  const raw = (phone ?? "").trim();
  if (!raw) return false;
  const digits = raw.replace(/[^\d]/g, "");
  if (raw.startsWith("+")) {
    // رقم دولي بطول غير قياسي (أقل من 11 أو أكثر من 15 رقماً)
    return digits.length < 11 || digits.length > 15;
  }
  // أرقام محلية مُصطنعة: تبدأ بصفر وطولها 11+ (نمط مولّدات الاختبارات)
  if (/^0\d{10,}$/.test(digits)) return true;
  return false;
}

export type CustomerClassificationInput = {
  id: number;
  name: string;
  phone: string;
  /** عدد الطلبات الحقيقية (ORD-/ST-) المرتبطة بالعميل */
  realOrdersCount: number;
};

export type CustomerClassification = {
  id: number;
  isTest: boolean;
  /** سبب التصنيف — يُعرض في واجهة المعاينة قبل الحذف */
  reason: "real_orders" | "test_name" | "test_phone" | "looks_registered";
};

/**
 * يصنّف عميلاً: تجريبي أم مسجَّل فعلياً.
 * أولوية الحماية: أي طلب حقيقي ⇒ محمي فوراً، ثم فحص أنماط الاسم، ثم الهاتف.
 */
export function classifyCustomer(c: CustomerClassificationInput): CustomerClassification {
  if (c.realOrdersCount > 0) {
    return { id: c.id, isTest: false, reason: "real_orders" };
  }
  if (isTestCustomerName(c.name)) {
    return { id: c.id, isTest: true, reason: "test_name" };
  }
  if (isTestPhone(c.phone)) {
    return { id: c.id, isTest: true, reason: "test_phone" };
  }
  return { id: c.id, isTest: false, reason: "looks_registered" };
}
