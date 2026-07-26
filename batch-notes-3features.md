# دفعة: زر حذف البيانات التجريبية + أرشفة تلقائية 90 يوماً + زر طلب جديد

## نتائج الفحص
- heartbeat.ts موجود + sdk.ts فيه CRON_OPEN_ID_PREFIX (مشروع حديث، لا حاجة لترقيع)
- لا يوجد عمود isArchived في orders — "الأرشيف" الحالي مجرد صفحة تصفية AdminArchive
- appSettings موجود مع getAppSetting/setAppSetting
- صفحة AdminOrders تستخدم ordersRouter.listAll → db.getAllOrders() (يعرض الكل)
- إنشاء الطلب موجود فقط للعميل (customer session). الإدارة لا تملك إنشاء طلب
- الموقع منشور: delivdash-fptcqsw5.manus.space
- المحافظة عليهم: عميل نبيل 60034، مندوبان 1 و30001، admin id=1

## التصميم
### 1) زر حذف البيانات التجريبية (محمي)
- إجراء settingsRouter.purgeTestData (adminSessionProcedure) يتطلب إدخال كلمة مرور المدير الحالية للتأكيد
- يحذف: orders + ratings + orderReassignments + notifications + driver_location_history (الكل) — ويُبقي العملاء والمندوبين والإدارة
- خيارين checkbox: حذف جميع العملاء عدا الحاليين؟ لا — نبقيه بسيطاً: الحذف = الطلبات وتوابعها فقط (الأكثر أماناً). المستخدم قال "البيانات التجريبية" أي الطلبات
- واجهة: بطاقة "منطقة الخطر" حمراء في الإعدادات مع AlertDialog تأكيد + حقل كلمة المرور

### 2) الأرشفة التلقائية (90 يوماً)
- عمود جديد isArchived boolean default false + archivedAt timestamp في orders
- getAllOrders يستثني المؤرشفة؛ صفحة الأرشيف تعرض الكل (بما فيها المؤرشفة)
- Heartbeat يومي project-level (§4a) عبر manus-heartbeat create → POST /api/scheduled/archiveOldOrders
- المعالج: UPDATE orders SET isArchived=1, archivedAt=NOW() WHERE status='delivered' AND deliveredAt < NOW()-90d AND isArchived=0
- تسجيل المعالج في server/_core/index.ts قبل vite fallthrough
- ملاحظة WORKFLOW من المهارة: الموقع منشور تلقائياً مع كل checkpoint (auto-publish) → يمكن إنشاء الكرون بعد حفظ checkpoint

### 3) زر إنشاء طلب جديد (إدارة)
- إجراء ordersRouter.adminCreate: اختيار عميل موجود + منتجات + نوع الاستلام + ملاحظات (عنوان التوصيل من بيانات العميل)
- زر بارز أعلى شبكة الطلبات يفتح Dialog

## الحالة
- [x] schema + migration (isArchived, archivedAt) — طُبقت على DB
- [x] الخادم: db.archiveOldDeliveredOrders(90) + db.purgeOrdersData() + settingsRouter.purgeTestData (يتحقق bcrypt من كلمة مرور ctx.admin.passwordHash) + ordersRouter.adminCreate + server/scheduledHandlers.ts (archiveOldOrdersHandler) مسجل في server/_core/index.ts — tsc نظيف
- [x] الواجهة: DangerZoneCard في AdminSettings.tsx + بطاقة الأرشفة التلقائية + زر "طلب جديد" في رأس AdminOrders + نافذة إنشاء (عميل/منتجات/نوع استلام/ملاحظات)
- [x] ترجمات AR/EN (adminNewOrder, dangerZone, purge*, autoArchive*)
- [x] اختبارات: server/archive.admincreate.test.ts — 4/4 ناجحة
- [ ] تشغيل جميع الاختبارات + تحقق يدوي بالمتصفح (صفحة الطلبات + الإعدادات)
- [ ] checkpoint ثم إنشاء كرون الأرشفة عبر manus-heartbeat

## أمر إنشاء الكرون (بعد الـ checkpoint — الموقع auto-publish)
manus-heartbeat create --name auto-archive-orders --cron "0 0 3 * * *" --path /api/scheduled/archiveOldOrders --description "أرشفة يومية للطلبات المسلّمة الأقدم من 90 يوماً"
ثم حفظ task_uid في appSettings عبر SQL: INSERT INTO appSettings (settingKey, settingValue) VALUES ('archive_cron_task_uid','<uid>') ON DUPLICATE KEY UPDATE settingValue='<uid>'

## نتائج التحقق اليدوي
- زر "طلب جديد" ظاهر في رأس صفحة الطلبات، والنافذة تفتح بكل الحقول (عميل/منتجات/طريقة استلام/ملاحظات) ✓
- بطاقة "الأرشفة التلقائية" ظاهرة في الإعدادات مع شارة خضراء "مفعّلة — تعمل يومياً 3:00 فجراً UTC" ✓
- بطاقة "منطقة الخطر" الحمراء ظاهرة، وزر الحذف يفتح نافذة تأكيد بكلمة المرور ✓
- إدخال كلمة مرور خاطئة يعرض toast "كلمة المرور غير صحيحة" ولا يحذف شيئاً ✓
- ⚠️ تشغيل pnpm test ترك 14 طلباً تجريبياً + عملاء/مندوبين تجريبيين في DB (بعض الاختبارات القديمة لا تنظف كل شيء) — يجب تنظيف DB بعد التحقق للحفاظ على نظافة النظام (المستخدم طلب سابقاً نظاماً نظيفاً: إبقاء عميل نبيل اليافعي + مندوبي جاويد وسهيل أحمد + admin الرئيسي)
- بقي: تنظيف بقايا الاختبارات عبر SQL + تعليم todo + checkpoint + إنشاء كرون الأرشفة عبر manus-heartbeat + التسليم

## مواضع الكود المهمة (AdminOrders.tsx)
- رأس الصفحة المتدرج الأزرق: سطر ~154، فيه span عداد الطلبات — أضف زر "طلب جديد" بجانبه
- trpc mutations موجودة أعلى الملف (accept/cancel/reassign) — أضف createMutation = trpc.orders.adminCreate.useMutation
- العملاء للاختيار: trpc.customers.listAll (اسمه في راوتر customers: listCustomers؟ تحقق: routers.ts سطر 1039 db.listAllCustomers)
- الترجمات في client/src/i18n/translations.ts (قسمان ar وen)
- statusMap وSTATUS_FILTERS وPAGE_SIZE=20 موجودة أعلى AdminOrders.tsx

## AdminSettings.tsx
- بطاقات Card متتالية (سطور 113، 174، 244، 540 CardTitle) — أضف بطاقة "منطقة الخطر" حمراء بنهاية الصفحة
- تستخدم trpc.settings.* — أضف purgeTestData mutation مع AlertDialog + حقل كلمة مرور
