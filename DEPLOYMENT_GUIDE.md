# دليل نشر منظومة التوصيل المتكاملة

## 1. نشر لوحة الإدارة (ويب)

### الخطوات:
1. انقر على زر **Publish** في واجهة Manus
2. انتظر حتى يكتمل النشر وتحصل على رابط مثل: `https://your-app.manus.space`
3. احتفظ بهذا الرابط لتحديث تطبيقات الموبايل

---

## 2. تحديث تطبيقات الموبايل بعد النشر

### تطبيق المندوبين (`/home/ubuntu/delivery-driver/constants/api.ts`):
```typescript
// غيّر هذا السطر:
export const API_BASE_URL = "https://YOUR-PUBLISHED-URL.manus.space";
```

### تطبيق العملاء (`/home/ubuntu/delivery-customer/constants/api.ts`):
```typescript
// غيّر هذا السطر:
export const API_BASE_URL = "https://YOUR-PUBLISHED-URL.manus.space";
```

---

## 3. بناء تطبيقات الموبايل (APK/IPA)

### المتطلبات:
- حساب Expo (مجاني على expo.dev)
- Node.js 18+
- تثبيت EAS CLI: `npm install -g eas-cli`

### خطوات بناء تطبيق المندوبين:
```bash
cd /home/ubuntu/delivery-driver

# تثبيت الحزم
npm install

# تسجيل الدخول إلى Expo
eas login

# إعداد المشروع
eas build:configure

# بناء Android (APK)
eas build --platform android --profile preview

# بناء iOS (IPA) - يتطلب Apple Developer Account
eas build --platform ios --profile preview
```

### خطوات بناء تطبيق العملاء:
```bash
cd /home/ubuntu/delivery-customer

# تثبيت الحزم
npm install

# تسجيل الدخول إلى Expo
eas login

# إعداد المشروع
eas build:configure

# بناء Android (APK)
eas build --platform android --profile preview

# بناء iOS (IPA) - يتطلب Apple Developer Account
eas build --platform ios --profile preview
```

### ملف eas.json المطلوب (أنشئه في كل مشروع):
```json
{
  "cli": {
    "version": ">= 5.9.1"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {}
  },
  "submit": {
    "production": {}
  }
}
```

---

## 4. بيانات الدخول الافتراضية

### لوحة الإدارة:
- تسجيل الدخول عبر Manus OAuth (الحساب الذي أنشأ المشروع = مدير النظام تلقائياً)

### المندوب التجريبي:
- **اسم المستخدم:** `driver1`
- **كلمة المرور:** `123456`
- **الاسم:** محمد علي

### إضافة مندوبين جدد:
- من لوحة الإدارة → المندوبون → إضافة مندوب

---

## 5. هيكل المنظومة

```
┌─────────────────────────────────────────────────────────────┐
│                    قاعدة البيانات المشتركة                   │
│              (MySQL - delivery-admin backend)                │
└──────────────┬──────────────────┬──────────────────┬────────┘
               │                  │                  │
    ┌──────────▼──────┐  ┌────────▼──────┐  ┌───────▼──────┐
    │  لوحة الإدارة   │  │ تطبيق المندوب │  │ تطبيق العميل │
    │    (ويب)        │  │    (Expo)     │  │    (Expo)    │
    │                 │  │               │  │              │
    │ • إدارة طلبات  │  │ • طلبات متاحة│  │ • إنشاء طلب │
    │ • إدارة مندوبين│  │ • طلبي الحالي│  │ • تتبع الطلب│
    │ • خريطة GPS    │  │ • خريطة GPS  │  │ • عداد وقت  │
    │ • إحصائيات     │  │               │  │              │
    └─────────────────┘  └───────────────┘  └──────────────┘
```

---

## 6. مراحل الطلب

```
جديد (new) → مقبول (accepted) → قيد التوصيل (in_delivery) → تم التسليم (delivered)
```

| المرحلة | من يغيرها | الإشعار |
|---------|-----------|---------|
| جديد | العميل (إنشاء طلب) | إشعار للإدارة والمندوبين |
| مقبول | المندوب (قبول الطلب) | إشعار للعميل |
| قيد التوصيل | المندوب | تحديث تلقائي للعميل |
| تم التسليم | المندوب | إشعار للعميل |

---

## 7. API Endpoints الرئيسية

| Endpoint | النوع | الوصف |
|----------|-------|-------|
| `auth.customerRegister` | POST | تسجيل عميل جديد |
| `auth.customerLogin` | POST | تسجيل دخول عميل |
| `auth.driverLogin` | POST | تسجيل دخول مندوب |
| `orders.create` | POST | إنشاء طلب جديد |
| `orders.available` | GET | الطلبات المتاحة للمندوبين |
| `orders.driverAccept` | POST | قبول طلب من مندوب |
| `orders.updateStatus` | POST | تحديث حالة الطلب |
| `orders.customerActiveOrder` | GET | الطلب النشط للعميل |
| `orders.myActiveOrder` | GET | الطلب النشط للمندوب |
| `drivers.updateLocation` | POST | تحديث موقع GPS للمندوب |
| `drivers.getOnlineDrivers` | GET | المندوبون المتصلون |
