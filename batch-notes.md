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
- ✅ اكتملت الدفعة: إصلاح العدّاد بـ leftJoin+groupBy، 40/40 اختبار، checkpoint 45a28fb7 منشور.

## دفعة جديدة (26 يوليو ظهراً): سجل طلبات العميل + ترتيب/تصفية + نوع الاستلام + إصلاح خطأ الإرسال
### تشخيص بلاغ "يرجى إدخال اسم المستخدم وكلمة المرور" عند إرسال الطلب:
- المصدر: NewOrderForm في CustomerPortal.tsx (~سطر 800): يتحقق من products + pickupAddress>=5 + deliveryAddress>=5 ويعرض t("fillAllFields") التي نصها "يرجى إدخال اسم المستخدم وكلمة المرور" — رسالة غير مناسبة، والعميل غالباً ترك حقلي العنوان فارغين.
### التصميم المتفق عليه مع المستخدم:
- قائمة "طريقة الاستلام" في نموذج الطلب: توصيل الطلب (افتراضي) / استلام من المحل.
- عند التوصيل: العنوان يُبنى تلقائياً من بيانات العميل المسجلة (customerProfile) ويُعرض للتأكيد فقط — لا إدخال يدوي. عند الاستلام: لا عنوان.
- إزالة حقلي pickupAddress وdeliveryAddress اليدويين من النموذج، ورسالة تحقق جديدة للمنتجات فقط.
### الحالة:
- [x] schema: fulfillmentType enum(delivery,pickup) default delivery NOT NULL + مهاجرة 0005_gifted_surge.sql مطبقة على DB.
- [ ] الخادم orders.create: input جديد { token, products, notes?, fulfillmentType } — جلب العميل عبر db.getCustomerById(session.userId)، عند delivery: تحقق من اكتمال عنوانه (وإلا BAD_REQUEST "أكمل عنوانك من تبويب عنواني")، ابنِ deliveryAddress نصياً (flat،building،road،block،area،city) + deliveryLat/Lng من locationLat/Lng. pickupAddress = "المحل". عند pickup: deliveryAddress = "استلام من المحل". مرّر fulfillmentType لـ db.createOrder.
- [ ] db.ts: getOrdersByCustomerDetailed(customerId) — طلبات العميل مع اسم المندوب (leftJoin drivers) مرتبة تنازلياً.
- [ ] routers customersRouter: orders: adminSessionProcedure.input({customerId}).query — سجل مفصل.
- [ ] AdminCustomers.tsx: زر "سجل الطلبات" في نافذة التعديل يفتح Dialog ثانٍ (الجدول: رقم، حالة، منتجات، مندوب، فاتورة، طريقة دفع، نوع استلام، تاريخ) + Select ترتيب (newest/oldest/mostOrders/leastOrders) + Select تصفية (all/withOrders/withoutOrders) قبل الجدول.
- [ ] CustomerPortal NewOrderForm: Select fulfillmentType + بطاقة العنوان المسجل (customerProfile) عند delivery + إزالة الحقلين اليدويين + رسالة productsRequired.
- [ ] عرض نوع الاستلام: AdminOrders (تفاصيل)، DriverPortal (بطاقة الطلب)، سجل طلبات العميل، وTrackingCard.
- [ ] ترجمات: fulfillmentType/pickupFromStore/deliverOrder/registeredAddress/productsRequired/ordersHistory/sortBy/filterBy...
- [ ] اختبارات vitest (create مع pickup وdelivery والعنوان الناقص) + يدوي + checkpoint.
### ملاحظات تقنية:
- orders.create publicProcedure بtoken (سطر ~545 routers.ts). db.createOrder موجودة تقبل حقول الطلب.
- customerProfile موجود في authRouter يرجع العنوان الكامل + locationLat/Lng.
- db.getCustomerById موجودة (سطر 177 db.ts).
### تقدم (11:05):
- [x] الخادم: orders.create معدّل (fulfillmentType + عنوان تلقائي من بيانات العميل + إشعارات محدثة)
- [x] الخادم: customersRouter.orders + db.getOrdersByCustomerDetailed (leftJoin drivers)
- [x] AdminCustomers: Select ترتيب (newest/oldest/mostOrders/leastOrders) + Select تصفية (all/withOrders/withoutOrders) + عدّاد نتائج + زر "سجل الطلبات" في الجدول وداخل نافذة التعديل + Dialog سجل مفصل (CustomerOrdersHistory: حالة/نوع استلام/منتجات/مندوب/فاتورة/دفع/تواريخ/عنوان)
- [x] CustomerPortal NewOrderForm: Select طريقة الاستلام + بطاقة العنوان المسجل (customerProfile) + إزالة حقلي العنوان اليدويين + رسالة productsRequired — هذا يعالج بلاغ "يرجى إدخال اسم المستخدم وكلمة المرور"
- [x] الترجمات AR/EN مضافة (fulfillmentType, deliverOrder, pickupFromStore, registeredAddress, registeredAddressHint, completeAddressFirst, productsRequired)
- ملاحظة: مفاتيح EN أُضيفت قبل نهاية قسم en (بعد payUnspecified الإنجليزية) — تحقق من TS.
### المتبقي بعد ذلك:
- عرض نوع الاستلام في AdminOrders (تفاصيل الطلب) وDriverPortal وسجل طلبات العميل (myOrdersHistory في CustomerPortal) وTrackingCard.
- تحديث اختبار سابق إن كان يستدعي orders.create بحقول العناوين القديمة (ابحث في server/*.test.ts عن deliveryAddress).
- اختبارات vitest جديدة + يدوي + checkpoint.
### تقدم (11:12):
- [x] TSC=0، 45/45 اختبار ناجح (9 ملفات) — منها fulfillment.orders.test.ts الجديد (5 اختبارات: توصيل بعنوان تلقائي، pickup، رفض توصيل بلا عنوان، customers.orders للإدارة، رفض غير الإدارة)
- [x] الاختبارات القديمة حُدثت: أُزيلت pickupAddress/deliveryAddress من orders.create، وأُعيدت لاستدعاءات db.createOrder المباشرة في ratings tests
- بيانات اختبار يدوي: إدارة admin/admin123 (تحقق)، عميلة سارة الاختبار هاتف 33101234 pass test123456 على /customer
### المتبقي:
- اختبار يدوي متصفح: /customers (ترتيب+تصفية+سجل الطلبات)، /customer طلب جديد (Select نوع الاستلام + بطاقة العنوان)
- تحديث todo.md ثم checkpoint ثم التسليم
### نتائج الاختبار اليدوي (11:14):
- [x] /customer طلب جديد: Select طريقة الاستلام يعمل (توصيل/استلام من المحل)، بطاقة العنوان المسجل ظهرت "الشقة 33، البناية 150، الطريق 18، المجمع 319، الجفير، المنامة"، الإرسال نجح toast "تم إرسال طلبك بنجاح" — **خطأ "يرجى إدخال اسم المستخدم وكلمة المرور" لم يعد يظهر**
- [x] DB: ORD-MS1P86DL | delivery | شقة 33، مبنى 150... | lat=26.2285 lng=50.5857 | new ✓
- [x] سجل طلبات العميل السابق يعرض الفاتورة INV-2026-0099 وطريقة الدفع كاش، وTrackingCard يعرض "الاستلام من: المحل / التوصيل إلى: ..."
- [x] /customers: الترتيب "الأكثر طلبات" يعمل (أصحاب 2 طلبات أولاً، سارة 07711223344 ضمنهم)، عدّاد 160 عميل، الفلتر موجود
- المتبقي: فتح نافذة "سجل الطلبات" لعميل (سارة) للتحقق البصري، ثم إلغاء الطلب التجريبي ORD-MS1P86DL (id=150056) من حساب سارة أو تركه (سيظهر للإدارة كطلب جديد — الأفضل إلغاؤه عبر SQL: UPDATE orders SET status='cancelled' WHERE id=150056)، ثم todo.md → checkpoint → تسليم
### المتبقي بعد فحص العرض (11:16):
- AdminOrders.tsx: يجب إضافة شارة نوع الاستلام:
  * في بطاقة الطلب بالقائمة (حوالي السطر 139 حيث `📍 {order.deliveryAddress}`)
  * في نافذة التفاصيل (حوالي السطر 199-201 حيث بلوك `{t("deliveryAddress")}`)
  * استخدم: `order.fulfillmentType === "pickup" ? t("pickupFromStore") : t("deliveryOption")` — المفاتيح موجودة في translations.ts (تحقق: pickupFromStore/deliveryOption/fulfillmentMethod أُضيفت في هذه الدفعة)
- DriverPortal.tsx: إضافة شارة نوع الاستلام في بطاقة الطلب المتاح (حوالي 536-546) وفي "طلبي الحالي" (حوالي 598-608) قرب `{t("deliverTo")}`
- الخادم: listAll (db.ts) وgetAvailableOrders/driver myOrder يجب التأكد أنها ترجع fulfillmentType — تحقق: db.ts:291 موجود في getOrdersByCustomerDetailed فقط؛ افحص دوال listAllOrders وgetAvailableOrders وgetDriverCurrentOrder وأضف العمود إن ناقص (أو أنها تستخدم select() كامل فلا حاجة)
- بعدها: pnpm test (توثيق العدد) ثم todo.md ثم checkpoint ثم التسليم
- تذكير: الطلب التجريبي ORD-MS1P86DL أُلغي بالفعل عبر SQL ✓
### إنجاز نهائي (11:21):
- [x] شارة نوع الاستلام أُضيفت في AdminOrders (بطاقة القائمة + نافذة التفاصيل) وDriverPortal (الطلبات المتاحة + طلبي الحالي) — تحقق بصري بالمتصفح: شارة "توصيل الطلب" تظهر في كل بطاقات /orders
- [x] tsc نظيف + vitest: 9 ملفات، 45/45 اختبار ناجح (11:19)
- getAllOrders/getAvailableOrders/getActiveOrderByDriver تستخدم select() كامل فترجع fulfillmentType تلقائياً ✓
- المتبقي: checkpoint + تسليم
