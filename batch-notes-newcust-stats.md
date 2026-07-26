# دفعة: إنشاء عميل من نافذة الطلب + لوحة إحصائيات اليوم

## الحالة
- [x] db.ts: getTodayOrderStats (جديد/مسلّم/ملغى/إجمالي اليوم — المسلّم حسب deliveredAt)
- [x] routers.ts: orders.todayStats (adminSessionProcedure) بعد stats (سطر ~516)
- [x] routers.ts: customers.adminCreate (اسم+هاتف+كلمة مرور+دولة+مدينة+5 عنوان+موقع) — CONFLICT إذا الهاتف مسجل
- [x] translations.ts: مفاتيح جديدة أُضيفت في القسمين
- [x] AdminOrders.tsx: تبويبا "عميل مسجل / عميل جديد" + نموذج العميل الكامل (دولة قابلة للبحث + خريطة) — tsc نظيف
- [x] AdminOrders.tsx: لوحة إحصائيات اليوم (4 بطاقات) بين الرأس وشريط البحث
- [ ] اختبار vitest جديد (todayStats + customers.adminCreate) + pnpm test + tsc
- [ ] تحقق يدوي بالمتصفح + تنظيف بيانات التجربة (إبقاء: عميل نبيل اليافعي 60034، مندوبي جاويد 1 وسهيل احمد 30001، admin)

## نتائج التحقق (19:57)
- tsc نظيف، pnpm test: 96/96 ناجحة (19 ملف)
- لوحة إحصائيات اليوم ظهرت وتعمل (1 جديد / 8 مسلّم / 5 ملغى / 14 إجمالي — بقايا تشغيل الاختبارات)
- نافذة الطلب الجديد بتبويبين "عميل مسجل / عميل جديد" ظهرت بشكل صحيح
- يتبقى: فحص تبويب "عميل جديد" (النموذج والخريطة)، ثم تنظيف بقايا الاختبارات من DB (إبقاء نبيل اليافعي + جاويد + سهيل احمد + admin)

## مراجع كود
- نافذة الطلب الحالية: AdminOrders.tsx سطر ~669-737 (Dialog createOpen)
- حالات النافذة: newCustomerId/newProducts/newFulfillment/newNotes سطر ~68-72
- customersList query سطر ~81 (enabled: createOpen)
- createMutation orders.adminCreate سطر ~118
- handleCreateOrder يستخدم selectCustomerRequired (سطر ~133)
- نمط نموذج العميل: AdminCustomers.tsx سطر ~640-760 (Popover/Command/CommandInput/LocationPicker)
- toCountryCode/countryDisplay helpers في AdminCustomers سطر ~91-102
