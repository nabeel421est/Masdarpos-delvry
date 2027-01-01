/**
 * تعريف أقسام النظام الإداري (المحاسبة، الأقساط، المشتريات...) في مكان واحد.
 * كل قسم صفحة حقيقية: الخادم يتحقق من الحقول المعرّفة هنا، والواجهة تبني منها الجدول والنموذج.
 *
 * صيغة الحقل المختصرة: "key!~عربي~English~type~options" و«!» تعني إلزامي.
 * الأنواع: text, textarea, number, money, date, bool, select, ref, lines
 * وقسم الإعدادات يقبل جزءاً أخيراً هو القيمة الأولى قبل أي حفظ: "key~عربي~English~type~options~default".
 * خيارات select: "value=عربي=English,..." وخيارات ref: اسم المصدر، وخيارات lines: اسم الجدول في LINE_TABLES.
 */
export type ErpFieldType = "text" | "textarea" | "number" | "money" | "date" | "bool" | "select" | "ref" | "lines";
export type ErpOption = { value: string; ar: string; en: string };
export type ErpField = {
  key: string;
  ar: string;
  en: string;
  type: ErpFieldType;
  required: boolean;
  options?: ErpOption[];
  source?: string;
  columns?: ErpField[];
  /** القيمة قبل أول حفظ (للإعدادات). */
  initial?: string;
};
export type ErpRefValue = { id: string; label: string };
export type ErpSection = {
  key: string;
  ar: string;
  en: string;
  kind: "records" | "settings" | "report";
  prefix?: string;
  fields: ErpField[];
  /** حقل المبلغ الظاهر في القائمة، أو lines لجمع أسطر الأصناف. */
  amount?: string;
  /** أثر المستند المكتمل على رصيد الأصناف. */
  stock?: "in" | "out" | "signed";
  /** يُرحّل إلى القوائم المحاسبية عند الاعتماد. */
  ledger?: "journal" | "voucher";
  noteAr?: string;
  noteEn?: string;
  /** اسم التبويب في صفحة إعدادات النظام. */
  tab?: { ar: string; en: string };
  /** تقرير لا يحتاج نطاق تاريخ. */
  noRange?: boolean;
};

const YES_NO = "yes=نعم=Yes,no=لا=No";
const ACTIVE = "status!~الحالة~Status~select~active=نشط=Active,inactive=غير نشط=Inactive";
const DONE = "status!~الحالة~Status~select~pending=عملية معلقة=Pending,completed=عملية مكتملة=Completed";
const APPROVAL = "status!~الحالة~Status~select~approved=معتمد=Approved,draft=غير معتمد=Not approved";
const DATE = "date!~التاريخ~Date~date";
const NOTES = "notes~الملاحظات~Notes~textarea";
const BRANCH = "branch~الفرع~Branch~ref~@branches";
const METHOD = "method~طريقة الدفع~Payment method~ref~payment-methods";
const EVERY = "every!~التكرار كل~Repeat every~number";
const PERIOD = "period!~الفترة~Period~select~day=يوم=Day,week=أسبوع=Week,month=شهر=Month,year=سنة=Year";
const TIMES = "times!~عدد مرات التكرار~Number of times~number";
const COST_CENTER = "costCenter~مركز التكلفة~Cost center~ref~cost-centers";
const ITEMS = "lines!~الأصناف~Items~lines~items";

const LINE_TABLES: Record<string, string[]> = {
  items: ["product!~الصنف~Product~ref~@products", "qty!~الكمية~Quantity~number", "price~سعر الوحدة~Unit price~money", "note~ملاحظة~Note~text"],
  stock: ["product!~الصنف~Product~ref~@products", "qty!~الكمية~Quantity~number", "price~تكلفة الوحدة~Unit cost~money", "note~ملاحظة~Note~text"],
  adjust: ["product!~الصنف~Product~ref~@products", "direction!~النوع~Type~select~in=إضافة=Add,out=خصم=Subtract", "qty!~الكمية~Quantity~number", "note~ملاحظة~Note~text"],
  journal: ["account!~الحساب~Account~ref~@accounts", "debit~مدين~Debit~money", "credit~دائن~Credit~money", "costCenter~مركز التكلفة~Cost center~ref~cost-centers", "statement~البيان~Statement~text"],
  budget: ["account!~الحساب~Account~ref~@accounts", "costCenter~مركز التكلفة~Cost center~ref~cost-centers", "amount!~المبلغ~Amount~money"],
  values: ["value!~القيمة~Value~text"],
};

function parseField(spec: string): ErpField {
  const [rawKey, ar, en, type, options, initial] = spec.split("~");
  const field: ErpField = { key: rawKey.replace("!", ""), ar, en, type: type as ErpFieldType, required: rawKey.endsWith("!") };
  if (initial) field.initial = initial;
  if (type === "select") {
    field.options = options.split(",").map(option => {
      const [value, optionAr, optionEn] = option.split("=");
      return { value, ar: optionAr, en: optionEn ?? optionAr };
    });
  }
  if (type === "ref") field.source = options;
  if (type === "lines") field.columns = LINE_TABLES[options].map(parseField);
  return field;
}

type Extra = Partial<Omit<ErpSection, "key" | "ar" | "en" | "kind" | "fields">>;
const records = (key: string, ar: string, en: string, fields: string[], extra: Extra = {}): ErpSection => ({ key, ar, en, kind: "records", fields: fields.map(parseField), ...extra });
const settings = (key: string, ar: string, en: string, fields: string[], extra: Extra = {}): ErpSection => ({ key, ar, en, kind: "settings", fields: fields.map(parseField), ...extra });
const report = (key: string, ar: string, en: string, extra: Extra = {}): ErpSection => ({ key, ar, en, kind: "report", fields: [], ...extra });
const recordOnly = (ar: string, en: string): Extra => ({ noteAr: ar, noteEn: en });

const noteDocument = (key: string, ar: string, en: string, prefix: string, party: string) => records(key, ar, en, [
  DATE, party, "invoice~رقم الفاتورة الأصلية~Original invoice~text", BRANCH, ITEMS, DONE,
  "payStatus~حالة الدفع~Payment status~select~pending=معلقة=Pending,due=آجل=Due,partial=جزئي=Partial,paid=مدفوع=Paid", NOTES,
], { prefix, amount: "lines", ...recordOnly("الإشعار مستند مسجّل، ولا يغيّر رصيد المخزون أو حساب الطرف تلقائياً.", "The note is recorded only; it does not change stock or the account balance.") });

const installment = (key: string, ar: string, en: string, prefix: string, party: string) => records(key, ar, en, [
  party, "amount!~المبلغ الإجمالي~Total amount~money", "startDate!~تاريخ أول قسط~First due date~date",
  "schedule!~جدول الدفع~Schedule~select~week=أسبوعي=Weekly,twoweeks=كل أسبوعين=Every two weeks,month=شهري=Monthly,quarter=كل ثلاثة أشهر=Quarterly,year=سنوي=Yearly",
  "count!~عدد الأقساط~Number of installments~number", "paidCount~الأقساط المسددة~Installments paid~number",
  "invoice~رقم الفاتورة~Invoice number~text", BRANCH, NOTES,
], { prefix, amount: "amount" });

const voucher = (key: string, ar: string, en: string, prefix: string, debit: string, credit: string, party: string[]) => records(key, ar, en, [
  DATE, "amount!~المبلغ~Amount~money", METHOD, `debitAccount!~${debit}~ref~@accounts`, `creditAccount!~${credit}~ref~@accounts`, ...party,
  COST_CENTER, "statement~البيان~Statement~text", "documentNo~المرجع~External reference~text", APPROVAL, NOTES,
], { prefix, amount: "amount", ledger: "voucher" });

export const ERP_SECTIONS: ErpSection[] = [
  // ===== النظام المحاسبي =====
  records("accounts", "الحسابات", "Accounts", [
    "code!~رقم الحساب~Account code~text", "name!~اسم الحساب~Account name~text",
    "type!~نوع الحساب~Account type~select~asset=الأصول=Assets,liability=الخصوم=Liabilities,equity=حقوق الملكية=Equity,purchase=صافي المشتريات=Net purchases,sale=صافي المبيعات=Net sales,expense=المصروفات=Expenses,revenue=الإيرادات=Revenues",
    "category~الفئة~Category~select~operating=تشغيلية=Operating,investing=استثمارية=Investing,financing=تمويلية=Financing,tax=زكاة وضريبة دخل=Zakat and income tax",
    BRANCH, "currency~العملة~Currency~ref~currencies", ACTIVE, NOTES,
  ], recordOnly("تضاف هذه الحسابات إلى الحسابات الأساسية في شجرة الحسابات، وتظهر معها في القيود والسندات.", "These accounts are added to the basic chart and can be used in entries and vouchers.")),
  records("journal-entries", "القيود اليومية", "Journal entries", [
    DATE, "kind~النوع~Type~select~manual=يدوي=Manual,opening=قيد افتتاحي=Opening entry", BRANCH, "statement~البيان~Statement~text",
    "lines!~أسطر القيد~Entry lines~lines~journal", APPROVAL, NOTES,
  ], { prefix: "JV", ledger: "journal", ...recordOnly("لا يُحفظ القيد إلا إذا تساوى المدين والدائن. القيود المعتمدة فقط تدخل في القوائم المالية.", "Debit and credit must be equal. Only approved entries reach the financial statements.") }),
  records("recurring-journals", "القيود الدورية", "Recurring entries", [
    "title!~العنوان~Title~text", "startDate!~تاريخ البداية~Start date~date", EVERY, PERIOD, TIMES, "lines!~أسطر القيد~Entry lines~lines~journal", ACTIVE, NOTES,
  ], { prefix: "RJ", ...recordOnly("جدول القيد محفوظ، وإصدار القيود في مواعيدها ما زال يدوياً.", "The schedule is saved; entries are still issued by hand.") }),
  report("all-vouchers", "كل السندات", "All vouchers"),
  voucher("payment-vouchers", "سندات الصرف", "Payment vouchers", "PV", "حساب المستلم~Recipient account", "يُدفع من حساب~Paid from", ["supplier~المورد~Supplier~ref~suppliers", "person~اسم المستلم~Recipient name~text"]),
  voucher("receipt-vouchers", "سندات القبض", "Receipt vouchers", "RV", "يودع في حساب~Deposited to", "حساب الدافع~Payer account", ["customer~العميل~Customer~ref~@customers", "person~اسم الدافع~Payer name~text"]),
  voucher("transfer-vouchers", "سندات التحويل", "Transfer vouchers", "TV", "إلى حساب~To account", "من حساب~From account", []),
  report("item-balances", "أرصدة الأصناف", "Item balances", { noRange: true }),
  report("customer-balances", "أرصدة العملاء", "Customer balances", { noRange: true }),
  report("supplier-balances", "أرصدة الموردين", "Supplier balances", { noRange: true, ...recordOnly("الرصيد = المشتريات المستلمة ناقص سندات الصرف المعتمدة باسم المورد.", "Balance = received purchases minus approved payment vouchers for the supplier.") }),
  report("account-ledger", "كشف حركة الحسابات", "Account ledger"),
  report("trial-balance", "ميزان المراجعة", "Trial balance"),
  report("income-statement", "قائمة الدخل", "Income statement"),
  report("financial-position", "المركز المالي", "Financial position"),
  records("budgets", "الميزانيات", "Budgets", [
    "title!~الاسم~Name~text", "startDate!~تاريخ البداية~Start date~date", "endDate!~تاريخ النهاية~End date~date",
    "kind!~نوع الميزانية~Budget type~select~general=ميزانية عامة=General,operating=ميزانية التشغيل=Operating,capital=ميزانية رأس المال=Capital,project=ميزانية المشروع=Project,department=ميزانية القسم=Department",
    "status!~حالة الميزانية~Budget status~select~review=قيد المراجعة=Under review,approved=تمت الموافقة عليه=Approved,rejected=مرفوضة=Rejected", "lines!~الحسابات~Accounts~lines~budget",
  ], { prefix: "BG", amount: "lines" }),
  report("cash-flow", "قائمة التدفقات النقدية", "Cash flow statement"),
  report("profit-distribution", "توزيع الأرباح والخسائر", "Profit and loss distribution", recordOnly("يوزع صافي قائمة الدخل على الشركاء حسب نسبهم في قسم جاري الشركاء.", "Splits the net result between partners by their share.")),
  records("assets", "إهلاكات الأصول", "Asset depreciation", [
    "code~رقم الأصل~Asset number~text", "name!~اسم الأصل~Asset name~text", "account~حساب الأصل~Asset account~ref~@accounts", "purchaseDate!~تاريخ الشراء~Purchase date~date",
    "value!~القيمة~Value~money", "count!~العدد~Count~number", "salvage~القيمة المتبقية~Residual value~money", "years!~مدة الإهلاك (سنة)~Useful life (years)~number",
    "status!~الحالة~Status~select~active=نشط=Active,inactive=غير نشط=Inactive,sold=تم البيع=Sold", NOTES,
  ], { amount: "value" }),
  report("asset-depreciation", "تقرير إهلاك الأصول", "Depreciation report", { noRange: true }),
  records("cost-centers", "مراكز التكلفة", "Cost centers", ["code!~الرقم~Code~text", "name!~الاسم~Name~text", "parent~المركز الرئيسي~Parent~ref~cost-centers", ACTIVE, NOTES]),
  report("cost-center-details", "مراكز التكلفة التفصيلي", "Detailed cost centers"),
  records("partners", "جاري الشركاء", "Partners", ["name!~اسم الشريك~Partner name~text", "phone~الهاتف~Phone~text", "share!~نسبة الشراكة %~Share %~number", "capital~رأس المال~Capital~money", "account~الحساب الجاري~Current account~ref~@accounts", ACTIVE, NOTES], { amount: "capital" }),
  records("cheque-books", "إدارة دفاتر الشيكات", "Cheque books", ["bank!~اسم البنك~Bank~text", "bookNo!~رقم دفتر الشيك~Book number~text", "first!~الرقم التسلسلي الأول~First number~number", "last!~الرقم التسلسلي الأخير~Last number~number", "currency~العملة~Currency~ref~currencies", ACTIVE, NOTES]),
  records("paid-cheques", "الشيكات المدفوعة", "Paid cheques", [
    "chequeNo!~رقم الشيك~Cheque number~text", "book~دفتر الشيكات~Cheque book~ref~cheque-books", "name!~الاسم على الشيك~Name on cheque~text", "amount!~المبلغ~Amount~money", "date!~تاريخ الإصدار~Issue date~date", "dueDate!~تاريخ الاستحقاق~Due date~date",
    "recipientAccount~حساب المستلم~Recipient account~ref~@accounts", "bankAccount~حساب البنك~Bank account~ref~@accounts", BRANCH,
    "status!~الحالة~Status~select~issued=أُصدر=Issued,delivered=سُلّم=Delivered,collected=حُصّل=Collected,rejected=مرفوض=Rejected", NOTES,
  ], { amount: "amount" }),
  records("received-cheques", "الشيكات المستلمة", "Received cheques", [
    "chequeNo!~رقم الشيك~Cheque number~text", "bank~البنك~Bank~text", "name!~الاسم على الشيك~Name on cheque~text", "amount!~المبلغ~Amount~money", "date!~تاريخ الإصدار~Issue date~date", "dueDate!~تاريخ الاستحقاق~Due date~date",
    "customer~العميل~Customer~ref~@customers", "collectAccount~حساب التحصيل~Collection account~ref~@accounts", "fees~رسوم الإيداع~Deposit fees~money", "endorsement~التظهير~Endorsement~text", BRANCH,
    "status!~الحالة~Status~select~received=استُلم=Received,deposited=أودِع=Deposited,collected=حُصّل=Collected,rejected=مرفوض=Rejected", NOTES,
  ], { amount: "amount" }),
  records("payment-methods", "طرق الدفع", "Payment methods", ["name!~العنوان~Name~text", "sort~الترتيب~Order~number", "kind!~نوع طريقة الدفع~Type~select~cash=نقدا=Cash,card=شبكة=Card,cheque=شيك=Cheque,transfer=تحويل بنكي=Bank transfer,other=أخرى=Other", "account~الحساب~Account~ref~@accounts", ACTIVE],
    recordOnly("تُستخدم في السندات والمصروفات. أزرار الدفع في الكاشير تُضبط من إعدادات نقاط البيع.", "Used in vouchers and expenses. Till payment buttons are set in point-of-sale settings.")),
  records("currencies", "العملات", "Currencies", ["name!~العنوان~Name~text", "code!~الكود~Code~text", "symbol~الرمز~Symbol~text", "rate!~سعر الصرف~Exchange rate~number", ACTIVE]),
  settings("accounting-settings", "إعدادات النظام المحاسبي", "Accounting settings", [
    "yearStart~بداية السنة المالية (شهر)~Fiscal year first month~number", "yearEnd~نهاية السنة المالية (شهر)~Fiscal year last month~number",
    `manualApproval~السندات والقيود الجديدة تحتاج اعتماداً~New vouchers and entries need approval~select~${YES_NO}`,
    `requireCostCenter~إلزامية مركز التكلفة في السندات~Cost center required in vouchers~select~${YES_NO}`,
    "lockEditDays~تعطيل التعديل بعد (أيام)~Lock editing after (days)~number", "lockDeleteDays~تعطيل الحذف بعد (أيام)~Lock deleting after (days)~number",
  ], recordOnly("تُطبَّق على السندات والقيود. اترك الأيام فارغة لعدم التقييد. لا يستطيع المستخدم اعتماد سند جديد مباشرة عند تفعيل الاعتماد، بل يحفظه ثم يعتمده بالتعديل.", "Applied to vouchers and entries. Leave the days empty for no limit.")),

  // ===== الأقساط =====
  installment("payment-installments", "أقساط الدفع", "Payment installments", "IP", "supplier!~المورد~Supplier~ref~suppliers"),
  installment("receipt-installments", "أقساط القبض", "Receipt installments", "IR", "customer!~العميل~Customer~ref~@customers"),
  report("installments-due", "الأقساط المستحقة", "Installments due", { noRange: true }),
  settings("installment-settings", "إعدادات الأقساط", "Installment settings", [
    `requireInvoice~إلزام رقم الفاتورة عند إضافة قسط~Invoice number required~select~${YES_NO}`, "alertDays~التنبيه قبل الاستحقاق (أيام)~Alert before due date (days)~number",
    "minAmount~الحد الأدنى لمبلغ الأقساط~Minimum amount~money", "maxCount~الحد الأقصى لعدد الأقساط~Maximum installments~number",
  ]),

  // ===== المخزون =====
  report("bundled-products", "الأصناف التجميعية", "Bundled products", { noRange: true }),
  report("manufactured-products", "الأصناف التصنيعية", "Manufactured products", { noRange: true }),
  report("unit-prices", "التسعير بوحدات أخرى", "Prices in other units", { noRange: true }),
  records("stock-issue-orders", "أوامر الصرف المخزنية", "Stock issue orders", [DATE, BRANCH, "person~المستلم~Recipient~text", "lines!~الأصناف~Items~lines~stock", DONE, NOTES], { prefix: "SO", amount: "lines", stock: "out", ...recordOnly("عند اختيار «عملية مكتملة» تُخصم الكميات من رصيد الأصناف ويُقفل الأمر.", "Completing the order subtracts the quantities from stock and locks it.") }),
  records("stock-supply-orders", "أوامر التوريد المخزنية", "Stock supply orders", [DATE, BRANCH, "person~المستلم~Recipient~text", "lines!~الأصناف~Items~lines~stock", DONE, NOTES], { prefix: "SI", amount: "lines", stock: "in", ...recordOnly("عند اختيار «عملية مكتملة» تُضاف الكميات إلى رصيد الأصناف ويُقفل الأمر.", "Completing the order adds the quantities to stock and locks it.") }),
  records("stock-adjustments", "تسوية المخزون", "Stock adjustments", [DATE, BRANCH, "lines!~الأصناف~Items~lines~adjust", DONE, NOTES], { prefix: "SA", stock: "signed", ...recordOnly("عند اختيار «عملية مكتملة» يتغير رصيد الأصناف وتُقفل التسوية.", "Completing the adjustment changes stock and locks it.") }),
  records("stock-transfers", "تحويل المخزون", "Stock transfers", [
    DATE, "fromBranch!~من الفرع~From branch~ref~@branches", "toBranch!~إلى الفرع~To branch~ref~@branches", "lines!~الأصناف~Items~lines~stock", "shipping~الشحن~Shipping~money",
    "status!~الحالة~Status~select~pending=عملية معلقة=Pending,sent=تم الإرسال=Sent,completed=عملية مكتملة=Completed", NOTES,
  ], { prefix: "TR", amount: "lines", ...recordOnly("رصيد الأصناف في masdarPos موحّد لكل الفروع، لذلك يُسجَّل التحويل دون تغيير الرصيد.", "Stock is shared by all branches, so a transfer is recorded without changing it.") }),
  records("brands", "العلامات التجارية", "Brands", ["code~الكود~Code~text", "name!~الاسم~Name~text", "alias~الاسم المستعار~Alias~text", `showInPos~العرض في نقاط البيع~Show in point of sale~select~${YES_NO}`, ACTIVE]),
  records("units", "الوحدات", "Units", ["code!~كود الوحدة~Unit code~text", "name!~اسم الوحدة~Unit name~text", "base~الوحدة الأساسية~Base unit~ref~units", "operator~العملية~Operation~select~*=×=×,/=÷=÷,+=+=+,-=-=-", "value~قيمة العملية~Operation value~number"]),
  records("variants", "المتغيرات", "Variants", ["name!~الاسم~Name~text", "lines~القيم~Values~lines~values"]),

  // ===== المبيعات =====
  records("quotes", "عروض الأسعار", "Price quotes", [
    DATE, "customer~العميل~Customer~ref~@customers", "customerName~اسم العميل (غير مسجل)~Customer name (not registered)~text", BRANCH, "representative~المندوب~Representative~ref~sales-representatives", ITEMS, "validUntil~صالح حتى~Valid until~date",
    "status!~الحالة~Status~select~pending=عملية معلقة=Pending,sent=تم الإرسال=Sent,completed=عملية مكتملة=Completed", NOTES,
  ], { prefix: "QT", amount: "lines" }),
  noteDocument("sales-debit-notes", "الإشعارات المدينة (المبيعات)", "Sales debit notes", "SDN", "customer!~العميل~Customer~ref~@customers"),
  noteDocument("sales-credit-notes", "الإشعارات الدائنة (المبيعات)", "Sales credit notes", "SCN", "customer!~العميل~Customer~ref~@customers"),
  records("recurring-invoices", "الفواتير الدورية", "Recurring invoices", ["title!~عنوان الفاتورة~Invoice title~text", "customer!~العميل~Customer~ref~@customers", EVERY, PERIOD, TIMES, "startDate!~تاريخ أول فاتورة~First invoice date~date", BRANCH, ITEMS, ACTIVE, NOTES],
    { prefix: "RI", amount: "lines", ...recordOnly("جدول الفاتورة محفوظ، وإصدار الفواتير في مواعيدها ما زال يدوياً.", "The schedule is saved; invoices are still issued by hand.") }),
  records("deliveries", "التسليم", "Deliveries", [DATE, "invoice!~رقم الفاتورة~Invoice number~text", "customer~العميل~Customer~ref~@customers", "address~العنوان~Address~text", "person~المستلم~Received by~text", "status!~الحالة~Status~select~packing=قيد التجهيز=Packing,delivering=قيد التوصيل=Delivering,delivered=تم التسليم=Delivered", NOTES], { prefix: "DO" }),
  records("gift-cards", "بطاقات هدية", "Gift cards", ["cardNo!~رقم البطاقة~Card number~text", "value!~القيمة~Value~money", "price~السعر~Price~money", "customer~العميل~Customer~ref~@customers", BRANCH, METHOD, "expiryDate~تاريخ انتهاء الصلاحية~Expiry date~date", ACTIVE],
    { amount: "value", ...recordOnly("البطاقات مسجّلة هنا فقط، ولا يقبلها الكاشير وسيلةَ دفع بعد.", "Cards are recorded here; the till does not accept them yet.") }),
  records("offers", "العروض والتخفيضات", "Offers and discounts", [
    "name!~الاسم~Name~text", "kind!~النوع~Type~select~invoice=عروض الفواتير=Invoice offers,items=عروض الأصناف=Item offers,single=عرض صنف واحد=Single item", "startDate!~تاريخ البدء~Start date~date", "endDate!~تاريخ الانتهاء~End date~date", BRANCH,
    "discountKind!~نوع الخصم~Discount type~select~percent=نسبة=Percent,amount=مبلغ=Amount,free=أصناف مجانية=Free items,price=سعر خاص=Special price", "value~القيمة~Value~number", "minimum~الحد الأدنى للفاتورة~Minimum invoice~money", "lines~الأصناف~Items~lines~items", ACTIVE, NOTES,
  ], recordOnly("العروض هنا لا تغيّر أسعار الكاشير بعد. لتخفيض سعر صنف الآن استخدم «سعر العرض» في صفحة الصنف.", "Offers here do not change till prices yet. Use the product's sale price for now.")),
  report("coupons-report", "تقرير كوبونات الخصم", "Coupons report"),
  report("points-balances", "نقاط العملاء", "Customer points", { noRange: true }),
  report("points-report", "تقرير نقاط العملاء", "Points report"),
  report("sales-returns", "المرتجعات", "Returns"),
  report("cancelled-sales", "مبيعات نقاط البيع الملغاة", "Cancelled POS sales"),

  // ===== المشتريات =====
  records("expenses", "قائمة المصروفات", "Expenses", [
    DATE, "category!~فئة المصروف~Category~ref~expense-categories", "amount!~المبلغ~Amount~money", "tax~الضريبة~Tax~money", METHOD, "supplier~المورد~Supplier~ref~suppliers", BRANCH, COST_CENTER,
    "payStatus!~حالة الدفع~Payment status~select~paid=مدفوع=Paid,partial=مدفوع جزئياً=Partly paid,due=آجل=Due", "dueDate~تاريخ الاستحقاق~Due date~date", DONE, "description~الوصف~Description~text", NOTES,
  ], { prefix: "EX", amount: "amount", ...recordOnly("يظهر المصروف في تقارير المصروفات. لإدخاله في القوائم المالية أضف له سند صرف أو قيداً.", "Expenses appear in the expense reports. Add a voucher or entry to reach the financial statements.") }),
  records("purchase-expenses", "مصروفات المشتريات", "Purchase expenses", [DATE, "purchase!~رقم المشتريات~Purchase reference~text", "category~فئة المصروف~Category~ref~expense-categories", "amount!~المبلغ~Amount~money", "supplier~المورد~Supplier~ref~suppliers", NOTES], { prefix: "PE", amount: "amount" }),
  records("recurring-expenses", "المصروفات الدورية", "Recurring expenses", ["title!~الوصف~Description~text", "category!~فئة المصروف~Category~ref~expense-categories", "amount!~المبلغ~Amount~money", "startDate!~تاريخ البداية~Start date~date", EVERY, PERIOD, TIMES, METHOD, BRANCH, ACTIVE, NOTES],
    { prefix: "RE", amount: "amount", ...recordOnly("الجدول محفوظ، وتسجيل المصروف في موعده ما زال يدوياً.", "The schedule is saved; each expense is still entered by hand.") }),
  records("expense-categories", "فئات المصروفات", "Expense categories", ["code!~كود الفئة~Code~text", "name!~اسم التصنيف~Name~text", "account~الحساب~Account~ref~@accounts", ACTIVE]),
  records("purchase-returns", "مرتجع شراء بدون فاتورة", "Purchase return without invoice", [DATE, "supplier!~المورد~Supplier~ref~suppliers", BRANCH, "lines!~الأصناف~Items~lines~stock", DONE, NOTES], { prefix: "PR", amount: "lines", stock: "out", ...recordOnly("عند اختيار «عملية مكتملة» تُخصم الكميات من رصيد الأصناف ويُقفل المرتجع.", "Completing the return subtracts the quantities from stock and locks it.") }),
  noteDocument("purchase-credit-notes", "الإشعارات الدائنة (المشتريات)", "Purchase credit notes", "PCN", "supplier!~المورد~Supplier~ref~suppliers"),
  noteDocument("purchase-debit-notes", "الإشعارات المدينة (المشتريات)", "Purchase debit notes", "PDN", "supplier!~المورد~Supplier~ref~suppliers"),
  report("received-quantities", "الكميات المستلمة", "Received quantities"),

  // ===== المستخدمون والمندوبون =====
  records("suppliers", "قائمة الموردين", "Suppliers", [
    "name!~الاسم~Name~text", "company~الشركة~Company~text", "phone~رقم الهاتف~Phone~text", "email~البريد الإلكتروني~Email~text", "taxNo~الرقم الضريبي~Tax number~text", "crNo~رقم السجل التجاري~Commercial registration~text",
    "country~البلد~Country~text", "city~المدينة~City~text", "address~العنوان~Address~text", BRANCH, ACTIVE, NOTES,
  ]),
  records("billers", "قائمة موظفي الكاشير", "Billers", ["name!~الاسم~Name~text", "company~الشركة~Company~text", "taxNo~الرقم الضريبي~Tax number~text", "phone~رقم الهاتف~Phone~text", "email~البريد الإلكتروني~Email~text", "address~العنوان~Address~text", "city~المدينة~City~text", "footer~الحاشية السفلية للفاتورة~Invoice footer~textarea", ACTIVE],
    recordOnly("بيانات الجهة المصدرة للفاتورة. حسابات دخول الكاشير تُنشأ من الإعدادات ← المستخدمون.", "Invoice issuer details. Cashier logins are created in Settings.")),
  report("user-activity", "سجلات المستخدمين", "User activity"),
  records("sales-representatives", "مندوبي المبيعات", "Sales representatives", [
    "name!~الاسم~Name~text", "phone~رقم الهاتف~Phone~text", "email~البريد الإلكتروني~Email~text", "kind~النوع~Type~select~wholesale=جملة=Wholesale,retail=تجزئة=Retail,private=خاص=Private", BRANCH, "address~العنوان~Address~text",
    "commissionType!~نوع العمولة~Commission type~select~paid=المدفوعات=Payments,total=المجموع العام=Grand total,fixed=مبلغ ثابت لكل فاتورة=Fixed amount per invoice", "commission!~نسبة أو مبلغ العمولة~Commission rate or amount~number",
    "latitude~خط العرض~Latitude~text", "longitude~خط الطول~Longitude~text", ACTIVE, NOTES,
  ]),
  records("representative-sales", "فواتير المندوبين", "Representative invoices", [DATE, "representative!~المندوب~Representative~ref~sales-representatives", "invoice!~رقم الفاتورة~Invoice number~text", "total!~إجمالي الفاتورة~Invoice total~money", "paid~المدفوع~Paid~money", NOTES],
    { amount: "total", ...recordOnly("اربط الفاتورة بالمندوب هنا لتُحسب عمولته؛ الكاشير لا يسجل المندوب على الفاتورة بعد.", "Link an invoice to its representative here; the till does not record one yet.") }),
  report("commissions-report", "تقرير العمولات", "Commissions report"),
  report("representative-locations", "مواقع مندوبي المبيعات", "Representative locations", { noRange: true }),
  settings("commission-settings", "إعدادات العمولات", "Commission settings", ["minimum~الحد الأدنى للعمولة~Minimum commission~money"], recordOnly("لا تُحتسب عمولة عن فاتورة تقل عمولتها عن هذا الحد.", "No commission is counted for an invoice below this amount.")),

  // ===== إعدادات النظام: التبويبات الأحد عشر نفسها في Smartlife وبقيمها =====
  settings("settings-general", "إعدادات النظام: عام", "System settings: General", [
    "siteName~اسم الموقع~Site name~text~~",
    "taxNumber~الرقم الضريبي~Tax number~text~~",
    "email~البريد الإلكتروني~Email~text~~",
    "taxType!~ضريبة~Tax~select~off=تعطيل=Disabled,item=ضريبة الصنف=Item tax,order=النظام الضريبي=Order tax,both=الإثنين معاً=Both~item",
    "itemTax!~ضريبة الصنف~Item tax rate~select~off=تعطيل=Disabled,10=10%=10%,0=0=0~10",
    "exciseTax!~الضريبة الانتقائية~Excise tax~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "deductIncludedTax!~خصم الضريبة المضمّنة عند اختيار ضريبة 0% لصنف شامل الضريبة~Deduct included tax when 0% is chosen~select~yes=نعم=Yes,no=لا=No~no",
    "loginCaptcha!~إظهار رمز التحقق قبل عملية تسجيل الدخول~Captcha before sign-in~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "editLockDays~عدد الأيام لتعطيل التحرير~Days until editing is locked~number~~365",
    "expenseCostCenter!~إلزامية تحديد مركز التكلفة عند إضافة المصروفات~Cost center required for expenses~select~yes=نعم=Yes,no=لا=No~no",
    "maintenance!~وضع الصيانة~Maintenance mode~select~yes=نعم=Yes,no=لا=No~no",
    "supplierPhone!~إلزام رقم هاتف المورد~Supplier phone required~select~yes=نعم=Yes,no=لا=No~no",
    "customerTaxNumber!~إلزام الرقم الضريبي (15 رقمًا) عند إضافة/تعديل عميل~Customer tax number (15 digits) required~select~yes=نعم=Yes,no=لا=No~no",
    "shareReports!~مشاركة تفاصيل التقارير مع مساعد التقارير الذكية~Share report details with the smart assistant~select~yes=نعم=Yes,no=لا=No~yes",
    "hideNames!~إخفاء الأسماء عند مشاركة تفاصيل التقارير الذكية~Hide names when sharing report details~select~yes=نعم=Yes,no=لا=No~no",
  ], { tab: { ar: "عام", en: "General" } }),
  settings("settings-defaults", "إعدادات النظام: العناصر الافتراضية", "System settings: Defaults", [
    "currency~العملة الافتراضية~Default currency~text~~BHD",
    "customerGroup~مجموعة العملاء الافتراضية~Default customer group~text~~General",
    "priceGroup~مجموعة الأسعار الافتراضية~Default price group~text~~Default",
    "branch~الفرع الافتراضي~Default branch~text~~المعرض رقم 1",
    "biller~الكاشير الافتراضي~Default cashier~text~~MASDAR",
    "country~الدولة الافتراضية~Default country~text~~البحرين",
    "region~المنطقة الافتراضية~Default region~text~~المحرق",
    "city~المدينة الافتراضية~Default city~text~~المحرق",
    "transferStatus!~حالة التحويلات الافتراضية~Default transfer status~select~completed=مكتمل=Completed,pending=معلق=Pending,sent=تم الإرسال=Sent~completed",
    "brand~العلامة التجارية الافتراضية~Default brand~text~~العلامة التجارية الافتراضية",
    "category~الفئة الافتراضية~Default category~text~~مياه",
    "unit~الوحدة الافتراضية~Default unit~text~~حبة PC",
    "phoneCode~رمز الاتصال الافتراضي~Default phone code~text~~+973",
  ], { tab: { ar: "العناصر الافتراضية", en: "Defaults" } }),
  settings("settings-sales", "إعدادات النظام: إعدادات المبيعات", "System settings: Sales", [
    "requireRep!~إلزامية تحديد مندوبي المبيعات~Sales representative required~select~yes=نعم=Yes,no=لا=No~no",
    "ownRepOnly!~قصر ظهور المندوب على المستخدم المرتبط به فقط~Show a representative only to the linked user~select~yes=نعم=Yes,no=لا=No~no",
    "returnDays~عدد الأيام لتعطيل مرتجع الفاتورة~Days until returns are closed~number~~365",
    "returnOtherBranch!~السماح بإرجاع فاتورة من فرع آخر~Allow returns from another branch~select~yes=نعم=Yes,no=لا=No~no",
    "spreadReturnDiscount!~توزيع الخصم تناسبياً في المرتجعات~Spread the discount over returns~select~yes=نعم=Yes,no=لا=No~no",
    "costCenterLevel!~مستوى مراكز التكلفة (المبيعات+المشتريات)~Cost center level~select~invoice=على مستوى الفاتورة=Per invoice,item=على مستوى الصنف=Per item~invoice",
    "requireCostCenter!~إلزامية مراكز التكلفة~Cost centers required~select~yes=نعم=Yes,no=لا=No~no",
    "maxPrints~الحد الأقصى لعدد طباعات الفاتورة (اتركه فارغاً لعدد غير محدود)~Maximum invoice prints (empty = unlimited)~number~~",
    "currencyLevel!~اختيار العملة (المبيعات)~Currency choice (sales)~select~invoice=على مستوى الفاتورة=Per invoice,item=على مستوى الصنف=Per item~invoice",
    "saleStatus!~حالة البيع الافتراضية~Default sale status~select~completed=مكتمل=Completed,pending=معلق=Pending~completed",
    "defaultDeferred!~تحديد طريقة الدفع آجل بشكل افتراضي~Deferred payment by default~select~yes=نعم=Yes,no=لا=No~no",
    "maxDueDays~الحد الأقصى لأجل استحقاق المبيعات (بالأيام)~Maximum sales due period (days)~number~~30",
    "taxBySystemDecimals!~حفظ الضريبة بحسب الكسور العشرية الحالية للنظام~Save tax with the system decimals~select~yes=نعم=Yes,no=لا=No~no",
    "afterSale!~صفحة مابعد البيع~Page after selling~select~sales=المبيعات=Sales,voucher=سند صرف=Voucher~voucher",
    "ownerPriceException!~استثناء المالك لأعلى وأدنى سعر~Owner exception for price limits~select~off=تعطيل=Disabled,all=تمكين (الكل)=Enabled (all),sales=تمكين (المبيعات)=Enabled (sales),quotes=تمكين (عروض الأسعار)=Enabled (quotes)~off",
    "recurringApproval!~الفواتير الدورية الجديدة تصدر بموافقة المستخدم~New recurring invoices need approval~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "requireCustomerTaxData!~إلزام اكتمال بيانات العميل الضريبية قبل البيع~Customer tax details required before a sale~select~yes=نعم=Yes,no=لا=No~no",
  ], { tab: { ar: "إعدادات المبيعات", en: "Sales" } }),
  settings("settings-purchases", "إعدادات النظام: إعدادات المشتريات", "System settings: Purchases", [
    "status!~الحالة الافتراضية للمشتريات~Default purchase status~select~received=تم الاستلام=Received,partial=جزئي=Partial,pending=معلق=Pending~received",
    "defaultDeferred!~تحديد طريقة الدفع آجل بشكل افتراضي~Deferred payment by default~select~yes=نعم=Yes,no=لا=No~no",
    "taxBySystemDecimals!~حفظ ضريبة المشتريات بحسب الكسور العشرية الحالية للنظام~Save purchase tax with the system decimals~select~yes=نعم=Yes,no=لا=No~no",
    "afterPurchase!~صفحة مابعد الشراء~Page after purchasing~select~purchases=المشتريات=Purchases,voucher=سند صرف=Voucher~purchases",
    "maxDueDays~الحد الأقصى لأجل استحقاق المشتريات (بالأيام)~Maximum purchase due period (days)~number~~30",
    "dateEntry!~ضبط تواريخ إدخال المشتريات~Purchase date entry~select~off=تعطيل=Disabled,past=السابق=Past,future=لاحق=Future,both=كلاهما=Both~off",
    "paymentBeforeInvoice!~السماح بتسجيل دفعة مشتريات بتاريخ سابق لتاريخ الفاتورة~Allow payments dated before the invoice~select~yes=نعم=Yes,no=لا=No~no",
    "buyServices!~السماح بشراء الأصناف الخدمية~Allow buying services~select~yes=نعم=Yes,no=لا=No~no",
    "currencyLevel!~اختيار العملة (المشتريات)~Currency choice (purchases)~select~invoice=على مستوى الفاتورة=Per invoice,item=على مستوى الصنف=Per item~invoice",
    "requiredField!~الحقول الإلزامية الإضافية في فاتورة الشراء~Extra required field in purchase invoices~select~none=بدون=None,reference=الرقم المرجعي=Reference,costCenter=مركز التكلفة=Cost center,terms=شروط الدفع=Payment terms,attachments=إرفاق المستندات=Attachments,notes=الملاحظات=Notes~costCenter",
    "linkSupplier!~ربط المورد بالصنف تلقائياً من فواتير الشراء~Link the supplier to items from purchases~select~yes=نعم=Yes,no=لا=No~yes",
    "ocr!~مسح فواتير الشراء ضوئياً (OCR)~Scan purchase invoices (OCR)~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "allUnits!~إظهار جميع وحدات الصنف في فواتير المشتريات~Show all item units in purchases~select~yes=نعم=Yes,no=لا=No~yes",
    "relatedUnits!~إظهار كل الوحدات المرتبطة بالوحدة الأساسية في فواتير المشتريات~Show all units linked to the base unit~select~yes=نعم=Yes,no=لا=No~no",
  ], { tab: { ar: "إعدادات المشتريات", en: "Purchases" } }),
  settings("settings-delivery", "إعدادات النظام: إعدادات التوصيل", "System settings: Delivery", [
    "deliveryTax!~تفعيل ضريبة رسوم التوصيل (المبيعات)~Tax on delivery fees (sales)~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "deliveryTaxRate!~معدل ضريبة التوصيل~Delivery tax rate~select~off=تعطيل=Disabled,10=10%=10%,0=0=0~off",
    "deliveryTaxMethod!~طريقة احتساب ضريبة التوصيل~Delivery tax method~select~inclusive=شامل=Inclusive,exclusive=باستثناء=Exclusive~inclusive",
    "shippingTax!~تفعيل ضريبة رسوم الشحن (المشتريات)~Tax on shipping fees (purchases)~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "shippingTaxRate!~معدل ضريبة الشحن~Shipping tax rate~select~off=تعطيل=Disabled,10=10%=10%,0=0=0~off",
    "shippingTaxMethod!~طريقة احتساب ضريبة الشحن~Shipping tax method~select~inclusive=شامل=Inclusive,exclusive=باستثناء=Exclusive~inclusive",
  ], { tab: { ar: "إعدادات التوصيل", en: "Delivery" } }),
  settings("settings-items", "إعدادات النظام: الأصناف", "System settings: Items", [
    "searchLimit~عدد نتائج البحث عن الأصناف في الكاشير (0 = حتى 300 نتيجة)~Item search results at the till (0 = up to 300)~number~~20",
    "salesSearchFields!~حقول البحث عن الأصناف في المبيعات ونقاط البيع~Item search fields at the till~select~all=الكل=All,barcode=الباركود=Barcode,code=الكود=Code,barcode-code=الباركود + الكود=Barcode + code,name=الاسم=Name,barcode-name=الباركود + الاسم=Barcode + name,code-name=الكود + الاسم=Code + name,all-three=الباركود + الكود + الاسم=Barcode + code + name~all",
    "salesSearchChoice!~إظهار اختيار طريقة البحث بجانب خانة البحث في المبيعات ونقاط البيع~Show the search method choice at the till~select~yes=نعم=Yes,no=لا=No~yes",
    "purchaseSearchFields!~حقول البحث عن الأصناف في المشتريات~Item search fields in purchases~select~all=الكل=All,barcode=الباركود=Barcode,code=الكود=Code,barcode-code=الباركود + الكود=Barcode + code,name=الاسم=Name,barcode-name=الباركود + الاسم=Barcode + name,code-name=الكود + الاسم=Code + name,all-three=الباركود + الكود + الاسم=Barcode + code + name~all",
    "purchaseSearchChoice!~إظهار اختيار طريقة البحث بجانب خانة البحث في المشتريات~Show the search method choice in purchases~select~yes=نعم=Yes,no=لا=No~no",
    "taxMethod!~طريقة الضريبة~Tax method~select~inclusive=شامل=Inclusive,exclusive=باستثناء=Exclusive~inclusive",
    "purchaseTaxMethod!~طريقة الضريبة (المشتريات)~Tax method (purchases)~select~inclusive=شامل=Inclusive,exclusive=باستثناء=Exclusive~inclusive",
    "variants!~متغيرات الصنف~Item variants~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "variantInCount!~إلحاق اسم المتغير باسم الصنف في ملف الجرد المخزني~Add the variant name in stock count files~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "expiry!~انتهاء صلاحية الصنف~Item expiry~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "expiryAlertDays~عدد الأيام قبل تنبيه انتهاء صلاحية الأصناف~Days before the expiry alert~number~~30",
    "imageWidth~حجم الصورة: العرض~Image width~number~~800",
    "imageHeight~حجم الصورة: الطول~Image height~number~~800",
    "thumbWidth~الصورة المصغرة: العرض~Thumbnail width~number~~150",
    "thumbHeight~الصورة المصغرة: الطول~Thumbnail height~number~~150",
    "showAll!~عرض كل الأصناف~Show all items~select~show=إظهار الأصناف التي كمياتها صفر=Show items with zero stock,hide=إخفاء الأصناف التي كمياتها صفر=Hide items with zero stock~show",
    "barcodeSeparator!~فاصلة الباركود~Barcode separator~select~dash=-=-,dot=.=.,tilde=علامة ∼=Tilde,none=بدون=None~none",
    "barcodeChars!~نمط الباركود المولَّد لكود الصنف (زر عشوائي)~Generated item barcode~select~digits=أرقام فقط=Digits only,letters=أحرف فقط=Letters only,both=أرقام وأحرف=Digits and letters~digits",
    "barcodeLength~عدد خانات باركود الصنف~Item barcode length~number~~8",
    "unitBarcodeChars!~نمط الباركود المولَّد للتسعير بوحدات أخرى~Generated unit barcode~select~code=من كود الصنف=From the item code,digits=أرقام فقط=Digits only,letters=أحرف فقط=Letters only,both=أرقام وأحرف=Digits and letters~digits",
    "unitBarcodeLength~عدد خانات باركود الوحدات الأخرى~Unit barcode length~number~~8",
    "costFromPurchase!~تحديث التكلفة مع الشراء~Update cost on purchase~select~yes=نعم=Yes,no=لا=No~yes",
    "issueAffectsCost!~تأثير أوامر الصرف المخزنية على متوسط التكلفة~Issue orders affect average cost~select~yes=نعم=Yes,no=لا=No~no",
    "supplyAffectsCost!~تأثير أوامر التوريد المخزنية على متوسط التكلفة~Supply orders affect average cost~select~yes=نعم=Yes,no=لا=No~no",
    "valueAtAverage!~تقييم قيد أوامر الصرف/التوريد المخزنية بمتوسط التكلفة~Value stock orders at average cost~select~yes=نعم=Yes,no=لا=No~no",
    "netOrderCost!~تكلفة أوامر الصرف/التوريد المخزنية تُدخل صافية بدون ضريبة (حتى للأصناف الشاملة)~Stock order cost is entered without tax~select~yes=نعم=Yes,no=لا=No~no",
    "discountAffectsCost!~تأثير الخصم على متوسط التكلفة في المشتريات~Discount affects average cost in purchases~select~yes=نعم=Yes,no=لا=No~yes",
    "transferPricing!~طريقة تسعير الأصناف عند التحويل المخزني~Transfer pricing~select~average=متوسط التكلفة=Average cost,last=آخر تكلفة شراء=Last purchase cost~average",
    "discountToStock!~ترحيل خصم المشتريات إلى حساب المخزون (أو المشتريات) بدل الخصم المكتسب~Post purchase discount to stock~select~yes=نعم=Yes,no=لا=No~no",
    "expenseSpread!~طريقة توزيع المصروفات~Expense distribution~select~cost=حسب التكلفة=By cost,quantity=حسب الكمية=By quantity,manual=يدوي=Manual~cost",
    "priceFromCost!~السعر كنسبة مئوية من التكلفة~Price as a percentage of cost~select~yes=نعم=Yes,no=لا=No~no",
    "costByBranch!~متوسط التكلفة بحسب الفروع~Average cost per branch~select~yes=نعم=Yes,no=لا=No~no",
    "costDecimals!~الكسور العشرية لمتوسط تكلفة الأصناف~Average cost decimals~select~default=افتراضي=Default,system=بحسب إعدادات الكسور العشرية في النظام=System decimals~default",
  ], { tab: { ar: "الأصناف", en: "Items" } }),
  settings("settings-operations", "إعدادات النظام: عمليات الأصناف", "System settings: Item operations", [
    "sort!~ترتيب الأصناف (يؤثر على كل الصفحات التي فيها سلة)~Item order in the cart~select~top=الأحدث في الأعلى=Newest first,bottom=الأحدث في الأسفل=Newest last~top",
    "sellZeroStock!~السماح ببيع الأصناف التي كمياتها صفر~Allow selling items with no stock~select~yes=نعم=Yes,no=لا=No~yes",
    "zeroStockBranches!~الفروع المسموح بالبيع منها بكميات صفرية~Branches that may sell with no stock~select~all=الكل=All,main=المعرض رقم 1=Showroom 1~all",
    "blockBelowCost!~عدم السماح بالبيع بأقل من التكلفة~Do not sell below cost~select~yes=نعم=Yes,no=لا=No~no",
    "quoteCost!~إظهار عمود التكلفة في سلة عروض الأسعار~Show cost in quotes~select~yes=نعم=Yes,no=لا=No~no",
    "itemDiscount!~تفعيل الخصم على مستوى الصنف~Item discount~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "spreadDiscount!~توزيع خصم الفاتورة على الأصناف~Spread the invoice discount over items~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "serial!~سيريال الصنف~Item serial~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
    "autoBarcode!~الكشف عن الباركود بشكل آلي~Detect barcodes automatically~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "focus!~التركيز على~Focus on~select~input=حقل إدخال العنصر=Item input,last=آخر عنصر مضاف=Last added item~input",
    "addition!~عنصر إضافي~Adding an item again~select~merge=زيادة كمية العنصر إذا كان موجوداً في السلة=Increase the quantity if already in the cart,new=إضافة عنصر جديد إلى السلة=Add a new line~merge",
    "baseFromItemPrice!~تسعير الوحدة الأساسية من سعر الصنف~Base unit uses the item price~select~yes=نعم=Yes,no=لا=No~no",
    "additionPurchases!~عنصر إضافي (المشتريات)~Adding again (purchases)~select~merge=زيادة كمية العنصر إذا كان موجوداً في السلة=Increase the quantity if already in the cart,new=إضافة عنصر جديد إلى السلة=Add a new line~new",
    "additionStock!~عنصر إضافي (أوامر التوريد والصرف المخزنية)~Adding again (stock orders)~select~merge=زيادة كمية العنصر إذا كان موجوداً في السلة=Increase the quantity if already in the cart,new=إضافة عنصر جديد إلى السلة=Add a new line~merge",
    "groupAddLimit~الحد الأقصى للأصناف المضافة حسب الفئة / العلامة التجارية (أوامر التوريد والصرف والتحويلات)~Maximum items added by category or brand~number~~150",
    "priceByTotal!~السعر حسب الإجمالي (إضافة عملية بيع | إضافة عملية شراء)~Price from total (sale | purchase)~select~on=تمكين=Enabled,off=تعطيل=Disabled~on",
    "lockBranch!~عدم السماح بتغيير الفرع المرتبط بالصنف (إذا تمت عليه عمليات)~Lock the item branch once used~select~yes=نعم=Yes,no=لا=No~yes",
    "adjustmentType!~نوع تسوية المخزون افتراضي~Default adjustment type~select~in=إضافة=Add,out=طرح=Subtract~in",
    "updateBundles!~تحديث الأصناف التجميعية عند تحديث صنف خام~Update bundles when a raw item changes~select~yes=نعم=Yes,no=لا=No~yes",
    "updateManufactured!~تحديث الأصناف التصنيعية عند تحديث صنف خام~Update manufactured items when a raw item changes~select~yes=نعم=Yes,no=لا=No~no",
    "bundleAbovePrice!~السماح بحفظ الصنف التجميعي بتكلفة أكبر من سعر البيع (بعد التأكيد)~Allow a bundle that costs more than its price~select~yes=نعم=Yes,no=لا=No~no",
    "bundleCost!~تكلفة الأصناف التجميعية~Bundle cost~select~cost=التكلفة=Cost,average=متوسط التكلفة=Average cost~cost",
  ], { tab: { ar: "عمليات الأصناف", en: "Item operations" } }),
  settings("settings-display", "إعدادات النظام: إعدادات العرض", "System settings: Display", [
    "language!~اللغة~Language~select~ar=Arabic=Arabic,en=English=English,tr=Turkish=Turkish,id=Indonesian=Indonesian~ar",
    "weekStart!~بداية الأسبوع~Week starts on~select~sat=السبت=Saturday,sun=الأحد=Sunday,mon=الإثنين=Monday,tue=الثلاثاء=Tuesday,wed=الأربعاء=Wednesday,thu=الخميس=Thursday,fri=الجمعة=Friday~sat",
    "dateFormat!~تنسيق التاريخ~Date format~select~mm-dd-yyyy=mm-dd-yyyy=mm-dd-yyyy,mm/dd/yyyy=mm/dd/yyyy=mm/dd/yyyy,mm.dd.yyyy=mm.dd.yyyy=mm.dd.yyyy,dd-mm-yyyy=dd-mm-yyyy=dd-mm-yyyy,dd/mm/yyyy=dd/mm/yyyy=dd/mm/yyyy,dd.mm.yyyy=dd.mm.yyyy=dd.mm.yyyy~dd/mm/yyyy",
    "timezone!~المنطقة الزمنية~Time zone~select~Asia/Riyadh=الرياض (GMT+03:00)=Riyadh (GMT+03:00),Asia/Bahrain=البحرين (GMT+03:00)=Bahrain (GMT+03:00)~Asia/Riyadh",
    "logo!~الشعار الافتراضي~Default logo~select~site=شعار الموقع=Site logo,branch=شعار الفرع=Branch logo~site",
    "name!~الاسم الافتراضي~Default name~select~site=اسم الموقع=Site name,branch=اسم الفرع=Branch name~site",
  ], { tab: { ar: "إعدادات العرض", en: "Display" } }),
  settings("settings-references", "إعدادات النظام: الأرقام المرجعية", "System settings: Reference numbers", [
    "format!~تنسيق الرقم المرجعي~Reference format~select~year=السنة/رقم متسلسل=Year/serial,year-month=السنة/الشهر/رقم متسلسل=Year/month/serial,serial=رقم تسلسلي=Serial,random=رقم عشوائي=Random~serial",
    "digits~عدد خانات الرقم المرجعي (1 إلى 12)~Reference digits (1 to 12)~number~~4",
    "duplicates!~السماح بتكرار الرقم المرجعي~Allow repeated references~select~yes=نعم=Yes,no=لا=No~no",
    "purchaseDuplicates!~السماح بتكرار الأرقام المرجعية في المشتريات~Allow repeated references in purchases~select~yes=نعم=Yes,no=لا=No~yes",
    "purchaseReturnSerial!~تسلسل الرقم المرجعي لمرتجع الشراء بدون فاتورة~Purchase return serial~select~follow=يتبع تسلسل فواتير المشتريات=Follows purchases,own=تسلسل مستقل لمرتجعات الشراء=Own serial~follow",
    "saleReturnSerial!~الرقم المرجعي لمرتجع فاتورة المبيعات~Sale return reference~select~own=تسلسل مستقل لمرتجعات البيع (بادئة المرتجعات)=Own serial,invoice=نفس الرقم المرجعي للفاتورة الأصلية=Same as the invoice~own",
    "posPrefix~نقاط البيع: بداية الرقم~Point of sale: prefix~text~~pos",
    "posByBranch!~نقاط البيع: تسلسل حسب الفروع~Point of sale: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "salesPrefix~المبيعات: بداية الرقم~Sales: prefix~text~~3\\",
    "salesByBranch!~المبيعات: تسلسل حسب الفروع~Sales: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "insurancePrefix~مرتجعات التأمين: بداية الرقم~Insurance returns: prefix~text~~IR",
    "insuranceByBranch!~مرتجعات التأمين: تسلسل حسب الفروع~Insurance returns: number per branch~select~yes=نعم=Yes,no=لا=No~no",
    "quotesPrefix~عروض الأسعار: بداية الرقم~Quotes: prefix~text~~",
    "quotesByBranch!~عروض الأسعار: تسلسل حسب الفروع~Quotes: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "returnsPrefix~المرتجعات: بداية الرقم~Returns: prefix~text~~",
    "returnsByBranch!~المرتجعات: تسلسل حسب الفروع~Returns: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "paymentsPrefix~المدفوعات: بداية الرقم~Payments: prefix~text~~",
    "paymentsByBranch!~المدفوعات: تسلسل حسب الفروع~Payments: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "purchasesPrefix~المشتريات: بداية الرقم~Purchases: prefix~text~~2025",
    "purchasesByBranch!~المشتريات: تسلسل حسب الفروع~Purchases: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "requisitionsPrefix~طلبات الشراء: بداية الرقم~Purchase requests: prefix~text~~PRQ",
    "requisitionsByBranch!~طلبات الشراء: تسلسل حسب الفروع~Purchase requests: number per branch~select~yes=نعم=Yes,no=لا=No~no",
    "ordersPrefix~أوامر الشراء: بداية الرقم~Purchase orders: prefix~text~~POO",
    "ordersByBranch!~أوامر الشراء: تسلسل حسب الفروع~Purchase orders: number per branch~select~yes=نعم=Yes,no=لا=No~no",
    "purchasePaymentsPrefix~المدفوعات المشتريات: بداية الرقم~Purchase payments: prefix~text~~",
    "purchasePaymentsByBranch!~المدفوعات المشتريات: تسلسل حسب الفروع~Purchase payments: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "expensesPrefix~المصروفات: بداية الرقم~Expenses: prefix~text~~",
    "expensesByBranch!~المصروفات: تسلسل حسب الفروع~Expenses: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "adjustmentsPrefix~تسوية المخزون: بداية الرقم~Stock adjustments: prefix~text~~PR",
    "adjustmentsByBranch!~تسوية المخزون: تسلسل حسب الفروع~Stock adjustments: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "deliveriesPrefix~التسليم: بداية الرقم~Deliveries: prefix~text~~DO",
    "deliveriesByBranch!~التسليم: تسلسل حسب الفروع~Deliveries: number per branch~select~yes=نعم=Yes,no=لا=No~yes",
    "issueOrdersPrefix~أوامر الصرف المخزنية: بداية الرقم~Stock issue orders: prefix~text~~",
    "issueOrdersByBranch!~أوامر الصرف المخزنية: تسلسل حسب الفروع~Stock issue orders: number per branch~select~yes=نعم=Yes,no=لا=No~no",
    "supplyOrdersPrefix~أوامر التوريد المخزنية: بداية الرقم~Stock supply orders: prefix~text~~",
    "supplyOrdersByBranch!~أوامر التوريد المخزنية: تسلسل حسب الفروع~Stock supply orders: number per branch~select~yes=نعم=Yes,no=لا=No~no",
    "transfersPrefix~تحويل المخزون: بداية الرقم~Stock transfers: prefix~text~~TR",
  ], { tab: { ar: "الأرقام المرجعية", en: "Reference numbers" } }),
  settings("settings-numbers", "إعدادات النظام: تنسيق العدد المالي", "System settings: Number format", [
    "decimals!~الكسور العشرية~Decimals~select~0=تعطيل=None,1=1=1,2=2=2,3=3=3,4=4=4~3",
    "decimalsSales!~الكسور العشرية للعرض في المبيعات~Decimals in sales~select~general=حسب الإعداد العام=General setting,0=0=0,1=1=1,2=2=2,3=3=3,4=4=4~general",
    "decimalsPurchases!~الكسور العشرية للعرض في المشتريات~Decimals in purchases~select~general=حسب الإعداد العام=General setting,0=0=0,1=1=1,2=2=2,3=3=3,4=4=4~general",
    "decimalsAccounting!~الكسور العشرية للعرض في الحسابات~Decimals in accounts~select~general=حسب الإعداد العام=General setting,0=0=0,1=1=1,2=2=2,3=3=3,4=4=4~general",
    "decimalsPos!~الكسور العشرية في نقاط البيع~Decimals at the till~select~0=تعطيل=None,1=1=1,2=2=2,3=3=3,4=4=4~3",
    "qtyDecimals!~الكسور العشرية للكميات~Quantity decimals~select~0=تعطيل=None,1=1=1,2=2=2,3=3=3,4=4=4~3",
    "qtyDecimalsPos!~الكسور العشرية للكميات في نقاط البيع~Quantity decimals at the till~select~0=تعطيل=None,1=1=1,2=2=2,3=3=3,4=4=4~3",
    "wordsDecimals!~عدد منازل الوحدات الفرعية في التفقيط~Sub-unit digits in words~select~default=افتراضي=Default,2=2=2,3=3=3,4=4=4~default",
    "roundPrices!~تقريب أسعار الأصناف حسب عدد الكسور العشرية في النظام~Round item prices to the system decimals~select~yes=نعم=Yes,no=لا=No~yes",
    "decimalSeparator!~فاصل درجة العشرية~Decimal separator~select~dot=نقطة=Dot,comma=فاصلة=Comma~dot",
    "thousandSeparator!~فاصل درجة الألفية~Thousands separator~select~dot=نقطة=Dot,comma=فاصلة=Comma,space=مسافة=Space~comma",
    "showSymbol!~إظهار رمز العملة~Show the currency symbol~select~off=تعطيل=Off,before=قبل=Before,after=بعد=After~after",
    "symbol~رمز العملة~Currency symbol~text~~BHD",
  ], { tab: { ar: "تنسيق العدد المالي", en: "Number format" } }),
  settings("settings-tracking", "إعدادات النظام: إعدادات تعقب المواقع", "System settings: Location tracking", [
    "tracking!~تعقب المواقع~Location tracking~select~on=تمكين=Enabled,off=تعطيل=Disabled~off",
  ], { tab: { ar: "إعدادات تعقب المواقع", en: "Location tracking" } }),

  // ===== إعدادات النظام والرسائل =====
  records("customer-groups", "مجموعات العملاء", "Customer groups", ["name!~اسم المجموعة~Group name~text", "percent!~نسبة زيادة أو تخفيض السعر %~Price change %~number"], recordOnly("المجموعات محفوظة، ولا تغيّر سعر البيع في الكاشير بعد.", "Groups are saved but do not change till prices yet.")),
  records("price-groups", "أسعار المجموعات", "Price groups", ["name!~اسم المجموعة~Group name~text", BRANCH, "lines~أسعار الأصناف~Item prices~lines~items"], recordOnly("الأسعار محفوظة، ولا تُطبَّق في الكاشير بعد.", "Prices are saved but not applied at the till yet.")),
  records("custom-fields", "الحقول المخصصة", "Custom fields", ["name!~الاسم~Name~text", "kind!~النوع~Type~select~text=النص=Text,date=التاريخ=Date,list=قائمة منسدلة=List,check=خانة اختيار=Checkbox", "module!~القسم~Section~select~sales=المبيعات=Sales,pos=نقاط البيع=Point of sale,products=الأصناف=Products,customers=العملاء=Customers,suppliers=الموردين=Suppliers,purchases=المشتريات=Purchases", `required~إلزامي~Required~select~${YES_NO}`, "lines~الخيارات~Choices~lines~values", ACTIVE],
    recordOnly("تعريف الحقول محفوظ، ولا تظهر في نماذج الأقسام الأخرى بعد.", "Definitions are saved but not shown in other forms yet.")),
  records("email-templates", "قوالب البريد الإلكتروني", "Email templates", ["name!~الاسم~Name~text", "subject!~العنوان~Subject~text", "body!~نص الرسالة~Body~textarea", ACTIVE], recordOnly("القوالب محفوظة، ولا يرسل النظام بريداً بعد.", "Templates are saved; the system does not send email yet.")),
  records("return-causes", "أسباب المرتجعات", "Return causes", ["name!~السبب~Cause~text", "category~الفئة~Category~select~product=سبب يخص الصنف=Product,process=سبب يخص الإجراء=Process,customer=سبب يخص العميل=Customer", "severity~الأهمية~Severity~select~critical=حرجة=Critical,high=عالية=High,medium=متوسطة=Medium,low=منخفضة=Low", ACTIVE]),
  records("messages", "الرسائل", "Messages", [DATE, "recipients!~المستلمون~Recipients~textarea", "body!~نص الرسالة~Message~textarea", "status!~الحالة~Status~select~draft=مسودة=Draft,sent=أُرسلت يدوياً=Sent by hand"], recordOnly("الرسائل تُحفظ مسودةً، ولا تُرسل من النظام.", "Messages are saved as drafts and are not sent by the system.")),
  settings("message-settings", "إعدادات الرسائل", "Message settings", [`enabled~تفعيل الرسائل~Enable messages~select~${YES_NO}`, "provider~مزود الخدمة~Provider~text", "sender~اسم المرسل~Sender name~text", "attempts~عدد المحاولات الفاشلة~Failed attempts~number"], recordOnly("يُحفظ الاختيار فقط. ربط مزود الرسائل ومفاتيحه لم يُنفَّذ بعد.", "Only the choice is saved. Connecting a provider is not done yet.")),
  records("templates", "القوالب", "Templates", ["name!~الاسم~Name~text", "kind~النوع~Type~select~invoice=فاتورة=Invoice,quote=عرض سعر=Quote,purchase=مشتريات=Purchase,label=ملصق=Label", "body!~المحتوى~Content~textarea", ACTIVE], recordOnly("القوالب محفوظة، ولا تغيّر شكل الفواتير المطبوعة بعد.", "Templates are saved but do not change printed invoices yet.")),
  records("announcements", "الإشعارات", "Announcements", ["startDate!~من~From~date", "endDate!~حتى~Until~date", "body!~التعليق~Text~textarea"], recordOnly("الإشعارات محفوظة هنا، ولا تظهر في الصفحات الأخرى بعد.", "Announcements are saved here and not shown elsewhere yet.")),

  // ===== التقارير الإحصائية =====
  report("sales-list", "تقرير المبيعات", "Sales report"),
  report("daily-sales", "المبيعات اليومية", "Daily sales"),
  report("monthly-sales", "المبيعات الشهرية", "Monthly sales"),
  report("product-sales", "مبيعات الأصناف", "Product sales"),
  report("best-sellers", "أفضل الأصناف مبيعاً", "Best sellers"),
  report("category-sales", "تقرير الفئات", "Categories report"),
  report("stagnant-products", "الأصناف الراكدة", "Stagnant products", recordOnly("أصناف لها رصيد ولم تُبع من الكاشير خلال الفترة.", "Products with stock and no till sale in the period.")),
  report("low-stock", "تنبيه الكميات القليلة", "Low stock", { noRange: true }),
  report("expiry-alerts", "تنبيه انتهاء صلاحيات الأصناف", "Expiry alerts", { noRange: true, ...recordOnly("أصناف انتهت صلاحيتها أو تنتهي خلال المدة المحددة في إعدادات النظام: الأصناف.", "Products expired or expiring within the days set in System settings: Items.") }),
  report("stock-by-category", "المخزون حسب الفئة", "Stock by category", { noRange: true }),
  report("stock-movements", "تقرير حركة المخزون", "Stock movements"),
  report("stock-count-report", "تقرير الجرد المخزني", "Stock count report"),
  report("adjustments-report", "تقرير تسوية المخزون", "Adjustments report"),
  report("issue-orders-report", "تقرير أوامر الصرف المخزنية", "Issue orders report"),
  report("transfers-report", "تقرير التحويلات المخزنية", "Transfers report"),
  report("raw-materials", "الأصناف الخام المرتبطة", "Linked raw materials", { noRange: true }),
  report("purchases-list", "تقرير المشتريات", "Purchases report"),
  report("daily-purchases", "المشتريات اليومية", "Daily purchases"),
  report("monthly-purchases", "المشتريات الشهرية", "Monthly purchases"),
  report("product-purchases", "مشتريات الأصناف", "Product purchases"),
  report("payments-by-method", "المدفوعات بحسب طرق الدفع", "Payments by method"),
  report("customers-report", "تقرير العملاء", "Customers report"),
  report("suppliers-report", "تقرير الموردين", "Suppliers report"),
  report("staff-report", "تقرير الموظفين", "Staff report"),
  report("gross-profit", "إجمالي الأرباح الإحصائي", "Gross profit"),
  report("shifts-report", "تقرير السجلات (الورديات)", "Register report"),
  report("quotes-report", "تقرير عروض الأسعار", "Quotes report"),
  report("daily-expenses", "المصروفات اليومية", "Daily expenses"),
  report("monthly-expenses", "المصروفات الشهرية", "Monthly expenses"),

  // ===== التقارير المالية =====
  report("cash-liquidity", "تقرير السيولة النقدية", "Cash liquidity"),
  report("sales-costs", "تقرير تكاليف المبيعات", "Sales costs"),
  report("expenses-report", "تقرير المصروفات", "Expenses report"),
  report("customers-suppliers", "تقرير العملاء والموردين", "Customers and suppliers", { noRange: true }),
  report("supplier-aging", "أعمار ديون الموردين", "Supplier debt aging", { noRange: true }),
  report("purchase-invoice-aging", "أعمار ديون فواتير المشتريات", "Purchase invoice aging", { noRange: true }),
  report("customer-aging", "أعمار ديون العملاء", "Customer debt aging", { noRange: true }),
  report("sales-invoice-aging", "أعمار ديون فواتير المبيعات", "Sales invoice aging", { noRange: true }),
];

const byKey = new Map(ERP_SECTIONS.map(section => [section.key, section]));
export const getErpSection = (key: string) => byKey.get(key);

/** الحسابات الأساسية نفسها المعروضة في شجرة الحسابات. */
export const BASE_ACCOUNTS = [
  ["1100", "الأصول المتداولة", "Current assets", "asset"],
  ["1200", "الأصول الثابتة", "Fixed assets", "asset"],
  ["2100", "الخصوم المتداولة", "Current liabilities", "liability"],
  ["2200", "حقوق الملكية", "Equity", "equity"],
  ["3100", "المشتريات", "Purchases", "purchase"],
  ["3200", "مردودات المشتريات", "Purchase returns", "purchase"],
  ["4100", "المبيعات", "Sales", "sale"],
  ["4200", "مردودات المبيعات", "Sales returns", "sale"],
  ["5100", "مصروفات التشغيل", "Operating expenses", "expense"],
  ["5200", "مصروفات التوصيل", "Delivery expenses", "expense"],
  ["6100", "إيرادات المتجر", "Store revenue", "revenue"],
  ["6200", "إيرادات التوصيل", "Delivery revenue", "revenue"],
] as const;

export const SYSTEM_SETTINGS_TABS = ERP_SECTIONS.filter(section => section.tab);
/** إعدادات تغيّر عمل النظام الآن؛ البقية قيم محفوظة كما كانت في Smartlife. */
export const APPLIED_SETTINGS = new Set([
  "settings-general.editLockDays", "settings-general.expenseCostCenter", "settings-sales.returnDays",
  "settings-items.searchLimit", "settings-items.expiryAlertDays",
  "settings-operations.sellZeroStock", "settings-operations.blockBelowCost",
  "settings-references.digits", "settings-references.quotesPrefix", "settings-references.transfersPrefix", "settings-references.expensesPrefix",
  "settings-references.adjustmentsPrefix", "settings-references.deliveriesPrefix", "settings-references.issueOrdersPrefix", "settings-references.supplyOrdersPrefix",
]);
/** بداية رقم كل مستند في تبويب الأرقام المرجعية. */
export const REFERENCE_PREFIX: Record<string, string> = {
  quotes: "quotesPrefix", "stock-transfers": "transfersPrefix", expenses: "expensesPrefix", "stock-adjustments": "adjustmentsPrefix",
  deliveries: "deliveriesPrefix", "stock-issue-orders": "issueOrdersPrefix", "stock-supply-orders": "supplyOrdersPrefix",
};

export const erpPath = (key: string) => `/erp/${key}`;
/** التقارير تتبع صلاحية الإحصائيات، وبقية الأقسام صلاحية الإعدادات. */
export const erpPermission = (section: ErpSection) => (section.kind === "report" ? "stats" : "settings");

/** أقسام تظهر في Smartlife وليست ضمن فروع القوائم المرجعية القديمة. */
export const ERP_EXTRA_MENU: Record<string, string[]> = {
  "system-settings": ["return-causes", "announcements", "messages", "message-settings"],
  "statistical-reports": ["shifts-report", "payments-by-method", "daily-expenses", "monthly-expenses", "raw-materials", "quotes-report"],
  "offers-discounts": [],
  sales: ["sales-returns"],
  users: [],
  "accounting-system": ["recurring-journals", "account-ledger", "asset-depreciation"],
  "sales-representatives": ["representative-sales"],
  "point-of-sale": ["cancelled-sales"],
};
export const ERP_INSTALLMENT_MENU = ["payment-installments", "receipt-installments", "installments-due", "installment-settings"];
export const ERP_INVENTORY_MENU = ["stock-issue-orders", "stock-supply-orders", "stock-adjustments", "brands"];
export const ERP_PURCHASES_MENU = ["expenses", "recurring-expenses", "purchase-expenses", "purchase-returns", "received-quantities", "purchase-credit-notes", "purchase-debit-notes"];
