/**
 * تعريف أقسام النظام الإداري (المحاسبة، الأقساط، المشتريات...) في مكان واحد.
 * كل قسم صفحة حقيقية: الخادم يتحقق من الحقول المعرّفة هنا، والواجهة تبني منها الجدول والنموذج.
 *
 * صيغة الحقل المختصرة: "key!~عربي~English~type~options" و«!» تعني إلزامي.
 * الأنواع: text, textarea, number, money, date, bool, select, ref, lines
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
  const [rawKey, ar, en, type, options] = spec.split("~");
  const field: ErpField = { key: rawKey.replace("!", ""), ar, en, type: type as ErpFieldType, required: rawKey.endsWith("!") };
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
  report("expiry-alerts", "تنبيه انتهاء صلاحيات الأصناف", "Expiry alerts", { noRange: true, ...recordOnly("أصناف انتهت صلاحيتها أو تنتهي خلال 90 يوماً.", "Products expired or expiring within 90 days.") }),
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
