# دفعة: ربط نقاط المسار بالطلبات (أيقونات استلام/تسليم)

## خطة التنفيذ
- الخادم لا يعرف موقع المندوب لحظة تغيير الحالة إلا من drivers.currentLat/currentLng (يُحدَّث كل بضع ثوانٍ من watchPosition) → كافٍ.
- أعمدة جديدة في orders: pickupEventLat/pickupEventLng (لحظة in_delivery) وdeliveryEventLat/deliveryEventLng (لحظة delivered) — decimal(10,7).
- في db.updateOrderStatus: عند in_delivery/delivered نقرأ موقع المندوب الحالي من drivers ونحفظه في الأعمدة الجديدة (يتطلب معرفة driverId → نقرأه من الطلب داخل الدالة أو نمرره).
- إجراء جديد drivers.getDriverOrderEvents (adminProcedure? — الخريطة تستخدم إجراءات admin عبر token): يعيد أحداث طلبات المندوب (استلام/تسليم) خلال sinceHours: orderId, orderNumber, customerName, type, lat, lng, at.
- الواجهة AdminMap: عند اختيار مندوب، جلب الأحداث مع المسار، ورسم علامات 📦 (استلام، برتقالي) و✅ (تسليم، أخضر) قابلة للنقر تعرض InfoWindow/بطاقة صغيرة برقم الطلب واسم العميل والوقت.
- ترجمات: pickupEvent / deliveryEvent / orderEventOrder / orderEventCustomer / orderEventTime.

## معلومات مرجعية
- إجراء المندوب: orders.updateStatus (routers.ts ~سطر 781) يستدعي db.updateOrderStatus (db.ts ~سطر 566).
- الخريطة: client/src/pages/AdminMap.tsx — الأدمن token عبر localStorage، الإجراءات admin تستخدم publicProcedure+token (نفس نمط getOnlineDrivers/getDriverPath).
- getDriverPath إجراء موجود يقبل sinceHours (1/4/24) في drivers router.
- orders schema فيه فعلاً pickupLat/Lng وdeliveryLat/Lng (عناوين مخططة) — الأعمدة الجديدة مختلفة (مواقع فعلية لحظة الحدث).

## الحالة
- [x] schema + migration مطبقة (أعمدة pickupEventLat/Lng, deliveryEventLat/Lng في orders)
- [x] db.ts: updateOrderStatus يحفظ موقع المندوب لحظة in_delivery/delivered + دالة getDriverOrderEvents(driverId, sinceHours) تعيد {type: pickup|delivery, orderId, orderNumber, customerName, lat, lng, at}
- [x] routers.ts: إجراء drivers.getDriverOrderEvents (adminSessionProcedure) بعد getDriverPath (~سطر 432)
- [ ] AdminMap.tsx: علامات تفاعلية + InfoWindow
- [ ] ترجمات + tsc + اختبارات + تحقق يدوي + checkpoint

## تحديث الحالة (بعد ضغط السياق)
- [x] AdminMap.tsx: orderEventMarkersRef + infoWindowRef + useEffect يرسم 📦 (#ea580c) و✅ (#16a34a) مع InfoWindow عند النقر (رقم الطلب/العميل/الوقت) — query: trpc.drivers.getDriverOrderEvents
- [x] ترجمات AR/EN: pickupEventLabel, deliveryEventLabel, eventOrderNumber, eventCustomer, eventTime — tsc نظيف
- [x] اختبار vitest جديد server/orderevents.test.ts — 3 اختبارات ناجحة، الكل 90/90
- [ ] تحقق يدوي بالمتصفح + تنظيف بيانات + checkpoint

## ملاحظة تحقق يدوي (18:49)
- بيانات تجريبية: driver id=150129 (online=1, active=1, lat/lng OK)، 5 نقاط مسار، طلب EVTVIS001 بأحداث pickup/delivery
- لكن /map تظهر "لا يوجد مندوبون متصلون حالياً" — يلزم فحص getAllDrivers (ربما فلتر isActive/حداثة lastLocationUpdate) أو فلترة الواجهة
- تبيّن من networkRequests.log أن getOnlineDrivers يعيد فعلاً مندوبَيْن (status 200، مصفوفة بعنصرين) — أي أن الواجهة كانت قبل اكتمال الجلب لحظة التقاط الشاشة، أو أن هناك مندوباً تجريبياً آخر قديماً متبقياً. الخطوة: عرض المتصفح مجدداً والنقر على المندوب "مندوب تحقق الأحداث" ثم التقاط أيقونات 📦/✅ وInfoWindow
- ✅ (18:51) بعد النقر على المندوب: ظهر المسار الأزرق (5 نقاط) + أيقونة 📦 (برتقالي، index 39) + أيقونة ✅ (أخضر، index 40) على الخريطة. المتبقي: النقر على 📦 للتحقق من InfoWindow ثم تنظيف البيانات (driver 150129, customer phone 0790003344, order EVTVIS001)
- ✅ (18:52) النقر على 📦 أظهر InfoWindow صحيحة: "📦 استلام الطلب من المحل | رقم الطلب: EVTVIS001 | العميل: عميل تحقق الأحداث | الوقت: 06:02 PM" — التحقق اليدوي مكتمل، يتبقى النقر السريع على ✅ (اختياري) ثم تنظيف البيانات وtodo.md وcheckpoint
- ✅ (18:52) النقر على ✅ أظهر InfoWindow التسليم: "✅ تسليم الطلب للعميل | رقم الطلب: EVTVIS001 | العميل: عميل تحقق الأحداث | الوقت: 06:27 PM" — التحقق اليدوي مكتمل بالكامل. التالي: تنظيف البيانات (order EVTVIS001, customer 0790003344, driver 150129 + history) ثم todo.md ثم checkpoint

## نمط الاختبار (من driverpath.test.ts)
- makeCtx() ثم db.createAdmin + db.createSession(token,"admin",id) ثم headers.authorization = `AdminToken ${token}`
- إنشاء مندوب عبر caller.drivers.create({name, phone, username, password}) ثم db.createSession(driverToken,"driver",driverId)
- تحديث موقع عبر pubCaller.drivers.updateLocation({token: driverToken, lat, lng})
- للاختبار الجديد: أنشئ عميل عبر db.createCustomer، طلب عبر db.createOrder، عيّن المندوب، حدّث موقعه، ثم غيّر الحالة إلى in_delivery/delivered عبر db.updateOrderStatus مباشرة، وتحقق أن getDriverOrderEvents يعيد حدثي pickup/delivery بإحداثيات موقع المندوب
- تنظيف في afterAll عبر database.delete على الجداول (orders, customers, driverLocationHistory, sessions, drivers)
- ملاحظة: عمود orders.orderNumber إلزامي؛ راجع درجة أعمدة createOrder في db.ts قبل كتابة الاختبار

## بنية AdminMap.tsx (مرجع سريع)
- refs: mapRef, markersRef, customerMarkersRef, pathLineRef, pathStartMarkerRef, playMarkerRef
- state: selectedDriverId, pathHours (1/4/24, افتراضي 8), playing, playIndex, playSpeed
- query: trpc.drivers.getDriverPath.useQuery({driverId, sinceHours: pathHours}, {enabled, refetchInterval: playing?false:15000}) — أضف بجانبه getDriverOrderEvents بنفس النمط
- رسم المسار: useEffect [driverPath, selectedDriverId] ~سطر 176-233، ينظف pathLineRef/pathStartMarkerRef ثم يرسم Polyline أزرق + علامة بداية + fitBounds
- العلامات تستخدم AdvancedMarkerElement مع innerHTML وfont-family:Cairo
- خطة العلامات الجديدة: ref جديد orderEventMarkersRef (Array)، useEffect [orderEvents, selectedDriverId] يرسم لكل حدث علامة 📦 (برتقالي #ea580c استلام) أو ✅ (أخضر #16a34a تسليم) + عند النقر gm InfoWindow واحد مشترك (infoWindowRef) يعرض رقم الطلب + العميل + الوقت
- الترجمات في client/src/i18n/translations.ts — مفاتيح موجودة: playbackStart/playbackMoving/playbackStopped/kmPerHour — أضف: pickupEventLabel, deliveryEventLabel, eventOrderNumber, eventCustomer, eventTime
