# تقرير أمني أولي — 2026-09-01T06:08:01.591Z

## نطاق الفحص
فحص دفاعي غير هدّام لمستودع delivery-admin وخدمة WhatsApp على الجهاز المتصل.

## تدقيق الاعتماديات
تقرير pnpm audit الإنتاجي أحصى 684 اعتماداً: 1 حرجة، 23 عالية، 49 متوسطة، و10 منخفضة. يجب تفسير هذه الأرقام بعد فصل الثغرات العابرة غير المستغلة فعلياً عن مسارات التشغيل.

### الثغرات الحرجة والعالية
- **critical — fast-xml-parser**: fast-xml-parser has an entity encoding bypass via regex injection in DOCTYPE entity names. التوصية: Upgrade to version 5.3.5 or later. الإصلاح: >=5.3.5. المصدر: https://github.com/advisories/GHSA-m7jm-9gc2-mpf2
- **high — xlsx**: Prototype Pollution in sheetJS. التوصية: None. الإصلاح: <0.0.0. المصدر: https://github.com/advisories/GHSA-4r6h-8v6p-xvw6
- **high — xlsx**: SheetJS Regular Expression Denial of Service (ReDoS). التوصية: None. الإصلاح: <0.0.0. المصدر: https://github.com/advisories/GHSA-5pgg-2g8v-p4x9
- **high — @trpc/server**: tRPC has possible prototype pollution in `experimental_nextAppDirCaller`. التوصية: Upgrade to version 11.8.0 or later. الإصلاح: >=11.8.0. المصدر: https://github.com/advisories/GHSA-43p4-m455-4f4j
- **high — fast-xml-parser**: fast-xml-parser has RangeError DoS Numeric Entities Bug. التوصية: Upgrade to version 5.3.4 or later. الإصلاح: >=5.3.4. المصدر: https://github.com/advisories/GHSA-37qj-frw5-hhjh
- **high — fast-xml-parser**: fast-xml-parser affected by DoS through entity expansion in DOCTYPE (no expansion limit). التوصية: Upgrade to version 5.3.6 or later. الإصلاح: >=5.3.6. المصدر: https://github.com/advisories/GHSA-jmr7-xgp7-cmfj
- **high — fast-xml-parser**: fast-xml-parser affected by numeric entity expansion bypassing all entity expansion limits (incomplete fix for CVE-2026-26278). التوصية: Upgrade to version 5.5.6 or later. الإصلاح: >=5.5.6. المصدر: https://github.com/advisories/GHSA-8gc5-j5rx-235r
- **high — path-to-regexp**: path-to-regexp vulnerable to Regular Expression Denial of Service via multiple route parameters. التوصية: Upgrade to version 0.1.13 or later. الإصلاح: >=0.1.13. المصدر: https://github.com/advisories/GHSA-37ch-88jc-xwx2
- **high — lodash-es**: lodash vulnerable to Code Injection via `_.template` imports key names. التوصية: Upgrade to version 4.18.0 or later. الإصلاح: >=4.18.0. المصدر: https://github.com/advisories/GHSA-r5fr-rjxr-66jc
- **high — lodash**: lodash vulnerable to Code Injection via `_.template` imports key names. التوصية: Upgrade to version 4.18.0 or later. الإصلاح: >=4.18.0. المصدر: https://github.com/advisories/GHSA-r5fr-rjxr-66jc
- **high — drizzle-orm**: Drizzle ORM has SQL injection via improperly escaped SQL identifiers. التوصية: Upgrade to version 0.45.2 or later. الإصلاح: >=0.45.2. المصدر: https://github.com/advisories/GHSA-gpj5-g38j-94v9
- **high — axios**: Axios: Incomplete Fix for CVE-2025-62718 — NO_PROXY Protection Bypassed via RFC 1122 Loopback Subnet (127.0.0.0/8) in Axios 1.15.0. التوصية: Upgrade to version 1.15.1 or later. الإصلاح: >=1.15.1. المصدر: https://github.com/advisories/GHSA-pmwg-cvhr-8vh7
- **high — axios**: Axios: Prototype Pollution Gadgets - Response Tampering, Data Exfiltration, and Request Hijacking. التوصية: Upgrade to version 1.15.1 or later. الإصلاح: >=1.15.1. المصدر: https://github.com/advisories/GHSA-pf86-5x62-jrwf
- **high — axios**: Axios: Header Injection via Prototype Pollution. التوصية: Upgrade to version 1.15.1 or later. الإصلاح: >=1.15.1. المصدر: https://github.com/advisories/GHSA-6chq-wfr3-2hj9
- **high — axios**: Axios is Vulnerable to Denial of Service via __proto__ Key in mergeConfig. التوصية: Upgrade to version 1.13.5 or later. الإصلاح: >=1.13.5. المصدر: https://github.com/advisories/GHSA-43fc-jf86-j433
- **high — axios**: Axios has prototype pollution read-side gadgets in HTTP adapter that allow credential injection and request hijacking. التوصية: Upgrade to version 1.15.2 or later. الإصلاح: >=1.15.2. المصدر: https://github.com/advisories/GHSA-q8qp-cvcw-x6jj
- **high — axios**: Axios: Regular Expression Denial of Service (ReDoS) via Cookie Name Injection. التوصية: Upgrade to version 1.16.0 or later. الإصلاح: >=1.16.0. المصدر: https://github.com/advisories/GHSA-hfxv-24rg-xrqf
- **high — axios**: Allocation of Resources Without Limits or Throttling in Axios. التوصية: Upgrade to version 1.16.0 or later. الإصلاح: >=1.16.0. المصدر: https://github.com/advisories/GHSA-777c-7fjr-54vf
- **high — axios**: Axios: Proxy-Authorization Credential Leak to Origin Server Across HTTP-to-HTTPS Redirect in Axios Node.js HTTP Adapter. التوصية: Upgrade to version 1.16.0 or later. الإصلاح: >=1.16.0. المصدر: https://github.com/advisories/GHSA-p92q-9vqr-4j8v
- **high — axios**: Axios: Proxy-Authorization header leaks to redirect target when proxy is re-evaluated to direct connection. التوصية: Upgrade to version 1.16.0 or later. الإصلاح: >=1.16.0. المصدر: https://github.com/advisories/GHSA-j5f8-grm9-p9fc
- **high — axios**: axios Vulnerable to Credential Theft and Response Hijacking via Prototype Pollution Gadget in Config Merge. التوصية: Upgrade to version 1.15.2 or later. الإصلاح: >=1.15.2. المصدر: https://github.com/advisories/GHSA-3g43-6gmg-66jw
- **high — axios**: axios Vulnerable to Full Man-in-the-Middle via Prototype Pollution Gadget in `config.proxy`. التوصية: Upgrade to version 1.16.0 or later. الإصلاح: >=1.16.0. المصدر: https://github.com/advisories/GHSA-35jp-ww65-95wh
- **high — form-data**: form-data: CRLF injection in form-data via unescaped multipart field names and filenames. التوصية: Upgrade to version 4.0.6 or later. الإصلاح: >=4.0.6. المصدر: https://github.com/advisories/GHSA-hmw2-7cc7-3qxx
- **high — nanoid**: nanoid: non-secure generators can loop indefinitely with negative size. التوصية: Upgrade to version 5.1.16 or later. الإصلاح: >=5.1.16. المصدر: https://github.com/advisories/GHSA-28wg-ghj8-5hjv

## خدمة WhatsApp على الجهاز المتصل
- الخدمة تستمع على `0.0.0.0:8790`، والمنفذ مسموح من الإنترنت عبر UFW؛ حتى مع مفتاح API فهذا يزيد سطح الهجوم.
- خدمة systemd تعمل كمستخدم `ubuntu`، لكن خصائص العزل الحالية غير مفعّلة: `NoNewPrivileges=no`, `PrivateTmp=no`, `ProtectHome=no`, `ProtectSystem=no`.
- صلاحيات مجلد الخدمة `775` وملف الخادم `644`، ومجلد الجلسة مملوك للمستخدم نفسه.
- سجل الخدمة يتضمن دورياً انقطاعات WhatsApp 428/503؛ هذه مؤشرات موثوقية وليست وحدها دليلاً على اختراق.

## أولوية فورية
1. تقييد 8790 إلى عنوان IP موثوق أو ربط الخدمة على localhost خلف التطبيق، مع عدم تعريضه مباشرة للإنترنت.
2. تشديد systemd بعد أخذ نسخة من الوحدة والتحقق من مسارات الكتابة المطلوبة.
3. تدوير مفتاح API إذا كان قد ظهر في سجلات أو ملفات قابلة للقراءة، ومراجعة أسرار البيئة دون طباعتها.
4. تحديث الاعتماديات ذات الإصلاحات المؤكدة عبر تحديثات صغيرة واختبارات، لا عبر ترقية عشوائية شاملة.

## مراجع
- pnpm audit: تقرير محلي صادر من سجل npm، وتظهر روابط GitHub advisory لكل بند أعلاه.
- إرشادات systemd.exec الأمنية: https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html
- إرشادات OWASP لإدارة الأسرار: https://owasp.org/www-community/vulnerabilities/Use_of_hard-coded_password
