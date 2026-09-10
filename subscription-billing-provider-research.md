# بحث مزود الفوترة المتكررة

## Tap Payments

- دليل المدفوعات المتكررة الرسمي: https://developers.tap.company/docs/recurring-payments
- دليل Webhooks الرسمي: https://developers.tap.company/docs/webhook
- دليل حفظ البطاقة الرسمي: https://developers.tap.company/docs/save-card-use-case-scenarios
- النتيجة الأولية: Tap يوفّر مدفوعات متكررة عبر حفظ البطاقة وإعادة الخصم، ويرسل Webhooks لأحداث الدفع. يلزم التحقق من مدى توفيره كيان اشتراك كامل وإدارة خطط وتجارب وفترة سماح وبوابة عميل، مقابل بناء تلك الدورة داخل التطبيق.

## Stripe Billing

- دورة حياة الاشتراكات الرسمية: https://docs.stripe.com/billing/subscriptions/overview
- Webhooks للاشتراكات: https://docs.stripe.com/billing/subscriptions/webhooks
- استقبال أحداث Webhook والتحقق منها: https://docs.stripe.com/webhooks
- بوابة العميل المستضافة: https://docs.stripe.com/customer-management
- النتيجة الأولية: Stripe Billing يوفر كيان اشتراك وفواتير دورية وتجارب وحالات فشل وتغييرات وإلغاء وبوابة عميل مستضافة، مع Webhooks مخصصة لدورة الاشتراك.

## التحقق التفصيلي من الوثائق الرسمية

| الجانب | Tap Payments | Stripe Billing |
|---|---|---|
| نموذج التكامل | يطلب تفعيل Save Card عبر مدير حساب Tap، ثم حفظ `Customer ID` و`Card ID` و`Payment Agreement ID` وإنشاء Token جديد لكل خصم متكرر | يوفر كيان Subscription وProduct وPrice وInvoice وPaymentIntent ودورة حالة جاهزة |
| جدولة التجديد | توضح وثائق Tap كيفية تنفيذ خصم merchant-initiated باستخدام Charges API؛ لذا يلزم التطبيق أن يدير موعد التجديد والمحاولة وسجلها | ينشئ Stripe الفواتير تلقائياً ويحاول التحصيل ويدير دورة الاشتراك والتجديد |
| الفشل وإعادة المحاولة | يلزم بناء سياسة الفشل وفترة السماح وإعادة المحاولة داخل التطبيق حول نتائج Charges/Webhooks | يوفر حالات `past_due` و`unpaid` و`paused` وإعدادات Smart Retries وأحداث فشل الفاتورة |
| تفعيل الخدمة | يجب ألا يعتمد على Redirect؛ يعتمد على Webhook الموثق وحالة Charge النهائية | يعتمد على `invoice.paid` وحالة الاشتراك `active`، مع أحداث Entitlements اختيارية |
| طرق الدفع المحلية | المدفوعات المتكررة غير مدعومة لوسائل محلية معينة، وتذكر الوثائق KNET وBenefit تحديداً | يعتمد الدعم على بلد حساب Stripe وطرق الدفع المتاحة فيه |
| متطلبات البدء | حساب Tap مع تفعيل Save Card واتفاقية الدفع المتكرر | حساب Stripe Billing ومفاتيح Sandbox وWebhook secret |

## القرار المعماري

للوحة SaaS ذات خطط شهرية وسنوية وتجارب وفشل وتجديدات وبوابة عميل، **Stripe Billing هو المحرك الأنسب وظيفياً** لأنه يدير دورة الاشتراك نفسها، لا عملية الخصم فقط. سيظل نموذج البيانات في التطبيق محايداً للمزود، ويخزن معرفات المزود دون كشف الأسرار. إذا تعذر تشغيل Stripe في بلد الكيان التجاري، يمكن تفعيل محول Tap لاحقاً، لكن ذلك يتطلب تفعيل Save Card من Tap وبناء جدولة التجديد وسياسة إعادة المحاولة داخل التطبيق.

## قواعد الأمان

يظل Webhook الموثق مصدر الحقيقة، ولا يمنح Redirect حق الوصول. تُحفظ معرفات الأحداث لمنع التكرار، ويجب ربط كل Customer وSubscription وInvoice بعميل النظام ونسخته. لا تُخزن بيانات البطاقة في قاعدة بيانات التطبيق.

## المصادر الرسمية

| المصدر | الرابط |
|---|---|
| Tap Recurring Payments | https://developers.tap.company/docs/recurring-payments |
| Tap Webhook | https://developers.tap.company/docs/webhook |
| Stripe Subscription Lifecycle | https://docs.stripe.com/billing/subscriptions/overview |
| Stripe Subscription Webhooks | https://docs.stripe.com/billing/subscriptions/webhooks |
