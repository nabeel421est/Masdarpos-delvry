import {
  bigint,
  boolean,
  decimal,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

// جدول المستخدمين الأساسي (للإدارة عبر Manus OAuth)
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

// جدول مدراء النظام (تسجيل دخول مخصص username/password)
export const admins = mysqlTable("admins", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  role: varchar("role", { length: 20 }).default("staff").notNull(),
  permissions: text("permissions"),
  // قائمة JSON بمعرّفات الفروع التي يجوز للمدير اعتماد وردياتها في نقاط البيع.
  posShiftApprovalBranchIds: text("posShiftApprovalBranchIds"),
  // يقيّد الكاشير إلى جميع محطات نقطة البيع التابعة لفرع محدد عند تعيينه.
  posCashierBranchId: int("posCashierBranchId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// جدول المندوبين
export const drivers = mysqlTable("drivers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  isOnline: boolean("isOnline").default(false).notNull(),
  isAvailable: boolean("isAvailable").default(true).notNull(),
  isSupervisor: boolean("isSupervisor").default(false).notNull(),
  supervisorArea: varchar("supervisorArea", { length: 100 }),
  currentLat: decimal("currentLat", { precision: 10, scale: 7 }),
  currentLng: decimal("currentLng", { precision: 10, scale: 7 }),
  lastLocationUpdate: timestamp("lastLocationUpdate"),
  pushToken: text("pushToken"),
  country: varchar("country", { length: 100 }),
  city: varchar("city", { length: 100 }),
  branchId: int("branchId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// جدول الفروع — بيانات ثابتة تُعدل فقط عبر أيقونة التعديل
export const branches = mysqlTable("branches", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  address: text("address").notNull(),
  lat: decimal("lat", { precision: 10, scale: 7 }),
  lng: decimal("lng", { precision: 10, scale: 7 }),
  phone: varchar("phone", { length: 20 }),
  isMain: boolean("isMain").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// سجل تحركات المندوبين — نقاط المسار الأخيرة لعرضها كخط متصل على خريطة الإدارة
export const driverLocationHistory = mysqlTable("driver_location_history", {
  id: int("id").autoincrement().primaryKey(),
  driverId: int("driverId").notNull(),
  lat: decimal("lat", { precision: 10, scale: 7 }).notNull(),
  lng: decimal("lng", { precision: 10, scale: 7 }).notNull(),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
});

// جدول العملاء
export const customers = mysqlTable("customers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  pushToken: text("pushToken"),
  // رمز استرجاع كلمة المرور (يُرسل عبر واتساب) وتاريخ انتهاء صلاحيته
  resetCode: varchar("resetCode", { length: 10 }),
  resetCodeExpiresAt: timestamp("resetCodeExpiresAt"),
  /** يحدد إن كان العميل مخولاً للشراء على الحساب في نقطة البيع. */
  hasDeferredAccount: boolean("hasDeferredAccount").default(false).notNull(),
  /** الرصيد المستحق حالياً لحساب العميل الآجل. */
  deferredBalance: decimal("deferredBalance", { precision: 10, scale: 3 })
    .default("0.000")
    .notNull(),
  /** الحد الائتماني المعتمد للحساب الآجل؛ الصفر يعني عدم فرض حد. */
  deferredCreditLimit: decimal("deferredCreditLimit", { precision: 12, scale: 3 })
    .default("0.000")
    .notNull(),
  /** رصيد نقاط المكافآت المتاح للعميل في برامج الولاء. */
  rewardPoints: int("rewardPoints").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  country: varchar("country", { length: 100 }),
  city: varchar("city", { length: 100 }),
  flat: varchar("flat", { length: 50 }),
  building: varchar("building", { length: 100 }),
  road: varchar("road", { length: 100 }),
  block: varchar("block", { length: 100 }),
  area: varchar("area", { length: 100 }),
  locationLat: decimal("locationLat", { precision: 10, scale: 7 }),
  locationLng: decimal("locationLng", { precision: 10, scale: 7 }),
  /** ملف إداري اختياري: بيانات الشركة والمندوب والظهور والتفاصيل المخصصة ومراجع مرفقات الإدارة/MPos. */
  adminProfile: text("adminProfile"),
});

// رموز التحقق من رقم الواتساب قبل تسجيل عميل جديد
export const phoneVerifications = mysqlTable("phone_verifications", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull().unique(),
  code: varchar("code", { length: 10 }).notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  attempts: int("attempts").default(0).notNull(),
  verified: boolean("verified").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول رموز OTP لتسجيل الدخول عبر واتساب
export const loginOtps = mysqlTable("login_otps", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull().unique(),
  code: varchar("code", { length: 6 }).notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  attempts: int("attempts").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول الطلبات
export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull().unique(),
  customerId: int("customerId").notNull(),
  driverId: int("driverId"),
  products: text("products").notNull(),
  /** أصناف المتجر (JSON) — عند وجودها فالطلب صادر من المتجر الإلكتروني: [{name, qty, price, salePrice?}] */
  storeItems: text("storeItems"),
  deliveryAddress: text("deliveryAddress").notNull(),
  pickupAddress: text("pickupAddress").notNull(),
  notes: text("notes"),
  status: mysqlEnum("status", [
    "new",
    "accepted",
    "in_delivery",
    "delivered",
    "cancelled",
  ])
    .default("new")
    .notNull(),
  acceptedAt: timestamp("acceptedAt"),
  pickedUpAt: timestamp("pickedUpAt"),
  deliveredAt: timestamp("deliveredAt"),
  estimatedMinutes: int("estimatedMinutes"),
  deliveryLat: decimal("deliveryLat", { precision: 10, scale: 7 }),
  deliveryLng: decimal("deliveryLng", { precision: 10, scale: 7 }),
  pickupLat: decimal("pickupLat", { precision: 10, scale: 7 }),
  pickupLng: decimal("pickupLng", { precision: 10, scale: 7 }),
  // مواقع فعلية لموقع المندوب لحظة استلام الطلب ولحظة تسليمه (لعرضها على مسار الخريطة)
  pickupEventLat: decimal("pickupEventLat", { precision: 10, scale: 7 }),
  pickupEventLng: decimal("pickupEventLng", { precision: 10, scale: 7 }),
  deliveryEventLat: decimal("deliveryEventLat", { precision: 10, scale: 7 }),
  deliveryEventLng: decimal("deliveryEventLng", { precision: 10, scale: 7 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  invoiceNumber: varchar("invoiceNumber", { length: 100 }),
  paymentMethod: mysqlEnum("paymentMethod", [
    "deferred",
    "card",
    "benefit",
    "cash",
  ]),
  fulfillmentType: mysqlEnum("fulfillmentType", ["delivery", "pickup"])
    .default("delivery")
    .notNull(),
  // تفاصيل مالية لطلبات المتجر (شاشة مراجعة الطلب قبل الإرسال)
  subtotal: decimal("subtotal", { precision: 10, scale: 3 }),
  deliveryFee: decimal("deliveryFee", { precision: 10, scale: 3 }),
  couponCode: varchar("couponCode", { length: 50 }),
  couponDiscount: decimal("couponDiscount", { precision: 10, scale: 3 }),
  grandTotal: decimal("grandTotal", { precision: 10, scale: 3 }),
  /** رابط فاتورة PDF المولدة (S3) */
  invoicePdfUrl: text("invoicePdfUrl"),
  /** خيار التوصيل المختار من العميل: توصيل للعنوان في الحد / وسيلة توصيل أخرى برسوم / استلام من المحل */
  deliveryOption: mysqlEnum("deliveryOption", ["local", "paid_zone", "pickup"]),
  /** معرّف منطقة التوصيل المدفوعة (delivery_zones) عند اختيار وسيلة توصيل أخرى */
  deliveryZoneId: int("deliveryZoneId"),
  /** اسم منطقة التوصيل لحظة الطلب (لحفظ السجل التاريخي) */
  deliveryZoneName: varchar("deliveryZoneName", { length: 120 }),
  /** حالة الموافقة الإدارية: الطلبات المعلّقة لا تظهر للمناديب */
  approvalStatus: mysqlEnum("approvalStatus", ["not_required", "pending", "approved", "rejected"])
    .default("not_required")
    .notNull(),
  approvedAt: timestamp("approvedAt"),
  approvedBy: int("approvedBy"),
  rejectionReason: varchar("rejectionReason", { length: 300 }),
  /** رابط إيصال الدفع المرفوع من العميل (بنفت/تحويل) على S3 */
  paymentReceiptUrl: text("paymentReceiptUrl"),
  // أرشفة تلقائية للطلبات المسلّمة القديمة
  isArchived: boolean("isArchived").default(false).notNull(),
  archivedAt: timestamp("archivedAt"),
});

/**
 * سجل محايد لعمليات الدفع الإلكتروني. لا يخزن أسرار Tap أو بيانات البطاقات أو
 * محتوى webhook الخام؛ يحتفظ فقط بمعرفات قابلة للتدقيق وحالة معتمدة من الخادم.
 */
export const paymentTransactions = mysqlTable("payment_transactions", {
  id: int("id").autoincrement().primaryKey(),
  provider: mysqlEnum("provider", ["tap"]).default("tap").notNull(),
  environment: mysqlEnum("environment", ["test", "live"]).default("test").notNull(),
  orderId: int("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 32 }).notNull(),
  /** مفتاح داخلي فريد يعيد نفس العملية بدلاً من إنشاء تحصيل مكرر. */
  idempotencyKey: varchar("idempotencyKey", { length: 128 }).notNull().unique(),
  /** معرف Charge لدى Tap بعد إنشائه؛ فريد عند وصوله. */
  providerChargeId: varchar("providerChargeId", { length: 128 }).unique(),
  status: mysqlEnum("status", [
    "pending",
    "initiated",
    "authorized",
    "captured",
    "failed",
    "cancelled",
    "expired",
  ]).default("pending").notNull(),
  expectedAmount: decimal("expectedAmount", { precision: 10, scale: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  /** رابط الدفع المستضاف فقط، وليس بيانات البطاقة. */
  redirectUrl: varchar("redirectUrl", { length: 2000 }),
  providerReference: varchar("providerReference", { length: 160 }),
  webhookEventId: varchar("webhookEventId", { length: 160 }).unique(),
  webhookVerified: boolean("webhookVerified").default(false).notNull(),
  webhookReceivedAt: timestamp("webhookReceivedAt"),
  /** رموز ورسائل مقيدة الطول للاستخدام التشغيلي، لا payload كامل ولا معلومات بطاقة. */
  failureCode: varchar("failureCode", { length: 100 }),
  failureMessage: varchar("failureMessage", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PaymentTransaction = typeof paymentTransactions.$inferSelect;

// مناطق التوصيل المدفوعة (تُدار من لوحة الإدارة: وسائل النقل والتوصيل)
export const deliveryZones = mysqlTable("delivery_zones", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  nameEn: varchar("nameEn", { length: 120 }),
  fee: decimal("fee", { precision: 10, scale: 3 }).notNull(),
  /** مركز المنطقة جغرافياً — لاقتراح المنطقة تلقائياً من موقع العميل */
  centerLat: decimal("centerLat", { precision: 10, scale: 7 }),
  centerLng: decimal("centerLng", { precision: 10, scale: 7 }),
  /** نطاق المنطقة بالكيلومتر (يُستخدم لتحديد إن كان موقع العميل داخلها) */
  radiusKm: decimal("radiusKm", { precision: 6, scale: 2 }),
  isActive: boolean("isActive").default(true).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type DeliveryZone = typeof deliveryZones.$inferSelect;

// جدول كوبونات الخصم لمتجر العملاء
export const coupons = mysqlTable("coupons", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  /** وصف اختياري للكوبون (يظهر للإدارة والعميل) */
  description: varchar("description", { length: 200 }),
  /** نوع الخصم: نسبة مئوية أو مبلغ ثابت */
  discountType: mysqlEnum("discountType", ["percent", "fixed"]).notNull(),
  discountValue: decimal("discountValue", { precision: 10, scale: 3 }).notNull(),
  /** حد أدنى لقيمة الطلب لتفعيل الكوبون */
  minOrderTotal: decimal("minOrderTotal", { precision: 10, scale: 3 }),
  /** حد أقصى لمبلغ الخصم (للنسبة المئوية) */
  maxDiscount: decimal("maxDiscount", { precision: 10, scale: 3 }),
  /** أقصى عدد استخدامات إجمالي (null = غير محدود) */
  maxUses: int("maxUses"),
  usedCount: int("usedCount").default(0).notNull(),
  /** أقصى استخدام لكل عميل (null = غير محدود) */
  maxUsesPerCustomer: int("maxUsesPerCustomer"),
  expiresAt: timestamp("expiresAt"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Coupon = typeof coupons.$inferSelect;

// سجل استخدام الكوبونات
export const couponUsageLog = mysqlTable("coupon_usage_log", {
  id: int("id").autoincrement().primaryKey(),
  couponId: int("couponId").notNull(),
  couponCode: varchar("couponCode", { length: 50 }).notNull(),
  /** قد يستعمل كوبون نقطة البيع من دون اختيار عميل. */
  customerId: int("customerId"),
  orderId: int("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  discountAmount: decimal("discountAmount", { precision: 10, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول الإشعارات
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  targetType: mysqlEnum("targetType", ["admin", "driver", "customer"]).notNull(),
  targetId: int("targetId"),
  orderId: int("orderId"),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  readAt: timestamp("readAt"),
  reply: text("reply"),
  repliedAt: timestamp("repliedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// سجل قابل للتدقيق لتنبيهات واتساب الموجّهة للمناديب من لوحة المراقبة.
export const driverDelayWhatsAppAlerts = mysqlTable("driver_delay_whatsapp_alerts", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  driverId: int("driverId").notNull(),
  driverName: varchar("driverName", { length: 255 }).notNull(),
  recipientPhone: varchar("recipientPhone", { length: 30 }).notNull(),
  message: text("message").notNull(),
  deliveryStatus: mysqlEnum("deliveryStatus", ["sent", "failed", "skipped"]).notNull(),
  failureReason: varchar("failureReason", { length: 120 }),
  sentByAdminId: int("sentByAdminId"),
  batchId: varchar("batchId", { length: 64 }),
  isBulk: boolean("isBulk").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type DriverDelayWhatsAppAlert = typeof driverDelayWhatsAppAlerts.$inferSelect;

/** قوالب قابلة لإعادة الاستخدام لتنبيهات واتساب الموجهة للمناديب. */
export const whatsappMessageTemplates = mysqlTable("whatsapp_message_templates", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  content: text("content").notNull(),
  category: mysqlEnum("category", ["late_delivery", "reminder", "general"])
    .default("general")
    .notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type WhatsappMessageTemplate = typeof whatsappMessageTemplates.$inferSelect;
export type InsertWhatsappMessageTemplate = typeof whatsappMessageTemplates.$inferInsert;

// جدول رسائل المحادثة بين الإدارة/المشرف والمندوب
export const conversationMessages = mysqlTable("conversation_messages", {
  id: int("id").autoincrement().primaryKey(),
  driverId: int("driverId").notNull(),
  senderType: mysqlEnum("senderType", ["admin", "supervisor", "driver"]).notNull(),
  senderId: int("senderId"),
  senderName: varchar("senderName", { length: 255 }),
  body: text("body").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ConversationMessage = typeof conversationMessages.$inferSelect;

// جدول الجلسات
export const sessions = mysqlTable("sessions", {
  id: int("id").autoincrement().primaryKey(),
  token: varchar("token", { length: 512 }).notNull().unique(),
  userType: mysqlEnum("userType", ["driver", "customer", "admin"]).notNull(),
  userId: int("userId").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول تقييمات المندوبين من العملاء
export const ratings = mysqlTable("ratings", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull().unique(),
  customerId: int("customerId").notNull(),
  driverId: int("driverId").notNull(),
  stars: int("stars").notNull(),
  comment: varchar("comment", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول إعدادات التطبيق (key/value) — يُستخدم لبيانات المحل وغيرها
export const appSettings = mysqlTable("appSettings", {
  id: int("id").autoincrement().primaryKey(),
  settingKey: varchar("settingKey", { length: 100 }).notNull().unique(),
  settingValue: text("settingValue"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// محطات نقاط البيع: تُعرّف كل جهاز/كاونتر بصورة مستقلة حتى لا تتداخل الإعدادات بين المحطات.
export const posTerminals = mysqlTable("posTerminals", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 150 }).notNull(),
  nameEn: varchar("nameEn", { length: 150 }),
  branchId: int("branchId"),
  // الكاشير المعتمد حصراً لتشغيل وردية هذه المحطة؛ يبقى null للمحطات غير المقيّدة.
  assignedCashierAdminId: int("assignedCashierAdminId"),
  // الحد الزمني للوردية المفتوحة قبل ظهور تنبيه مرئي للمديرين (بالدقائق).
  openShiftAlertMinutes: int("openShiftAlertMinutes").default(480).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// إعدادات كل محطة: سجل واحد لكل محطة، مع حفظ القيمة كاملة بصيغة JSON قابلة للتوسع.
export const posTerminalSettings = mysqlTable("posTerminalSettings", {
  id: int("id").autoincrement().primaryKey(),
  terminalId: int("terminalId").notNull().unique(),
  settingsJson: text("settingsJson").notNull(),
  updatedByAdminId: int("updatedByAdminId"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// ورديات الصندوق النقدي: لا يمكن أن تكون هناك إلا وردية مفتوحة واحدة لكل محطة في الوقت نفسه.
export const posCashRegisterShifts = mysqlTable("posCashRegisterShifts", {
  id: int("id").autoincrement().primaryKey(),
  terminalId: int("terminalId").notNull(),
  openedByAdminId: int("openedByAdminId").notNull(),
  openingBalance: decimal("openingBalance", { precision: 12, scale: 3 }).notNull(),
  openedAt: timestamp("openedAt").defaultNow().notNull(),
  status: mysqlEnum("status", ["open", "closed"]).default("open").notNull(),
  closedByAdminId: int("closedByAdminId"),
  closingBalance: decimal("closingBalance", { precision: 12, scale: 3 }),
  closedAt: timestamp("closedAt"),
  closingNote: varchar("closingNote", { length: 500 }),
  // يتحول التقرير إلى «قيد المراجعة» عند إغلاق الوردية، ثم يثبّته مدير عبر قرار موثق.
  approvalStatus: mysqlEnum("approvalStatus", ["not_required", "pending", "approved", "rejected"])
    .default("not_required")
    .notNull(),
  reviewedByAdminId: int("reviewedByAdminId"),
  reviewedAt: timestamp("reviewedAt"),
  reviewNote: varchar("reviewNote", { length: 500 }),
  // تبقى بيانات الوردية محفوظة دائماً؛ الأرشفة تغيّر موضع عرض التقرير فقط ولا تحذفه.
  archivedAt: timestamp("archivedAt"),
  archivedByAdminId: int("archivedByAdminId"),
});

// فواتير نقاط البيع: تفصل البيع النقدي عن البيع الآجل، وتربط تسليم الطلب بأمر المندوب عند الحاجة.
export const posSales = mysqlTable("posSales", {
  id: int("id").autoincrement().primaryKey(),
  /** رقم فاتورة مستقل بنمط POS-000000000001. */
  invoiceNumber: varchar("invoiceNumber", { length: 32 }).notNull().unique(),
  terminalId: int("terminalId").notNull(),
  shiftId: int("shiftId").notNull(),
  cashierAdminId: int("cashierAdminId").notNull(),
  customerId: int("customerId"),
  orderId: int("orderId"),
  fulfillmentType: mysqlEnum("fulfillmentType", ["instant", "delivery"]).default("instant").notNull(),
  /** ملخص وسيلة الدفع الرئيسة لضمان توافق التقارير القديمة؛ mixed عند استخدام أكثر من وسيلة. */
  paymentMethod: varchar("paymentMethod", { length: 32 }).notNull(),
  /** تفاصيل الدفعات الفعلية بصيغة JSON: [{method, amount, authRef?}]. */
  paymentLinesJson: text("paymentLinesJson"),
  subtotal: decimal("subtotal", { precision: 12, scale: 3 }).notNull(),
  discount: decimal("discount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  total: decimal("total", { precision: 12, scale: 3 }).notNull(),
  paidAmount: decimal("paidAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  changeAmount: decimal("changeAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  deferredAmount: decimal("deferredAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  itemsJson: text("itemsJson").notNull(),
  notes: varchar("notes", { length: 500 }),
  invoicePdfUrl: varchar("invoicePdfUrl", { length: 1024 }),
  invoiceSentAt: timestamp("invoiceSentAt"),
  thermalPrintedAt: timestamp("thermalPrintedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// مسودات نقطة البيع: تبقى محفوظة بعد تحديث الصفحة ولا تظهر إلا للكاشير صاحبها.
export const posSaleDrafts = mysqlTable("posSaleDrafts", {
  id: int("id").autoincrement().primaryKey(),
  terminalId: int("terminalId").notNull(),
  cashierAdminId: int("cashierAdminId").notNull(),
  customerId: int("customerId"),
  draftJson: text("draftJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// سجل إلغاءات الفواتير: لقطة ثابتة من محتوى فاتورة MPos وهوية من اعتمد الإلغاء.
export const posSaleCancellationAudits = mysqlTable("posSaleCancellationAudits", {
  id: int("id").autoincrement().primaryKey(),
  terminalId: int("terminalId").notNull(),
  customerId: int("customerId"),
  approvedByAdminId: int("approvedByAdminId").notNull(),
  approvedByAdminName: varchar("approvedByAdminName", { length: 255 }).notNull(),
  invoiceJson: text("invoiceJson").notNull(),
  lineCount: int("lineCount").notNull(),
  subtotal: decimal("subtotal", { precision: 12, scale: 3 }).notNull(),
  discountAmount: decimal("discountAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  taxAmount: decimal("taxAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 3 }).notNull(),
  cancelledAt: timestamp("cancelledAt").defaultNow().notNull(),
});

// كشف حساب العميل الآجل: كل عملية بيع أو تحصيل أو تسوية تُسجل كسطر قابل للمراجعة.
export const customerAccountEntries = mysqlTable("customerAccountEntries", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  posSaleId: int("posSaleId"),
  entryType: mysqlEnum("entryType", ["deferred_sale", "payment", "adjustment"]).notNull(),
  debitAmount: decimal("debitAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  creditAmount: decimal("creditAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  balanceAfter: decimal("balanceAfter", { precision: 12, scale: 3 }).notNull(),
  note: varchar("note", { length: 500 }),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// سجل تدقيق الإعدادات: يحفظ التغييرات مع المدير والوقت السابق واللاحق للمراجعة.
export const posTerminalSettingsAudit = mysqlTable("posTerminalSettingsAudit", {
  id: int("id").autoincrement().primaryKey(),
  terminalId: int("terminalId").notNull(),
  adminId: int("adminId").notNull(),
  adminName: varchar("adminName", { length: 255 }).notNull(),
  previousSettingsJson: text("previousSettingsJson"),
  nextSettingsJson: text("nextSettingsJson").notNull(),
  changedFieldsJson: text("changedFieldsJson").notNull(),
  changedAt: timestamp("changedAt").defaultNow().notNull(),
});

// سجل تدقيق ملف العميل الإداري: يحفظ اللقطة السابقة واللاحقة وحقول التغيير وهوية المدير.
export const customerAdminProfileAudits = mysqlTable("customerAdminProfileAudits", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  adminId: int("adminId").notNull(),
  adminName: varchar("adminName", { length: 255 }).notNull(),
  previousProfileJson: text("previousProfileJson"),
  nextProfileJson: text("nextProfileJson").notNull(),
  changedFieldsJson: text("changedFieldsJson").notNull(),
  changedAt: timestamp("changedAt").defaultNow().notNull(),
});

// جدول سجل تحويلات الطلبات بين المناديب
export const orderReassignments = mysqlTable("orderReassignments", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull(),
  fromDriverId: int("fromDriverId"),
  toDriverId: int("toDriverId").notNull(),
  reassignedBy: varchar("reassignedBy", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// جدول اشتراكات إشعارات Web Push (الشاشة الرئيسية للهاتف)
export const pushSubscriptions = mysqlTable("push_subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  userType: mysqlEnum("userType", ["admin", "driver", "customer"]).notNull(),
  userId: int("userId").notNull(),
  endpoint: varchar("endpoint", { length: 500 }).notNull().unique(),
  p256dh: varchar("p256dh", { length: 255 }).notNull(),
  auth: varchar("auth", { length: 255 }).notNull(),
  userAgent: varchar("userAgent", { length: 400 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

// جدول تفضيلات إشعارات المستخدم — أنواع الأحداث التي يرغب المستخدم بتلقي إشعارات push لها
export const notificationPreferences = mysqlTable("notification_preferences", {
  id: int("id").autoincrement().primaryKey(),
  userType: mysqlEnum("userType", ["admin", "driver", "customer"]).notNull(),
  userId: int("userId").notNull(),
  orderEnabled: int("orderEnabled").default(1).notNull(),
  messageEnabled: int("messageEnabled").default(1).notNull(),
  instructionEnabled: int("instructionEnabled").default(1).notNull(),
  generalEnabled: int("generalEnabled").default(1).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type NotificationPreferenceRow = typeof notificationPreferences.$inferSelect;

// سجل الإشعارات المرسلة — يوثّق كل عملية إرسال push (المحتوى، المستهدف، نتائج النجاح/الفشل)
export const pushLogs = mysqlTable("push_logs", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  body: varchar("body", { length: 1000 }).notNull(),
  kind: mysqlEnum("kind", ["order", "message", "instruction", "general"]).default("general").notNull(),
  // وصف المستهدف: user (مستخدم محدد) | all_admins | all_drivers | all_customers | broadcast_all
  targetType: mysqlEnum("targetType", [
    "user",
    "all_admins",
    "all_drivers",
    "all_customers",
    "broadcast_all",
  ]).notNull(),
  // عند targetType=user: نوع ومعرّف المستخدم المستهدف
  targetUserType: mysqlEnum("targetUserType", ["admin", "driver", "customer"]),
  targetUserId: int("targetUserId"),
  /** عدد المستخدمين المستهدفين (بعد فلترة التفضيلات) */
  recipientCount: int("recipientCount").default(0).notNull(),
  /** عدد الأجهزة التي نجح الإرسال إليها */
  sentCount: int("sentCount").default(0).notNull(),
  /** عدد الأجهزة التي فشل الإرسال إليها */
  failedCount: int("failedCount").default(0).notNull(),
  /** ملخص أسماء المستلمين (JSON: [{type,id,name}]) — حتى 20 اسماً */
  recipientsSummary: varchar("recipientsSummary", { length: 2000 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PushLogRow = typeof pushLogs.$inferSelect;

// شرائح البنر الإعلاني المتحرك — لبوابتي المندوب والعميل
// تدعم: رابط عند النقر، جدولة زمنية (بداية/نهاية)، وإحصائيات مشاهدات/نقرات
export const bannerSlides = mysqlTable("banner_slides", {
  id: int("id").autoincrement().primaryKey(),
  /** الجمهور المستهدف: بوابة المندوب أو بوابة العميل */
  audience: mysqlEnum("audience", ["driver", "customer"]).notNull(),
  /** ترتيب العرض (تصاعدي) */
  sortOrder: int("sortOrder").default(0).notNull(),
  imageUrl: varchar("imageUrl", { length: 800 }).default("").notNull(),
  title: varchar("title", { length: 100 }).default("").notNull(),
  text: varchar("text", { length: 300 }).default("").notNull(),
  /** رابط يُفتح عند النقر على الشريحة (اختياري) */
  linkUrl: varchar("linkUrl", { length: 800 }).default("").notNull(),
  /** تفعيل الشريحة */
  enabled: int("enabled").default(1).notNull(),
  /** جدولة: بداية الظهور (اختياري، Unix ms) */
  startAt: bigint("startAt", { mode: "number" }),
  /** جدولة: نهاية الظهور (اختياري، Unix ms) */
  endAt: bigint("endAt", { mode: "number" }),
  /** إحصائيات: عدد المشاهدات */
  views: int("views").default(0).notNull(),
  /** إحصائيات: عدد النقرات */
  clicks: int("clicks").default(0).notNull(),
  /** وقت إرسال الإشعار التلقائي عند تفعيل الشريحة (Unix ms) — null يعني لم يُرسل بعد */
  notifiedAt: bigint("notifiedAt", { mode: "number" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BannerSlideRow = typeof bannerSlides.$inferSelect;
export type InsertBannerSlide = typeof bannerSlides.$inferInsert;

// الإشعارات الجماعية المجدولة — تُرسل تلقائياً في الموعد المحدد عبر cron دوري
export const scheduledBroadcasts = mysqlTable("scheduled_broadcasts", {
  id: int("id").autoincrement().primaryKey(),
  /** الجمهور المستهدف */
  audience: mysqlEnum("audience", ["customers", "drivers", "all"]).notNull(),
  title: varchar("title", { length: 100 }).notNull(),
  body: varchar("body", { length: 300 }).notNull(),
  /** موعد الإرسال (Unix ms, UTC) */
  scheduledAt: bigint("scheduledAt", { mode: "number" }).notNull(),
  /** الحالة: معلّق / جارٍ الإرسال / أُرسل / مُلغى / فشل */
  status: mysqlEnum("status", ["pending", "sending", "sent", "canceled", "failed"]).default("pending").notNull(),
  /** اسم المدير الذي جدول الإشعار */
  createdByName: varchar("createdByName", { length: 255 }),
  /** وقت الإرسال الفعلي (Unix ms) */
  sentAt: bigint("sentAt", { mode: "number" }),
  /** نتيجة الإرسال: عدد النجاح/الفشل */
  successCount: int("successCount").default(0).notNull(),
  failedCount: int("failedCount").default(0).notNull(),
  /** رسالة خطأ عند الفشل */
  errorMessage: varchar("errorMessage", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ScheduledBroadcastRow = typeof scheduledBroadcasts.$inferSelect;
export type InsertScheduledBroadcast = typeof scheduledBroadcasts.$inferInsert;

// أصناف المتجر الإلكتروني — تُدار من لوحة الإدارة وتُعرض بشبكة راقية في بوابة العملاء
export const storeProducts = mysqlTable("store_products", {
  id: int("id").autoincrement().primaryKey(),
  /** اسم الصنف */
  name: varchar("name", { length: 200 }).notNull(),
  /** الاسم الإنجليزي للصنف للاستخدام التشغيلي والبحث متعدد اللغات */
  nameEn: varchar("nameEn", { length: 200 }),
  /** رقم المنتج الداخلي أو رمز SKU */
  productCode: varchar("productCode", { length: 100 }).unique(),
  /** طبيعة الصنف: معياري أو تجميعي أو تصنيعي أو رقمي أو خدمي */
  productType: mysqlEnum("productType", ["standard", "bundle", "manufactured", "digital", "service"]).default("standard").notNull(),
  /** موقع مخزن المواد الخام المستخدم لإعداد الأصناف التجميعية */
  rawMaterialWarehouse: varchar("rawMaterialWarehouse", { length: 100 }),
  /** وصف مختصر اختياري */
  description: varchar("description", { length: 500 }),
  /** السعر */
  price: decimal("price", { precision: 10, scale: 3 }).notNull(),
  /** سعر العرض بعد الخصم (اختياري — عند وجوده يظهر السعر الأصلي مشطوباً) */
  salePrice: decimal("salePrice", { precision: 10, scale: 3 }),
  /** تاريخ انتهاء العرض الخاص (اختياري — بعده يعود السعر الأصلي تلقائياً) */
  saleEndsAt: timestamp("saleEndsAt"),
  /** كمية محددة للعرض (اختياري — عند نفادها يتوقف العرض ويعود السعر الأصلي) */
  saleQuantity: int("saleQuantity"),
  /** عدد الوحدات المباعة من كمية العرض الحالية */
  saleSoldCount: int("saleSoldCount").default(0).notNull(),
  /** قيد الاستفادة من العرض/الشرائح مرة واحدة يومياً لكل عميل — الطلبات اللاحقة في نفس اليوم بالسعر الأساسي */
  saleOncePerDay: boolean("saleOncePerDay").default(false).notNull(),
  /** الحد الأقصى للكمية المسموح بطلبها في الطلب الواحد (NULL = بلا حد) — لمنع استنزاف العرض */
  maxPerOrder: int("maxPerOrder"),
  /** كمية المخزون المتاحة (NULL = غير محدود) */
  stockQuantity: int("stockQuantity"),
  /** حد إعادة الطلب والتنبيه عند بلوغه (اختياري) */
  reorderPoint: int("reorderPoint"),
  /** تفعيل تنبيه حد إعادة الطلب لهذا الصنف */
  stockAlertEnabled: boolean("stockAlertEnabled").default(false).notNull(),
  /** سلوك نفاد المخزون: badge = شارة "نفدت الكمية"، hide = إخفاء الصنف */
  outOfStockBehavior: mysqlEnum("outOfStockBehavior", ["badge", "hide"]).default("badge").notNull(),
  /** تكلفة شراء الوحدة لأغراض الربحية والمراجعة الداخلية (لا تظهر للعميل) */
  costPrice: decimal("costPrice", { precision: 10, scale: 3 }),
  /** وحدة بيع الصنف، مثل حبة أو كرتون أو كغ */
  unitLabel: varchar("unitLabel", { length: 40 }),
  /** معاملات الوحدات البديلة نسبةً إلى وحدة البيع الأساسية — JSON: [{label, factor}] مثل كرتون = 12 حبة */
  unitConversions: text("unitConversions"),
  /** رقم الباركود (اختياري) */
  barcode: varchar("barcode", { length: 64 }).unique(),
  /** شرائح التسعير حسب الكمية — JSON: [{minQty, maxQty|null, price}] (حتى 3 شرائح، الأولوية على السعر العادي/العرض) */
  tierPrices: text("tierPrices"),
  /** رابط صورة الصنف (S3) */
  imageUrl: varchar("imageUrl", { length: 500 }),
  /** التصنيف (اختياري لتجميع الأصناف) */
  category: varchar("category", { length: 100 }),
  /** معرف التصنيف من جدول التصنيفات (اختياري) */
  categoryId: int("categoryId"),
  /** ترتيب العرض (الأصغر أولاً) */
  sortOrder: int("sortOrder").default(0).notNull(),
  /** مفعل: يظهر للعملاء */
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StoreProduct = typeof storeProducts.$inferSelect;
export type InsertStoreProduct = typeof storeProducts.$inferInsert;

/** موردون اختياريون مرتبطون بالصنف لتوثيق جهات التوريد داخل لوحة الإدارة. */
export const storeProductSuppliers = mysqlTable("store_product_suppliers", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  supplierName: varchar("supplierName", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  supplierCode: varchar("supplierCode", { length: 100 }),
  notes: varchar("notes", { length: 500 }),
  isPrimary: boolean("isPrimary").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StoreProductSupplier = typeof storeProductSuppliers.$inferSelect;
export type InsertStoreProductSupplier = typeof storeProductSuppliers.$inferInsert;

/** عناصر الصنف التجميعي، وتحتفظ بلقطة من وحدة وتكلفة كل مكوّن عند إعداد التجميعة. */
export const storeProductCompositeItems = mysqlTable("store_product_composite_items", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  componentProductId: int("componentProductId").notNull(),
  unitLabel: varchar("unitLabel", { length: 40 }),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  unitCost: decimal("unitCost", { precision: 10, scale: 3 }).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StoreProductCompositeItem = typeof storeProductCompositeItems.$inferSelect;
export type InsertStoreProductCompositeItem = typeof storeProductCompositeItems.$inferInsert;

/**
 * سجل حركات المخزون — مصدر التدقيق لكل زيادة أو نقص في رصيد أي صنف.
 * الكمية موجبة للإضافة وسالبة للخصم، بينما يحتفظ before/after بلقطة واضحة للجرد.
 */
export const inventoryMovements = mysqlTable("inventory_movements", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  movementType: mysqlEnum("movementType", [
    "opening",
    "purchase",
    "sale",
    "adjustment_in",
    "adjustment_out",
    "stock_count",
    "return",
  ]).notNull(),
  quantity: int("quantity").notNull(),
  quantityBefore: int("quantityBefore").notNull(),
  quantityAfter: int("quantityAfter").notNull(),
  referenceType: varchar("referenceType", { length: 40 }),
  referenceId: int("referenceId"),
  note: varchar("note", { length: 500 }),
  performedByAdminId: int("performedByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type InventoryMovement = typeof inventoryMovements.$inferSelect;

/** أوامر التوريد الداخلية لاستلام الأصناف وإضافتها إلى المخزون بشكل موثق. */
export const purchaseOrders = mysqlTable("purchase_orders", {
  id: int("id").autoincrement().primaryKey(),
  reference: varchar("reference", { length: 32 }).notNull().unique(),
  supplierName: varchar("supplierName", { length: 200 }),
  status: mysqlEnum("status", ["draft", "received", "cancelled"]).default("draft").notNull(),
  notes: text("notes"),
  totalQuantity: int("totalQuantity").default(0).notNull(),
  createdByAdminId: int("createdByAdminId"),
  receivedAt: timestamp("receivedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;

/** بنود أمر التوريد، مع لقطة لاسم الصنف لتبقى المستندات التاريخية قابلة للقراءة. */
export const purchaseOrderItems = mysqlTable("purchase_order_items", {
  id: int("id").autoincrement().primaryKey(),
  purchaseOrderId: int("purchaseOrderId").notNull(),
  productId: int("productId").notNull(),
  productName: varchar("productName", { length: 200 }).notNull(),
  quantity: int("quantity").notNull(),
  receivedQuantity: int("receivedQuantity").default(0).notNull(),
  unitCost: decimal("unitCost", { precision: 10, scale: 3 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type PurchaseOrderItem = typeof purchaseOrderItems.$inferSelect;

/**
 * تصنيفات المتجر — أقسام بصور وأيقونات مخصصة تُدار من لوحة الإدارة
 */
export const storeCategories = mysqlTable("store_categories", {
  id: int("id").autoincrement().primaryKey(),
  /** اسم التصنيف */
  name: varchar("name", { length: 100 }).notNull(),
  /** رابط صورة/أيقونة التصنيف (S3) */
  imageUrl: varchar("imageUrl", { length: 500 }),
  /** ترتيب العرض (الأصغر أولاً) */
  sortOrder: int("sortOrder").default(0).notNull(),
  /** مفعل: يظهر للعملاء */
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StoreCategory = typeof storeCategories.$inferSelect;
export type InsertStoreCategory = typeof storeCategories.$inferInsert;

/** سجل استفادة العملاء من العروض والتسعير الترويجي — يُسجَّل تلقائياً عند إنشاء طلب متجر بسعر مخفّض */
export const saleUsageLog = mysqlTable("sale_usage_log", {
  id: int("id").autoincrement().primaryKey(),
  /** معرف العميل المستفيد */
  customerId: int("customerId").notNull(),
  /** معرف الصنف */
  productId: int("productId").notNull(),
  /** اسم الصنف وقت الاستفادة (توثيق ثابت حتى لو حُذف الصنف) */
  productName: varchar("productName", { length: 200 }).notNull(),
  /** معرف الطلب المرتبط */
  orderId: int("orderId").notNull(),
  /** رقم الطلب المرتبط */
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  /** الكمية المطلوبة */
  qty: int("qty").notNull(),
  /** السعر الأساسي للوحدة وقت الاستفادة */
  basePrice: decimal("basePrice", { precision: 10, scale: 3 }).notNull(),
  /** إجمالي السطر بعد التخفيض */
  lineTotal: decimal("lineTotal", { precision: 10, scale: 3 }).notNull(),
  /** قيمة الوفر (الفرق عن السعر الأساسي × الكمية) */
  savedAmount: decimal("savedAmount", { precision: 10, scale: 3 }).notNull(),
  /** نوع الاستفادة: sale = سعر عرض، tiers = شرائح كمية */
  promoType: mysqlEnum("promoType", ["sale", "tiers"]).default("sale").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type SaleUsageLogRow = typeof saleUsageLog.$inferSelect;
export type InsertSaleUsageLog = typeof saleUsageLog.$inferInsert;
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Admin = typeof admins.$inferSelect;
export type InsertAdmin = typeof admins.$inferInsert;
export type Driver = typeof drivers.$inferSelect;
export type InsertDriver = typeof drivers.$inferInsert;
export type Customer = typeof customers.$inferSelect;
export type InsertCustomer = typeof customers.$inferInsert;
export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;
export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;
export type Rating = typeof ratings.$inferSelect;
export type InsertRating = typeof ratings.$inferInsert;
export type AppSetting = typeof appSettings.$inferSelect;
export type InsertAppSetting = typeof appSettings.$inferInsert;
export type PosTerminal = typeof posTerminals.$inferSelect;
export type InsertPosTerminal = typeof posTerminals.$inferInsert;
export type PosTerminalSettings = typeof posTerminalSettings.$inferSelect;
export type InsertPosTerminalSettings = typeof posTerminalSettings.$inferInsert;
export type PosSale = typeof posSales.$inferSelect;
export type InsertPosSale = typeof posSales.$inferInsert;
export type PosSaleDraft = typeof posSaleDrafts.$inferSelect;
export type InsertPosSaleDraft = typeof posSaleDrafts.$inferInsert;
export type PosSaleCancellationAudit = typeof posSaleCancellationAudits.$inferSelect;
export type InsertPosSaleCancellationAudit = typeof posSaleCancellationAudits.$inferInsert;
export type CustomerAccountEntry = typeof customerAccountEntries.$inferSelect;
export type InsertCustomerAccountEntry = typeof customerAccountEntries.$inferInsert;
export type OrderReassignment = typeof orderReassignments.$inferSelect;
export type InsertOrderReassignment = typeof orderReassignments.$inferInsert;
export type Branch = typeof branches.$inferSelect;
export type InsertBranch = typeof branches.$inferInsert;
export type DriverLocationPoint = typeof driverLocationHistory.$inferSelect;
export type InsertDriverLocationPoint = typeof driverLocationHistory.$inferInsert;
