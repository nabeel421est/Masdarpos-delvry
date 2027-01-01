# الانتقال من Manus إلى Supabase

1. أنشئ مشروع Supabase مستقلاً، وحاوية تخزين **خاصة** باسم `masdar-files`.
2. املأ `.env` من `.env.example`.
3. أنشئ الجداول: `pnpm drizzle-kit migrate`. ‏RLS مفعّل على كل الجداول بلا سياسات، فلا وصول إليها عبر مفتاح Supabase العام؛ الخادم وحده يصل إليها.
4. جرّب نقل البيانات: `MYSQL_SOURCE_URL=... node scripts/migrate-mysql-to-supabase.mjs` ثم أضف `--commit`.
5. انسخ ملفات التخزين من Manus إلى الحاوية **بالمسارات نفسها**؛ الروابط `/manus-storage/...` تبقى صالحة.
6. غيّر كلمة مرور المدير: `NEW_ADMIN_PASSWORD=... node scripts/set-admin-password.mjs`.
7. اختبر: طلب، بيع نقدي، بيع آجل، إغلاق وردية، إرجاع، ودفع Tap في الوضع التجريبي.

## يوم الانتقال النهائي

- أوقف الكتابة في النظام القديم، ثم أعد النقل إلى قاعدة فارغة.
- حدّث عناوين webhook لدى Tap، والنطاق في Apple Pay.
- حدّث الرابط في `electron/` و`client/public/updates/` و`DesktopUpdateNotice.tsx` و`AdminElectronicPayments.tsx`، ثم أصدر نسخة ويندوز جديدة.
- أوقف مهام Manus المجدولة، ثم اضبط `INTERNAL_SCHEDULER_ENABLED=true`.
