// أدوات واتساب مشتركة بين البوابات ولوحة الإدارة

// تنسيق رقم الهاتف لصيغة wa.me الدولية
export function toWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  // إزالة 00 الدولية البادئة
  if (digits.startsWith("00")) digits = digits.slice(2);
  // إزالة الصفر المحلي البادئ (مثل 07xxxxxxx)
  else if (digits.startsWith("0")) digits = digits.slice(1);
  // رقم محلي بحريني من 8 خانات بدون كود دولة
  if (digits.length === 8) digits = "973" + digits;
  return digits;
}

// رابط محادثة واتساب مع رقم محدد، مع رسالة مسبقة اختيارية
export function buildWhatsAppUrl(phone: string, message?: string): string {
  const base = `https://wa.me/${toWhatsAppNumber(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

// رابط مشاركة نص عبر واتساب بدون رقم محدد (يختار المستخدم جهة الإرسال بنفسه)
export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

