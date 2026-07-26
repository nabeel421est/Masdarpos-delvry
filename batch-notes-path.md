# دفعة: مسار تحركات المندوب على خريطة التتبع المباشر

## معلومات فنية أساسية
- الجدول الجديد: driver_location_history (id, driverId, lat/lng decimal(10,7) NOT NULL, recordedAt timestamp defaultNow)
- تمت إضافته في drizzle/schema.ts مع أنواع DriverLocationPoint/InsertDriverLocationPoint
- updateLocation موجود في server/routers.ts سطر ~370 (publicProcedure بtoken) ويستدعي db.updateDriverLocation(id, lat, lng)
- updateDriverLocation في server/db.ts سطر ~150 تحدث drivers.currentLat/currentLng/lastLocationUpdate/isOnline
- getOnlineDrivers في routers.ts سطر ~413: يرشح allDrivers على isOnline && currentLat && currentLng
- صفحة الخريطة: client/src/pages/AdminMap.tsx — تستخدم MapView من components/Map.tsx مع onMapReady وgoogle markers
- أعمدة decimal في drizzle تُمرر كـ String(lat)

## الخطة
1. [x] schema: جدول driver_location_history
2. [x] migration مطبقة (CREATE TABLE + index idx_dlh_driver_time)
3. [x] db.ts: recordDriverLocationPoint (تباعد 20s أو ~11m) + getDriverPath(8h, limit 500) + تنظيف >24h
4. [x] routers.ts: updateLocation يسجل نقطة + drivers.getDriverPath (adminSessionProcedure)
5. [x] AdminMap.tsx: Polyline أزرق بأسهم + علامة بداية بوقتها + fitBounds + اختيار/إلغاء بالنقر على بطاقة المندوب (ring أزرق + أيقونة Route + عدد النقاط)
6. [x] ترجمات AR/EN: driverPathShown / noPathData
7. [x] اختبارات vitest: server/driverpath.test.ts — 3 اختبارات ناجحة + الحزمة كاملة 84/84
8. [ ] تحقق متصفح (مندوب تجريبي id=150059 باسم "مندوب مسار تجريبي" مع 6 نقاط مسار بالمنامة) ثم حذفه + todo.md + checkpoint + تسليم

## تنظيف مطلوب قبل checkpoint
- DELETE FROM driver_location_history WHERE driverId=150059; DELETE FROM drivers WHERE id=150059;

## حالة التحقق البصري (17:56)
- صفحة /map تعمل: القائمة الجانبية تعرض "مندوب مسار تجريبي" و"جاويد" (مندوبان متصلان)
- علامات المناديب والعملاء ظاهرة على الخريطة
- المتبقي: النقر على بطاقة "مندوب مسار تجريبي" في القائمة (العنصر index 40/39 تقريباً) للتحقق من رسم Polyline المسار الأزرق وعلامة البداية، ثم التنظيف وcheckpoint
- ملاحظة: طلبات ORD-TEST-* القديمة على الخريطة هي بيانات قديمة موجودة مسبقاً (عملاء تقييم) — ليست من هذه الدفعة

## نتيجة نهائية (17:57) — نجاح ✅
- المسار يُرسم كخط أزرق متصل (Polyline) بأسهم اتجاه على الخريطة من علامة البداية "▶ 05:03 PM" إلى موقع المندوب الحالي
- بطاقة المندوب المحدد تعرض "مسار التحركات معروض (6 نقطة)" مع أيقونة Route وring أزرق
- fitBounds يعمل — الخريطة تكبّرت تلقائياً على نطاق المسار
- المتبقي فقط: حذف بيانات المندوب التجريبي 150059، todo.md، checkpoint، تسليم

## ملاحظات
- حماية إجراءات الإدارة الموجودة: افحص getOnlineDrivers لمعرفة النمط المستخدم (يبدو publicProcedure? تحقق) — استخدم نفس نمط حماية بقية إجراءات الإدارة (adminProcedure/adminSessionProcedure)
- AdminMap يستخدم زر تحديد مندوب من القائمة الجانبية (selectedDriverId state)
