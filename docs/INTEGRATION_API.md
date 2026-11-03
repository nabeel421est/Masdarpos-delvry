# Masdar Integration API v2
يوفر النظام واجهة REST خارجية لربط برامج المحاسبة وERP ونقاط البيع الأخرى مع مصدر. المسارات تحت:
```text
/api/v2
```
تظل `/api/v1` متاحة للتوافق مع التكاملات الحالية، بينما تستخدم التكاملات الجديدة `/api/v2` وتحصل على وثيقة العقد من `/api/v2/openapi.json`.

## أساسيات v2
- الإصدار التعاقدي الحالي: `2.0.0`.
- نفس مصادقة Bearer ونطاقات الصلاحيات ومفاتيح Idempotency الموجودة في v1.
- كل استجابة ناجحة تستخدم الغلاف `{ ok: true, data, meta }`، وكل خطأ يستخدم `{ ok: false, error: { code, message, requestId } }`.
- يعيد الخادم الترويسة `X-Masdar-API-Version: v2` لتسهيل التحقق من الإصدار أثناء التشغيل.
- يدعم v2 المزامنة التفاضلية عبر `updatedSince` و`meta.nextCursor`، مع حد أقصى 500 سجل لكل طلب.

للتأكد من العقد برمجياً:
```http
GET /api/v2/openapi.json
```

للفحص التشغيلي بعد المصادقة:
```http
GET /api/v2/health
```
وتظهر الاستجابة `version: "v2"` و`contractVersion: "2.0.0"`.

## التوافق والترقية
يمكن تشغيل v1 وv2 بالتوازي بالمفتاح نفسه. لا تغيّر v2 أسماء الموارد الحالية أو نطاقات الصلاحيات، لذلك يمكن نقل التكامل تدريجياً بتغيير عنوان الأساس من `/api/v1` إلى `/api/v2` ثم التحقق من `X-Masdar-API-Version`. لا تُحذف v1 تلقائياً؛ وتتم أي سياسة إيقاف لاحقة عبر إعلان منفصل.

## المصادقة

يستخدم كل طلب محمي مفتاح API بصيغة Bearer:

```http
Authorization: Bearer msk_live_...
```

يُنشئ المدير العام المفتاح من **الإعدادات → تكاملات API الخارجية**. لا يتم تخزين المفتاح الخام، ولا يظهر مرة أخرى بعد إنشائه. يمكن إبطال المفتاح أو تحديد تاريخ انتهاء له.

## النطاقات

كل مفتاح يعمل بأقل صلاحيات ممكنة، ويمكن منحه نطاقاً أو أكثر:

- `read:customers` العملاء
- `read:products` الأصناف والأسعار والوحدات والعروض المرتبطة بالصنف
- `read:inventory` أرصدة المخزون ونقاط إعادة الطلب
- `read:sales` مبيعات المتجر ولقطات بنود الفواتير
- `read:purchases` أوامر الشراء وبنودها
- `read:suppliers` الموردون المرتبطون بالأصناف
- `read:promotions` الكوبونات وعروض الأصناف
- `read:rewards` دفتر نقاط المكافآت
- `write:sales` إنشاء مبيعات واردة من نظام خارجي
- `write:purchases` إنشاء أوامر شراء واردة من نظام خارجي
- `write:customers` إنشاء أو تحديث العملاء عبر رقم الهاتف
- `write:suppliers` إنشاء المورد المرتبط بالصنف مع منع التكرار الطبيعي
- `write:products` إنشاء أو تحديث الأصناف عبر كود الصنف أو الباركود
- `write:inventory` تحديث الرصيد أو تطبيق تسوية مخزون مسجلة

## المسارات

| المسار | النطاق | الغرض |
|---|---|---|
| `GET /customers` | `read:customers` | مزامنة العملاء والحساب الآجل ورصيد النقاط الحالي |
| `GET /products` | `read:products` | مزامنة الكتالوج والأسعار والوحدات البديلة |
| `GET /inventory` | `read:inventory` | مزامنة الأرصدة الحالية |
| `GET /sales` | `read:sales` | مزامنة مبيعات المتجر وحالة الدفع والإجماليات |
| `GET /purchases` | `read:purchases` | مزامنة أوامر الشراء وبنودها |
| `GET /suppliers` | `read:suppliers` | مزامنة الموردين المرتبطين بالأصناف |
| `GET /promotions` | `read:promotions` | مزامنة الكوبونات وعروض الأصناف |
| `GET /rewards` | `read:rewards` | مزامنة حركات كسب واستبدال النقاط |
| `POST /sales` | `write:sales` | تسجيل بيع متجر مع خصم المخزون حسب معامل الوحدة |
| `POST /purchases` | `write:purchases` | إنشاء أمر شراء وبنوده |
| `POST /customers` | `write:customers` | إنشاء أو تحديث عميل بالمفتاح والهاتف |
| `POST /suppliers` | `write:suppliers` | إنشاء مورد مرتبط بصنف مع مطابقة الاسم والهاتف والكود |
| `POST /products` | `write:products` | إنشاء أو تحديث صنف بالمطابقة على كود الصنف أو الباركود |
| `POST /inventory` | `write:inventory` | ضبط الرصيد أو تطبيق فرق مخزون مع سجل حركة |
| `GET /openapi.json` | — | عقد OpenAPI قابل للتحميل |

## منع تكرار عمليات الكتابة

كل طلب `POST /sales` أو `POST /purchases` أو `POST /customers` أو `POST /suppliers` أو `POST /products` أو `POST /inventory` يجب أن يرسل مفتاحاً فريداً في الرأس:

```http
Idempotency-Key: accounting-sale-20261102-000123
```

يُربط المفتاح بمفتاح API والعملية وبصمة جسم الطلب، ويظل صالحاً لمدة 24 ساعة. عند انقطاع الاتصال بعد تنفيذ العملية، أعد إرسال نفس الطلب بنفس المفتاح؛ سيعيد النظام نفس النتيجة دون إنشاء عملية ثانية ويضع الرأس:

```http
Idempotent-Replayed: true
```

إذا استُخدم المفتاح نفسه مع جسم مختلف، يعيد النظام `409 IDEMPOTENCY_CONFLICT`. وإذا كان الطلب الأول ما زال قيد المعالجة، يعيد `409 IDEMPOTENCY_IN_PROGRESS` مع `Retry-After: 2`.

مثال بيع مختصر:

```json
{
  "customerId": 12,
  "items": [{ "productId": 44, "qty": 2, "price": 1.250, "unitFactor": 12, "unitLabel": "كرتون" }],
  "paymentMethod": "cash",
  "fulfillmentType": "pickup",
  "subtotal": 2.500,
  "grandTotal": 2.500
}
```

يجب على برنامج التكامل إنشاء المفتاح قبل الإرسال، حفظه حتى استلام استجابة نهائية، وعدم إنشاء مفتاح جديد عند إعادة المحاولة بسبب timeout.

## المزامنة التفاضلية

كل مسار يدعم:

```text
?updatedSince=2026-01-01T00:00:00.000Z&limit=100
```

الحد الأعلى للصفحة 500 سجل. تعيد الاستجابة `meta.nextCursor`، ويُستخدم كقيمة `updatedSince` في الطلب التالي:

```json
{
  "ok": true,
  "data": [],
  "meta": {
    "nextCursor": "2026-11-02T20:00:00.000Z"
  }
}
```

على البرنامج الخارجي حفظ آخر cursor لكل مورد بشكل مستقل، وإعادة المحاولة عند أخطاء الشبكة مع نفس القيمة.

## مثال JavaScript

```js
const api = "https://your-masdar-domain.example/api/v2";
const headers = { Authorization: `Bearer ${process.env.MASDAR_API_KEY}` };

const response = await fetch(`${api}/inventory?limit=500`, { headers });
const payload = await response.json();
if (!payload.ok) throw new Error(payload.error.message);
console.log(payload.data, payload.meta.nextCursor);
```

## قواعد أمان التشغيل

- لا تضع المفتاح في الواجهة الأمامية أو تطبيقات الهاتف التي يمكن استخراج أسرارها؛ استخدم خادم التكامل الوسيط.
- استخدم HTTPS فقط، ودوّر المفاتيح دورياً وأبطل المفاتيح غير المستخدمة.
- امنح كل نظام نطاقات القراءة التي يحتاجها فقط.
- لا يتم إرجاع كلمات مرور العملاء أو رموز الدخول أو بيانات الدفع الحساسة.
- يُسجل النظام طلبات API في `integration_api_logs` مع رقم الطلب وحالته للتدقيق.

تستخدم المبيعات والمشتريات والعملاء والموردون والأصناف والمخزون نفس طبقة المزامنة الخارجية الآمنة. مسار المنتجات لا يعدّل الرصيد؛ وتتم تغييرات المخزون حصراً عبر مسار inventory الذي يسجل حركة جرد أو تسوية قابلة للتدقيق.
