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

## الإصلاح النهائي لخريطة العنوان المخصص (26 يوليو 12:44) — تم ✔
- السبب: MapView يتهيأ مرة واحدة عند mount؛ عند ظهور الخريطة داخل قسم شرطي (checkbox العنوان المخصص) تكون إسقاطات الخريطة غير مضبوطة فلا تُسجَّل النقرات.
- الحل: (1) LocationPicker: بعد onMapReady استدعاء google.maps.event.trigger(map,'resize') + setCenter داخل setTimeout(0)، (2) NewOrderForm: key فريد للـ LocationPicker يعتمد على fulfillmentType/useCustom لإعادة التهيئة عند التبديل.
- التحقق يدوياً: النقر سجّل 26.228500, 50.585657 وظهر marker، أُرسل طلب ORD-MS1SICQ7 بنجاح بعنوان "شقة 5، مبنى 20، طريق 10، مجمع 111، السيف، المنامة" مع الإحداثيات، وعنوان العميلة الأساسي (شقة 33 الجفير) لم يتغير — ثم أُلغي الطلب التجريبي.
- pnpm test: 55/55 ناجح. جاهز للـ checkpoint.

## دفعة (26 يوليو عصراً): إشعارات فورية + أرشيف + بيانات مندوب موسعة + نغمات + تتبع حي
### أُنجز:
- إشعارات العميل الفورية: hook في CustomerHome (CustomerPortal.tsx) يرصد تغير حالة activeOrder ويعرض toast + صوت. مفتاح كتم بجانب LanguageSwitcher، localStorage: customer_notification_sound. عند اختفاء activeOrder يفحص myHistory: delivered → toast نجاح، cancelled → toast خطأ.
- orders.archive procedure (adminSessionProcedure، routers.ts ~451) + db.getOrdersArchive (db.ts ~331) بفلاتر from/to/driverId/status/fulfillmentType، leftJoin drivers+customers.
- AdminArchive.tsx كاملة: فلاتر + جدول + تصدير xlsx (dynamic import "xlsx" v0.18.5). مسار /archive في App.tsx + رابط AdminLayout (أيقونة Archive، labelKey: ordersArchive).
- ترجمات جديدة AR/EN: ordersArchive, archiveDesc, dateFrom, dateTo, allDrivers, allTypes, exportExcel, resultsCount, clearFilters, noArchiveResults, orderDate, deliveredDate, orderStatusUpdated, orderAcceptedNotif, orderInDeliveryNotif, orderDeliveredNotif, orderCancelledNotif.
- schema: drivers.country + drivers.city (varchar100) + ALTER TABLE نُفذ.
- routers: drivers.create/update يقبلان country/city اختياريين.
- AdminDrivers.tsx: CountrySelect (COUNTRIES من @/lib/countries)، حقلا دولة/مدينة بنموذجي الإضافة/التعديل، عرضهما بالبطاقة، زر MapPin يفتح Dialog خريطة موقع المندوب (LocationPicker readOnly، currentLat/currentLng + lastLocationUpdate).
- DriverPortal.tsx: نغمة جرس مرتفعة جديدة (3 ضربات triangle بتوافقيات 1568/2349/3136 Hz).
- tsc نظيف حتى الآن.
### متبقٍ:
1. بوابة المندوب: بطاقة عنوان/موقع المحل (trpc.settings.storeInfo publicProcedure جاهز — نمط العرض موجود بCustomerPortal ~920-1070: عنوان + LocationPicker readOnly + رابط اتجاهات جوجل).
2. بوابة العميل: نغمة قبول مميزة (طبقة أصوات مختلفة حسب الحالة) + إشعار "طلبك على وشك الوصول" عند in_delivery + خريطة تتبع حي للمندوب في TrackingCard (customerActiveOrder يرجع driverLat/driverLng بالفعل — routers ~781-802؛ refetchInterval موجود).
3. اختبارات vitest: orders.archive (admin only + فلاتر) + drivers create/update بcountry/city. ثم pnpm test + tsc + اختبار متصفح + checkpoint واحد.

### اكتمل كل المتبقي (13:25):
- بطاقة المحل ببوابة المندوب: Store قابلة للطي + LocationPicker readOnly + openInMaps.
- نغمات مميزة بالعميل: playAcceptedSound (C5-E5-G5)، playArrivingSound (B5/E6 مكررة)، playDeliveredSound (هابطة). نص orderInDeliveryNotif أصبح "على وشك الوصول + تابع الخريطة".
- DriverLiveMap في TrackingCard: تظهر عند in_delivery مع driverLat/Lng، marker 🛵 يتحدث مع polling 10s + 🏠 للعميل + fitBounds + المسافة منك (مفاتيح driverLiveLocation/distanceFromYou).
- server/archive.driverinfo.test.ts: 6 اختبارات (حماية admin، بنية الأرشيف، فلتر حالة، فلتر تاريخ، country/city إنشاء+تحديث، فلتر مندوب).
- vitest.config.ts: testTimeout 20s + hookTimeout 60s (كان فشل عابر بمهلة 5s تحت التوازي).
- الاختبارات: 61/61 ناجحة. tsc نظيف. تصدير إكسيل مجرَّب فعلياً: orders-archive-2026-07-26.xlsx (204 صف × 13 عمود بعناوين عربية).
- checkpoint 9821c546 نُشر. دومين الإنتاج: delivdash-fptcqsw5.manus.space

## دفعة جديدة (26 يوليو ~13:30): مسار طريق فعلي + توفر المندوب + موقع تلقائي
### المطلوب:
1. DirectionsService في DriverLiveMap (CustomerPortal.tsx، دالة DriverLiveMap قبل TrackingCard): رسم المسار + ETA (duration.text) + مسافة الطريق. تحديث المسار مع كل تغير موقع المندوب (polling 10s).
2. حقل isAvailable بجدول drivers + إجراء toggle + أيقونة خضراء/حمراء ببوابة المندوب + عرضها بصفحة المناديب بالإدارة. غير المتاح لا يرى/يقبل طلبات متاحة.
3. مشاركة الموقع تلقائياً عند دخول المندوب (DriverHome فيه GPS watch + زر shareLocation — يجب بدء watch تلقائياً في useEffect).
4. التحقق من ميزة 10 طلبات متزامنة (منفذة: drivers.myActiveOrders + حد < 10).
### حقائق مفيدة:
- MapView بcomponents/Map.tsx (proxy auth)؛ DriverLiveMap تستخدم onMapReady + AdvancedMarkerElement.
- بوابة المندوب: DriverPortal.tsx، فيها myPos/GPS watch، نغمة جرس، بطاقة المحل storeInfo.
- صفحة الإدارة: AdminDrivers.tsx (بطاقات مندوبين + CountrySelect + خريطة تواجد).
- بيانات اختبار: admin/admin123، مندوب delvry1/driver123 (تحقق)، عميلة 07711223344/test123456.
- الاختبارات: 61 اختبار بـ11 ملف، نمط admin ctx: AdminToken بheaders.authorization (انظر admin.customers.test.ts).

### حالة التنفيذ (14:00):
- [تم] DirectionsService في DriverLiveMap: مسار أزرق سماوي + ETA (etaLabel) + مسافة الطريق، مع تجاهل إعادة الطلب إن تحرك المندوب < 30م. مفاتيح etaLabel/availableStatus/unavailableStatus/availabilityHint/nowAvailable/nowUnavailable/unavailableOrdersHidden/locationAutoShared مضافة AR/EN.
- [تم] schema: isAvailable boolean default true بجدول drivers + ALTER TABLE مطبق.
- [تم] routers: drivers.toggleAvailability + drivers.myProfile (token) + orders.available يرجع [] لغير المتاح + driverAccept يرفض FORBIDDEN لغير المتاح.
- [تم] DriverPortal: gpsOn=true تلقائياً، أيقونة نقطة خضراء/حمراء نابضة بالرأس + شريط توفر ببطاقة + رسالة حمراء بتبويب الطلبات المتاحة عند عدم التوفر.
- [تم] AdminDrivers: شارة متاح/غير متاح (أخضر/أحمر) + نقطة الصورة تعكس isAvailable، شارة isActive أصبحت "مفعّل/معطّل" بلون سماوي.
- [متبقٍ] اختبارات vitest (availability.test.ts) + pnpm test + اختبار متصفح + checkpoint.
- نمط اختبار جلسة مندوب: db.createSession(token, "driver", driverId) ثم استدعاء عبر input token (إجراءات المندوب publicProcedure بtoken).
### حقائق:
- auth.driverLogin يرجع {id,name,phone,username} فقط.
- DriverHome: myPos/mapRef/GPS watch جاهزة، بطاقات الطلبات تعرض خريطة بمسافة (~663-715). TabsContent available/current.
- بيانات اختبار: admin/admin123، مندوب delvry1، عميلة سارة 07711223344/test123456.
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

---
# دفعة جديدة (26 يوليو ~11:30): عنوان المحل + رسم بياني + عنوان مخصص + حذف عميل/مندوب

## المطلوب (5 ميزات):
1. عند "استلام من المحل": عرض عنوان المحل وموقعه على خريطة للعميل
2. رسم بياني بالإحصائيات: نسبة توصيل مقابل استلام من المحل شهرياً
3. عند "توصيل": خيار تعديل عنوان التوصيل لهذا الطلب فقط (دون تغيير الأساسي)
4. أيقونة حذف عميل في صفحة العملاء (مع AlertDialog)
5. أيقونة حذف مندوب في صفحة المندوبين (مع AlertDialog)

## ما أُنجز حتى الآن (خادم):
- [x] schema: جدول appSettings (settingKey unique, settingValue text) + migration 0006 مطبّقة على DB
- [x] db.ts: getAppSetting/setAppSetting، getFulfillmentReport (شهري delivery/pickup/total بدون الملغاة)، customerHasActiveOrder/deleteCustomerById، driverHasActiveOrder/deleteDriverById (+inArray import)
- [x] routers.ts: ordersRouter.fulfillmentReport (adminSession)؛ orders.create يقبل customAddress اختياري (خانات+lat/lng للطلب فقط) ويقرأ store_info من الإعدادات لتسجيل pickupAddress/pickupLat/pickupLng

## المتبقي:
- [ ] routers.ts: settings router — إجراء عام getStoreInfo (للعميل) + إداري setStoreInfo (JSON: {address, lat, lng})
- [ ] الإدارة: صفحة/قسم الإعدادات — نموذج بيانات المحل (عنوان + LocationPicker خريطة)
- [ ] الإدارة: AdminStats — رسم بياني (recharts موجود بالقالب عبر chart.tsx) توصيل مقابل استلام شهرياً من fulfillmentReport
- [ ] الإدارة: AdminCustomers أيقونة حذف + AlertDialog → customers.delete (منع لو طلب نشط)
- [ ] الإدارة: AdminDrivers أيقونة حذف + AlertDialog → drivers.delete (منع لو طلب نشط)
- [ ] routers: customers.delete وdrivers.delete (adminSession/adminSessionProcedure)
- [ ] بوابة العميل NewOrderForm: عند pickup اعرض عنوان المحل + خريطة MapView من getStoreInfo؛ عند delivery خيار Switch "توصيل لعنوان آخر لهذا الطلب" يفتح خانات + LocationPicker ويرسل customAddress
- [ ] ترجمات AR/EN، اختبارات vitest، اختبار متصفح، checkpoint

## معلومات مهمة:
- بيانات دخول إدارة (متصفح): admin/admin123 على /  — عميلة تجريبية: هاتف 07711223344 كلمة مرور test123456 على /customer
- صفحات: AdminCustomers.tsx، AdminDrivers.tsx، AdminStats.tsx، AdminSettings موجودة؟ تحقق: صفحة /settings موجودة بالقائمة الجانبية
- LocationPicker مكوّن موجود (مستخدم في AdminCustomers وCustomerPortal)
- session admin في الاختبارات: db.createSession + header AdminToken (انظر admin.customers.test.ts)

## تقدم (11:40) — طلب جديد أُضيف: المندوب يقبل حتى 10 طلبات متزامنة
### حالة الخادم (مكتمل):
- [x] settingsRouter (storeInfo عام + setStoreInfo إداري) — routers.ts:861، مسجل في appRouter:982
- [x] customers.delete (routers.ts:835) وdrivers.delete (routers.ts:380) مع منع الحذف عند طلب نشط
- [x] db.getActiveOrdersByDriver (جمع) — db.ts:356
- [x] driverAccept: يسمح حتى 10 طلبات نشطة + قفل حصري (يرفض إن الطلب لم يعد new أو له driverId)
- [x] orders.myActiveOrders (قائمة مع بيانات العميل) أُضيف بعد myActiveOrder (أبقيت القديم للتوافق)
- [x] AdminSettings.tsx: قسم بيانات المحل (address + LocationPicker) يستخدم trpc.settings.storeInfo/setStoreInfo
- [x] AdminStats.tsx: رسم أعمدة شهري (delivery/pickup) + دائرة نسبة، من trpc.orders.fulfillmentReport
- [x] ترجمات AR/EN كاملة (storeInfo*, useCustomAddress*, deleteCustomer*, deleteDriver*, fulfillmentChart*, deliveryOrders, pickupOrders, confirmDelete, saving)
### المتبقي (واجهات):
1. AdminCustomers.tsx: زر حذف (Trash2 أحمر) بجانب "سجل الطلبات" (سطر ~294-305) + AlertDialog تأكيد → trpc.customers.delete + invalidate. استورد AlertDialog من ui وTrash2.
2. AdminDrivers.tsx: نفس النمط → trpc.drivers.delete.
3. DriverPortal.tsx (786 سطراً): تبويب current يستخدم myActiveOrder (سطر 227) وTabsContent current عند 573-699 يعرض طلباً واحداً (myOrder). التحويل: استعلام myActiveOrders (قائمة)، والتبويب يعرض بطاقات متعددة عبر map (استخرج JSX البطاقة 573-699 إلى مكوّن/دالة). عدّاد التبويب: عدد الطلبات النشطة. invalidate عند 312/324 حدّثها إلى myActiveOrders أيضاً. الطلبات المتاحة تبقى ظاهرة دائماً (لم تعد مخفية عند وجود طلب نشط، إن كان هناك إخفاء).
4. CustomerPortal NewOrderForm: (أ) عند pickup: بطاقة عنوان المحل + MapView ثابتة من trpc.settings.storeInfo (إن null اعرض storeInfoNotSet). (ب) عند delivery: Checkbox/Switch useCustomAddress يفتح 5 خانات + city + LocationPicker ويرسل customAddress {flat,building,road,block,area,city,lat,lng} إلى orders.create (الخادم يدعمها مسبقاً).
5. اختبارات vitest: store settings (set/get)، حذف عميل/مندوب (نجاح + منع بطلب نشط)، driverAccept حد 10 وقفل حصري، create بcustomAddress. أنماط الجلسات في admin.customers.test.ts وfulfillment.orders.test.ts.
6. يدوي متصفح ثم todo.md ثم checkpoint واحد ثم تسليم.
### ملاحظة orders.create: يقبل customAddress اختياري ويقرأ store_info لpickupAddress (منفذ مسبقاً حسب الملاحظات أعلاه — تحقق سريعاً قبل الاختبار).
### تنبيه (11:42): المرحلة 2 اكتملت للإعدادات والرسم البياني فقط؛ أزرار الحذف في AdminCustomers/AdminDrivers لم تُنجز بعد — تُنفذ الآن مع مرحلة المندوب.

## تقدم (11:45):
- [x] AdminCustomers: زر Trash2 أحمر بجانب سجل الطلبات + AlertDialog تأكيد + deleteMutation (trpc.customers.delete) ✓ tsc نظيف
- [x] AdminDrivers: زر Trash2 + AlertDialog + trpc.drivers.delete ✓ tsc نظيف
- [x] DriverPortal (جزء المنطق): myActiveOrders قائمة، actionOrderId/mapOrderId state، myOrder = المحدد أو الأول، actionOrder للنوافذ، mutations محدثة، handleStart/Confirm يستخدمان actionOrder
### المتبقي في DriverPortal (JSX):
- تبويب current (سطر ~573-699): حالياً يعرض بطاقة myOrder واحدة. حوّله إلى myOrders.map() مع بطاقات متعددة؛ الخريطة تبقى للطلب المحدد فقط (mapOrderId===order.id أو الأول) لتفادي تعدد الخرائط؛ أزرار "بدء التوصيل"/"تم التسليم" داخل كل بطاقة يجب أن تستدعي setActionOrderId(order.id) قبل فتح النافذة
- عدّاد تبويب myOrder: أضف Badge بعدد myOrders.length
- زر القبول في الطلبات المتاحة: disabled كان !!myOrder → غيّره إلى (myOrders?.length ?? 0) >= 10
- خطأ esbuild القديم في اللوج (db.ts:370) قديم ومُصلح — tsc نظيف والخادم أعيد تشغيله
### بعدها: CustomerPortal (pickup: عنوان محل + خريطة من settings.storeInfo؛ delivery: خيار عنوان مخصص) ثم اختبارات vitest ثم يدوي ثم todo ثم checkpoint واحد

## تقدم (11:50) — اكتملت جميع الواجهات:
- [x] DriverPortal JSX: تبويب current يعرض myOrders.map() ببطاقات متعددة، Badge بعدد الطلبات في التبويب، خريطة للطلب المحدد فقط + زر "عرض الخريطة لهذا الطلب" للبقية، أزرار الحالة تستدعي setActionOrderId(order.id)، زر القبول disabled عند >=10
- [x] CustomerPortal NewOrderForm: عند pickup يعرض عنوان المحل + خريطة readOnly + زر فتح في الخرائط (من trpc.settings.storeInfo)؛ عند delivery خيار checkbox "توصيل إلى عنوان آخر لهذا الطلب فقط" مع 6 حقول + LocationPicker، يرسل customAddress للخادم
- [x] LocationPicker: خاصية readOnly جديدة
- TypeScript نظيف (TSC_OK)
### المتبقي: اختبارات vitest جديدة (storeInfo/fulfillmentReport/delete/customAddress/10 طلبات) → pnpm test → اختبار يدوي متصفح → تحديث todo → checkpoint

## تقدم (11:54):
- [x] ملف اختبار جديد server/store.delete.multiorder.test.ts — 10 اختبارات (setStoreInfo/storeInfo عام، pickupAddress من إعدادات المحل، customAddress لا يغيّر العنوان الأساسي، رفض عنوان مخصص فارغ، orders.fulfillmentReport إداري فقط، مندوب يقبل طلبين وmyActiveOrders قائمة، حذف عميل/مندوب { id } إداري فقط)
- [x] pnpm test: 55/55 ناجح (10 ملفات)
- ملاحظات API: الحذف input هو { id }، تحديث المحل settings.setStoreInfo، التقرير orders.fulfillmentReport
### المتبقي: اختبار يدوي متصفح (إعدادات المحل بالإدارة + رسم بياني بالإحصائيات + زر حذف + بوابة عميل pickup/عنوان مخصص + مندوب متعدد طلبات) → تحديث todo → checkpoint واحد → تسليم

## اختبار يدوي (11:55):
- [x] /settings: قسم "بيانات المحل" يظهر مع حقل العنوان (كان معبأ "مجمع 333.." من اختبار vitest) وخريطة تفاعلية وزر "حفظ بيانات المحل" — أدخلت "المحل الرئيسي - مجمع 333، طريق 12، المنامة، البحرين" وسأنقر حفظ (زر index 38)
- بيانات دخول الاختبار: إدارة عبر جلسة متصفح محفوظة؛ عميلة سارة الاختبار هاتف 0790xxxx كلمة مرور test123456 على /customer؛ مندوب delvry1 على /driver
### المتبقي يدوياً: نقر حفظ المحل → /stats رسم بياني توصيل/استلام → /customers زر حذف (فقط تحقق بصري، لا حذف فعلي) → /customer طلب جديد pickup (عنوان المحل+خريطة) وdelivery مع عنوان مخصص → /driver تعدد الطلبات → todo → checkpoint

## نتائج (11:56):
- [x] حفظ بيانات المحل: toast "تم حفظ بيانات المحل بنجاح" ✓
- [x] /stats: قسم "التوصيل مقابل الاستلام من المحل" يظهر رسم أعمدة (يوليو 2026) + رسم دائري "نسبة التوصيل مقابل الاستلام" (توصيل 100%) ✓
### المتبقي: /customer طلب pickup (عنوان محل+خريطة) + delivery عنوان مخصص → /driver تعدد طلبات → /customers زر حذف بصري → todo → checkpoint

## نتائج (11:57) بوابة العميل:
- [x] تبويب "طلب جديد": قائمة طريقة الاستلام تعمل (توصيل الطلب / استلام من المحل) ✓
- [x] وضع التوصيل: بطاقة "عنوان التوصيل (من بياناتك المسجلة)" تعرض العنوان الكامل + checkbox "توصيل إلى عنوان آخر لهذا الطلب فقط" ✓
- جارٍ: اختيار "استلام من المحل" من القائمة المفتوحة (option index 3) للتحقق من ظهور عنوان المحل والخريطة
- ملاحظة: سجل طلبات سارة يعرض الفاتورة INV-2026-0099 وطريقة الدفع كاش ✓
- [x] وضع "استلام من المحل": بطاقة "عنوان الاستلام من المحل" تعرض العنوان المحفوظ + خريطة موقع المحل (readOnly) + زر "فتح في خرائط جوجل" ✓
### التالي: اختبار checkbox العنوان المخصص (delivery) وإرسال طلب به → /driver تعدد طلبات → /customers زر حذف بصري → todo → checkpoint

## نتائج (12:37):
- [x] checkbox "توصيل إلى عنوان آخر لهذا الطلب فقط" يعمل: يعرض 6 حقول (شقة/بناية/طريق/مجمع/منطقة/مدينة) + خريطة لاختيار الموقع + نص "لن يتغير عنوانك الأساسي المسجل" ✓
- التالي: ملء الحقول (شقة 5، بناية 20، طريق 10، مجمع 111، السيف، المنامة) + منتجات "كيك اختبار عنوان مخصص" وإرسال ثم التحقق من DB أن العنوان في الطلب مخصص وعنوان العميلة الأساسي لم يتغير (شقة 33 الجفير)، ثم إلغاء الطلب التجريبي

## نتائج (12:38):
- ملأت الحقول الستة + المنتجات ✓، لكن النقر على خريطة العنوان المخصص (نقرتين على إحداثيات مختلفة) لم يُسجل موقعاً — عند الإرسال ظهر توست "يرجى إدخال تفاصيل العنوان المخصص وتحديد الموقع على الخريطة"
- محتمل: الخريطة لم تربط حدث النقر (LocationPicker داخل NewOrderForm عند تفعيل checkbox) أو النقرة صادفت عنصر tile فوق الخريطة. يجب فحص استخدام LocationPicker في NewOrderForm بـ CustomerPortal.tsx (prop onLocationChange/onChange? readOnly خطأً؟)

## دفعة (26 يوليو مساءً): سجل التحويلات + تنبيه تأخر البدء + إشعار العميل بالتحويل
### أُنجز (الخادم):
- schema: جدول orderReassignments (orderId, fromDriverId, toDriverId, reassignedBy, createdAt) + CREATE TABLE مطبق.
- db.ts: logOrderReassignment، getOrderReassignments (مع أسماء المناديب)، getDelayedAcceptedOrders(delayMinutes=15).
- routers.ts: reassign يسجل التحويل + إشعار للعميل (targetType customer، عنوان "تغيير مندوب التوصيل" يتضمن اسم المندوب الجديد)؛ إجراءان جديدان adminSessionProcedure: orders.reassignmentHistory({orderId}) وorders.delayedOrders({minutes?}).
- tsc نظيف.
### المتبقي:
1. AdminOrders.tsx: قسم سجل التحويلات في Dialog تفاصيل الطلب (Dialog يبدأ ~178، selectedOrder ~40) — query reassignmentHistory enabled عند فتح طلب.
2. AdminOrders.tsx: تنبيه الطلبات المتأخرة >15د — polling delayedOrders (refetchInterval 60s) + شريط تحذير أعلى الصفحة + شارة "متأخر" على بطاقات الطلبات المتأخرة.
3. CustomerPortal.tsx: في hook رصد الحالة الموجود (CustomerHome، يرصد activeOrder) أضف رصد تغير driverId مع بقاء الحالة نشطة → toast + نغمة "تغيّر مندوب التوصيل: {driverName}". تحقق أن customerActiveOrder يرجع driverName/driverId (يرجعها). الخريطة DriverLiveMap تقرأ driverLat/Lng من نفس polling فتتحدث تلقائياً.
4. ترجمات AR/EN: transferHistory، transferredFrom/To، delayedOrdersAlert، delayedBadge، driverChangedNotif...
5. اختبارات vitest: reassign يسجل في السجل وreassignmentHistory يرجعها؛ delayedOrders يرجع المتأخر فقط.
6. todo.md → checkpoint → رسالة نهائية.
### بيانات اختبار: admin/admin123، مناديب: جاويد (delvry1)، مندوب فاتورة 077921.

### تحقق يدوي (دفعة السجل/التأخر/إشعار التحويل):
- تنبيه الطلبات المتأخرة يظهر أعلى /orders: "طلبات متأخرة... (1) — ORD-DELAY-TEST — المندوب — منذ 25 دقيقة" ✓
- شارة "متأخر" حمراء نابضة على بطاقة ORD-DELAY-TEST ✓
- الاختبارات: 73/73 ناجحة (reassign.test.ts موسّع: سجل تحويلات، إشعار عميل×2، delayedOrders قبل/بعد/تنظيف) ✓
- المتبقي: فتح تفاصيل طلب فيه تحويلات للتحقق من قسم "سجل تحويلات الطلب" بصرياً (طلب ORD-RSG-674396 ملغى لكن السجل يظهر بغض النظر عن الحالة)، حذف ORD-DELAY-TEST، ثم todo.md → checkpoint → رسالة نهائية.
- ORD-DELAY-TEST id=150223 (حذف/إلغاء بعد الفحص: UPDATE orders SET status='cancelled' WHERE orderNumber='ORD-DELAY-TEST')

## دفعة: مدة التأخر القابلة للتعديل + إشعارات صوتية منبثقة للإدارة (قيد التنفيذ)
### منجز:
- server/routers.ts: settings.delayThreshold (query) + settings.setDelayThreshold (mutation, 1-180) — تخزين في app_settings بمفتاح delay_threshold_minutes
- server/routers.ts: orders.delayedOrders أصبح يرجع { thresholdMinutes, orders } ويقرأ المدة من الإعدادات إذا لم تمرر minutes
- AdminOrders.tsx: يستخدم delayedData?.orders و thresholdMinutes، النص عبر delayedOrdersAlertDynamic مع .replace("{minutes}", ...)
- translations.ts: مفاتيح جديدة AR/EN: delayedOrdersAlertDynamic, delayThresholdTitle/Desc/Label/Saved/Invalid, delayedOrderToast, viewOrders
- AdminSettings.tsx: بطاقة DelayThresholdCard (أيقونة Timer) — حقل رقم 1-180 + حفظ
### متبقٍ:
- [مرحلة 2] hook إشعار صوتي منبثق في AdminLayout.tsx: استعلام trpc.orders.delayedOrders كل 60 ثانية، عند ظهور طلب متأخر جديد (id غير مُنبَّه عنه سابقاً — ref Set) => toast.error مع delayedOrderToast + نغمة تحذير (Web Audio مثل NotificationBell playNotificationSound لكن بنمط تحذيري) مع احترام localStorage notification_sound !== "off"
- ملاحظة: AdminLayout يُستخدم في كل صفحات الإدارة => الإشعار يعمل في كل اللوحة. زر "عرض الطلبات" في التوست => navigate /orders
- اختبار reassign.test.ts سطر 175/188/196 يستدعي delayedOrders({minutes:15}) => يجب تحديث التوقعات للبنية الجديدة {thresholdMinutes, orders}
- اختبارات جديدة: settings.delayThreshold get/set + رفض قيم خارج النطاق + delayedOrders يعتمد الإعداد
- tsc + pnpm test + اختبار يدوي (الإعدادات + توست التأخر) + checkpoint + تعليم todo.md

## دفعة: الفروع + ربط المندوب بالفرع + تقارير الطلبات النشطة (بدأت)
- schema: جدول branches (name,address,lat,lng,phone,isMain) + drivers.branchId — أُنشئا في DB ✓
- ترحيل store_info إلى الفرع الرئيسي (id=1، isMain=true) ✓
- متبقٍ: db helpers للفروع، branchesRouter (list عام/CRUD إداري)، تعديل drivers.add/update لقبول branchId، واجهة الإعدادات (قسم الفروع بقراءة فقط+أيقونة تعديل)، نموذج المندوب (اختيار فرع)، بوابة المندوب تعرض فرعه، تقرير الطلبات النشطة بمؤقت (صفحة أو تبويب بالأرشيف؟ -> أضفه في صفحة الطلبات كفلتر أو صفحة تقارير جديدة /reports)
- قرار: تقرير الطلبات النشطة = قسم جديد في صفحة الأرشيف (تبويب "الطلبات النشطة") مع مؤقت حي منذ acceptedAt وفلتر مندوب
- تم: branchesRouter (list/main عام، create/update/delete إداري)، drivers.create/update يقبلان branchId، ordersRouter.activeOrdersReport(driverId?)
- تم: AdminSettings — BranchesCard (قائمة قراءة فقط + أيقونة تعديل Pencil + حذف مع تأكيد) وBranchFormDialog (اسم/عنوان/هاتف/isMain/خريطة). أزلت StoreInfoCard.
- متبقٍ: مفاتيح ترجمة (branchesTitle, branchesDesc, addBranch, editBranch, deleteBranch, noBranches, mainBranch, mainBranchDesc, branchName, branchNamePlaceholder, branchAddress, branchPhone, branchPhonePlaceholder, branchSaved, branchDeleted, branchNameRequired, branchAddressRequired, deleteBranchConfirmTitle, deleteBranchConfirmDesc, driverBranch, selectBranch, noBranch, activeOrdersReport*, sinceAccepted...)
- متبقٍ: نموذج المندوب (اختيار فرع)، بطاقة المندوب تعرض الفرع، DriverPortal بطاقة المحل تستخدم فرع المندوب أو main، CustomerPortal storeInfo -> branches.main (توافق: أبقيت settings.storeInfo يعمل)، تبويب الطلبات النشطة في الأرشيف بمؤقت حي
- تم: AdminDrivers — حقل الفرع (Select) في نموذجي الإضافة/التعديل مع branchId، وشارة الفرع (Store icon سماوية) في البطاقة. TSC نظيف.
- تم: AdminArchive — تبويبان (الأرشيف / الطلبات النشطة). ActiveOrdersTab: فلتر مندوب + orders.activeOrdersReport (refetch 15s) + مؤقت حي formatElapsed كل ثانية بشارة font-mono كهرمانية. TSC نظيف.
- متبقٍ: تحويل settings.storeInfo ليقرأ من الفرع الرئيسي (getMainBranch) مع fallback لـ app_settings.store_info القديم — حتى تعرض بوابتا العميل والمندوب بيانات الفروع الجديدة. DriverPortal يفضَّل فرع المندوب نفسه إن وُجد (driver.branchId).
- متبقٍ: اختبارات vitest (branches CRUD + activeOrdersReport + driver branchId)، اختبار يدوي، checkpoint.
- ملاحظة: dialog تفاصيل الطلب في AdminSettings استخدم t("confirmDelete") بدل t("delete").

## تحديث (26 يوليو مساءً): إكمال دفعة الفروع
- تم: settings.storeInfo يقرأ من getMainBranch (تحويل decimal→number + name) مع fallback للإعداد القديم.
- تم: drivers.myProfile يعيد branchId؛ DriverPortal يعرض فرع المندوب (عبر branches.list) أو الفرع الرئيسي، مع اسم الفرع كعنوان البطاقة.
- تم: server/branches.activereport.test.ts — 7 اختبارات جديدة. الإجمالي 81/81 ناجح، TSC نظيف.
- متبقٍ: اختبار يدوي بالمتصفح (admin/admin123) لصفحات /settings و/drivers و/archive، ثم todo.md وcheckpoint.
- ✅ تحقق يدوي: تبويب "الطلبات النشطة" في /archive يعمل — طلب ORD-UITEST-ACTIVE (تجريبي مؤقت) ظهر بحالة مقبول ومؤقت حي 23:40 (كهرماني)، فلتر المندوب موجود. تنبيه التأخر ظهر أيضاً (23 دقيقة > 15).
- ✅ /settings قسم الفروع يعمل: الفرع الرئيسي معروض + زر إضافة فرع. حُذف فرع الاختبار المتبقي وبياناته من DB.
- متبقٍ: حذف الطلب التجريبي ORD-UITEST-ACTIVE، تعليم todo.md، checkpoint.
