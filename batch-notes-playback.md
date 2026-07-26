# دفعة: فلتر زمني + Playback + تقرير المسافة اليومية

## الحالة (18:08)
- [x] الخادم: getDriverPath يقبل sinceHours (1-24، افتراضي 8) — routers.ts:417
- [x] الخادم: distanceReport (adminSessionProcedure, input: days 1-30 افتراضي 7) يستدعي db.getDriverDistanceReport — routers.ts بعد getDriverPath
- [x] db.ts: haversineKm + getDriverDistanceReport(days) — يرجع [{driverId, driverName, day (YYYY-MM-DD), distanceKm, points}] مرتب حسب اليوم تنازلياً
- [x] AdminMap.tsx: state جديد pathHours (1/4/24 افتراضي 8)، playing, playIndex, playSpeed (1/2/4)، playMarkerRef, playTimerRef, stopPlayback()
- [x] AdminMap.tsx: شريط أدوات فوق الخريطة (يظهر عند اختيار مندوب): أزرار مدة، play/pause/stop، Slider تقدم، أزرار سرعة x1/x2/x4
- علامة playback: 🛵 بتدرج بنفسجي + وقت النقطة، panTo مع كل خطوة، interval = 900/speed ms

## المتبقي
- [x] الترجمات + تقرير المسافة في AdminStats.tsx — tsc نظيف
- [x] اختبار distancereport.test.ts ناجح 3/3، pnpm test كامل 87/87
- [x] مندوب تجريبي id=150077 (username=tmp_playback_drv) مع 9 نقاط مسار بأوقات 10h..now — ظهر في القائمة الجانبية وعلى الخريطة
- [x] النقر على البطاقة نجح: شريط "مدة المسار" ظهر (آخر ساعة/4 ساعات/اليوم كامل) + زر "تشغيل المسار" + سرعات x1/x2/x4 + شريط تقدم 1/7 + المسار مرسوم كخط أزرق + علامة playback "▶ 12:14 PM" + البطاقة تعرض "مسار التحركات معروض (7 نقطة)" (7 نقاط = فلتر 8 ساعات الافتراضي من أصل 9، صحيح)
- [x] زر "آخر ساعة" → 4 نقاط (صحيح)، "تشغيل المسار" → تحول لـ"إيقاف مؤقت"، علامة 🛵 متحركة مع وقت النقطة، شريط تقدم 2/4، سرعات x1/x2/x4 ظاهرة — كله يعمل
- [x] /stats: قسم "تقرير المسافات اليومية" ظاهر مع فلاتر 7/14/30 يوم وحالة فارغة صحيحة ("لا توجد بيانات مسافات بعد" — لأننا حذفنا بيانات الاختبار، سلوك سليم)
- ملاحظة: هذه الجلسة دخلت بحساب "Admin" مختلف — باقي التقارير "لا توجد بيانات" طبيعي لأن الطلبات المسلمة قد تكون قليلة/الفلاتر؛ ليست مشكلة من دفعتنا

## دفعة نافذة السرعة والحالة (الحالية)
- [x] AdminMap.tsx: علامة Playback أصبحت فقاعة منبثقة (tooltip) فوق أيقونة 🛵 تعرض: السرعة كم/س (haversine بين النقطة والسابقة ÷ فرق الوقت)، شارة الحالة (متحرك ≥3 كم/س أخضر / متوقف كهرماني / البداية رمادي)، ووقت النقطة
- [x] ترجمات: playbackStart/playbackMoving/playbackStopped/kmPerHour في AR (بعد pausePlayback سطر ~162) وEN (~581)
- [ ] tsc نظيف + تحقق يدوي (مندوب تجريبي 150077 سابقاً؛ أنشئ جديد بنقاط مسار بأوقات متفاوتة) + تنظيف + اختبارات + checkpoint
- طريقة التحقق: SQL إدراج مندوب متصل + نقاط في driver_location_history، ثم /map في المتصفح المسجل (جلسة الإدارة موجودة)، نقر بطاقة المندوب ثم "تشغيل المسار"

### تحقق يدوي (دفعة النافذة المنبثقة)
- مندوب تجريبي id=150094 "مندوب تجريبي سرعة" هاتف 33001122 + 6 نقاط مسار (50→25 دقيقة مضت) — ظهر في قائمة "مندوبون متصلون (2)" على /map
- بطاقته الجانبية index 41-44 تقريباً؛ الخطوة التالية: نقر البطاقة ثم "تشغيل المسار" والتحقق من فقاعة السرعة/الحالة فوق 🛵
- تنظيف لاحقاً: DELETE من driver_location_history ثم drivers WHERE id=150094

### نتيجة التحقق اليدوي — نجاح ✅
- بعد نقر بطاقة المندوب: شريط الفلتر الزمني وأدوات Playback ظهرت، المسار عُرض (6 نقاط)
- بعد نقر "تشغيل المسار": العلامة 🛵 تحركت (2/6) وظهرت الفقاعة المنبثقة فوقها تعرض "2 كم/س" + حالة "متوقف" + وقت النقطة PM 05:40 — الميزة تعمل كما هو مطلوب
- بقي: تنظيف بيانات الاختبار (driver 150094 + نقاطه) ثم pnpm test ثم todo ثم checkpoint
- [ ] تنظيف: DELETE FROM driver_location_history WHERE driverId=150077; DELETE FROM drivers WHERE id=150077;
- [ ] تحقق من تقرير المسافة في /stats (يظهر بيانات المناديب الحقيقية + التجريبي قبل التنظيف)
- [ ] todo.md ثم checkpoint ثم التسليم

## مفاتيح ترجمة موجودة مسبقاً: driverPathShown, noPathData (استخدمها كمرجع للموضع في translations.ts)
## الترجمات المقترحة
- pathDuration: مدة المسار / Path duration
- lastHour: آخر ساعة / Last hour
- last4Hours: آخر 4 ساعات / Last 4 hours
- fullDay: اليوم كامل / Full day (24h)
- playPath: تشغيل المسار / Play path
- pausePlayback: إيقاف مؤقت / Pause
- distanceReport: تقرير المسافات اليومية / Daily distance report
- totalDistance: إجمالي المسافة / Total distance
- pathPoints: نقاط المسار / Path points
- km: كم / km
