# دفعة: تعيين مندوب بالإنشاء + بيانات العميل + صلاحيات المستخدمين + مشرف مناديب

## نتائج الفحص البنيوي
- **admins** (schema.ts:26): id, name, username, passwordHash, isActive, createdAt, updatedAt — لا يوجد role/permissions بعد
- **drivers** (schema.ts:37): id, name, phone, username, passwordHash, isActive, isOnline, isAvailable, currentLat/Lng, lastLocationUpdate, pushToken, country, city, branchId — لا يوجد isSupervisor بعد
- **requireAdminSession** (routers.ts:27-42): يقرأ توكن admin_session → session (userType=admin) → getAdminById → يضيف ctx.admin — أي إجراء admin يمكنه قراءة ctx.admin.role لاحقاً
- adminSessionProcedure (routers.ts:44)
- **orders.adminCreate** (routers.ts:585): input {customerId, products, fulfillmentType, notes} — يبني deliveryAddress من عنوان العميل + store_info للاستلام. يُنشئ بحالة new (createOrder). **يلزم إضافة driverId اختياري → status=accepted + acceptedAt + إشعار للمندوب**
- **customers.adminCreate** (routers.ts:1122)
- driverLogin (routers.ts:113) — بوابة المندوب /driver في DriverPortal.tsx، العميل CustomerPortal.tsx
- الصفحات: AdminArchive, AdminCustomers, AdminDashboard, AdminDrivers, AdminMap, AdminOrders, AdminSettings, AdminStats, CustomerPortal, DriverPortal, Home
- جداول DB الفعلية: admins, appSettings, branches, customers, driver_location_history, drivers, notifications, orderReassignments, orders, ratings, sessions, users
- ملاحظة أسماء: orderReassignments (camel)، driver_location_history (snake)
- admin الرئيسي: username='admin' (الوحيد بعد التنظيف). عميل: نبيل اليافعي. مندوبان: جاويد، سهيل احمد

## التصميم المقرر
### الصلاحيات (admins)
- عمود `role` varchar(20) default 'staff' — 'superadmin' | 'staff' (admin الحالي → superadmin)
- عمود `permissions` text (JSON array) — مفاتيح: dashboard, orders, drivers, customers, map, stats, archive, settings
- superadmin: كل الصلاحيات + إدارة المستخدمين. staff: حسب permissions
- middleware جديد: requirePermission(key) يفحص ctx.admin.role==='superadmin' أو permissions يحوي key
- superadminProcedure لإدارة المستخدمين (usersRouter: list, create, update, toggleActive, delete?)
- adminMe يرجع role+permissions → الواجهة تخفي أقسام sidebar غير المصرح بها
- قسم "صلاحيات المستخدمين" في AdminSettings (يظهر فقط لـ superadmin) — إضافة مستخدم (اسم/username/كلمة مرور/checkboxes صلاحيات)، تعديل، تعطيل

### مشرف المناديب (drivers)
- عمود `isSupervisor` boolean default false — منح/سحب من صفحة AdminDrivers (زر/مفتاح)
- بوابة المندوب: إذا isSupervisor → تبويب إضافي "الإشراف": كل الطلبات النشطة + المناديب المتصلون + تعيين مندوب لطلب new + إرسال تعليمات لمندوب
- التعليمات: استخدام جدول notifications الموجود (فحص بنيته قبل الاستخدام) أو إضافة نوع driver_instruction مع driverId — المندوب يستطلع تعليماته في بوابته مع صوت
- إجراءات supervisor عبر driverSession + فحص isSupervisor (supervisorProcedure)

### نافذة الطلب الجديد (AdminOrders)
- Select مندوب اختياري (المناديب النشطون) — عند اختياره: status=accepted
- عند اختيار عميل مسجل: بطاقة معلومات (هاتف/عنوان مفصل/إحداثيات) من customersList الموجود مسبقاً (البيانات متاحة في نفس القائمة)

## خطوات متبقية
- [x] migration مطبقة: admins.role (staff افتراضي، admin→superadmin) + admins.permissions (text/JSON) + drivers.isSupervisor
- [x] orders.adminCreate: أضيف driverId اختياري + تحقق من المندوب + assignDriverToOrder + إشعار targetId (routers.ts ~585-680)
- [x] AdminOrders UI: Select مندوب (newDriverId state) + بطاقة بيانات العميل المختار (عنوان+موقع) + ترجمات (assignDriverOptional, noDriverAssigned, assignDriverHint, customerHasLocation, customerNoLocation) — TSC نظيف
- [x] db.ts: listAdmins/updateAdminUser/deleteAdminUser/setDriverSupervisor (بعد updateAdminPassword ~سطر 106)
- [x] routers.ts: superadminProcedure (بعد adminSessionProcedure ~سطر 43) + adminMe يرجع role/permissions (JSON parse) + usersRouter (list/create/update/remove مع ALL_PERMISSIONS=[dashboard,orders,drivers,customers,map,stats,archive,settings]) مسجل users: usersRouter في appRouter
- [x] المرحلة 3: SystemUsersCard في AdminSettings (superadmin فقط) + usersRouter + ترجمات (systemUsersTitle...supervisorRevoked) — TSC نظيف
- [ ] AdminLayout: فلترة navItems حسب admin.permissions (superadmin يرى الكل؛ staff يرى المسموح فقط) + حماية الصفحات
- [ ] drivers.setSupervisor إجراء في driversRouter + مفتاح مشرف في AdminDrivers
- [ ] supervisorRouter: إجراءات بجلسة مندوب مشرف (driverSessionProcedure؟ فحص كيف تتحقق جلسة المندوب) — listActiveOrders/availableDrivers/assignOrder/sendInstruction (إشعار targetType=driver targetId + عنوان "تعليمات من المشرف")
- [ ] DriverPortal: تبويب "الإشراف" يظهر فقط إذا isSupervisor — قائمة الطلبات النشطة + تعيين مندوب + إرسال تعليمات
- [ ] الواجهة: AdminSettings قسم المستخدمين (superadmin فقط)، AdminDrivers مفتاح مشرف، DriverPortal تبويب الإشراف + استقبال تعليمات، AdminLayout إخفاء sidebar حسب الصلاحية
- [ ] ترجمات + اختبارات + تحقق + checkpoint

## معلومات كودية دقيقة (محفوظة قبل الضغط)
- AdminOrders.tsx: حالات النافذة سطر 81-86 (newCustomerId,newProducts,newFulfillment,newNotes,customerTab). handleCreateOrder سطر ~199 (يستدعي createMutation.mutate بـ customerId/products/fulfillmentType/notes — يلزم إضافة driverId). drivers من trpc.drivers.list سطر 108 (كل المناديب — فلترة isActive في الواجهة). customersList سطر 109 من trpc.customers.list (يرجع كل حقول العنوان والموقع + ordersCount عبر listAllCustomers في db.ts:416)
- نافذة الإنشاء: Tabs سطر 787-912، حقول المنتجات/النوع/الملاحظات 913-941، أزرار الحفظ 942-953. أضف Select المندوب بعد حقل fulfillmentType (~933) وبطاقة العميل بعد Select العميل (~813)
- notifications schema: targetType enum(admin/driver/customer) + targetId int nullable — التعليمات للمندوب: targetType='driver', targetId=driverId (يصلح لتعليمات المشرف أيضاً بعنوان "تعليمات من المشرف")
- admins: id,name,username,passwordHash,isActive,role,permissions | drivers: +isSupervisor
- getAdminById موجودة في db.ts (تُستخدم في requireAdminSession routers.ts:37)
- DriverPortal.tsx موجودة — فحص كيفية الاستطلاع فيها عند تنفيذ تبويب الإشراف
- صلاحيات sidebar المقررة: dashboard, orders, drivers, customers, map, stats, archive, settings
- [x] المرحلة 3ب: AdminLayout يفلتر navItems حسب admin.permissions (superadmin يرى الكل) + useEffect يمنع الوصول المباشر لقسم غير مسموح (toast noAccessPermission + توجيه لأول قسم مسموح) — TSC نظيف

## معلومات بنيوية مهمة (مكتشفة بالفحص)
- جلسة المندوب: لا يوجد driverProcedure — كل إجراءات المندوب تستخدم publicProcedure مع input.token وتتحقق يدوياً: `session.userType !== "driver"` (أمثلة: routers.ts سطور 388-415 driverMe، 801-847 إشعارات المندوب)
- driversRouter يبدأ سطر ~314: list (adminSessionProcedure) / create / toggleActive موجودة
- AdminDrivers.tsx: toggleMutation موجود سطر ~152، بطاقة المندوب فيها Switch للتفعيل سطر ~559، شارة مفعّل/معطّل سطر ~489
- AdminLayout.tsx: navItems سطر ~106، pathToPermission helper، visibleNavItems
- الترجمات: supervisorBadge/supervisorToggle/supervisorToggleDesc/supervisorGranted/supervisorRevoked مضافة مسبقاً في القسمين
- بوابة المندوب: client/src/pages/DriverPortal.tsx (فحص بنيتها عند إضافة تبويب الإشراف)
- المتبقي: drivers.setSupervisor + AdminDrivers مفتاح المشرف + supervisor إجراءات (بنمط publicProcedure+token: listActiveOrders/availableDrivers/assignOrder/sendInstruction تتحقق driver.isSupervisor) + DriverPortal تبويب الإشراف + اختبارات + تحقق بصري + checkpoint
## تقدم المرحلة 4 (محدث)
- [x] drivers.setSupervisor في driversRouter (routers.ts نهاية الراوتر ~سطر 497)
- [x] supervisorRouter مسجل appRouter (supervisor: supervisorRouter): me/activeOrders/availableDrivers/assignOrder/sendInstruction — كلها publicProcedure+token، requireSupervisor helper، createNotification يستخدم body وليس message ولا يوجد حقل type، حقل الطلب fulfillmentType وليس deliveryType
- [x] AdminDrivers.tsx: مفتاح مشرف (supervisorMutation + Switch amber بعد مفتاح تفعيل الحساب ~سطر 560) + استيراد ShieldCheck — TSC نظيف
- [x] DriverPortal.tsx: تبويب الإشراف مكتمل (grid-cols-3 عند isSupervisor، supervisor.me/activeOrders/availableDrivers استعلامات، Select تعيين مندوب لكل طلب، نافذة إرسال تعليمات مع Textarea) — TSC نظيف
- [x] ترجمات تبويب الإشراف مضافة (supervisionTab, supActiveOrdersTitle, supAssignToDriver, supSelectDriver, supAssignSuccess, supSendInstruction, supInstructionTitle, supInstructionPlaceholder, supInstructionSent, supCurrentDriver, supNoDriver, supOnline, supOffline) في القسمين
- [x] اختبارات vitest: permissions.supervisor.test.ts (4 اختبارات) — الكل ناجح 100/100. ملاحظة: adminCreate يعيد { id, orderNumber }
- [ ] تحقق بصري: نافذة طلب جديد (Select مندوب + بطاقة بيانات العميل)، الإعدادات (قسم المستخدمين)، AdminDrivers (مفتاح مشرف)، DriverPortal (تبويب الإشراف — يتطلب منح سهيل/جاويد المنصب مؤقتاً أو الاكتفاء بلقطات الأقسام الإدارية)
- [ ] تنظيف بقايا الاختبارات من DB (الإبقاء: نبيل اليافعي، جاويد، سهيل احمد، admin) + checkpoint + تسليم
## نتائج التحقق البصري (جارٍ)
- بطاقة بيانات العميل عند اختيار نبيل اليافعي: تظهر الاسم +97333633794 + العنوان الكامل (الشقة 0، البناية 1968، الطريق 1328، المجمع 113، الحد) + "موقع العميل محدد على الخريطة" بعلامة خضراء ✓
- قسم "صلاحيات المستخدمين" في الإعدادات يعمل: زر إضافة مستخدم + قائمة المستخدمين مع أدوارهم (المدير العام/موظف) وصلاحياتهم ومفاتيح تفعيل وأزرار تعديل/حذف ✓ (القائمة تعرض حسابات اختبار كثيرة — ستُحذف في التنظيف)
- متبقٍ بصرياً: AdminDrivers (مفتاح مشرف) — ثم تنظيف DB وcheckpoint وتسليم
- نافذة طلب جديد: تبويبا عميل مسجل/جديد + Select "تعيين مندوب (اختياري)" placeholder "بدون تعيين — متاح لجميع المناديب" ظاهر ✓ — قائمة العملاء تعمل ونبيل اليافعي موجود (+97333633794)
- الاختبارات تركت 18 طلباً وعملاء/مناديب تجريبيين في DB — يجب تنظيفها قبل checkpoint (نفس سكربت التنظيف السابق: orders+notifications+ratings+orderReassignments+driver_location_history، عملاء عدا نبيل، مناديب عدا جاويد/سهيل احمد، admins عدا admin)
- متبقٍ بصرياً: اختيار نبيل → بطاقة بياناته، الإعدادات (قسم المستخدمين)، AdminDrivers (مفتاح مشرف أصفر)
