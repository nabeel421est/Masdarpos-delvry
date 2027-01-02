import {
  bigint,
  boolean,
  date,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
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
  code: varchar("code", { length: 20 }),
  email: varchar("email", { length: 150 }),
  commercialRegistration: varchar("commercialRegistration", { length: 40 }),
  isActive: boolean("isActive").default(true).notNull(),
  canSell: boolean("canSell").default(true).notNull(),
  isPos: boolean("isPos").default(true).notNull(),
  displayOrder: int("displayOrder").default(0).notNull(),
  // بقية إعدادات الفرع بصيغة JSON (shared/branches.ts)
  details: text("details"),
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
  /** لغة رسائل العميل: العربية افتراضياً أو الإنجليزية. */
  preferredLanguage: mysqlEnum("preferredLanguage", ["ar", "en"]).default("ar").notNull(),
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

// برنامج ولاء قابل للتهيئة: يمكن منح النقاط حسب مبلغ ثابت أو نسبة من المبيعات.
export const rewardPrograms = mysqlTable("reward_programs", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  earningType: mysqlEnum("earningType", ["fixed", "invoice_total", "percent"]).default("fixed").notNull(),
  earningBasis: mysqlEnum("earningBasis", ["invoice", "cumulative"]).default("invoice").notNull(),
  earningValue: decimal("earningValue", { precision: 10, scale: 3 }).default("1.000").notNull(),
  earningUnitAmount: decimal("earningUnitAmount", { precision: 10, scale: 3 }).default("1.000").notNull(),
  minimumSpend: decimal("minimumSpend", { precision: 10, scale: 3 }).default("0.000").notNull(),
  rewardThreshold: int("rewardThreshold").default(100).notNull(),
  rewardType: mysqlEnum("rewardType", ["coupon", "fixed_discount", "percent_discount", "product_discount"]).default("coupon").notNull(),
  rewardValue: decimal("rewardValue", { precision: 10, scale: 3 }).default("0.000").notNull(),
  rewardProductId: int("rewardProductId"),
  rewardCouponCode: varchar("rewardCouponCode", { length: 80 }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RewardProgram = typeof rewardPrograms.$inferSelect;
export type InsertRewardProgram = typeof rewardPrograms.$inferInsert;

// شرائح كسب النقاط: يُطبق أعلى معامل مؤهل حسب قيمة الفاتورة المحتسبة.
export const rewardEarningTiers = mysqlTable("reward_earning_tiers", {
  id: int("id").autoincrement().primaryKey(),
  minAmount: decimal("minAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  pointsMultiplier: decimal("pointsMultiplier", { precision: 10, scale: 3 }).default("1.000").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RewardEarningTier = typeof rewardEarningTiers.$inferSelect;
export type InsertRewardEarningTier = typeof rewardEarningTiers.$inferInsert;

// مستويات الولاء: يحدد الحد الأدنى من إجمالي النقاط المكتسبة لكل شارة.
export const rewardTiers = mysqlTable("reward_tiers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  minEarnedPoints: int("minEarnedPoints").default(0).notNull(),
  color: varchar("color", { length: 20 }).default("slate").notNull(),
  benefitDescription: varchar("benefitDescription", { length: 240 }),
  discountType: mysqlEnum("discountType", ["none", "fixed", "percent"]).default("none").notNull(),
  discountValue: decimal("discountValue", { precision: 10, scale: 3 }).default("0.000").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RewardTier = typeof rewardTiers.$inferSelect;
export type InsertRewardTier = typeof rewardTiers.$inferInsert;

// دفتر أستاذ النقاط: referenceKey فريد لمنع منح النقاط مرتين عند إعادة المحاولة.
export const rewardLedger = mysqlTable("reward_ledger", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  points: int("points").notNull(),
  entryType: mysqlEnum("entryType", ["earned", "redeemed", "adjustment", "expired"]).notNull(),
  referenceKey: varchar("referenceKey", { length: 120 }).notNull().unique(),
  referenceLabel: varchar("referenceLabel", { length: 180 }),
  amount: decimal("amount", { precision: 12, scale: 3 }),
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type RewardLedgerRow = typeof rewardLedger.$inferSelect;

export const rewardRedemptions = mysqlTable("reward_redemptions", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  programId: int("programId").notNull(),
  points: int("points").notNull(),
  rewardType: mysqlEnum("rewardType", ["coupon", "fixed_discount", "percent_discount", "product_discount"]).notNull(),
  rewardValue: decimal("rewardValue", { precision: 10, scale: 3 }).notNull(),
  productId: int("productId"),
  couponCode: varchar("couponCode", { length: 80 }),
  status: mysqlEnum("status", ["available", "used", "cancelled"]).default("available").notNull(),
  usedAt: timestamp("usedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type RewardRedemption = typeof rewardRedemptions.$inferSelect;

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

// سجل تشغيل التنبيهات الذكية: يحتفظ بوقت الاكتشاف والإجراء والحالة النهائية بدقة.
export const smartAlertHistory = mysqlTable("smart_alert_history", {
  id: int("id").autoincrement().primaryKey(),
  alertKey: varchar("alertKey", { length: 80 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  status: mysqlEnum("status", ["active", "in_progress", "resolved", "dismissed"]).default("active").notNull(),
  detectedAt: timestamp("detectedAt").defaultNow().notNull(),
  actionAt: timestamp("actionAt"),
  resolvedAt: timestamp("resolvedAt"),
  actionType: varchar("actionType", { length: 80 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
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

/** سجلات أقسام النظام الإداري المعرّفة في shared/erpSections.ts؛ الحقول نفسها في data بصيغة JSON. */
export const erpRecords = mysqlTable("erp_records", {
  id: int("id").autoincrement().primaryKey(),
  section: varchar("section", { length: 60 }).notNull(),
  reference: varchar("reference", { length: 60 }).notNull(),
  title: varchar("title", { length: 255 }).default("").notNull(),
  status: varchar("status", { length: 40 }),
  recordDate: date("recordDate", { mode: "string" }),
  amount: decimal("amount", { precision: 14, scale: 3 }),
  data: text("data").notNull(),
  /** وقت ترحيل الكميات إلى المخزون؛ المستند المرحّل لا يُعدّل ولا يُحذف. */
  appliedAt: timestamp("appliedAt"),
  createdByAdminId: int("createdByAdminId"),
  updatedByAdminId: int("updatedByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  uniqueIndex("erp_records_section_reference").on(table.section, table.reference),
  index("erp_records_section_date").on(table.section, table.recordDate),
]);

// جدول إعدادات التطبيق (key/value) — يُستخدم لبيانات المحل وغيرها
export const appSettings = mysqlTable("appSettings", {
  id: int("id").autoincrement().primaryKey(),
  settingKey: varchar("settingKey", { length: 100 }).notNull().unique(),
  settingValue: text("settingValue"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** إعدادات الضرائب المركزية — القيم قابلة للتعديل ولا تفترض نسبة قانونية ثابتة. */
export const taxSettings = mysqlTable("tax_settings", {
  id: int("id").autoincrement().primaryKey(),
  legalName: varchar("legalName", { length: 255 }),
  taxRegistrationNumber: varchar("taxRegistrationNumber", { length: 100 }),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  vatEnabled: boolean("vatEnabled").default(false).notNull(),
  vatRate: decimal("vatRate", { precision: 6, scale: 3 }).default("10.000").notNull(),
  vatPricesInclusive: boolean("vatPricesInclusive").default(true).notNull(),
  vatFilingFrequency: mysqlEnum("vatFilingFrequency", ["monthly", "quarterly", "yearly"]).default("quarterly").notNull(),
  exciseEnabled: boolean("exciseEnabled").default(false).notNull(),
  exciseRate: decimal("exciseRate", { precision: 6, scale: 3 }).default("0.000").notNull(),
  excisePricesInclusive: boolean("excisePricesInclusive").default(true).notNull(),
  updatedByAdminId: int("updatedByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type TaxSettings = typeof taxSettings.$inferSelect;

/** مدفوعات الضريبة اليدوية أو المسجلة لدى الجهة المختصة. */
export const taxPayments = mysqlTable("tax_payments", {
  id: int("id").autoincrement().primaryKey(),
  taxType: mysqlEnum("taxType", ["vat", "excise"]).notNull(),
  periodStart: timestamp("periodStart").notNull(),
  periodEnd: timestamp("periodEnd").notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  status: mysqlEnum("status", ["paid", "unpaid"]).default("unpaid").notNull(),
  paymentReference: varchar("paymentReference", { length: 160 }),
  paidAt: timestamp("paidAt"),
  notes: varchar("notes", { length: 500 }),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  taxPeriodIdx: index("tax_payments_period_idx").on(table.taxType, table.periodStart, table.periodEnd),
}));
export type TaxPayment = typeof taxPayments.$inferSelect;

/** مسودات وإقرارات الضرائب المقدمة للمراجعة أو الاعتماد. */
export const taxDeclarations = mysqlTable("tax_declarations", {
  id: int("id").autoincrement().primaryKey(),
  taxType: mysqlEnum("taxType", ["vat", "excise"]).notNull(),
  periodStart: timestamp("periodStart").notNull(),
  periodEnd: timestamp("periodEnd").notNull(),
  outputTax: decimal("outputTax", { precision: 12, scale: 3 }).notNull(),
  inputTax: decimal("inputTax", { precision: 12, scale: 3 }).notNull(),
  netTax: decimal("netTax", { precision: 12, scale: 3 }).notNull(),
  status: mysqlEnum("status", ["draft", "submitted", "accepted", "rejected"]).default("draft").notNull(),
  reference: varchar("reference", { length: 160 }),
  submittedAt: timestamp("submittedAt"),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  declarationPeriodIdx: index("tax_declarations_period_idx").on(table.taxType, table.periodStart, table.periodEnd),
}));
export type TaxDeclaration = typeof taxDeclarations.$inferSelect;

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
  /** معرف يولده الجهاز قبل البيع Offline لضمان idempotency عند إعادة المحاولة. */
  offlineId: varchar("offlineId", { length: 80 }).unique(),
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
  deferredPaidAmount: decimal("deferredPaidAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  itemsJson: text("itemsJson").notNull(),
  notes: varchar("notes", { length: 500 }),
  invoicePdfUrl: varchar("invoicePdfUrl", { length: 1024 }),
  invoiceSentAt: timestamp("invoiceSentAt"),
  thermalPrintedAt: timestamp("thermalPrintedAt"),
  returnedAt: timestamp("returnedAt"),
  returnedByAdminId: int("returnedByAdminId"),
  returnNote: varchar("returnNote", { length: 500 }),
  returnStatus: mysqlEnum("returnStatus", ["none", "partial", "full"]).default("none").notNull(),
  returnedItemsJson: text("returnedItemsJson"),
  // تُملأ عند إغلاق الوردية لاعتماد فواتيرها ضمن النظام الرئيسي.
  postedAt: timestamp("postedAt"),
  postedByAdminId: int("postedByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// سجل كل عملية مشاركة فاتورة عبر واتساب مع وقت البدء والنتيجة المحلية.
export const whatsappInvoiceSendLogs = mysqlTable("whatsappInvoiceSendLogs", {
  id: int("id").autoincrement().primaryKey(),
  invoiceNumber: varchar("invoiceNumber", { length: 32 }).notNull(),
  invoiceUrl: varchar("invoiceUrl", { length: 1024 }),
  customerName: varchar("customerName", { length: 255 }),
  customerPhone: varchar("customerPhone", { length: 64 }),
  messageText: text("messageText").notNull(),
  channel: mysqlEnum("channel", ["direct_link", "file_share"]).notNull(),
  status: mysqlEnum("status", ["initiated", "opened", "cancelled"]).default("initiated").notNull(),
  sentAt: timestamp("sentAt").defaultNow().notNull(),
  adminId: int("adminId"),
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
  /** آخر مرة أكّد فيها الهاتف نفسه أنه عرض إشعاراً، لا مجرد قبول Apple أو Google له. */
  lastShownAt: timestamp("lastShownAt"),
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
  /** فئة الضريبة التي ينتمي إليها الصنف لتحديد VAT أو الانتقائية أو الإعفاء */
  taxCategory: mysqlEnum("taxCategory", ["vat", "excise", "exempt"]).default("vat").notNull(),
  /** طريقة عرض سعر الصنف: شامل الضريبة أو باستثنائها أو معفي */
  taxType: mysqlEnum("taxType", ["inclusive", "exclusive", "exempt"]).default("inclusive").notNull(),
  /** موقع مخزن المواد الخام المستخدم لإعداد الأصناف التجميعية */
  rawMaterialWarehouse: varchar("rawMaterialWarehouse", { length: 100 }),
  /** وصف مختصر اختياري */
  description: varchar("description", { length: 500 }),
  /** الوصف الإنجليزي للصنف للاستخدام متعدد اللغات */
  descriptionEn: varchar("descriptionEn", { length: 500 }),
  /** السعر */
  price: decimal("price", { precision: 10, scale: 3 }).notNull(),
  /** سعر العرض بعد الخصم (اختياري — عند وجوده يظهر السعر الأصلي مشطوباً) */
  salePrice: decimal("salePrice", { precision: 10, scale: 3 }),
  /** وحدة البيع التي ينطبق عليها العرض، مثل حبة أو كرتون */
  saleUnitLabel: varchar("saleUnitLabel", { length: 40 }),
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
	stockQuantity: decimal("stockQuantity", { precision: 14, scale: 3, mode: "number" }),
	/** السماح باستخدام الصنف في البيع الآجل */
	allowDeferredSale: boolean("allowDeferredSale").default(true).notNull(),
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
  /** وحدة التوريد التي يطلب بها الصنف من المورد، مثل كرتون أو صندوق */
  purchaseUnitLabel: varchar("purchaseUnitLabel", { length: 40 }),
  /** كمية التوريد المقترحة تلقائياً عند بلوغ حد إعادة الطلب */
  reorderQuantity: int("reorderQuantity"),
  /** تاريخ انتهاء صلاحية الصنف (اختياري) بصيغة YYYY-MM-DD */
  expiryDate: date("expiryDate", { mode: "string" }),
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
  /** إظهار الصنف للعملاء في المتجر — مخفي افتراضياً حتى تعتمده الإدارة */
  isActive: boolean("isActive").default(false).notNull(),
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
  // ثلاث خانات عشرية لأن أصناف الوزن تباع بأجزاء الكيلو.
  quantity: decimal("quantity", { precision: 14, scale: 3, mode: "number" }).notNull(),
  quantityBefore: decimal("quantityBefore", { precision: 14, scale: 3, mode: "number" }).notNull(),
  quantityAfter: decimal("quantityAfter", { precision: 14, scale: 3, mode: "number" }).notNull(),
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
  supplierPhone: varchar("supplierPhone", { length: 40 }),
  status: mysqlEnum("status", ["draft", "sent", "confirmed", "partially_received", "received", "cancelled"]).default("draft").notNull(),
  source: mysqlEnum("source", ["manual", "low_stock"]).default("manual").notNull(),
  whatsappStatus: mysqlEnum("whatsappStatus", ["not_sent", "sent", "failed", "skipped"]).default("not_sent").notNull(),
  whatsappLastError: text("whatsappLastError"),
  notes: text("notes"),
  totalQuantity: int("totalQuantity").default(0).notNull(),
  createdByAdminId: int("createdByAdminId"),
  sentAt: timestamp("sentAt"),
  receivedAt: timestamp("receivedAt"),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }),
  invoiceConvertedAt: timestamp("invoiceConvertedAt"),
  invoicePdfUrl: text("invoicePdfUrl"),
  invoiceWhatsappStatus: mysqlEnum("invoiceWhatsappStatus", ["not_sent", "sent", "failed", "skipped"]).default("not_sent").notNull(),
  invoiceWhatsappLastError: text("invoiceWhatsappLastError"),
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
  /** وحدة الطلب وقت إنشاء المستند، لتبقى الرسالة والفاتورة التاريخية دقيقة */
  purchaseUnitLabel: varchar("purchaseUnitLabel", { length: 40 }),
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

/** العملاء التجاريون الذين يمتلك كل منهم اشتراكاً ونسخة أو أكثر من نظام التوصيل. */
export const subscriptionTenants = mysqlTable("subscription_tenants", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  contactName: varchar("contactName", { length: 200 }),
  contactEmail: varchar("contactEmail", { length: 320 }),
  contactPhone: varchar("contactPhone", { length: 40 }),
  status: mysqlEnum("status", ["active", "suspended", "archived"]).default("active").notNull(),
  billingCurrency: varchar("billingCurrency", { length: 3 }).default("BHD").notNull(),
  locale: varchar("locale", { length: 10 }).default("ar").notNull(),
  notes: text("notes"),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  statusCreatedIdx: index("sub_tenants_status_created_idx").on(table.status, table.createdAt),
}));
export type SubscriptionTenant = typeof subscriptionTenants.$inferSelect;
export type InsertSubscriptionTenant = typeof subscriptionTenants.$inferInsert;

/** نسخة تشغيل مستقلة من النظام تخص عميلاً واحداً، ويمكن للعميل امتلاك أكثر من نسخة. */
export const subscriptionInstances = mysqlTable("subscription_instances", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenantId").notNull(),
  ownerAdminId: int("ownerAdminId"),
  name: varchar("name", { length: 200 }).notNull(),
  instanceKey: varchar("instanceKey", { length: 100 }).notNull().unique(),
  domain: varchar("domain", { length: 255 }),
  status: mysqlEnum("status", ["provisioning", "active", "suspended", "archived"])
    .default("provisioning")
    .notNull(),
  region: varchar("region", { length: 40 }),
  metadataJson: text("metadataJson"),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  tenantStatusIdx: index("sub_instances_tenant_status_idx").on(table.tenantId, table.status),
  tenantCreatedIdx: index("sub_instances_tenant_created_idx").on(table.tenantId, table.createdAt),
  ownerAdminUnique: uniqueIndex("sub_instances_owner_admin_uidx").on(table.ownerAdminId),
  domainUnique: uniqueIndex("sub_instances_domain_uidx").on(table.domain),
}));
export type SubscriptionInstance = typeof subscriptionInstances.$inferSelect;
export type InsertSubscriptionInstance = typeof subscriptionInstances.$inferInsert;

/** أقسام النظام العليا، مثل الطلبات والمخزون ونقاط البيع والتتبع. */
export const subscriptionSections = mysqlTable("subscription_sections", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 80 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  sortOrder: int("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type SubscriptionSection = typeof subscriptionSections.$inferSelect;
export type InsertSubscriptionSection = typeof subscriptionSections.$inferInsert;

/** الخدمات الدقيقة التي يمكن تضمينها في خطة أو تعطيلها مركزياً أو تخصيصها لكل نسخة. */
export const subscriptionServices = mysqlTable("subscription_services", {
  id: int("id").autoincrement().primaryKey(),
  sectionId: int("sectionId").notNull(),
  code: varchar("code", { length: 100 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  isActive: boolean("isActive").default(true).notNull(),
  isGloballyEnabled: boolean("isGloballyEnabled").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  sectionAvailabilityIdx: index("sub_services_section_availability_idx").on(
    table.sectionId,
    table.isActive,
    table.isGloballyEnabled,
  ),
}));
export type SubscriptionService = typeof subscriptionServices.$inferSelect;
export type InsertSubscriptionService = typeof subscriptionServices.$inferInsert;

/** الخطط المجانية أو الشهرية أو السنوية؛ معرف سعر المزود ليس سراً ويُخزن للربط فقط. */
export const subscriptionPlans = mysqlTable("subscription_plans", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 80 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  billingInterval: mysqlEnum("billingInterval", ["free", "month", "year"]).notNull(),
  price: decimal("price", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  trialDays: int("trialDays").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  provider: mysqlEnum("provider", ["none", "stripe"]).default("none").notNull(),
  providerPriceId: varchar("providerPriceId", { length: 191 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  activeIntervalIdx: index("sub_plans_active_interval_idx").on(table.isActive, table.billingInterval),
  providerPriceIdx: index("sub_plans_provider_price_idx").on(table.provider, table.providerPriceId),
}));
export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type InsertSubscriptionPlan = typeof subscriptionPlans.$inferInsert;

/** الخدمات المضمنة في كل خطة، مع حد استخدام اختياري للخدمات المقاسة. */
export const subscriptionPlanServices = mysqlTable("subscription_plan_services", {
  id: int("id").autoincrement().primaryKey(),
  planId: int("planId").notNull(),
  serviceId: int("serviceId").notNull(),
  isIncluded: boolean("isIncluded").default(true).notNull(),
  usageLimit: int("usageLimit"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  planServiceUnique: uniqueIndex("sub_plan_services_plan_service_uidx").on(table.planId, table.serviceId),
  serviceIdx: index("sub_plan_services_service_idx").on(table.serviceId),
}));
export type SubscriptionPlanService = typeof subscriptionPlanServices.$inferSelect;
export type InsertSubscriptionPlanService = typeof subscriptionPlanServices.$inferInsert;

/** دورة حياة الاشتراك محلياً؛ لا تصبح الخطط المدفوعة نشطة إلا بعد Webhook موثق من المزود. */
export const tenantSubscriptions = mysqlTable("tenant_subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenantId").notNull(),
  instanceId: int("instanceId").notNull(),
  planId: int("planId").notNull(),
  status: mysqlEnum("status", [
    "incomplete",
    "trialing",
    "active",
    "past_due",
    "grace",
    "suspended",
    "cancelled",
  ])
    .default("incomplete")
    .notNull(),
  billingInterval: mysqlEnum("billingInterval", ["free", "month", "year"]).notNull(),
  unitAmount: decimal("unitAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  provider: mysqlEnum("provider", ["none", "stripe"]).default("none").notNull(),
  providerCustomerId: varchar("providerCustomerId", { length: 191 }),
  providerSubscriptionId: varchar("providerSubscriptionId", { length: 191 }).unique(),
  currentPeriodStart: timestamp("currentPeriodStart"),
  currentPeriodEnd: timestamp("currentPeriodEnd"),
  trialEndsAt: timestamp("trialEndsAt"),
  graceEndsAt: timestamp("graceEndsAt"),
  cancelAtPeriodEnd: boolean("cancelAtPeriodEnd").default(false).notNull(),
  cancelledAt: timestamp("cancelledAt"),
  lastPaymentAt: timestamp("lastPaymentAt"),
  createdByAdminId: int("createdByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  tenantStatusIdx: index("tenant_subs_tenant_status_idx").on(table.tenantId, table.status),
  instanceStatusIdx: index("tenant_subs_instance_status_idx").on(table.instanceId, table.status),
  planStatusIdx: index("tenant_subs_plan_status_idx").on(table.planId, table.status),
  periodEndIdx: index("tenant_subs_status_period_end_idx").on(table.status, table.currentPeriodEnd),
}));
export type TenantSubscription = typeof tenantSubscriptions.$inferSelect;
export type InsertTenantSubscription = typeof tenantSubscriptions.$inferInsert;

/** تخصيص خدمة لنسخة بعينها؛ التعطيل المركزي للخدمة يظل أعلى أولوية من هذا الاستثناء. */
export const instanceServiceOverrides = mysqlTable("instance_service_overrides", {
  id: int("id").autoincrement().primaryKey(),
  instanceId: int("instanceId").notNull(),
  serviceId: int("serviceId").notNull(),
  isEnabled: boolean("isEnabled").notNull(),
  reason: varchar("reason", { length: 500 }),
  expiresAt: timestamp("expiresAt"),
  setByAdminId: int("setByAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  instanceServiceUnique: uniqueIndex("instance_service_override_uidx").on(table.instanceId, table.serviceId),
  expiryIdx: index("instance_service_override_expiry_idx").on(table.instanceId, table.expiresAt),
}));
export type InstanceServiceOverride = typeof instanceServiceOverrides.$inferSelect;
export type InsertInstanceServiceOverride = typeof instanceServiceOverrides.$inferInsert;

/** فواتير الاشتراك المتكررة وحالات الفشل وإعادة المحاولة القادمة. */
export const subscriptionInvoices = mysqlTable("subscription_invoices", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenantId").notNull(),
  subscriptionId: int("subscriptionId").notNull(),
  provider: mysqlEnum("provider", ["stripe"]).default("stripe").notNull(),
  providerInvoiceId: varchar("providerInvoiceId", { length: 191 }).notNull().unique(),
  status: mysqlEnum("status", ["draft", "open", "paid", "failed", "void", "uncollectible"])
    .default("draft")
    .notNull(),
  amountDue: decimal("amountDue", { precision: 12, scale: 3 }).default("0.000").notNull(),
  amountPaid: decimal("amountPaid", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  attemptCount: int("attemptCount").default(0).notNull(),
  dueAt: timestamp("dueAt"),
  nextPaymentAttemptAt: timestamp("nextPaymentAttemptAt"),
  paidAt: timestamp("paidAt"),
  hostedInvoiceUrl: varchar("hostedInvoiceUrl", { length: 500 }),
  lastErrorCode: varchar("lastErrorCode", { length: 100 }),
  lastErrorMessage: varchar("lastErrorMessage", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  subscriptionStatusIdx: index("sub_invoices_subscription_status_idx").on(table.subscriptionId, table.status),
  tenantStatusIdx: index("sub_invoices_tenant_status_idx").on(table.tenantId, table.status),
  retryIdx: index("sub_invoices_status_retry_idx").on(table.status, table.nextPaymentAttemptAt),
}));
export type SubscriptionInvoice = typeof subscriptionInvoices.$inferSelect;
export type InsertSubscriptionInvoice = typeof subscriptionInvoices.$inferInsert;

/** سجل مانع للتكرار لكل Webhook فوترة؛ نخزن البصمة والنتيجة لا الأسرار ولا بيانات البطاقة. */
export const subscriptionWebhookEvents = mysqlTable("subscription_webhook_events", {
  id: int("id").autoincrement().primaryKey(),
  provider: mysqlEnum("provider", ["stripe"]).default("stripe").notNull(),
  providerEventId: varchar("providerEventId", { length: 191 }).notNull().unique(),
  eventType: varchar("eventType", { length: 160 }).notNull(),
  status: mysqlEnum("status", ["received", "processed", "ignored", "failed"])
    .default("received")
    .notNull(),
  payloadHash: varchar("payloadHash", { length: 64 }).notNull(),
  tenantId: int("tenantId"),
  subscriptionId: int("subscriptionId"),
  errorMessage: varchar("errorMessage", { length: 500 }),
  receivedAt: timestamp("receivedAt").defaultNow().notNull(),
  processedAt: timestamp("processedAt"),
}, table => ({
  statusReceivedIdx: index("sub_webhooks_status_received_idx").on(table.status, table.receivedAt),
  subscriptionIdx: index("sub_webhooks_subscription_idx").on(table.subscriptionId, table.receivedAt),
}));
export type SubscriptionWebhookEvent = typeof subscriptionWebhookEvents.$inferSelect;
export type InsertSubscriptionWebhookEvent = typeof subscriptionWebhookEvents.$inferInsert;

/** سجل تدقيق مركزي لتغييرات العملاء والخطط والخدمات والاشتراكات والنسخ. */
export const subscriptionAuditLogs = mysqlTable("subscription_audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenantId"),
  instanceId: int("instanceId"),
  entityType: varchar("entityType", { length: 80 }).notNull(),
  entityId: int("entityId"),
  action: varchar("action", { length: 80 }).notNull(),
  beforeJson: text("beforeJson"),
  afterJson: text("afterJson"),
  actorAdminId: int("actorAdminId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  tenantCreatedIdx: index("sub_audit_tenant_created_idx").on(table.tenantId, table.createdAt),
  instanceCreatedIdx: index("sub_audit_instance_created_idx").on(table.instanceId, table.createdAt),
  entityCreatedIdx: index("sub_audit_entity_created_idx").on(table.entityType, table.entityId, table.createdAt),
}));
export type SubscriptionAuditLog = typeof subscriptionAuditLogs.$inferSelect;
export type InsertSubscriptionAuditLog = typeof subscriptionAuditLogs.$inferInsert;
/** طلبات تجربة مجانية تصل من صفحة الهبوط العامة. */
export const trialRequests = mysqlTable("trial_requests", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  email: varchar("email", { length: 320 }),
  company: varchar("company", { length: 180 }),
  preferredContact: mysqlEnum("preferredContact", ["phone", "whatsapp", "email"]).default("whatsapp").notNull(),
  message: text("message"),
  status: mysqlEnum("status", ["new", "contacted", "qualified", "closed"]).default("new").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  statusCreatedIdx: index("trial_requests_status_created_idx").on(table.status, table.createdAt),
  phoneIdx: index("trial_requests_phone_idx").on(table.phone),
}));
export type TrialRequest = typeof trialRequests.$inferSelect;
export type InsertTrialRequest = typeof trialRequests.$inferInsert;

/** مفاتيح API للتكامل مع برامج خارجية — يُحفظ hash المفتاح فقط ولا يُحفظ المفتاح الخام. */
export const integrationApiKeys = mysqlTable("integration_api_keys", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  keyPrefix: varchar("keyPrefix", { length: 24 }).notNull().unique(),
  keyHash: varchar("keyHash", { length: 64 }).notNull().unique(),
  scopes: text("scopes").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
  expiresAt: timestamp("expiresAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  revokedAt: timestamp("revokedAt"),
}, table => ({
  activeIdx: index("integration_api_keys_active_idx").on(table.isActive, table.createdAt),
}));
export type IntegrationApiKey = typeof integrationApiKeys.$inferSelect;
export type InsertIntegrationApiKey = typeof integrationApiKeys.$inferInsert;

/** سجل طلبات API للمراقبة وإعادة المحاولة وتتبع المزامنة الخارجية. */
export const integrationApiLogs = mysqlTable("integration_api_logs", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  apiKeyId: int("apiKeyId"),
  requestId: varchar("requestId", { length: 64 }).notNull().unique(),
  method: varchar("method", { length: 10 }).notNull(),
  route: varchar("route", { length: 180 }).notNull(),
  scope: varchar("scope", { length: 80 }),
  statusCode: int("statusCode").notNull(),
  recordsReturned: int("recordsReturned").default(0).notNull(),
  errorCode: varchar("errorCode", { length: 80 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  keyCreatedIdx: index("integration_api_logs_key_created_idx").on(table.apiKeyId, table.createdAt),
  routeCreatedIdx: index("integration_api_logs_route_created_idx").on(table.route, table.createdAt),
}));
export type IntegrationApiLog = typeof integrationApiLogs.$inferSelect;
export type InsertIntegrationApiLog = typeof integrationApiLogs.$inferInsert;

/** مفاتيح منع تكرار عمليات الكتابة الخارجية، مع حفظ نتيجة الطلب لإعادة إرسالها بأمان. */
export const integrationIdempotencyKeys = mysqlTable("integration_idempotency_keys", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  apiKeyId: int("apiKeyId").notNull(),
  operation: varchar("operation", { length: 80 }).notNull(),
  idempotencyKey: varchar("idempotencyKey", { length: 200 }).notNull(),
  requestHash: varchar("requestHash", { length: 64 }).notNull(),
  status: mysqlEnum("status", ["processing", "completed", "failed"]).default("processing").notNull(),
  responseStatus: int("responseStatus"),
  responseJson: text("responseJson"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
  expiresAt: timestamp("expiresAt").notNull(),
}, table => ({
  keyOperationUnique: uniqueIndex("integration_idempotency_key_operation_unique").on(table.apiKeyId, table.operation, table.idempotencyKey),
  expiryIdx: index("integration_idempotency_expiry_idx").on(table.expiresAt),
}));
export type IntegrationIdempotencyKey = typeof integrationIdempotencyKeys.$inferSelect;
export type InsertIntegrationIdempotencyKey = typeof integrationIdempotencyKeys.$inferInsert;

/** طلبات عمليات MCP الكتابية — لا تُنفّذ إلا بعد اعتماد مدير. */
export const mcpWriteRequests = mysqlTable("mcp_write_requests", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  apiKeyId: int("apiKeyId").notNull(),
  requestId: varchar("requestId", { length: 64 }).notNull().unique(),
  operation: varchar("operation", { length: 80 }).notNull(),
  scope: varchar("scope", { length: 80 }).notNull(),
  payload: text("payload").notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "expired"]).default("pending").notNull(),
  reviewedByAdminId: int("reviewedByAdminId"),
  reviewNote: varchar("reviewNote", { length: 500 }),
  result: text("result"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
  expiresAt: timestamp("expiresAt").notNull(),
}, table => ({
  statusCreatedIdx: index("mcp_write_requests_status_created_idx").on(table.status, table.createdAt),
  keyCreatedIdx: index("mcp_write_requests_key_created_idx").on(table.apiKeyId, table.createdAt),
}));
export type McpWriteRequest = typeof mcpWriteRequests.$inferSelect;
export type InsertMcpWriteRequest = typeof mcpWriteRequests.$inferInsert;

/** الربط مع Smartlife: مقابلة أصنافنا وعملائنا بأرقامهم هناك. */
export const smartlifeLinks = mysqlTable("smartlife_links", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["product", "customer"]).notNull(),
  localId: int("localId").notNull(),
  remoteId: varchar("remoteId", { length: 32 }).notNull(),
  remoteCode: varchar("remoteCode", { length: 128 }),
  remoteUnit: varchar("remoteUnit", { length: 32 }),
}, table => ({
  localUnique: uniqueIndex("smartlife_links_local_unique").on(table.kind, table.localId),
  remoteIdx: index("smartlife_links_remote_idx").on(table.kind, table.remoteId),
}));

/** طابور الإرسال إلى Smartlife؛ refKey يمنع إدراج الفاتورة نفسها مرتين. */
export const smartlifeOutbox = mysqlTable("smartlife_outbox", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["sale", "return", "payment"]).notNull(),
  refKey: varchar("refKey", { length: 64 }).notNull().unique(),
  saleId: int("saleId"),
  customerId: int("customerId"),
  reference: varchar("reference", { length: 64 }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  payloadJson: text("payloadJson").notNull(),
  status: mysqlEnum("status", ["pending", "sending", "sent", "failed", "skipped"]).default("pending").notNull(),
  attempts: int("attempts").default(0).notNull(),
  nextAttemptAt: bigint("nextAttemptAt", { mode: "number" }).default(0).notNull(),
  claimedAt: bigint("claimedAt", { mode: "number" }).default(0).notNull(),
  sentAt: bigint("sentAt", { mode: "number" }),
  remoteId: varchar("remoteId", { length: 32 }),
  lastError: varchar("lastError", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  statusIdx: index("smartlife_outbox_status_idx").on(table.status, table.nextAttemptAt),
  saleIdx: index("smartlife_outbox_sale_idx").on(table.saleId),
}));

/** نسخة من فواتير Smartlife للعرض، ولمعرفة ما تغيّر منها. */
export const smartlifeSales = mysqlTable("smartlife_sales", {
  remoteId: varchar("remoteId", { length: 32 }).primaryKey(),
  referenceNo: varchar("referenceNo", { length: 64 }),
  saleDate: varchar("saleDate", { length: 19 }).notNull(),
  customerRemoteId: varchar("customerRemoteId", { length: 32 }),
  customerName: varchar("customerName", { length: 255 }),
  total: decimal("total", { precision: 14, scale: 3 }).notNull(),
  paid: decimal("paid", { precision: 14, scale: 3 }).default("0.000").notNull(),
  saleStatus: varchar("saleStatus", { length: 32 }),
  paymentStatus: varchar("paymentStatus", { length: 32 }),
  itemsJson: text("itemsJson").notNull(),
  fromMasdar: boolean("fromMasdar").default(false).notNull(),
}, table => ({
  dateIdx: index("smartlife_sales_date_idx").on(table.saleDate),
}));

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
export type SmartAlertHistory = typeof smartAlertHistory.$inferSelect;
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
