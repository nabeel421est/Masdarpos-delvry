# دفعة: صفحة المشرف بلوحة الإدارة + نطاق الإشراف الجغرافي

## الطلبان
1. صفحة مخصصة لمشرف المناديب داخل لوحة الإدارة: خريطة + قائمة تفصيلية للطلبات النشطة وحالة المناديب لتسهيل التوجيه.
2. خيار تقييد صلاحيات المشرف بمنطقة جغرافية محددة — تظهر له فقط الطلبات والمناديب ضمن نطاقه.

## خلاصة الفحص البنيوي
- drivers: فيه isSupervisor (bool), city, branchId, currentLat/Lng. لا يوجد عمود منطقة إشراف.
- customers: فيه area, city, locationLat/Lng.
- supervisorRouter (routers.ts ~509-568): me / activeOrders / availableDrivers / assignOrder / sendInstruction — كلها publicProcedure بتوكن مندوب + requireSupervisor(token).
- setDriverSupervisor(id, isSupervisor) في db.ts؛ مفتاح المشرف في AdminDrivers.tsx.
- AdminLayout: navItems مع فلترة بالصلاحيات (permissions) + superadmin يرى الكل.
- صفحة الخريطة الموجودة AdminMap.tsx تستخدم MapView (components/Map.tsx).

## التصميم المعتمد
- schema: عمود supervisorArea varchar(100) NULL في drivers — اسم منطقة نصي يطابق حقل customers.area (مطابقة جزئية غير حساسة لحالة الأحرف). NULL = إشراف عام على الكل.
- setSupervisor يقبل supervisorArea اختيارياً + إجراء drivers.setSupervisorArea منفصل.
- فلترة في supervisorRouter: إذا كان للمشرف supervisorArea:
  - activeOrders: فقط طلبات عملاء منطقتهم (customer.area/city يحوي supervisorArea) أو المعينة لمناديب منطقته.
  - availableDrivers: فقط مناديب city/supervisorArea مطابقة أو مناديب بلا منطقة NO ⇒ القرار: مندوب يعتبر ضمن المنطقة إذا driver.city يطابق أو driver.supervisorArea يطابق؛ إن لم تكن له منطقة محددة يُعرض (حتى لا يُحجب الجميع).
- صفحة الإدارة الجديدة: client/src/pages/AdminSupervision.tsx على مسار /supervision — تستخدم جلسة الإدارة (adminSessionProcedure) بإجراءات إدارية جديدة supervision.* (وليس توكن مندوب):
  - supervision.overview: الطلبات النشطة + المناديب مع حالاتهم ومواقعهم.
  - إعادة استخدام orders.assignDriver الموجود للتعيين + notifications للإرسال ⇒ سنضيف admin sendInstruction (adminSessionProcedure).
- الصفحة: تبويب قائمة (جدول طلبات نشطة + عمود منطقة + تعيين مندوب + إرسال تعليمات) وتبويب خريطة (مناديب متصلون + عملاء الطلبات النشطة).
- AdminDrivers: عند تفعيل مفتاح المشرف يظهر حقل اختياري "منطقة الإشراف" (نص) مع حفظ.
- بوابة المندوب المشرف: تُفلتر تلقائياً بالخادم (activeOrders/availableDrivers) حسب supervisorArea.

## الحالة
- [x] الفحص والتصميم
- [x] المرحلة 2 خادم: supervisorArea في schema + migration مطبق + setDriverSupervisorArea في db.ts + drivers.setSupervisorArea + فلترة activeOrders/availableDrivers بـ areaMatches + supervisor.me يرجع supervisorArea + supervisor.adminOverview (جلسة إدارة، input اختياري area، يرجع {orders, drivers}) + supervisor.adminSendInstruction
- [x] AdminDrivers.tsx: حقل منطقة الإشراف مع طفرة setSupervisorArea (areaDrafts state)
- [ ] مفاتيح ترجمة ناقصة (TSC يفشل): supervisorAreaSaved, supervisorAreaLabel, supervisorAreaPlaceholder, supervisorAreaHint — يجب إضافتها في قسمي ar/en في client/src/i18n/translations.ts (ابحث عن supervisorGranted)
- [ ] المرحلة 3: صفحة /supervision + حقل المنطقة في AdminDrivers
  - AdminSupervision.tsx جديدة على مسار /supervision في App.tsx + navItems في AdminLayout (أيقونة ShieldCheck, labelKey supervision) — ملاحظة: AdminLayout يفلتر بالصلاحيات pathToPermission("supervision")
  - تستخدم trpc.supervisor.adminOverview مع فلتر منطقة اختياري + تبويبا قائمة/خريطة (MapView من components/Map.tsx كما في AdminMap)
  - تعيين مندوب: trpc.orders (نفس طفرة التعيين في AdminOrders — assignDriver) + تعليمات: supervisor.adminSendInstruction
- [ ] المرحلة 4: اختبارات + تحقق + checkpoint

## معلومات مفيدة
- الطلبات النشطة = حالة ليست delivered/cancelled. حالات: new/accepted/in_delivery(؟) — راجع shared/const.ts
- عمود المنطقة للعميل: customers.area + city. مواقع: locationLat/Lng (string decimal → Number()).
- drivers: currentLat/Lng، isOnline، isAvailable، city، supervisorArea.
