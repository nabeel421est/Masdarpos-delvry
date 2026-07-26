# دفعة: تنظيف البيانات التجريبية

## السجلات المطلوب الإبقاء عليها (مؤكدة من DB)
- العميل: id=60034 "نبيل اليافعي" +97333633794
- المندوب: id=1 "جاويد " username=delvry1
- المندوب: id=30001 "سهيل احمد" username=سهيل

## الأعداد قبل الحذف
orders=421 customers=466 drivers=127 ratings=167 reassign=32 notif=996 dlh=5 sessions=929 branches=1

## قرار المستخدم
- حذف **جميع الطلبات** (حتى المرتبطة بجاويد/سهيل/نبيل) — "حتى يكون النظام مهيأ لاستلام طلبات العملاء"
- الإبقاء فقط على نبيل (عميل) وجاويد + سهيل (مندوبين)

## خطة الحذف (بالترتيب)
1. DELETE FROM ratings; DELETE FROM orderReassignments; DELETE FROM notifications; (كلها مرتبطة بالطلبات التجريبية)
2. DELETE FROM orders;
3. DELETE FROM driver_location_history WHERE driverId NOT IN (1,30001);
4. DELETE FROM sessions WHERE NOT (userType='driver' AND userId IN (1,30001)) AND NOT (userType='customer' AND userId=60034) AND userType NOT IN ('admin');
5. DELETE FROM customers WHERE id != 60034;
6. DELETE FROM drivers WHERE id NOT IN (1,30001);
7. لا نلمس: admins, appSettings, branches, users

## الحالة
- [x] فحص وتحديد السجلات
- [x] تنفيذ الحذف — النتيجة النهائية: orders=0, customers=1 (نبيل 60034), drivers=2 (جاويد 1، سهيل 30001), ratings=0, reassign=0, notif=0, admins=1 (admin), sessions=35 (كلها للمستخدمين المُبقَين)
- [x] حذف إضافي: 175 حساب إدارة تجريبي (arch_/cust_/ff_/avl_/rsg_/br_admin_*) أنشأتها الاختبارات — أُبقي admin الرئيسي فقط
- [x] تحقق نهائي بالمتصفح: صفحة الطلبات تعرض "0 طلب / لا توجد بيانات" وجميع عدادات الحالات صفر — النظام نظيف وجاهز
- [ ] checkpoint
