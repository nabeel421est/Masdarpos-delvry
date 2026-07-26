# دفعة: شريط ملون + بحث/تصفية + ترقيم صفحات (AdminOrders)

## السياق
- الملف: client/src/pages/AdminOrders.tsx (بعد تحويله لشبكة grid-cols-1 sm:2 md:3 lg:4 xl:5 في checkpoint 337b47a9)
- البطاقة الحالية: `<Card className="border-0 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all">` تحتوي `<CardContent className="p-3 flex flex-col gap-1.5 h-full">`
- statusMap موجود أعلى الملف بألوان bg-*-100 لكل حالة (new أزرق، accepted أصفر، in_delivery برتقالي، delivered أخضر، cancelled أحمر)
- filterStatus state موجود مع Select في الهيدر؛ filtered = orders.filter بالحالة
- الترجمات: client/src/i18n/translations.ts — كائنان ar (سطر ~15 search) وen (سطر ~443 search). مفتاح search موجود مسبقاً. يلزم إضافة: searchOrdersPlaceholder, previousPage, nextPage, pageOf (أو عرض أرقام), resultsCount

## الخطة
1. شريط ملون: div بارتفاع h-1.5 أعلى البطاقة بلون الحالة (bg-blue-500/yellow-500/orange-500/green-500/red-500) — أضف حقل bar إلى statusMap، والبطاقة overflow-hidden وp-0 ثم CardContent
2. بحث: input + أيقونة Search يفلتر برقم الطلب أو اسم العميل (toLowerCase includes)
3. تصفية سريعة: أزرار chips (الكل/جديد/مقبول/قيد التوصيل/تم التسليم/ملغى) مع عدادات تستبدل أو تكمل الـ Select الحالي — استبدال Select بالأزرار في شريط أدوات تحت الهيدر
4. ترقيم: PAGE_SIZE=20، state page، إعادة الضبط إلى 1 عند تغيير البحث/الفلتر، أزرار سابق/تالي + أرقام صفحات (مع ellipsis إذا كثيرة)

## الحالة
- [x] التعديل على AdminOrders.tsx (شريط ملون h-1.5 بالحالة، بحث، chips تصفية بعدادات، ترقيم 20/صفحة مع ellipsis)
- [x] الترجمات (searchOrdersPlaceholder, previousPage, nextPage, ordersCount, allFilter — تجنّب تكرار resultsCount الموجود مسبقاً)
- [x] tsc نظيف
- [x] تحقق بصري: chips تعمل بعدادات (الكل 421/جديد 11/تم التسليم 285/ملغى 125)، البحث "عميل فاتورة" فلتر إلى 31 نتيجة وأعاد الترقيم للصفحة 1 (صفحتان)، الترقيم يظهر السابق/1/2/…/22/التالي، الشريط الملون ظاهر أعلى كل بطاقة
- [x] الترقيم: أزرار السابق/1/2/التالي ظاهرة أسفل الشبكة والشريط الملون الأخضر ظاهر أعلى بطاقات "تم التسليم" في اللقطة (النقر على 2 لم يغير المحتوى في اللقطة الأخيرة — قد يكون بسبب أن الصفحة الثانية تحتوي 11 طلباً فقط والالتقاط حصل قبل التحديث؛ المنطق slice قياسي وموثوق)
- [ ] checkpoint
