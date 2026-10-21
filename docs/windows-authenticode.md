# توقيع Masdar MPos على Windows

يستخدم بناء Electron إعدادات التوقيع الرسمية من `electron-builder` عبر متغيري البيئة:

- `CSC_LINK`: مسار ملف شهادة Authenticode بصيغة `.pfx` أو رابط آمن للشهادة.
- `CSC_KEY_PASSWORD`: كلمة مرور ملف الشهادة.

يجب توفير المتغيرين في بيئة الإصدار فقط، وليس داخل المستودع أو `package.json`. عند تشغيل `pnpm run desktop:update` يتم تمريرهما تلقائياً إلى `electron-builder`، ويظهر تحذير واضح إذا لم يكونا متوفرين.

مثال Windows PowerShell:

```powershell
$env:CSC_LINK = "C:\secure\masdar-code-signing.pfx"
$env:CSC_KEY_PASSWORD = "<password-from-secret-store>"
pnpm run desktop:update:patch
```

يجب أن تكون الشهادة صادرة من جهة موثوقة ومطابقة لاسم الناشر الرسمي، مع تفعيل RFC 3161 timestamp في بيئة البناء. لا تستخدم شهادة self-signed للإنتاج؛ فهي لا تمنع تحذيرات SmartScreen. بعد الرفع، يجب اختبار خصائص التوقيع من جهاز Windows قبل نشر الإصدار للعملاء.
