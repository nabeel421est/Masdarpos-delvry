# ملاحظات دفعة العمل الحالية (تقرير الدفع + تعديل العنوان + الفاتورة في السجل)

## ما أُنجز حتى الآن
- server/db.ts: أُضيفت `updateCustomerAddress(id, data)` بعد updateCustomerPushToken، و`getPaymentReport()` بعد getOrderStats (تجميع الطلبات المسلّمة حسب الشهر YYYY-MM وطرق الدفع deferred/card/benefit/cash/unspecified + total، مرتبة تنازلياً).
- server/routers.ts:
  - ordersRouter: `paymentReport: adminSessionProcedure.query(() => db.getPaymentReport())` بعد stats.
  - authRouter (بعد customerLogout): `customerProfile` (query بtoken، يرجع id,name,phone,country,city,flat,building,road,block,area,locationLat,locationLng أو null) و`customerUpdateAddress` (mutation بtoken + الحقول التسعة، يتحقق من جلسة customer وexpiry).
- client/src/pages/AdminStats.tsx: قسم "تقرير طرق الدفع الشهري" مضاف آخر الصفحة: فلاتر سنة/شهر (Select، قيمة all)، جدول HTML بأعمدة الشهر/آجل/بطاقة/بنفت/كاش/غير محدد/الإجمالي + صف إجماليات، وزر تصدير CSV (BOM \uFEFF + blob download). يستخدم t("payDeferred") إلخ الموجودة مسبقاً.

## المتبقي
1. CustomerPortal.tsx (ملف 973 سطراً):
   - CustomerHome يبدأ عند السطر ~397، التبويبات (new/track) عند ~445-455، سجل الطلبات عند ~504-527 (يعرض orderNumber + createdAt + StatusBadge فقط).
   - إضافة: زر/تبويب "عنواني" أو Dialog لتعديل العنوان: يستخدم trpc.auth.customerProfile.useQuery({token}) للتعبئة المسبقة + trpc.auth.customerUpdateAddress.useMutation، بنفس نمط نموذج التسجيل (COUNTRIES + Popover/Command بحث الدولة + 5 خانات عنوان + LocationPicker بقيمة مبدئية من الملف الشخصي).
   - سجل الطلبات: للطلبات delivered عرض invoiceNumber وpaymentMethod (myHistory يرجع صفوف orders كاملة فتشمل الحقلين فعلاً — لا تعديل مطلوب بالخادم).
   - LocationPicker props: value ({lat,lng}|null), onChange, hint, className.
   - مفاتيح ترجمة موجودة: country, city, flat, building, road, block, area, detailedAddress, pickLocation, tapMapToPick, selectCountry, searchCountry, noCountryFound, countryRequired, cityRequired, addressFieldsRequired, locationRequired, payDeferred, payCard, payBenefit, payCash, invoiceNumber, paymentMethod.
   - يلزم إضافة مفاتيح جديدة في client/src/i18n/translations.ts: myAddress (عنواني/My Address), editAddress (تعديل العنوان/Edit Address), addressUpdated (تم تحديث العنوان بنجاح/Address updated), saveChanges (حفظ التغييرات/Save Changes) — أو نصوص inline حسب النمط السابق.
2. اختبارات vitest: ملف server/*.test.ts موجودة أنماطها (28 اختبار حالياً). إضافة اختبارات: paymentReport يتطلب admin، customerUpdateAddress يرفض بدون جلسة، getPaymentReport تجميع صحيح (mock db أو عبر إجراءات).
3. اختبار يدوي بالمتصفح: /stats (تسجيل دخول admin/admin123)، /customer (عميل تجريبي: هاتف 07711223344 غير معروف كلمة مروره — يمكن إنشاء عميل جديد أو استخدام السجل الحالي).
4. تحديث todo.md ثم webdev_save_checkpoint (auto-publish مفعّل).

## معلومات مشروع
- المسار: /home/ubuntu/delivery-admin، النشر: delivdash-fptcqsw5.manus.space، آخر checkpoint: cbb0f760.
- دخول الإدارة: admin/admin123. مندوب تجريبي: delvry1 (اسم جاويد).
- paymentMethod enum: deferred/card/benefit/cash. حالة الطلب: new/accepted/in_delivery/delivered/cancelled.

## نتائج التحقق (محدّث)
- pnpm test: 7 ملفات / 34 اختباراً كلها ناجحة (منها 6 اختبارات جديدة في address.paymentreport.test.ts). tsc نظيف.
- صفحة /stats بعد دخول admin: جدول "تقرير طرق الدفع الشهري" يعمل ويعرض يوليو 2026: آجل 0، بطاقة 1، بنفت 3، كاش 8، غير محدد 37، الإجمالي 49. الفلاتر (كل السنوات/كل الأشهر) وزر تصدير CSV ظاهرة.
- تصدير CSV يعمل: نُزّل payment-report-all.csv بمحتوى صحيح (BOM + رؤوس عربية + صف 2026-07).
- بوابة العميل: دخول سارة الاختبار (07711223344 / test123456 بعد إعادة تعيين كلمة المرور عبر سكربت مؤقت حُذف).
- سجل الطلبات يعرض: ORD-MS0YIAL1 تم التسليم + "رقم الفاتورة: INV-2026-0099" + "طريقة الدفع: كاش" ✓
- تبويب "عنواني" يعمل: يملأ المدينة/الشقة/البناية/الطريق/المجمع/المنطقة والموقع على الخريطة (26.2285, 50.5857) مسبقاً ✓
- مشكلة مكتشفة: زر الدولة يظهر "اختر الدولة" لأن بعض العملاء القدامى لديهم country بالاسم العربي ("البحرين") بينما COUNTRIES في client/src/lib/countries.ts تستخدم code مثل "BH". الحل: في EditAddressForm عند التهيئة، إن لم يوجد profile.country ككود، ابحث عنه كاسم عربي/إنجليزي وحوّله للكود (COUNTRIES.find(c=>c.code===v || c.ar===v || c.en===v)?.code ?? v).
- بعد الإصلاح: اختبار حفظ التعديلات في التبويب، ثم تحديث todo.md، ثم checkpoint واحد (auto-publish)، ثم رسالة النتيجة النهائية.

## بلاغ جديد (26 يوليو): "أيقونة تسجيل الدخول لا تظهر"
- لقطات dev لـ / و /driver و /customer: الأيقونات كلها تظهر سليمة (شعار الشاحنة/الدراجة/الحقيبة + أيقونات الحقول).
- الفرضيات المتبقية: (أ) المشكلة على الموقع المنشور delivdash-fptcqsw5.manus.space وليس dev، (ب) المستخدم يقصد favicon في تبويب المتصفح، (ج) المستخدم يقصد زر دخول في مكان آخر (مثلاً رابط "دخول الإدارة" الباهت في /customer).
- الخطوة التالية: فحص الموقع المنشور بالمتصفح، وفحص client/index.html للـ favicon.
- نتيجة البلاغ: كل الأيقونات تظهر سليمة على dev والإنتاج (فحصت / و /driver و /customer). أرسلت سؤال توضيح للمستخدم، فردّ بطلب ميزة جديدة (صفحة عملاء) — البلاغ معلّق بانتظار توضيح.

## دفعة جديدة (26 يوليو): صفحة إدارة العملاء في لوحة التحكم
### ما أُنجز (الخادم):
- db.ts: أضفت `listAllCustomers()` (كل الأعمدة + ordersCount عبر SQL subquery) و`adminUpdateCustomer(id, data)` (name/phone/country/city/flat/building/road/block/area/locationLat/locationLng/passwordHash). أضفت `sql` لاستيراد drizzle-orm في السطر الأول.
- routers.ts: حدّثت `customersRouter` (السطر ~730): `list` يستدعي db.listAllCustomers، وأضفت `update` (adminSessionProcedure) مع تحقق: العميل موجود، الهاتف غير مكرر (CONFLICT)، password اختياري (>=6 → bcrypt hash إلى passwordHash). lat/lng تُحوَّل String().
- TS نظيف (TS_OK).
### المتبقي:
1. صفحة client/src/pages/AdminCustomers.tsx: جدول عملاء (اسم، هاتف، دولة، مدينة، عنوان مجمّع، عدد طلبات، تاريخ تسجيل) + بحث + زر تعديل يفتح Dialog فيه: name, phone, country (Select بحث من COUNTRIES في @/lib/countries)، city، 5 خانات (flat/building/road/block/area)، LocationPicker (@/components/LocationPicker)، password اختياري. نمط الصفحة مطابق لـ AdminDrivers.tsx (useAdminAuth + AdminLayout + trpc.customers.list/update + toast + useLanguage t/dir/language).
- ملاحظة: customer.country مخزنة ككود (BH) للجدد وأسماء عربية للقدامى — استخدم نفس منطق التحويل الموجود في CustomerPortal EditAddressForm (يحول اسم عربي/إنجليزي إلى كود عند التهيئة).
2. App.tsx: إضافة Route path="/customers" component={AdminCustomers} (استيراد).
3. AdminLayout.tsx: navItems إضافة { path: "/customers", icon: Users, labelKey: "customers" } بعد drivers (أيقونة Users مستوردة مسبقاً).
4. i18n/translations.ts: التأكد من مفتاح "customers" موجود (غالباً موجود) + أي مفاتيح جديدة (editCustomer, customerUpdated, ordersCount...) — يمكن استخدام language === "ar" ? ... : ... المضمّن كما في AdminDrivers.
5. اختبار vitest جديد server/admin.customers.test.ts (نمط invoice.payment.test.ts): admin login → customers.list يرجع العميل → customers.update يعدل ويُتحقق من db → رفض هاتف مكرر.
6. اختبار يدوي متصفح: admin/admin123 على /customers، ثم checkpoint (auto-publish) وتحديث todo.md ورسالة نهائية.
### بيانات اختبار: admin/admin123 (إدارة)، عميلة سارة الاختبار 07711223344 / test123456 (id=90001).
### تقدم (10:36):
- صفحة /customers تعمل: جدول، بحث، ترجمة، رابط خرائط. الاختبارات 40/40 ناجحة، TS نظيف.
- 🐞 خلل مكتشف: عمود "الطلبات" يعرض 14 لكل العملاء — الـ subquery في listAllCustomers خاطئ (drizzle يحقن パパparams بشكل خاطئ مع ${customers.id} داخل sql``). الحل: استخدام leftJoin + groupBy أو sql`(SELECT COUNT(*) FROM orders o WHERE o.customer_id = customers.id)` بأسماء أعمدة خام.
- بعد الإصلاح: تحقق يدوي من نافذة التعديل (فتح تعديل عميل، تغيير مدينة وحفظ) ثم checkpoint.
