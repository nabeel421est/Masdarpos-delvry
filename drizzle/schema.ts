import {
  bigint,
  boolean,
  decimal,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

// أنواع القيم المحددة (Postgres enums)
export const usersRoleEnum = pgEnum("users_role", ["user", "admin"]);
export const customersPreferredLanguageEnum = pgEnum("customers_preferred_language", ["ar", "en"]);
export const rewardProgramsEarningTypeEnum = pgEnum("reward_programs_earning_type", ["fixed", "invoice_total", "percent"]);
export const rewardProgramsEarningBasisEnum = pgEnum("reward_programs_earning_basis", ["invoice", "cumulative"]);
export const rewardProgramsRewardTypeEnum = pgEnum("reward_programs_reward_type", ["coupon", "fixed_discount", "percent_discount", "product_discount"]);
export const rewardTiersDiscountTypeEnum = pgEnum("reward_tiers_discount_type", ["none", "fixed", "percent"]);
export const rewardLedgerEntryTypeEnum = pgEnum("reward_ledger_entry_type", ["earned", "redeemed", "adjustment", "expired"]);
export const rewardRedemptionsRewardTypeEnum = pgEnum("reward_redemptions_reward_type", ["coupon", "fixed_discount", "percent_discount", "product_discount"]);
export const rewardRedemptionsStatusEnum = pgEnum("reward_redemptions_status", ["available", "used", "cancelled"]);
export const ordersStatusEnum = pgEnum("orders_status", [ "new", "accepted", "in_delivery", "delivered", "cancelled", ]);
export const ordersPaymentMethodEnum = pgEnum("orders_payment_method", [ "deferred", "card", "benefit", "cash", ]);
export const ordersFulfillmentTypeEnum = pgEnum("orders_fulfillment_type", ["delivery", "pickup"]);
export const ordersDeliveryOptionEnum = pgEnum("orders_delivery_option", ["local", "paid_zone", "pickup"]);
export const ordersApprovalStatusEnum = pgEnum("orders_approval_status", ["not_required", "pending", "approved", "rejected"]);
export const paymentTransactionsProviderEnum = pgEnum("payment_transactions_provider", ["tap"]);
export const paymentTransactionsEnvironmentEnum = pgEnum("payment_transactions_environment", ["test", "live"]);
export const paymentTransactionsStatusEnum = pgEnum("payment_transactions_status", [ "pending", "initiated", "authorized", "captured", "failed", "cancelled", "expired", ]);
export const couponsDiscountTypeEnum = pgEnum("coupons_discount_type", ["percent", "fixed"]);
export const notificationsTargetTypeEnum = pgEnum("notifications_target_type", ["admin", "driver", "customer"]);
export const smartAlertHistoryStatusEnum = pgEnum("smart_alert_history_status", ["active", "in_progress", "resolved", "dismissed"]);
export const driverDelayWhatsappAlertsDeliveryStatusEnum = pgEnum("driver_delay_whatsapp_alerts_delivery_status", ["sent", "failed", "skipped"]);
export const whatsappMessageTemplatesCategoryEnum = pgEnum("whatsapp_message_templates_category", ["late_delivery", "reminder", "general"]);
export const conversationMessagesSenderTypeEnum = pgEnum("conversation_messages_sender_type", ["admin", "supervisor", "driver"]);
export const sessionsUserTypeEnum = pgEnum("sessions_user_type", ["driver", "customer", "admin"]);
export const taxSettingsVatFilingFrequencyEnum = pgEnum("tax_settings_vat_filing_frequency", ["monthly", "quarterly", "yearly"]);
export const taxPaymentsTaxTypeEnum = pgEnum("tax_payments_tax_type", ["vat", "excise"]);
export const taxPaymentsStatusEnum = pgEnum("tax_payments_status", ["paid", "unpaid"]);
export const taxDeclarationsTaxTypeEnum = pgEnum("tax_declarations_tax_type", ["vat", "excise"]);
export const taxDeclarationsStatusEnum = pgEnum("tax_declarations_status", ["draft", "submitted", "accepted", "rejected"]);
export const posCashRegisterShiftsStatusEnum = pgEnum("pos_cash_register_shifts_status", ["open", "closed"]);
export const posCashRegisterShiftsApprovalStatusEnum = pgEnum("pos_cash_register_shifts_approval_status", ["not_required", "pending", "approved", "rejected"]);
export const posSalesFulfillmentTypeEnum = pgEnum("pos_sales_fulfillment_type", ["instant", "delivery"]);
export const posSalesReturnStatusEnum = pgEnum("pos_sales_return_status", ["none", "partial", "full"]);
export const whatsappInvoiceSendLogsChannelEnum = pgEnum("whatsapp_invoice_send_logs_channel", ["direct_link", "file_share"]);
export const whatsappInvoiceSendLogsStatusEnum = pgEnum("whatsapp_invoice_send_logs_status", ["initiated", "opened", "cancelled"]);
export const customerAccountEntriesEntryTypeEnum = pgEnum("customer_account_entries_entry_type", ["deferred_sale", "payment", "adjustment"]);
export const pushSubscriptionsUserTypeEnum = pgEnum("push_subscriptions_user_type", ["admin", "driver", "customer"]);
export const notificationPreferencesUserTypeEnum = pgEnum("notification_preferences_user_type", ["admin", "driver", "customer"]);
export const pushLogsKindEnum = pgEnum("push_logs_kind", ["order", "message", "instruction", "general"]);
export const pushLogsTargetTypeEnum = pgEnum("push_logs_target_type", [ "user", "all_admins", "all_drivers", "all_customers", "broadcast_all", ]);
export const pushLogsTargetUserTypeEnum = pgEnum("push_logs_target_user_type", ["admin", "driver", "customer"]);
export const bannerSlidesAudienceEnum = pgEnum("banner_slides_audience", ["driver", "customer"]);
export const scheduledBroadcastsAudienceEnum = pgEnum("scheduled_broadcasts_audience", ["customers", "drivers", "all"]);
export const scheduledBroadcastsStatusEnum = pgEnum("scheduled_broadcasts_status", ["pending", "sending", "sent", "canceled", "failed"]);
export const storeProductsProductTypeEnum = pgEnum("store_products_product_type", ["standard", "bundle", "manufactured", "digital", "service"]);
export const storeProductsTaxCategoryEnum = pgEnum("store_products_tax_category", ["vat", "excise", "exempt"]);
export const storeProductsTaxTypeEnum = pgEnum("store_products_tax_type", ["inclusive", "exclusive", "exempt"]);
export const storeProductsOutOfStockBehaviorEnum = pgEnum("store_products_out_of_stock_behavior", ["badge", "hide"]);
export const inventoryMovementsMovementTypeEnum = pgEnum("inventory_movements_movement_type", [ "opening", "purchase", "sale", "adjustment_in", "adjustment_out", "stock_count", "return", ]);
export const purchaseOrdersStatusEnum = pgEnum("purchase_orders_status", ["draft", "sent", "confirmed", "partially_received", "received", "cancelled"]);
export const purchaseOrdersSourceEnum = pgEnum("purchase_orders_source", ["manual", "low_stock"]);
export const purchaseOrdersWhatsappStatusEnum = pgEnum("purchase_orders_whatsapp_status", ["not_sent", "sent", "failed", "skipped"]);
export const purchaseOrdersInvoiceWhatsappStatusEnum = pgEnum("purchase_orders_invoice_whatsapp_status", ["not_sent", "sent", "failed", "skipped"]);
export const saleUsageLogPromoTypeEnum = pgEnum("sale_usage_log_promo_type", ["sale", "tiers"]);
export const subscriptionTenantsStatusEnum = pgEnum("subscription_tenants_status", ["active", "suspended", "archived"]);
export const subscriptionInstancesStatusEnum = pgEnum("subscription_instances_status", ["provisioning", "active", "suspended", "archived"]);
export const subscriptionPlansBillingIntervalEnum = pgEnum("subscription_plans_billing_interval", ["free", "month", "year"]);
export const subscriptionPlansProviderEnum = pgEnum("subscription_plans_provider", ["none", "stripe"]);
export const tenantSubscriptionsStatusEnum = pgEnum("tenant_subscriptions_status", [ "incomplete", "trialing", "active", "past_due", "grace", "suspended", "cancelled", ]);
export const tenantSubscriptionsBillingIntervalEnum = pgEnum("tenant_subscriptions_billing_interval", ["free", "month", "year"]);
export const tenantSubscriptionsProviderEnum = pgEnum("tenant_subscriptions_provider", ["none", "stripe"]);
export const subscriptionInvoicesProviderEnum = pgEnum("subscription_invoices_provider", ["stripe"]);
export const subscriptionInvoicesStatusEnum = pgEnum("subscription_invoices_status", ["draft", "open", "paid", "failed", "void", "uncollectible"]);
export const subscriptionWebhookEventsProviderEnum = pgEnum("subscription_webhook_events_provider", ["stripe"]);
export const subscriptionWebhookEventsStatusEnum = pgEnum("subscription_webhook_events_status", ["received", "processed", "ignored", "failed"]);
export const trialRequestsPreferredContactEnum = pgEnum("trial_requests_preferred_contact", ["phone", "whatsapp", "email"]);
export const trialRequestsStatusEnum = pgEnum("trial_requests_status", ["new", "contacted", "qualified", "closed"]);
export const integrationIdempotencyKeysStatusEnum = pgEnum("integration_idempotency_keys_status", ["processing", "completed", "failed"]);
export const mcpWriteRequestsStatusEnum = pgEnum("mcp_write_requests_status", ["pending", "approved", "rejected", "expired"]);

// جدول المستخدمين الأساسي (للإدارة عبر Manus OAuth)
export const users = pgTable("users", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: usersRoleEnum("role").default("user").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول مدراء النظام (تسجيل دخول مخصص username/password)
export const admins = pgTable("admins", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  role: varchar("role", { length: 20 }).default("staff").notNull(),
  permissions: text("permissions"),
  // قائمة JSON بمعرّفات الفروع التي يجوز للمدير اعتماد وردياتها في نقاط البيع.
  posShiftApprovalBranchIds: text("posShiftApprovalBranchIds"),
  // يقيّد الكاشير إلى جميع محطات نقطة البيع التابعة لفرع محدد عند تعيينه.
  posCashierBranchId: integer("posCashierBranchId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// جدول المندوبين
export const drivers = pgTable("drivers", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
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
  lastLocationUpdate: timestamp("lastLocationUpdate", { withTimezone: true }),
  pushToken: text("pushToken"),
  country: varchar("country", { length: 100 }),
  city: varchar("city", { length: 100 }),
  branchId: integer("branchId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// جدول الفروع — بيانات ثابتة تُعدل فقط عبر أيقونة التعديل
export const branches = pgTable("branches", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  address: text("address").notNull(),
  lat: decimal("lat", { precision: 10, scale: 7 }),
  lng: decimal("lng", { precision: 10, scale: 7 }),
  phone: varchar("phone", { length: 20 }),
  isMain: boolean("isMain").default(false).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// سجل تحركات المندوبين — نقاط المسار الأخيرة لعرضها كخط متصل على خريطة الإدارة
export const driverLocationHistory = pgTable("driver_location_history", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  driverId: integer("driverId").notNull(),
  lat: decimal("lat", { precision: 10, scale: 7 }).notNull(),
  lng: decimal("lng", { precision: 10, scale: 7 }).notNull(),
  recordedAt: timestamp("recordedAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول العملاء
export const customers = pgTable("customers", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  /** لغة رسائل العميل: العربية افتراضياً أو الإنجليزية. */
  preferredLanguage: customersPreferredLanguageEnum("preferredLanguage").default("ar").notNull(),
  pushToken: text("pushToken"),
  // رمز استرجاع كلمة المرور (يُرسل عبر واتساب) وتاريخ انتهاء صلاحيته
  resetCode: varchar("resetCode", { length: 10 }),
  resetCodeExpiresAt: timestamp("resetCodeExpiresAt", { withTimezone: true }),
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
  rewardPoints: integer("rewardPoints").default(0).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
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
}).enableRLS();

// برنامج ولاء قابل للتهيئة: يمكن منح النقاط حسب مبلغ ثابت أو نسبة من المبيعات.
export const rewardPrograms = pgTable("reward_programs", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  earningType: rewardProgramsEarningTypeEnum("earningType").default("fixed").notNull(),
  earningBasis: rewardProgramsEarningBasisEnum("earningBasis").default("invoice").notNull(),
  earningValue: decimal("earningValue", { precision: 10, scale: 3 }).default("1.000").notNull(),
  earningUnitAmount: decimal("earningUnitAmount", { precision: 10, scale: 3 }).default("1.000").notNull(),
  minimumSpend: decimal("minimumSpend", { precision: 10, scale: 3 }).default("0.000").notNull(),
  rewardThreshold: integer("rewardThreshold").default(100).notNull(),
  rewardType: rewardProgramsRewardTypeEnum("rewardType").default("coupon").notNull(),
  rewardValue: decimal("rewardValue", { precision: 10, scale: 3 }).default("0.000").notNull(),
  rewardProductId: integer("rewardProductId"),
  rewardCouponCode: varchar("rewardCouponCode", { length: 80 }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type RewardProgram = typeof rewardPrograms.$inferSelect;
export type InsertRewardProgram = typeof rewardPrograms.$inferInsert;

// شرائح كسب النقاط: يُطبق أعلى معامل مؤهل حسب قيمة الفاتورة المحتسبة.
export const rewardEarningTiers = pgTable("reward_earning_tiers", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  minAmount: decimal("minAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  pointsMultiplier: decimal("pointsMultiplier", { precision: 10, scale: 3 }).default("1.000").notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type RewardEarningTier = typeof rewardEarningTiers.$inferSelect;
export type InsertRewardEarningTier = typeof rewardEarningTiers.$inferInsert;

// مستويات الولاء: يحدد الحد الأدنى من إجمالي النقاط المكتسبة لكل شارة.
export const rewardTiers = pgTable("reward_tiers", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  minEarnedPoints: integer("minEarnedPoints").default(0).notNull(),
  color: varchar("color", { length: 20 }).default("slate").notNull(),
  benefitDescription: varchar("benefitDescription", { length: 240 }),
  discountType: rewardTiersDiscountTypeEnum("discountType").default("none").notNull(),
  discountValue: decimal("discountValue", { precision: 10, scale: 3 }).default("0.000").notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type RewardTier = typeof rewardTiers.$inferSelect;
export type InsertRewardTier = typeof rewardTiers.$inferInsert;

// دفتر أستاذ النقاط: referenceKey فريد لمنع منح النقاط مرتين عند إعادة المحاولة.
export const rewardLedger = pgTable("reward_ledger", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  customerId: integer("customerId").notNull(),
  points: integer("points").notNull(),
  entryType: rewardLedgerEntryTypeEnum("entryType").notNull(),
  referenceKey: varchar("referenceKey", { length: 120 }).notNull().unique(),
  referenceLabel: varchar("referenceLabel", { length: 180 }),
  amount: decimal("amount", { precision: 12, scale: 3 }),
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type RewardLedgerRow = typeof rewardLedger.$inferSelect;

export const rewardRedemptions = pgTable("reward_redemptions", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  customerId: integer("customerId").notNull(),
  programId: integer("programId").notNull(),
  points: integer("points").notNull(),
  rewardType: rewardRedemptionsRewardTypeEnum("rewardType").notNull(),
  rewardValue: decimal("rewardValue", { precision: 10, scale: 3 }).notNull(),
  productId: integer("productId"),
  couponCode: varchar("couponCode", { length: 80 }),
  status: rewardRedemptionsStatusEnum("status").default("available").notNull(),
  usedAt: timestamp("usedAt", { withTimezone: true }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type RewardRedemption = typeof rewardRedemptions.$inferSelect;

// رموز التحقق من رقم الواتساب قبل تسجيل عميل جديد
export const phoneVerifications = pgTable("phone_verifications", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull().unique(),
  code: varchar("code", { length: 10 }).notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  attempts: integer("attempts").default(0).notNull(),
  verified: boolean("verified").default(false).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول رموز OTP لتسجيل الدخول عبر واتساب
export const loginOtps = pgTable("login_otps", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull().unique(),
  code: varchar("code", { length: 6 }).notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  attempts: integer("attempts").default(0).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول الطلبات
export const orders = pgTable("orders", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull().unique(),
  customerId: integer("customerId").notNull(),
  driverId: integer("driverId"),
  products: text("products").notNull(),
  /** أصناف المتجر (JSON) — عند وجودها فالطلب صادر من المتجر الإلكتروني: [{name, qty, price, salePrice?}] */
  storeItems: text("storeItems"),
  deliveryAddress: text("deliveryAddress").notNull(),
  pickupAddress: text("pickupAddress").notNull(),
  notes: text("notes"),
  status: ordersStatusEnum("status")
    .default("new")
    .notNull(),
  acceptedAt: timestamp("acceptedAt", { withTimezone: true }),
  pickedUpAt: timestamp("pickedUpAt", { withTimezone: true }),
  deliveredAt: timestamp("deliveredAt", { withTimezone: true }),
  estimatedMinutes: integer("estimatedMinutes"),
  deliveryLat: decimal("deliveryLat", { precision: 10, scale: 7 }),
  deliveryLng: decimal("deliveryLng", { precision: 10, scale: 7 }),
  pickupLat: decimal("pickupLat", { precision: 10, scale: 7 }),
  pickupLng: decimal("pickupLng", { precision: 10, scale: 7 }),
  // مواقع فعلية لموقع المندوب لحظة استلام الطلب ولحظة تسليمه (لعرضها على مسار الخريطة)
  pickupEventLat: decimal("pickupEventLat", { precision: 10, scale: 7 }),
  pickupEventLng: decimal("pickupEventLng", { precision: 10, scale: 7 }),
  deliveryEventLat: decimal("deliveryEventLat", { precision: 10, scale: 7 }),
  deliveryEventLng: decimal("deliveryEventLng", { precision: 10, scale: 7 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
  invoiceNumber: varchar("invoiceNumber", { length: 100 }),
  paymentMethod: ordersPaymentMethodEnum("paymentMethod"),
  fulfillmentType: ordersFulfillmentTypeEnum("fulfillmentType")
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
  deliveryOption: ordersDeliveryOptionEnum("deliveryOption"),
  /** معرّف منطقة التوصيل المدفوعة (delivery_zones) عند اختيار وسيلة توصيل أخرى */
  deliveryZoneId: integer("deliveryZoneId"),
  /** اسم منطقة التوصيل لحظة الطلب (لحفظ السجل التاريخي) */
  deliveryZoneName: varchar("deliveryZoneName", { length: 120 }),
  /** حالة الموافقة الإدارية: الطلبات المعلّقة لا تظهر للمناديب */
  approvalStatus: ordersApprovalStatusEnum("approvalStatus")
    .default("not_required")
    .notNull(),
  approvedAt: timestamp("approvedAt", { withTimezone: true }),
  approvedBy: integer("approvedBy"),
  rejectionReason: varchar("rejectionReason", { length: 300 }),
  /** رابط إيصال الدفع المرفوع من العميل (بنفت/تحويل) على S3 */
  paymentReceiptUrl: text("paymentReceiptUrl"),
  // أرشفة تلقائية للطلبات المسلّمة القديمة
  isArchived: boolean("isArchived").default(false).notNull(),
  archivedAt: timestamp("archivedAt", { withTimezone: true }),
}).enableRLS();

/**
 * سجل محايد لعمليات الدفع الإلكتروني. لا يخزن أسرار Tap أو بيانات البطاقات أو
 * محتوى webhook الخام؛ يحتفظ فقط بمعرفات قابلة للتدقيق وحالة معتمدة من الخادم.
 */
export const paymentTransactions = pgTable("payment_transactions", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  provider: paymentTransactionsProviderEnum("provider").default("tap").notNull(),
  environment: paymentTransactionsEnvironmentEnum("environment").default("test").notNull(),
  orderId: integer("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 32 }).notNull(),
  /** مفتاح داخلي فريد يعيد نفس العملية بدلاً من إنشاء تحصيل مكرر. */
  idempotencyKey: varchar("idempotencyKey", { length: 128 }).notNull().unique(),
  /** معرف Charge لدى Tap بعد إنشائه؛ فريد عند وصوله. */
  providerChargeId: varchar("providerChargeId", { length: 128 }).unique(),
  status: paymentTransactionsStatusEnum("status").default("pending").notNull(),
  expectedAmount: decimal("expectedAmount", { precision: 10, scale: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  /** رابط الدفع المستضاف فقط، وليس بيانات البطاقة. */
  redirectUrl: varchar("redirectUrl", { length: 2000 }),
  providerReference: varchar("providerReference", { length: 160 }),
  webhookEventId: varchar("webhookEventId", { length: 160 }).unique(),
  webhookVerified: boolean("webhookVerified").default(false).notNull(),
  webhookReceivedAt: timestamp("webhookReceivedAt", { withTimezone: true }),
  /** رموز ورسائل مقيدة الطول للاستخدام التشغيلي، لا payload كامل ولا معلومات بطاقة. */
  failureCode: varchar("failureCode", { length: 100 }),
  failureMessage: varchar("failureMessage", { length: 500 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type PaymentTransaction = typeof paymentTransactions.$inferSelect;

// مناطق التوصيل المدفوعة (تُدار من لوحة الإدارة: وسائل النقل والتوصيل)
export const deliveryZones = pgTable("delivery_zones", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  nameEn: varchar("nameEn", { length: 120 }),
  fee: decimal("fee", { precision: 10, scale: 3 }).notNull(),
  /** مركز المنطقة جغرافياً — لاقتراح المنطقة تلقائياً من موقع العميل */
  centerLat: decimal("centerLat", { precision: 10, scale: 7 }),
  centerLng: decimal("centerLng", { precision: 10, scale: 7 }),
  /** نطاق المنطقة بالكيلومتر (يُستخدم لتحديد إن كان موقع العميل داخلها) */
  radiusKm: decimal("radiusKm", { precision: 6, scale: 2 }),
  isActive: boolean("isActive").default(true).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type DeliveryZone = typeof deliveryZones.$inferSelect;

// جدول كوبونات الخصم لمتجر العملاء
export const coupons = pgTable("coupons", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  /** وصف اختياري للكوبون (يظهر للإدارة والعميل) */
  description: varchar("description", { length: 200 }),
  /** نوع الخصم: نسبة مئوية أو مبلغ ثابت */
  discountType: couponsDiscountTypeEnum("discountType").notNull(),
  discountValue: decimal("discountValue", { precision: 10, scale: 3 }).notNull(),
  /** حد أدنى لقيمة الطلب لتفعيل الكوبون */
  minOrderTotal: decimal("minOrderTotal", { precision: 10, scale: 3 }),
  /** حد أقصى لمبلغ الخصم (للنسبة المئوية) */
  maxDiscount: decimal("maxDiscount", { precision: 10, scale: 3 }),
  /** أقصى عدد استخدامات إجمالي (null = غير محدود) */
  maxUses: integer("maxUses"),
  usedCount: integer("usedCount").default(0).notNull(),
  /** أقصى استخدام لكل عميل (null = غير محدود) */
  maxUsesPerCustomer: integer("maxUsesPerCustomer"),
  expiresAt: timestamp("expiresAt", { withTimezone: true }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type Coupon = typeof coupons.$inferSelect;

// سجل استخدام الكوبونات
export const couponUsageLog = pgTable("coupon_usage_log", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  couponId: integer("couponId").notNull(),
  couponCode: varchar("couponCode", { length: 50 }).notNull(),
  /** قد يستعمل كوبون نقطة البيع من دون اختيار عميل. */
  customerId: integer("customerId"),
  orderId: integer("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  discountAmount: decimal("discountAmount", { precision: 10, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول الإشعارات
export const notifications = pgTable("notifications", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  targetType: notificationsTargetTypeEnum("targetType").notNull(),
  targetId: integer("targetId"),
  orderId: integer("orderId"),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  readAt: timestamp("readAt", { withTimezone: true }),
  reply: text("reply"),
  repliedAt: timestamp("repliedAt", { withTimezone: true }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// سجل تشغيل التنبيهات الذكية: يحتفظ بوقت الاكتشاف والإجراء والحالة النهائية بدقة.
export const smartAlertHistory = pgTable("smart_alert_history", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  alertKey: varchar("alertKey", { length: 80 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  status: smartAlertHistoryStatusEnum("status").default("active").notNull(),
  detectedAt: timestamp("detectedAt", { withTimezone: true }).defaultNow().notNull(),
  actionAt: timestamp("actionAt", { withTimezone: true }),
  resolvedAt: timestamp("resolvedAt", { withTimezone: true }),
  actionType: varchar("actionType", { length: 80 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// سجل قابل للتدقيق لتنبيهات واتساب الموجّهة للمناديب من لوحة المراقبة.
export const driverDelayWhatsAppAlerts = pgTable("driver_delay_whatsapp_alerts", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  orderId: integer("orderId").notNull(),
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  driverId: integer("driverId").notNull(),
  driverName: varchar("driverName", { length: 255 }).notNull(),
  recipientPhone: varchar("recipientPhone", { length: 30 }).notNull(),
  message: text("message").notNull(),
  deliveryStatus: driverDelayWhatsappAlertsDeliveryStatusEnum("deliveryStatus").notNull(),
  failureReason: varchar("failureReason", { length: 120 }),
  sentByAdminId: integer("sentByAdminId"),
  batchId: varchar("batchId", { length: 64 }),
  isBulk: boolean("isBulk").default(false).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type DriverDelayWhatsAppAlert = typeof driverDelayWhatsAppAlerts.$inferSelect;

/** قوالب قابلة لإعادة الاستخدام لتنبيهات واتساب الموجهة للمناديب. */
export const whatsappMessageTemplates = pgTable("whatsapp_message_templates", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  content: text("content").notNull(),
  category: whatsappMessageTemplatesCategoryEnum("category")
    .default("general")
    .notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type WhatsappMessageTemplate = typeof whatsappMessageTemplates.$inferSelect;
export type InsertWhatsappMessageTemplate = typeof whatsappMessageTemplates.$inferInsert;

// جدول رسائل المحادثة بين الإدارة/المشرف والمندوب
export const conversationMessages = pgTable("conversation_messages", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  driverId: integer("driverId").notNull(),
  senderType: conversationMessagesSenderTypeEnum("senderType").notNull(),
  senderId: integer("senderId"),
  senderName: varchar("senderName", { length: 255 }),
  body: text("body").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  readAt: timestamp("readAt", { withTimezone: true }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

export type ConversationMessage = typeof conversationMessages.$inferSelect;

// جدول الجلسات
export const sessions = pgTable("sessions", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  token: varchar("token", { length: 512 }).notNull().unique(),
  userType: sessionsUserTypeEnum("userType").notNull(),
  userId: integer("userId").notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول تقييمات المندوبين من العملاء
export const ratings = pgTable("ratings", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  orderId: integer("orderId").notNull().unique(),
  customerId: integer("customerId").notNull(),
  driverId: integer("driverId").notNull(),
  stars: integer("stars").notNull(),
  comment: varchar("comment", { length: 500 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول إعدادات التطبيق (key/value) — يُستخدم لبيانات المحل وغيرها
export const appSettings = pgTable("appSettings", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  settingKey: varchar("settingKey", { length: 100 }).notNull().unique(),
  settingValue: text("settingValue"),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

/** إعدادات الضرائب المركزية — القيم قابلة للتعديل ولا تفترض نسبة قانونية ثابتة. */
export const taxSettings = pgTable("tax_settings", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  legalName: varchar("legalName", { length: 255 }),
  taxRegistrationNumber: varchar("taxRegistrationNumber", { length: 100 }),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  vatEnabled: boolean("vatEnabled").default(false).notNull(),
  vatRate: decimal("vatRate", { precision: 6, scale: 3 }).default("10.000").notNull(),
  vatPricesInclusive: boolean("vatPricesInclusive").default(true).notNull(),
  vatFilingFrequency: taxSettingsVatFilingFrequencyEnum("vatFilingFrequency").default("quarterly").notNull(),
  exciseEnabled: boolean("exciseEnabled").default(false).notNull(),
  exciseRate: decimal("exciseRate", { precision: 6, scale: 3 }).default("0.000").notNull(),
  excisePricesInclusive: boolean("excisePricesInclusive").default(true).notNull(),
  updatedByAdminId: integer("updatedByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type TaxSettings = typeof taxSettings.$inferSelect;

/** مدفوعات الضريبة اليدوية أو المسجلة لدى الجهة المختصة. */
export const taxPayments = pgTable("tax_payments", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  taxType: taxPaymentsTaxTypeEnum("taxType").notNull(),
  periodStart: timestamp("periodStart", { withTimezone: true }).notNull(),
  periodEnd: timestamp("periodEnd", { withTimezone: true }).notNull(),
  amount: decimal("amount", { precision: 12, scale: 3 }).notNull(),
  status: taxPaymentsStatusEnum("status").default("unpaid").notNull(),
  paymentReference: varchar("paymentReference", { length: 160 }),
  paidAt: timestamp("paidAt", { withTimezone: true }),
  notes: varchar("notes", { length: 500 }),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  taxPeriodIdx: index("tax_payments_period_idx").on(table.taxType, table.periodStart, table.periodEnd),
})).enableRLS();
export type TaxPayment = typeof taxPayments.$inferSelect;

/** مسودات وإقرارات الضرائب المقدمة للمراجعة أو الاعتماد. */
export const taxDeclarations = pgTable("tax_declarations", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  taxType: taxDeclarationsTaxTypeEnum("taxType").notNull(),
  periodStart: timestamp("periodStart", { withTimezone: true }).notNull(),
  periodEnd: timestamp("periodEnd", { withTimezone: true }).notNull(),
  outputTax: decimal("outputTax", { precision: 12, scale: 3 }).notNull(),
  inputTax: decimal("inputTax", { precision: 12, scale: 3 }).notNull(),
  netTax: decimal("netTax", { precision: 12, scale: 3 }).notNull(),
  status: taxDeclarationsStatusEnum("status").default("draft").notNull(),
  reference: varchar("reference", { length: 160 }),
  submittedAt: timestamp("submittedAt", { withTimezone: true }),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  declarationPeriodIdx: index("tax_declarations_period_idx").on(table.taxType, table.periodStart, table.periodEnd),
})).enableRLS();
export type TaxDeclaration = typeof taxDeclarations.$inferSelect;

// محطات نقاط البيع: تُعرّف كل جهاز/كاونتر بصورة مستقلة حتى لا تتداخل الإعدادات بين المحطات.
export const posTerminals = pgTable("posTerminals", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 150 }).notNull(),
  nameEn: varchar("nameEn", { length: 150 }),
  branchId: integer("branchId"),
  // الكاشير المعتمد حصراً لتشغيل وردية هذه المحطة؛ يبقى null للمحطات غير المقيّدة.
  assignedCashierAdminId: integer("assignedCashierAdminId"),
  // الحد الزمني للوردية المفتوحة قبل ظهور تنبيه مرئي للمديرين (بالدقائق).
  openShiftAlertMinutes: integer("openShiftAlertMinutes").default(480).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// إعدادات كل محطة: سجل واحد لكل محطة، مع حفظ القيمة كاملة بصيغة JSON قابلة للتوسع.
export const posTerminalSettings = pgTable("posTerminalSettings", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  terminalId: integer("terminalId").notNull().unique(),
  settingsJson: text("settingsJson").notNull(),
  updatedByAdminId: integer("updatedByAdminId"),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// ورديات الصندوق النقدي: لا يمكن أن تكون هناك إلا وردية مفتوحة واحدة لكل محطة في الوقت نفسه.
export const posCashRegisterShifts = pgTable("posCashRegisterShifts", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  terminalId: integer("terminalId").notNull(),
  openedByAdminId: integer("openedByAdminId").notNull(),
  openingBalance: decimal("openingBalance", { precision: 12, scale: 3 }).notNull(),
  openedAt: timestamp("openedAt", { withTimezone: true }).defaultNow().notNull(),
  status: posCashRegisterShiftsStatusEnum("status").default("open").notNull(),
  closedByAdminId: integer("closedByAdminId"),
  closingBalance: decimal("closingBalance", { precision: 12, scale: 3 }),
  closedAt: timestamp("closedAt", { withTimezone: true }),
  closingNote: varchar("closingNote", { length: 500 }),
  // يتحول التقرير إلى «قيد المراجعة» عند إغلاق الوردية، ثم يثبّته مدير عبر قرار موثق.
  approvalStatus: posCashRegisterShiftsApprovalStatusEnum("approvalStatus")
    .default("not_required")
    .notNull(),
  reviewedByAdminId: integer("reviewedByAdminId"),
  reviewedAt: timestamp("reviewedAt", { withTimezone: true }),
  reviewNote: varchar("reviewNote", { length: 500 }),
  // تبقى بيانات الوردية محفوظة دائماً؛ الأرشفة تغيّر موضع عرض التقرير فقط ولا تحذفه.
  archivedAt: timestamp("archivedAt", { withTimezone: true }),
  archivedByAdminId: integer("archivedByAdminId"),
}).enableRLS();

// فواتير نقاط البيع: تفصل البيع النقدي عن البيع الآجل، وتربط تسليم الطلب بأمر المندوب عند الحاجة.
export const posSales = pgTable("posSales", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** رقم فاتورة مستقل بنمط POS-000000000001. */
  invoiceNumber: varchar("invoiceNumber", { length: 32 }).notNull().unique(),
  /** معرف يولده الجهاز قبل البيع Offline لضمان idempotency عند إعادة المحاولة. */
  offlineId: varchar("offlineId", { length: 80 }).unique(),
  terminalId: integer("terminalId").notNull(),
  shiftId: integer("shiftId").notNull(),
  cashierAdminId: integer("cashierAdminId").notNull(),
  customerId: integer("customerId"),
  orderId: integer("orderId"),
  fulfillmentType: posSalesFulfillmentTypeEnum("fulfillmentType").default("instant").notNull(),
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
  invoiceSentAt: timestamp("invoiceSentAt", { withTimezone: true }),
  thermalPrintedAt: timestamp("thermalPrintedAt", { withTimezone: true }),
  returnedAt: timestamp("returnedAt", { withTimezone: true }),
  returnedByAdminId: integer("returnedByAdminId"),
  returnNote: varchar("returnNote", { length: 500 }),
  returnStatus: posSalesReturnStatusEnum("returnStatus").default("none").notNull(),
  returnedItemsJson: text("returnedItemsJson"),
  // تُملأ عند إغلاق الوردية لاعتماد فواتيرها ضمن النظام الرئيسي.
  postedAt: timestamp("postedAt", { withTimezone: true }),
  postedByAdminId: integer("postedByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// سجل كل عملية مشاركة فاتورة عبر واتساب مع وقت البدء والنتيجة المحلية.
export const whatsappInvoiceSendLogs = pgTable("whatsappInvoiceSendLogs", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  invoiceNumber: varchar("invoiceNumber", { length: 32 }).notNull(),
  invoiceUrl: varchar("invoiceUrl", { length: 1024 }),
  customerName: varchar("customerName", { length: 255 }),
  customerPhone: varchar("customerPhone", { length: 64 }),
  messageText: text("messageText").notNull(),
  channel: whatsappInvoiceSendLogsChannelEnum("channel").notNull(),
  status: whatsappInvoiceSendLogsStatusEnum("status").default("initiated").notNull(),
  sentAt: timestamp("sentAt", { withTimezone: true }).defaultNow().notNull(),
  adminId: integer("adminId"),
}).enableRLS();

// مسودات نقطة البيع: تبقى محفوظة بعد تحديث الصفحة ولا تظهر إلا للكاشير صاحبها.
export const posSaleDrafts = pgTable("posSaleDrafts", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  terminalId: integer("terminalId").notNull(),
  cashierAdminId: integer("cashierAdminId").notNull(),
  customerId: integer("customerId"),
  draftJson: text("draftJson").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

// سجل إلغاءات الفواتير: لقطة ثابتة من محتوى فاتورة MPos وهوية من اعتمد الإلغاء.
export const posSaleCancellationAudits = pgTable("posSaleCancellationAudits", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  terminalId: integer("terminalId").notNull(),
  customerId: integer("customerId"),
  approvedByAdminId: integer("approvedByAdminId").notNull(),
  approvedByAdminName: varchar("approvedByAdminName", { length: 255 }).notNull(),
  invoiceJson: text("invoiceJson").notNull(),
  lineCount: integer("lineCount").notNull(),
  subtotal: decimal("subtotal", { precision: 12, scale: 3 }).notNull(),
  discountAmount: decimal("discountAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  taxAmount: decimal("taxAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  totalAmount: decimal("totalAmount", { precision: 12, scale: 3 }).notNull(),
  cancelledAt: timestamp("cancelledAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// كشف حساب العميل الآجل: كل عملية بيع أو تحصيل أو تسوية تُسجل كسطر قابل للمراجعة.
export const customerAccountEntries = pgTable("customerAccountEntries", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  customerId: integer("customerId").notNull(),
  posSaleId: integer("posSaleId"),
  entryType: customerAccountEntriesEntryTypeEnum("entryType").notNull(),
  debitAmount: decimal("debitAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  creditAmount: decimal("creditAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  balanceAfter: decimal("balanceAfter", { precision: 12, scale: 3 }).notNull(),
  note: varchar("note", { length: 500 }),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// سجل تدقيق الإعدادات: يحفظ التغييرات مع المدير والوقت السابق واللاحق للمراجعة.
export const posTerminalSettingsAudit = pgTable("posTerminalSettingsAudit", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  terminalId: integer("terminalId").notNull(),
  adminId: integer("adminId").notNull(),
  adminName: varchar("adminName", { length: 255 }).notNull(),
  previousSettingsJson: text("previousSettingsJson"),
  nextSettingsJson: text("nextSettingsJson").notNull(),
  changedFieldsJson: text("changedFieldsJson").notNull(),
  changedAt: timestamp("changedAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// سجل تدقيق ملف العميل الإداري: يحفظ اللقطة السابقة واللاحقة وحقول التغيير وهوية المدير.
export const customerAdminProfileAudits = pgTable("customerAdminProfileAudits", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  customerId: integer("customerId").notNull(),
  adminId: integer("adminId").notNull(),
  adminName: varchar("adminName", { length: 255 }).notNull(),
  previousProfileJson: text("previousProfileJson"),
  nextProfileJson: text("nextProfileJson").notNull(),
  changedFieldsJson: text("changedFieldsJson").notNull(),
  changedAt: timestamp("changedAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول سجل تحويلات الطلبات بين المناديب
export const orderReassignments = pgTable("orderReassignments", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  orderId: integer("orderId").notNull(),
  fromDriverId: integer("fromDriverId"),
  toDriverId: integer("toDriverId").notNull(),
  reassignedBy: varchar("reassignedBy", { length: 255 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// جدول اشتراكات إشعارات Web Push (الشاشة الرئيسية للهاتف)
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  userType: pushSubscriptionsUserTypeEnum("userType").notNull(),
  userId: integer("userId").notNull(),
  endpoint: varchar("endpoint", { length: 500 }).notNull().unique(),
  p256dh: varchar("p256dh", { length: 255 }).notNull(),
  auth: varchar("auth", { length: 255 }).notNull(),
  userAgent: varchar("userAgent", { length: 400 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

// جدول تفضيلات إشعارات المستخدم — أنواع الأحداث التي يرغب المستخدم بتلقي إشعارات push لها
export const notificationPreferences = pgTable("notification_preferences", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  userType: notificationPreferencesUserTypeEnum("userType").notNull(),
  userId: integer("userId").notNull(),
  orderEnabled: integer("orderEnabled").default(1).notNull(),
  messageEnabled: integer("messageEnabled").default(1).notNull(),
  instructionEnabled: integer("instructionEnabled").default(1).notNull(),
  generalEnabled: integer("generalEnabled").default(1).notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

export type NotificationPreferenceRow = typeof notificationPreferences.$inferSelect;

// سجل الإشعارات المرسلة — يوثّق كل عملية إرسال push (المحتوى، المستهدف، نتائج النجاح/الفشل)
export const pushLogs = pgTable("push_logs", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  body: varchar("body", { length: 1000 }).notNull(),
  kind: pushLogsKindEnum("kind").default("general").notNull(),
  // وصف المستهدف: user (مستخدم محدد) | all_admins | all_drivers | all_customers | broadcast_all
  targetType: pushLogsTargetTypeEnum("targetType").notNull(),
  // عند targetType=user: نوع ومعرّف المستخدم المستهدف
  targetUserType: pushLogsTargetUserTypeEnum("targetUserType"),
  targetUserId: integer("targetUserId"),
  /** عدد المستخدمين المستهدفين (بعد فلترة التفضيلات) */
  recipientCount: integer("recipientCount").default(0).notNull(),
  /** عدد الأجهزة التي نجح الإرسال إليها */
  sentCount: integer("sentCount").default(0).notNull(),
  /** عدد الأجهزة التي فشل الإرسال إليها */
  failedCount: integer("failedCount").default(0).notNull(),
  /** ملخص أسماء المستلمين (JSON: [{type,id,name}]) — حتى 20 اسماً */
  recipientsSummary: varchar("recipientsSummary", { length: 2000 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

export type PushLogRow = typeof pushLogs.$inferSelect;

// شرائح البنر الإعلاني المتحرك — لبوابتي المندوب والعميل
// تدعم: رابط عند النقر، جدولة زمنية (بداية/نهاية)، وإحصائيات مشاهدات/نقرات
export const bannerSlides = pgTable("banner_slides", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** الجمهور المستهدف: بوابة المندوب أو بوابة العميل */
  audience: bannerSlidesAudienceEnum("audience").notNull(),
  /** ترتيب العرض (تصاعدي) */
  sortOrder: integer("sortOrder").default(0).notNull(),
  imageUrl: varchar("imageUrl", { length: 800 }).default("").notNull(),
  title: varchar("title", { length: 100 }).default("").notNull(),
  text: varchar("text", { length: 300 }).default("").notNull(),
  /** رابط يُفتح عند النقر على الشريحة (اختياري) */
  linkUrl: varchar("linkUrl", { length: 800 }).default("").notNull(),
  /** تفعيل الشريحة */
  enabled: integer("enabled").default(1).notNull(),
  /** جدولة: بداية الظهور (اختياري، Unix ms) */
  startAt: bigint("startAt", { mode: "number" }),
  /** جدولة: نهاية الظهور (اختياري، Unix ms) */
  endAt: bigint("endAt", { mode: "number" }),
  /** إحصائيات: عدد المشاهدات */
  views: integer("views").default(0).notNull(),
  /** إحصائيات: عدد النقرات */
  clicks: integer("clicks").default(0).notNull(),
  /** وقت إرسال الإشعار التلقائي عند تفعيل الشريحة (Unix ms) — null يعني لم يُرسل بعد */
  notifiedAt: bigint("notifiedAt", { mode: "number" }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();

export type BannerSlideRow = typeof bannerSlides.$inferSelect;
export type InsertBannerSlide = typeof bannerSlides.$inferInsert;

// الإشعارات الجماعية المجدولة — تُرسل تلقائياً في الموعد المحدد عبر cron دوري
export const scheduledBroadcasts = pgTable("scheduled_broadcasts", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** الجمهور المستهدف */
  audience: scheduledBroadcastsAudienceEnum("audience").notNull(),
  title: varchar("title", { length: 100 }).notNull(),
  body: varchar("body", { length: 300 }).notNull(),
  /** موعد الإرسال (Unix ms, UTC) */
  scheduledAt: bigint("scheduledAt", { mode: "number" }).notNull(),
  /** الحالة: معلّق / جارٍ الإرسال / أُرسل / مُلغى / فشل */
  status: scheduledBroadcastsStatusEnum("status").default("pending").notNull(),
  /** اسم المدير الذي جدول الإشعار */
  createdByName: varchar("createdByName", { length: 255 }),
  /** وقت الإرسال الفعلي (Unix ms) */
  sentAt: bigint("sentAt", { mode: "number" }),
  /** نتيجة الإرسال: عدد النجاح/الفشل */
  successCount: integer("successCount").default(0).notNull(),
  failedCount: integer("failedCount").default(0).notNull(),
  /** رسالة خطأ عند الفشل */
  errorMessage: varchar("errorMessage", { length: 500 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type ScheduledBroadcastRow = typeof scheduledBroadcasts.$inferSelect;
export type InsertScheduledBroadcast = typeof scheduledBroadcasts.$inferInsert;

// أصناف المتجر الإلكتروني — تُدار من لوحة الإدارة وتُعرض بشبكة راقية في بوابة العملاء
export const storeProducts = pgTable("store_products", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** اسم الصنف */
  name: varchar("name", { length: 200 }).notNull(),
  /** الاسم الإنجليزي للصنف للاستخدام التشغيلي والبحث متعدد اللغات */
  nameEn: varchar("nameEn", { length: 200 }),
  /** رقم المنتج الداخلي أو رمز SKU */
  productCode: varchar("productCode", { length: 100 }).unique(),
  /** طبيعة الصنف: معياري أو تجميعي أو تصنيعي أو رقمي أو خدمي */
  productType: storeProductsProductTypeEnum("productType").default("standard").notNull(),
  /** فئة الضريبة التي ينتمي إليها الصنف لتحديد VAT أو الانتقائية أو الإعفاء */
  taxCategory: storeProductsTaxCategoryEnum("taxCategory").default("vat").notNull(),
  /** طريقة عرض سعر الصنف: شامل الضريبة أو باستثنائها أو معفي */
  taxType: storeProductsTaxTypeEnum("taxType").default("inclusive").notNull(),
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
  saleEndsAt: timestamp("saleEndsAt", { withTimezone: true }),
  /** كمية محددة للعرض (اختياري — عند نفادها يتوقف العرض ويعود السعر الأصلي) */
  saleQuantity: integer("saleQuantity"),
  /** عدد الوحدات المباعة من كمية العرض الحالية */
  saleSoldCount: integer("saleSoldCount").default(0).notNull(),
  /** قيد الاستفادة من العرض/الشرائح مرة واحدة يومياً لكل عميل — الطلبات اللاحقة في نفس اليوم بالسعر الأساسي */
  saleOncePerDay: boolean("saleOncePerDay").default(false).notNull(),
  /** الحد الأقصى للكمية المسموح بطلبها في الطلب الواحد (NULL = بلا حد) — لمنع استنزاف العرض */
  maxPerOrder: integer("maxPerOrder"),
	/** كمية المخزون المتاحة (NULL = غير محدود) */
	stockQuantity: integer("stockQuantity"),
	/** السماح باستخدام الصنف في البيع الآجل */
	allowDeferredSale: boolean("allowDeferredSale").default(true).notNull(),
  /** حد إعادة الطلب والتنبيه عند بلوغه (اختياري) */
  reorderPoint: integer("reorderPoint"),
  /** تفعيل تنبيه حد إعادة الطلب لهذا الصنف */
  stockAlertEnabled: boolean("stockAlertEnabled").default(false).notNull(),
  /** سلوك نفاد المخزون: badge = شارة "نفدت الكمية"، hide = إخفاء الصنف */
  outOfStockBehavior: storeProductsOutOfStockBehaviorEnum("outOfStockBehavior").default("badge").notNull(),
  /** تكلفة شراء الوحدة لأغراض الربحية والمراجعة الداخلية (لا تظهر للعميل) */
  costPrice: decimal("costPrice", { precision: 10, scale: 3 }),
  /** وحدة بيع الصنف، مثل حبة أو كرتون أو كغ */
  unitLabel: varchar("unitLabel", { length: 40 }),
  /** وحدة التوريد التي يطلب بها الصنف من المورد، مثل كرتون أو صندوق */
  purchaseUnitLabel: varchar("purchaseUnitLabel", { length: 40 }),
  /** كمية التوريد المقترحة تلقائياً عند بلوغ حد إعادة الطلب */
  reorderQuantity: integer("reorderQuantity"),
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
  categoryId: integer("categoryId"),
  /** ترتيب العرض (الأصغر أولاً) */
  sortOrder: integer("sortOrder").default(0).notNull(),
  /** إظهار الصنف للعملاء في المتجر — مخفي افتراضياً حتى تعتمده الإدارة */
  isActive: boolean("isActive").default(false).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type StoreProduct = typeof storeProducts.$inferSelect;
export type InsertStoreProduct = typeof storeProducts.$inferInsert;

/** موردون اختياريون مرتبطون بالصنف لتوثيق جهات التوريد داخل لوحة الإدارة. */
export const storeProductSuppliers = pgTable("store_product_suppliers", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  productId: integer("productId").notNull(),
  supplierName: varchar("supplierName", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  supplierCode: varchar("supplierCode", { length: 100 }),
  notes: varchar("notes", { length: 500 }),
  isPrimary: boolean("isPrimary").default(false).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type StoreProductSupplier = typeof storeProductSuppliers.$inferSelect;
export type InsertStoreProductSupplier = typeof storeProductSuppliers.$inferInsert;

/** عناصر الصنف التجميعي، وتحتفظ بلقطة من وحدة وتكلفة كل مكوّن عند إعداد التجميعة. */
export const storeProductCompositeItems = pgTable("store_product_composite_items", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  productId: integer("productId").notNull(),
  componentProductId: integer("componentProductId").notNull(),
  unitLabel: varchar("unitLabel", { length: 40 }),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  unitCost: decimal("unitCost", { precision: 10, scale: 3 }).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type StoreProductCompositeItem = typeof storeProductCompositeItems.$inferSelect;
export type InsertStoreProductCompositeItem = typeof storeProductCompositeItems.$inferInsert;

/**
 * سجل حركات المخزون — مصدر التدقيق لكل زيادة أو نقص في رصيد أي صنف.
 * الكمية موجبة للإضافة وسالبة للخصم، بينما يحتفظ before/after بلقطة واضحة للجرد.
 */
export const inventoryMovements = pgTable("inventory_movements", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  productId: integer("productId").notNull(),
  movementType: inventoryMovementsMovementTypeEnum("movementType").notNull(),
  quantity: integer("quantity").notNull(),
  quantityBefore: integer("quantityBefore").notNull(),
  quantityAfter: integer("quantityAfter").notNull(),
  referenceType: varchar("referenceType", { length: 40 }),
  referenceId: integer("referenceId"),
  note: varchar("note", { length: 500 }),
  performedByAdminId: integer("performedByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type InventoryMovement = typeof inventoryMovements.$inferSelect;

/** أوامر التوريد الداخلية لاستلام الأصناف وإضافتها إلى المخزون بشكل موثق. */
export const purchaseOrders = pgTable("purchase_orders", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  reference: varchar("reference", { length: 32 }).notNull().unique(),
  supplierName: varchar("supplierName", { length: 200 }),
  supplierPhone: varchar("supplierPhone", { length: 40 }),
  status: purchaseOrdersStatusEnum("status").default("draft").notNull(),
  source: purchaseOrdersSourceEnum("source").default("manual").notNull(),
  whatsappStatus: purchaseOrdersWhatsappStatusEnum("whatsappStatus").default("not_sent").notNull(),
  whatsappLastError: text("whatsappLastError"),
  notes: text("notes"),
  totalQuantity: integer("totalQuantity").default(0).notNull(),
  createdByAdminId: integer("createdByAdminId"),
  sentAt: timestamp("sentAt", { withTimezone: true }),
  receivedAt: timestamp("receivedAt", { withTimezone: true }),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }),
  invoiceConvertedAt: timestamp("invoiceConvertedAt", { withTimezone: true }),
  invoicePdfUrl: text("invoicePdfUrl"),
  invoiceWhatsappStatus: purchaseOrdersInvoiceWhatsappStatusEnum("invoiceWhatsappStatus").default("not_sent").notNull(),
  invoiceWhatsappLastError: text("invoiceWhatsappLastError"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;

/** بنود أمر التوريد، مع لقطة لاسم الصنف لتبقى المستندات التاريخية قابلة للقراءة. */
export const purchaseOrderItems = pgTable("purchase_order_items", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  purchaseOrderId: integer("purchaseOrderId").notNull(),
  productId: integer("productId").notNull(),
  productName: varchar("productName", { length: 200 }).notNull(),
  quantity: integer("quantity").notNull(),
  /** وحدة الطلب وقت إنشاء المستند، لتبقى الرسالة والفاتورة التاريخية دقيقة */
  purchaseUnitLabel: varchar("purchaseUnitLabel", { length: 40 }),
  receivedQuantity: integer("receivedQuantity").default(0).notNull(),
  unitCost: decimal("unitCost", { precision: 10, scale: 3 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type PurchaseOrderItem = typeof purchaseOrderItems.$inferSelect;

/**
 * تصنيفات المتجر — أقسام بصور وأيقونات مخصصة تُدار من لوحة الإدارة
 */
export const storeCategories = pgTable("store_categories", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** اسم التصنيف */
  name: varchar("name", { length: 100 }).notNull(),
  /** رابط صورة/أيقونة التصنيف (S3) */
  imageUrl: varchar("imageUrl", { length: 500 }),
  /** ترتيب العرض (الأصغر أولاً) */
  sortOrder: integer("sortOrder").default(0).notNull(),
  /** مفعل: يظهر للعملاء */
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type StoreCategory = typeof storeCategories.$inferSelect;
export type InsertStoreCategory = typeof storeCategories.$inferInsert;

/** سجل استفادة العملاء من العروض والتسعير الترويجي — يُسجَّل تلقائياً عند إنشاء طلب متجر بسعر مخفّض */
export const saleUsageLog = pgTable("sale_usage_log", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  /** معرف العميل المستفيد */
  customerId: integer("customerId").notNull(),
  /** معرف الصنف */
  productId: integer("productId").notNull(),
  /** اسم الصنف وقت الاستفادة (توثيق ثابت حتى لو حُذف الصنف) */
  productName: varchar("productName", { length: 200 }).notNull(),
  /** معرف الطلب المرتبط */
  orderId: integer("orderId").notNull(),
  /** رقم الطلب المرتبط */
  orderNumber: varchar("orderNumber", { length: 20 }).notNull(),
  /** الكمية المطلوبة */
  qty: integer("qty").notNull(),
  /** السعر الأساسي للوحدة وقت الاستفادة */
  basePrice: decimal("basePrice", { precision: 10, scale: 3 }).notNull(),
  /** إجمالي السطر بعد التخفيض */
  lineTotal: decimal("lineTotal", { precision: 10, scale: 3 }).notNull(),
  /** قيمة الوفر (الفرق عن السعر الأساسي × الكمية) */
  savedAmount: decimal("savedAmount", { precision: 10, scale: 3 }).notNull(),
  /** نوع الاستفادة: sale = سعر عرض، tiers = شرائح كمية */
  promoType: saleUsageLogPromoTypeEnum("promoType").default("sale").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
export type SaleUsageLogRow = typeof saleUsageLog.$inferSelect;
export type InsertSaleUsageLog = typeof saleUsageLog.$inferInsert;

/** العملاء التجاريون الذين يمتلك كل منهم اشتراكاً ونسخة أو أكثر من نظام التوصيل. */
export const subscriptionTenants = pgTable("subscription_tenants", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  contactName: varchar("contactName", { length: 200 }),
  contactEmail: varchar("contactEmail", { length: 320 }),
  contactPhone: varchar("contactPhone", { length: 40 }),
  status: subscriptionTenantsStatusEnum("status").default("active").notNull(),
  billingCurrency: varchar("billingCurrency", { length: 3 }).default("BHD").notNull(),
  locale: varchar("locale", { length: 10 }).default("ar").notNull(),
  notes: text("notes"),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  statusCreatedIdx: index("sub_tenants_status_created_idx").on(table.status, table.createdAt),
})).enableRLS();
export type SubscriptionTenant = typeof subscriptionTenants.$inferSelect;
export type InsertSubscriptionTenant = typeof subscriptionTenants.$inferInsert;

/** نسخة تشغيل مستقلة من النظام تخص عميلاً واحداً، ويمكن للعميل امتلاك أكثر من نسخة. */
export const subscriptionInstances = pgTable("subscription_instances", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  tenantId: integer("tenantId").notNull(),
  ownerAdminId: integer("ownerAdminId"),
  name: varchar("name", { length: 200 }).notNull(),
  instanceKey: varchar("instanceKey", { length: 100 }).notNull().unique(),
  domain: varchar("domain", { length: 255 }),
  status: subscriptionInstancesStatusEnum("status")
    .default("provisioning")
    .notNull(),
  region: varchar("region", { length: 40 }),
  metadataJson: text("metadataJson"),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  tenantStatusIdx: index("sub_instances_tenant_status_idx").on(table.tenantId, table.status),
  tenantCreatedIdx: index("sub_instances_tenant_created_idx").on(table.tenantId, table.createdAt),
  ownerAdminUnique: uniqueIndex("sub_instances_owner_admin_uidx").on(table.ownerAdminId),
  domainUnique: uniqueIndex("sub_instances_domain_uidx").on(table.domain),
})).enableRLS();
export type SubscriptionInstance = typeof subscriptionInstances.$inferSelect;
export type InsertSubscriptionInstance = typeof subscriptionInstances.$inferInsert;

/** أقسام النظام العليا، مثل الطلبات والمخزون ونقاط البيع والتتبع. */
export const subscriptionSections = pgTable("subscription_sections", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  code: varchar("code", { length: 80 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}).enableRLS();
export type SubscriptionSection = typeof subscriptionSections.$inferSelect;
export type InsertSubscriptionSection = typeof subscriptionSections.$inferInsert;

/** الخدمات الدقيقة التي يمكن تضمينها في خطة أو تعطيلها مركزياً أو تخصيصها لكل نسخة. */
export const subscriptionServices = pgTable("subscription_services", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  sectionId: integer("sectionId").notNull(),
  code: varchar("code", { length: 100 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  isActive: boolean("isActive").default(true).notNull(),
  isGloballyEnabled: boolean("isGloballyEnabled").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  sectionAvailabilityIdx: index("sub_services_section_availability_idx").on(
    table.sectionId,
    table.isActive,
    table.isGloballyEnabled,
  ),
})).enableRLS();
export type SubscriptionService = typeof subscriptionServices.$inferSelect;
export type InsertSubscriptionService = typeof subscriptionServices.$inferInsert;

/** الخطط المجانية أو الشهرية أو السنوية؛ معرف سعر المزود ليس سراً ويُخزن للربط فقط. */
export const subscriptionPlans = pgTable("subscription_plans", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  code: varchar("code", { length: 80 }).notNull().unique(),
  nameAr: varchar("nameAr", { length: 160 }).notNull(),
  nameEn: varchar("nameEn", { length: 160 }),
  description: text("description"),
  billingInterval: subscriptionPlansBillingIntervalEnum("billingInterval").notNull(),
  price: decimal("price", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  trialDays: integer("trialDays").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  provider: subscriptionPlansProviderEnum("provider").default("none").notNull(),
  providerPriceId: varchar("providerPriceId", { length: 191 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  activeIntervalIdx: index("sub_plans_active_interval_idx").on(table.isActive, table.billingInterval),
  providerPriceIdx: index("sub_plans_provider_price_idx").on(table.provider, table.providerPriceId),
})).enableRLS();
export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type InsertSubscriptionPlan = typeof subscriptionPlans.$inferInsert;

/** الخدمات المضمنة في كل خطة، مع حد استخدام اختياري للخدمات المقاسة. */
export const subscriptionPlanServices = pgTable("subscription_plan_services", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  planId: integer("planId").notNull(),
  serviceId: integer("serviceId").notNull(),
  isIncluded: boolean("isIncluded").default(true).notNull(),
  usageLimit: integer("usageLimit"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  planServiceUnique: uniqueIndex("sub_plan_services_plan_service_uidx").on(table.planId, table.serviceId),
  serviceIdx: index("sub_plan_services_service_idx").on(table.serviceId),
})).enableRLS();
export type SubscriptionPlanService = typeof subscriptionPlanServices.$inferSelect;
export type InsertSubscriptionPlanService = typeof subscriptionPlanServices.$inferInsert;

/** دورة حياة الاشتراك محلياً؛ لا تصبح الخطط المدفوعة نشطة إلا بعد Webhook موثق من المزود. */
export const tenantSubscriptions = pgTable("tenant_subscriptions", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  tenantId: integer("tenantId").notNull(),
  instanceId: integer("instanceId").notNull(),
  planId: integer("planId").notNull(),
  status: tenantSubscriptionsStatusEnum("status")
    .default("incomplete")
    .notNull(),
  billingInterval: tenantSubscriptionsBillingIntervalEnum("billingInterval").notNull(),
  unitAmount: decimal("unitAmount", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  provider: tenantSubscriptionsProviderEnum("provider").default("none").notNull(),
  providerCustomerId: varchar("providerCustomerId", { length: 191 }),
  providerSubscriptionId: varchar("providerSubscriptionId", { length: 191 }).unique(),
  currentPeriodStart: timestamp("currentPeriodStart", { withTimezone: true }),
  currentPeriodEnd: timestamp("currentPeriodEnd", { withTimezone: true }),
  trialEndsAt: timestamp("trialEndsAt", { withTimezone: true }),
  graceEndsAt: timestamp("graceEndsAt", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancelAtPeriodEnd").default(false).notNull(),
  cancelledAt: timestamp("cancelledAt", { withTimezone: true }),
  lastPaymentAt: timestamp("lastPaymentAt", { withTimezone: true }),
  createdByAdminId: integer("createdByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  tenantStatusIdx: index("tenant_subs_tenant_status_idx").on(table.tenantId, table.status),
  instanceStatusIdx: index("tenant_subs_instance_status_idx").on(table.instanceId, table.status),
  planStatusIdx: index("tenant_subs_plan_status_idx").on(table.planId, table.status),
  periodEndIdx: index("tenant_subs_status_period_end_idx").on(table.status, table.currentPeriodEnd),
})).enableRLS();
export type TenantSubscription = typeof tenantSubscriptions.$inferSelect;
export type InsertTenantSubscription = typeof tenantSubscriptions.$inferInsert;

/** تخصيص خدمة لنسخة بعينها؛ التعطيل المركزي للخدمة يظل أعلى أولوية من هذا الاستثناء. */
export const instanceServiceOverrides = pgTable("instance_service_overrides", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  instanceId: integer("instanceId").notNull(),
  serviceId: integer("serviceId").notNull(),
  isEnabled: boolean("isEnabled").notNull(),
  reason: varchar("reason", { length: 500 }),
  expiresAt: timestamp("expiresAt", { withTimezone: true }),
  setByAdminId: integer("setByAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  instanceServiceUnique: uniqueIndex("instance_service_override_uidx").on(table.instanceId, table.serviceId),
  expiryIdx: index("instance_service_override_expiry_idx").on(table.instanceId, table.expiresAt),
})).enableRLS();
export type InstanceServiceOverride = typeof instanceServiceOverrides.$inferSelect;
export type InsertInstanceServiceOverride = typeof instanceServiceOverrides.$inferInsert;

/** فواتير الاشتراك المتكررة وحالات الفشل وإعادة المحاولة القادمة. */
export const subscriptionInvoices = pgTable("subscription_invoices", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  tenantId: integer("tenantId").notNull(),
  subscriptionId: integer("subscriptionId").notNull(),
  provider: subscriptionInvoicesProviderEnum("provider").default("stripe").notNull(),
  providerInvoiceId: varchar("providerInvoiceId", { length: 191 }).notNull().unique(),
  status: subscriptionInvoicesStatusEnum("status")
    .default("draft")
    .notNull(),
  amountDue: decimal("amountDue", { precision: 12, scale: 3 }).default("0.000").notNull(),
  amountPaid: decimal("amountPaid", { precision: 12, scale: 3 }).default("0.000").notNull(),
  currency: varchar("currency", { length: 3 }).default("BHD").notNull(),
  attemptCount: integer("attemptCount").default(0).notNull(),
  dueAt: timestamp("dueAt", { withTimezone: true }),
  nextPaymentAttemptAt: timestamp("nextPaymentAttemptAt", { withTimezone: true }),
  paidAt: timestamp("paidAt", { withTimezone: true }),
  hostedInvoiceUrl: varchar("hostedInvoiceUrl", { length: 500 }),
  lastErrorCode: varchar("lastErrorCode", { length: 100 }),
  lastErrorMessage: varchar("lastErrorMessage", { length: 500 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => ({
  subscriptionStatusIdx: index("sub_invoices_subscription_status_idx").on(table.subscriptionId, table.status),
  tenantStatusIdx: index("sub_invoices_tenant_status_idx").on(table.tenantId, table.status),
  retryIdx: index("sub_invoices_status_retry_idx").on(table.status, table.nextPaymentAttemptAt),
})).enableRLS();
export type SubscriptionInvoice = typeof subscriptionInvoices.$inferSelect;
export type InsertSubscriptionInvoice = typeof subscriptionInvoices.$inferInsert;

/** سجل مانع للتكرار لكل Webhook فوترة؛ نخزن البصمة والنتيجة لا الأسرار ولا بيانات البطاقة. */
export const subscriptionWebhookEvents = pgTable("subscription_webhook_events", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  provider: subscriptionWebhookEventsProviderEnum("provider").default("stripe").notNull(),
  providerEventId: varchar("providerEventId", { length: 191 }).notNull().unique(),
  eventType: varchar("eventType", { length: 160 }).notNull(),
  status: subscriptionWebhookEventsStatusEnum("status")
    .default("received")
    .notNull(),
  payloadHash: varchar("payloadHash", { length: 64 }).notNull(),
  tenantId: integer("tenantId"),
  subscriptionId: integer("subscriptionId"),
  errorMessage: varchar("errorMessage", { length: 500 }),
  receivedAt: timestamp("receivedAt", { withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp("processedAt", { withTimezone: true }),
}, table => ({
  statusReceivedIdx: index("sub_webhooks_status_received_idx").on(table.status, table.receivedAt),
  subscriptionIdx: index("sub_webhooks_subscription_idx").on(table.subscriptionId, table.receivedAt),
})).enableRLS();
export type SubscriptionWebhookEvent = typeof subscriptionWebhookEvents.$inferSelect;
export type InsertSubscriptionWebhookEvent = typeof subscriptionWebhookEvents.$inferInsert;

/** سجل تدقيق مركزي لتغييرات العملاء والخطط والخدمات والاشتراكات والنسخ. */
export const subscriptionAuditLogs = pgTable("subscription_audit_logs", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  tenantId: integer("tenantId"),
  instanceId: integer("instanceId"),
  entityType: varchar("entityType", { length: 80 }).notNull(),
  entityId: integer("entityId"),
  action: varchar("action", { length: 80 }).notNull(),
  beforeJson: text("beforeJson"),
  afterJson: text("afterJson"),
  actorAdminId: integer("actorAdminId"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  tenantCreatedIdx: index("sub_audit_tenant_created_idx").on(table.tenantId, table.createdAt),
  instanceCreatedIdx: index("sub_audit_instance_created_idx").on(table.instanceId, table.createdAt),
  entityCreatedIdx: index("sub_audit_entity_created_idx").on(table.entityType, table.entityId, table.createdAt),
})).enableRLS();
export type SubscriptionAuditLog = typeof subscriptionAuditLogs.$inferSelect;
export type InsertSubscriptionAuditLog = typeof subscriptionAuditLogs.$inferInsert;
/** طلبات تجربة مجانية تصل من صفحة الهبوط العامة. */
export const trialRequests = pgTable("trial_requests", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  email: varchar("email", { length: 320 }),
  company: varchar("company", { length: 180 }),
  preferredContact: trialRequestsPreferredContactEnum("preferredContact").default("whatsapp").notNull(),
  message: text("message"),
  status: trialRequestsStatusEnum("status").default("new").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  statusCreatedIdx: index("trial_requests_status_created_idx").on(table.status, table.createdAt),
  phoneIdx: index("trial_requests_phone_idx").on(table.phone),
})).enableRLS();
export type TrialRequest = typeof trialRequests.$inferSelect;
export type InsertTrialRequest = typeof trialRequests.$inferInsert;

/** مفاتيح API للتكامل مع برامج خارجية — يُحفظ hash المفتاح فقط ولا يُحفظ المفتاح الخام. */
export const integrationApiKeys = pgTable("integration_api_keys", {
  id: integer("id").generatedByDefaultAsIdentity().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  keyPrefix: varchar("keyPrefix", { length: 24 }).notNull().unique(),
  keyHash: varchar("keyHash", { length: 64 }).notNull().unique(),
  scopes: text("scopes").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  lastUsedAt: timestamp("lastUsedAt", { withTimezone: true }),
  expiresAt: timestamp("expiresAt", { withTimezone: true }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp("revokedAt", { withTimezone: true }),
}, table => ({
  activeIdx: index("integration_api_keys_active_idx").on(table.isActive, table.createdAt),
})).enableRLS();
export type IntegrationApiKey = typeof integrationApiKeys.$inferSelect;
export type InsertIntegrationApiKey = typeof integrationApiKeys.$inferInsert;

/** سجل طلبات API للمراقبة وإعادة المحاولة وتتبع المزامنة الخارجية. */
export const integrationApiLogs = pgTable("integration_api_logs", {
  id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity().primaryKey(),
  apiKeyId: integer("apiKeyId"),
  requestId: varchar("requestId", { length: 64 }).notNull().unique(),
  method: varchar("method", { length: 10 }).notNull(),
  route: varchar("route", { length: 180 }).notNull(),
  scope: varchar("scope", { length: 80 }),
  statusCode: integer("statusCode").notNull(),
  recordsReturned: integer("recordsReturned").default(0).notNull(),
  errorCode: varchar("errorCode", { length: 80 }),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
}, table => ({
  keyCreatedIdx: index("integration_api_logs_key_created_idx").on(table.apiKeyId, table.createdAt),
  routeCreatedIdx: index("integration_api_logs_route_created_idx").on(table.route, table.createdAt),
})).enableRLS();
export type IntegrationApiLog = typeof integrationApiLogs.$inferSelect;
export type InsertIntegrationApiLog = typeof integrationApiLogs.$inferInsert;

/** مفاتيح منع تكرار عمليات الكتابة الخارجية، مع حفظ نتيجة الطلب لإعادة إرسالها بأمان. */
export const integrationIdempotencyKeys = pgTable("integration_idempotency_keys", {
  id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity().primaryKey(),
  apiKeyId: integer("apiKeyId").notNull(),
  operation: varchar("operation", { length: 80 }).notNull(),
  idempotencyKey: varchar("idempotencyKey", { length: 200 }).notNull(),
  requestHash: varchar("requestHash", { length: 64 }).notNull(),
  status: integrationIdempotencyKeysStatusEnum("status").default("processing").notNull(),
  responseStatus: integer("responseStatus"),
  responseJson: text("responseJson"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completedAt", { withTimezone: true }),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
}, table => ({
  keyOperationUnique: uniqueIndex("integration_idempotency_key_operation_unique").on(table.apiKeyId, table.operation, table.idempotencyKey),
  expiryIdx: index("integration_idempotency_expiry_idx").on(table.expiresAt),
})).enableRLS();
export type IntegrationIdempotencyKey = typeof integrationIdempotencyKeys.$inferSelect;
export type InsertIntegrationIdempotencyKey = typeof integrationIdempotencyKeys.$inferInsert;

/** طلبات عمليات MCP الكتابية — لا تُنفّذ إلا بعد اعتماد مدير. */
export const mcpWriteRequests = pgTable("mcp_write_requests", {
  id: bigint("id", { mode: "number" }).generatedByDefaultAsIdentity().primaryKey(),
  apiKeyId: integer("apiKeyId").notNull(),
  requestId: varchar("requestId", { length: 64 }).notNull().unique(),
  operation: varchar("operation", { length: 80 }).notNull(),
  scope: varchar("scope", { length: 80 }).notNull(),
  payload: text("payload").notNull(),
  status: mcpWriteRequestsStatusEnum("status").default("pending").notNull(),
  reviewedByAdminId: integer("reviewedByAdminId"),
  reviewNote: varchar("reviewNote", { length: 500 }),
  result: text("result"),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt", { withTimezone: true }),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
}, table => ({
  statusCreatedIdx: index("mcp_write_requests_status_created_idx").on(table.status, table.createdAt),
  keyCreatedIdx: index("mcp_write_requests_key_created_idx").on(table.apiKeyId, table.createdAt),
})).enableRLS();
export type McpWriteRequest = typeof mcpWriteRequests.$inferSelect;
export type InsertMcpWriteRequest = typeof mcpWriteRequests.$inferInsert;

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
