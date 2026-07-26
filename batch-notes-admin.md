# دفعة تطوير لوحة الإدارة — سياق العمل (2026-07-26)

## المطلوب (3 بنود من المستخدم)
1. أزرار واتساب في لوحة الإدارة: مراسلة العميل أو المندوب بنقرة من نافذة تفاصيل الطلب (AdminOrders.tsx dialog يبدأ سطر ~215)
2. خريطة التتبع المباشر (AdminMap.tsx): ربطها بمواقع المناديب المتصلين — حالياً تعمل عبر getOnlineDrivers (refetch 5s) لكن بلا AutoFit ولا تمييز حداثة الموقع
3. تطوير بصري عصري وراقٍ لأقسام الإدارة والتقارير (AdminDashboard, AdminStats, AdminOrders, AdminDrivers, AdminCustomers, AdminArchive, AdminSettings, AdminMap)

## حقائق تقنية مجموعة
- صفحات الإدارة: client/src/pages/Admin{Dashboard,Orders,Drivers,Customers,Map,Stats,Archive,Settings}.tsx + AdminLayout.tsx
- getOnlineDrivers (server/routers.ts:411): يفلتر isOnline && currentLat && currentLng من getAllDrivers
- updateDriverLocation (db.ts:150): يحدث currentLat/Lng + lastLocationUpdate + isOnline=true — يستدعى من drivers.updateLocation (routers.ts:375) كل تحديث GPS من بوابة المندوب
- setDriverOnlineStatus: login=true (routers.ts:126)، logout=false (routers.ts:227)
- جدول drivers: currentLat/Lng decimal(10,7) كسلاسل، lastLocationUpdate timestamp
- AdminMap: مركز الخريطة الافتراضي بغداد 33.3152/44.3661 (يجب تغييره للبحرين 26.2285/50.5860 أو AutoFit للفرع الرئيسي)
- نافذة تفاصيل الطلب: selectedOrder.customerPhone (سطر ~226 رابط tel)، لا يوجد driverPhone معروض في الحوار — يجب التحقق من توفره في listAll
- دالة واتساب موجودة في CustomerPortal.tsx وDriverPortal.tsx: toWhatsAppNumber + buildWhatsAppUrl(phone, message?) — يفضل نقلها لملف مشترك client/src/lib/whatsapp.ts
- مفاتيح ترجمة واتساب موجودة: whatsappCallDriver/MessageDriver/CallCustomer/MessageCustomer/PrefillDriver/PrefillCustomer + shareOrder* (AR ~سطر 245، EN ~سطر 631 في translations.ts)
- الاختبارات: 14 ملف / 81 اختبار ناجحة — آخر checkpoint: 9603d210
- الإنتاج: delivdash-fptcqsw5.manus.space (auto-publish مفعل)

## خطة التنفيذ
1. إنشاء client/src/lib/whatsapp.ts وتصدير الدالتين، واستيرادها في البوابتين + AdminOrders
2. AdminOrders dialog: أزرار واتساب للعميل (باسم المحل ورقم الطلب) وللمندوب إن وُجد driverPhone/driverName
3. AdminMap: مركز البحرين + fitBounds تلقائي على علامات المناديب + مؤشر حداثة آخر تحديث موقع (lastLocationUpdate) + بطاقة جانبية أرقى بمسافة/هاتف/واتساب
4. تحسين بصري: AdminLayout (سايدبار عصري تدرجات)، بطاقات KPI بتدرجات وأيقونات، رسوم Recharts في Stats/Dashboard إن وجدت — فحص الحالي أولاً
5. ترجمات جديدة: whatsappCustomer/whatsappDriver للوحة الإدارة إن لزم
6. tsc + pnpm test + تحقق متصفح + checkpoint

## تقدم التنفيذ (تحديث)
- [x] server listAll يعيد driverPhone الآن
- [x] client/src/lib/whatsapp.ts مشترك (toWhatsAppNumber, buildWhatsAppUrl, buildWhatsAppShareUrl)
- [x] AdminOrders dialog: قسم "تواصل سريع عبر واتساب" بزري واتساب العميل/المندوب برسائل مسبقة (adminQuickContact, whatsappContactCustomer/Driver, whatsappPrefillAdminCustomer/Driver)
- [x] AdminMap: مركز البحرين 26.2285/50.586، fitBounds أول مرة، علامات متدرجة مع نقطة حداثة (live<دقيقتين)، بطاقة جانبية بها panTo + هاتف + واتساب + منذ متى آخر تحديث
- [x] AdminDashboard: رأس متدرج أزرق + بطاقات KPI بتدرجات (أزرق/كهرماني/برتقالي/زمردي) + بطاقات حديثة rounded-2xl + عدادات متصل/غير متصل ببطاقات متدرجة + رابط "عرض الكل"
- [ ] AdminStats (424 سطر، recharts موجود) — تحسين بصري
- [ ] AdminLayout سايدبار — تحسين (تدرج خلفية، شارة نشطة)
- [ ] باقي الصفحات: Orders رأس، Drivers، Customers، Archive، Settings — رؤوس موحدة إن أمكن ببساطة
- بعدها: tsc + pnpm test + سكرينشوت + checkpoint
ملاحظة: CustomerPortal وDriverPortal ما زالا يعرّفان دوال واتساب محلياً — يمكن لاحقاً توحيدها مع lib/whatsapp.ts (غير عاجل)
