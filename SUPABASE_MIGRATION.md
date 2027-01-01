# الانتقال من Manus إلى Supabase

## تشغيل الخادم على Render

`render.yaml` يعرّف الخادم كاملاً. عند النشر تُطلب ثلاث قيم فقط: كلمة مرور قاعدة البيانات، ومفتاح Supabase السري، وكلمة مرور أول مدير (10 أحرف على الأقل، واسم المستخدم `admin`).
عند كل تشغيل ينفّذ `scripts/start.mjs` إنشاء الجداول الناقصة ونسخ الشعارات والصور من `OLD_SITE_URL`. احذف `OLD_SITE_URL` بعد اكتمال النسخ فتنقطع آخر صلة بالموقع القديم.

## الخطوات التفصيلية

1. أنشئ مشروع Supabase مستقلاً، وحاوية تخزين **خاصة** باسم `masdar-files`. ارفع حد حجم الملف في إعدادات التخزين إلى 200MB على الأقل، فمثبّت ويندوز حجمه نحو 136MB.
2. املأ `.env` من `.env.example`.
3. أنشئ الجداول: `pnpm drizzle-kit migrate`. ‏RLS مفعّل على كل الجداول بلا سياسات، فلا وصول إليها عبر مفتاح Supabase العام؛ الخادم وحده يصل إليها.
4. جرّب نقل البيانات: `MYSQL_SOURCE_URL=... node scripts/migrate-mysql-to-supabase.mjs` ثم أضف `--commit`.
5. انسخ ملفات التخزين من Manus إلى الحاوية **بالمسارات نفسها**؛ الروابط `/manus-storage/...` تبقى صالحة. الأمر: `OLD_SITE_URL=... node scripts/copy-manus-files.mjs` يعرض القائمة، و`--commit` ينسخ. يكرَّر بأمان، ولا يستبدل الموجود.
6. غيّر كلمة مرور المدير: `NEW_ADMIN_PASSWORD=... node scripts/set-admin-password.mjs`.
7. لتفعيل دخول الإدارة بحساب GitHub، اضبط متغيرات `GITHUB_*` و`ADMIN_GITHUB_USERS` كما في `.env.example`. الحسابات غير المذكورة تُرفض.
8. اختبر: طلب، بيع نقدي، بيع آجل، إغلاق وردية، إرجاع، ودفع Tap في الوضع التجريبي.

## يوم الانتقال النهائي

- أوقف الكتابة في النظام القديم، ثم أعد النقل إلى قاعدة فارغة.
- حدّث عنوان webhook في لوحة «المدفوعات الإلكترونية» ولدى Tap، والنطاق في Apple Pay.
- أصدر نسخة ويندوز بـ `pnpm desktop:update` بعد ضبط `PUBLIC_APP_URL` و`SUPABASE_URL` و`SUPABASE_SECRET_KEY`، ثم أعد نشر الخادم.
- حدّث الرابط في `electron/` و`client/public/updates/` و`package.json`، ثم أصدر نسخة ويندوز جديدة.
- أوقف مهام Manus المجدولة، ثم اضبط `INTERNAL_SCHEDULER_ENABLED=true`.
