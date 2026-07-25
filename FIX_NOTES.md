# ملاحظات إصلاح خطأ OAuth (invalid oauth state)

## المشكلة المبلغ عنها
- المستخدم رأى `{"error":"invalid oauth state"}` عند محاولة تسجيل الدخول بـ Manus OAuth
- الخطأ يأتي من `/api/oauth/callback` في `server/_core/oauth.ts` (سطر 28-30) عند عدم تطابق nonce الكوكي مع state

## الحل: نظام تسجيل دخول مخصص للإدارة (username/password)
1. جدول `admins` جديد في `drizzle/schema.ts` (تمت إضافته)
2. API: `auth.adminLogin` / `auth.adminMe` / `auth.adminLogout` - جلسة عبر جدول sessions بنوع "admin"
3. تعديل sessions.userType enum ليشمل "admin"
4. `protectedProcedure` يُستبدل استخدامه في لوحة الإدارة بالتحقق من token admin (تمرير token في input مثل المندوبين)
   - أو الأسهل: تعديل `createContext` ليقبل admin token من Authorization header
5. تحديث `Home.tsx` لنموذج username/password
6. تعطيل redirect التلقائي لـ OAuth في `client/src/main.tsx` (redirectToLoginIfUnauthorized)
7. تحديث `AdminLayout` وجميع صفحات الإدارة لاستخدام hook جديد `useAdminAuth`
8. حساب المدير الافتراضي: username=`admin` password=`admin123` (يُنشأ عبر SQL مباشرة)

## ملفات المفاتيح
- `server/_core/oauth.ts`: مصدر خطأ invalid oauth state
- `server/_core/sdk.ts` (سطر 258-320): authenticateRequest يعتمد على كوكي OAuth
- `client/src/main.tsx` (سطر 13-38): auto-redirect لـ startLogin عند UNAUTHED_ERR_MSG
- صفحات الإدارة تستخدم protectedProcedure: orders.listAll, orders.stats, orders.adminAccept, orders.cancel, drivers.list, drivers.create, drivers.toggleActive, drivers.getOnlineDrivers, notifications.listAdmin, notifications.markRead, customers.list

## بيانات الاختبار الموجودة
- مندوب تجريبي: username=`driver1` password=`123456`
- checkpoint سابق: a2c6328d

## حالة الإصلاح (تم التنفيذ)
- [x] جدول admins منشأ + admin افتراضي: username=`admin` password=`admin123`
- [x] auth.adminLogin/adminMe/adminLogout تعمل (اختبار curl ناجح، كوكي admin_session HttpOnly)
- [x] adminSessionProcedure يستبدل protectedProcedure في جميع إجراءات الإدارة
- [x] main.tsx: أزيل startLogin التلقائي، وأضيف AdminToken header من localStorage
- [x] Home.tsx: نموذج username/password جديد بألوان زرقاء فاتحة
- [x] جميع صفحات الإدارة تستخدم useAdminAuth
- [x] pnpm check و pnpm test ناجحة
