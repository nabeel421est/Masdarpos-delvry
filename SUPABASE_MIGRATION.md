# الانتقال من Manus إلى Supabase

1. أنشئ مشروع Supabase مستقلاً، وحاوية تخزين **خاصة** باسم `masdar-files`.
2. املأ `.env` من `.env.example`.
3. أنشئ الجداول: `pnpm drizzle-kit migrate`. ‏RLS مفعّل على كل الجداول بلا سياسات، فلا وصول إليها عبر مفتاح Supabase العام؛ الخادم وحده يصل إليها.
4. جرّب نقل البيانات: `MYSQL_SOURCE_URL=... node scripts/migrate-mysql-to-supabase.mjs` ثم أضف `--commit`.
5. انسخ ملفات التخزين من Manus إلى الحاوية **بالمسارات نفسها**؛ الروابط `/manus-storage/...` تبقى صالحة. الأمر: `OLD_SITE_URL=... node scripts/copy-manus-files.mjs` يعرض القائمة، و`--commit` ينسخ. يكرَّر بأمان، ولا يستبدل الموجود.
6. غيّر كلمة مرور المدير: `NEW_ADMIN_PASSWORD=... node scripts/set-admin-password.mjs`.
7. اختبر: طلب، بيع نقدي، بيع آجل، إغلاق وردية، إرجاع، ودفع Tap في الوضع التجريبي.

## يوم الانتقال النهائي

- أوقف الكتابة في النظام القديم، ثم أعد النقل إلى قاعدة فارغة.
- حدّث عنوان webhook في لوحة «المدفوعات الإلكترونية» ولدى Tap، والنطاق في Apple Pay.
- بدّل أمر الرفع `manus-upload-file` في `scripts/publish-desktop-update.mjs` قبل إصدار نسخة ويندوز.
- حدّث الرابط في `electron/` و`client/public/updates/` و`DesktopUpdateNotice.tsx`، ثم أصدر نسخة ويندوز جديدة.
- أوقف مهام Manus المجدولة، ثم اضبط `INTERNAL_SCHEDULER_ENABLED=true`.
