# Masdar Integration API v1

يوفر النظام واجهة REST خارجية لربط برامج المحاسبة وERP ونقاط البيع الأخرى مع مصدر. المسارات تحت:

```text
/api/v1
```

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
| `GET /openapi.json` | — | عقد OpenAPI قابل للتحميل |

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
const api = "https://your-masdar-domain.example/api/v1";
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

هذه الدفعة تؤسس المزامنة الخارجية الآمنة للقراءة. يمكن في الدفعة التالية إضافة مسارات كتابة منفصلة وموقعة للعملاء والأصناف والمشتريات، مع idempotency keys ومراجعة قبل تطبيق أي تغيير على المخزون أو المكافآت.
