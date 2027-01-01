CREATE TYPE "public"."banner_slides_audience" AS ENUM('driver', 'customer');--> statement-breakpoint
CREATE TYPE "public"."conversation_messages_sender_type" AS ENUM('admin', 'supervisor', 'driver');--> statement-breakpoint
CREATE TYPE "public"."coupons_discount_type" AS ENUM('percent', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."customer_account_entries_entry_type" AS ENUM('deferred_sale', 'payment', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."customers_preferred_language" AS ENUM('ar', 'en');--> statement-breakpoint
CREATE TYPE "public"."driver_delay_whatsapp_alerts_delivery_status" AS ENUM('sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."integration_idempotency_keys_status" AS ENUM('processing', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."inventory_movements_movement_type" AS ENUM('opening', 'purchase', 'sale', 'adjustment_in', 'adjustment_out', 'stock_count', 'return');--> statement-breakpoint
CREATE TYPE "public"."mcp_write_requests_status" AS ENUM('pending', 'approved', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."notification_preferences_user_type" AS ENUM('admin', 'driver', 'customer');--> statement-breakpoint
CREATE TYPE "public"."notifications_target_type" AS ENUM('admin', 'driver', 'customer');--> statement-breakpoint
CREATE TYPE "public"."orders_approval_status" AS ENUM('not_required', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."orders_delivery_option" AS ENUM('local', 'paid_zone', 'pickup');--> statement-breakpoint
CREATE TYPE "public"."orders_fulfillment_type" AS ENUM('delivery', 'pickup');--> statement-breakpoint
CREATE TYPE "public"."orders_payment_method" AS ENUM('deferred', 'card', 'benefit', 'cash');--> statement-breakpoint
CREATE TYPE "public"."orders_status" AS ENUM('new', 'accepted', 'in_delivery', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."payment_transactions_environment" AS ENUM('test', 'live');--> statement-breakpoint
CREATE TYPE "public"."payment_transactions_provider" AS ENUM('tap');--> statement-breakpoint
CREATE TYPE "public"."payment_transactions_status" AS ENUM('pending', 'initiated', 'authorized', 'captured', 'failed', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."pos_cash_register_shifts_approval_status" AS ENUM('not_required', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."pos_cash_register_shifts_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."pos_sales_fulfillment_type" AS ENUM('instant', 'delivery');--> statement-breakpoint
CREATE TYPE "public"."pos_sales_return_status" AS ENUM('none', 'partial', 'full');--> statement-breakpoint
CREATE TYPE "public"."purchase_orders_invoice_whatsapp_status" AS ENUM('not_sent', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."purchase_orders_source" AS ENUM('manual', 'low_stock');--> statement-breakpoint
CREATE TYPE "public"."purchase_orders_status" AS ENUM('draft', 'sent', 'confirmed', 'partially_received', 'received', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."purchase_orders_whatsapp_status" AS ENUM('not_sent', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."push_logs_kind" AS ENUM('order', 'message', 'instruction', 'general');--> statement-breakpoint
CREATE TYPE "public"."push_logs_target_type" AS ENUM('user', 'all_admins', 'all_drivers', 'all_customers', 'broadcast_all');--> statement-breakpoint
CREATE TYPE "public"."push_logs_target_user_type" AS ENUM('admin', 'driver', 'customer');--> statement-breakpoint
CREATE TYPE "public"."push_subscriptions_user_type" AS ENUM('admin', 'driver', 'customer');--> statement-breakpoint
CREATE TYPE "public"."reward_ledger_entry_type" AS ENUM('earned', 'redeemed', 'adjustment', 'expired');--> statement-breakpoint
CREATE TYPE "public"."reward_programs_earning_basis" AS ENUM('invoice', 'cumulative');--> statement-breakpoint
CREATE TYPE "public"."reward_programs_earning_type" AS ENUM('fixed', 'invoice_total', 'percent');--> statement-breakpoint
CREATE TYPE "public"."reward_programs_reward_type" AS ENUM('coupon', 'fixed_discount', 'percent_discount', 'product_discount');--> statement-breakpoint
CREATE TYPE "public"."reward_redemptions_reward_type" AS ENUM('coupon', 'fixed_discount', 'percent_discount', 'product_discount');--> statement-breakpoint
CREATE TYPE "public"."reward_redemptions_status" AS ENUM('available', 'used', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."reward_tiers_discount_type" AS ENUM('none', 'fixed', 'percent');--> statement-breakpoint
CREATE TYPE "public"."sale_usage_log_promo_type" AS ENUM('sale', 'tiers');--> statement-breakpoint
CREATE TYPE "public"."scheduled_broadcasts_audience" AS ENUM('customers', 'drivers', 'all');--> statement-breakpoint
CREATE TYPE "public"."scheduled_broadcasts_status" AS ENUM('pending', 'sending', 'sent', 'canceled', 'failed');--> statement-breakpoint
CREATE TYPE "public"."sessions_user_type" AS ENUM('driver', 'customer', 'admin');--> statement-breakpoint
CREATE TYPE "public"."smart_alert_history_status" AS ENUM('active', 'in_progress', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."store_products_out_of_stock_behavior" AS ENUM('badge', 'hide');--> statement-breakpoint
CREATE TYPE "public"."store_products_product_type" AS ENUM('standard', 'bundle', 'manufactured', 'digital', 'service');--> statement-breakpoint
CREATE TYPE "public"."store_products_tax_category" AS ENUM('vat', 'excise', 'exempt');--> statement-breakpoint
CREATE TYPE "public"."store_products_tax_type" AS ENUM('inclusive', 'exclusive', 'exempt');--> statement-breakpoint
CREATE TYPE "public"."subscription_instances_status" AS ENUM('provisioning', 'active', 'suspended', 'archived');--> statement-breakpoint
CREATE TYPE "public"."subscription_invoices_provider" AS ENUM('stripe');--> statement-breakpoint
CREATE TYPE "public"."subscription_invoices_status" AS ENUM('draft', 'open', 'paid', 'failed', 'void', 'uncollectible');--> statement-breakpoint
CREATE TYPE "public"."subscription_plans_billing_interval" AS ENUM('free', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."subscription_plans_provider" AS ENUM('none', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."subscription_tenants_status" AS ENUM('active', 'suspended', 'archived');--> statement-breakpoint
CREATE TYPE "public"."subscription_webhook_events_provider" AS ENUM('stripe');--> statement-breakpoint
CREATE TYPE "public"."subscription_webhook_events_status" AS ENUM('received', 'processed', 'ignored', 'failed');--> statement-breakpoint
CREATE TYPE "public"."tax_declarations_status" AS ENUM('draft', 'submitted', 'accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."tax_declarations_tax_type" AS ENUM('vat', 'excise');--> statement-breakpoint
CREATE TYPE "public"."tax_payments_status" AS ENUM('paid', 'unpaid');--> statement-breakpoint
CREATE TYPE "public"."tax_payments_tax_type" AS ENUM('vat', 'excise');--> statement-breakpoint
CREATE TYPE "public"."tax_settings_vat_filing_frequency" AS ENUM('monthly', 'quarterly', 'yearly');--> statement-breakpoint
CREATE TYPE "public"."tenant_subscriptions_billing_interval" AS ENUM('free', 'month', 'year');--> statement-breakpoint
CREATE TYPE "public"."tenant_subscriptions_provider" AS ENUM('none', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."tenant_subscriptions_status" AS ENUM('incomplete', 'trialing', 'active', 'past_due', 'grace', 'suspended', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."trial_requests_preferred_contact" AS ENUM('phone', 'whatsapp', 'email');--> statement-breakpoint
CREATE TYPE "public"."trial_requests_status" AS ENUM('new', 'contacted', 'qualified', 'closed');--> statement-breakpoint
CREATE TYPE "public"."users_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_invoice_send_logs_channel" AS ENUM('direct_link', 'file_share');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_invoice_send_logs_status" AS ENUM('initiated', 'opened', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_message_templates_category" AS ENUM('late_delivery', 'reminder', 'general');--> statement-breakpoint
CREATE TABLE "admins" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "admins_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(255) NOT NULL,
	"username" varchar(100) NOT NULL,
	"passwordHash" varchar(255) NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"role" varchar(20) DEFAULT 'staff' NOT NULL,
	"permissions" text,
	"posShiftApprovalBranchIds" text,
	"posCashierBranchId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "admins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "appSettings" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "appSettings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"settingKey" varchar(100) NOT NULL,
	"settingValue" text,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appSettings_settingKey_unique" UNIQUE("settingKey")
);
--> statement-breakpoint
ALTER TABLE "appSettings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "banner_slides" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "banner_slides_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"audience" "banner_slides_audience" NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"imageUrl" varchar(800) DEFAULT '' NOT NULL,
	"title" varchar(100) DEFAULT '' NOT NULL,
	"text" varchar(300) DEFAULT '' NOT NULL,
	"linkUrl" varchar(800) DEFAULT '' NOT NULL,
	"enabled" integer DEFAULT 1 NOT NULL,
	"startAt" bigint,
	"endAt" bigint,
	"views" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"notifiedAt" bigint,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "banner_slides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "branches" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "branches_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(255) NOT NULL,
	"address" text NOT NULL,
	"lat" numeric(10, 7),
	"lng" numeric(10, 7),
	"phone" varchar(20),
	"isMain" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conversation_messages" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "conversation_messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"driverId" integer NOT NULL,
	"senderType" "conversation_messages_sender_type" NOT NULL,
	"senderId" integer,
	"senderName" varchar(255),
	"body" text NOT NULL,
	"isRead" boolean DEFAULT false NOT NULL,
	"readAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversation_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "coupon_usage_log" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "coupon_usage_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"couponId" integer NOT NULL,
	"couponCode" varchar(50) NOT NULL,
	"customerId" integer,
	"orderId" integer NOT NULL,
	"orderNumber" varchar(20) NOT NULL,
	"discountAmount" numeric(10, 3) NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coupon_usage_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "coupons_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"code" varchar(50) NOT NULL,
	"description" varchar(200),
	"discountType" "coupons_discount_type" NOT NULL,
	"discountValue" numeric(10, 3) NOT NULL,
	"minOrderTotal" numeric(10, 3),
	"maxDiscount" numeric(10, 3),
	"maxUses" integer,
	"usedCount" integer DEFAULT 0 NOT NULL,
	"maxUsesPerCustomer" integer,
	"expiresAt" timestamp with time zone,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "coupons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customerAccountEntries" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "customerAccountEntries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customerId" integer NOT NULL,
	"posSaleId" integer,
	"entryType" "customer_account_entries_entry_type" NOT NULL,
	"debitAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"creditAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"balanceAfter" numeric(12, 3) NOT NULL,
	"note" varchar(500),
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customerAccountEntries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customerAdminProfileAudits" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "customerAdminProfileAudits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customerId" integer NOT NULL,
	"adminId" integer NOT NULL,
	"adminName" varchar(255) NOT NULL,
	"previousProfileJson" text,
	"nextProfileJson" text NOT NULL,
	"changedFieldsJson" text NOT NULL,
	"changedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customerAdminProfileAudits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "customers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(255) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"passwordHash" varchar(255) NOT NULL,
	"preferredLanguage" "customers_preferred_language" DEFAULT 'ar' NOT NULL,
	"pushToken" text,
	"resetCode" varchar(10),
	"resetCodeExpiresAt" timestamp with time zone,
	"hasDeferredAccount" boolean DEFAULT false NOT NULL,
	"deferredBalance" numeric(10, 3) DEFAULT '0.000' NOT NULL,
	"deferredCreditLimit" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"rewardPoints" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"country" varchar(100),
	"city" varchar(100),
	"flat" varchar(50),
	"building" varchar(100),
	"road" varchar(100),
	"block" varchar(100),
	"area" varchar(100),
	"locationLat" numeric(10, 7),
	"locationLng" numeric(10, 7),
	"adminProfile" text,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "delivery_zones" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "delivery_zones_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(120) NOT NULL,
	"nameEn" varchar(120),
	"fee" numeric(10, 3) NOT NULL,
	"centerLat" numeric(10, 7),
	"centerLng" numeric(10, 7),
	"radiusKm" numeric(6, 2),
	"isActive" boolean DEFAULT true NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_zones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "driver_delay_whatsapp_alerts" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "driver_delay_whatsapp_alerts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"orderId" integer NOT NULL,
	"orderNumber" varchar(20) NOT NULL,
	"driverId" integer NOT NULL,
	"driverName" varchar(255) NOT NULL,
	"recipientPhone" varchar(30) NOT NULL,
	"message" text NOT NULL,
	"deliveryStatus" "driver_delay_whatsapp_alerts_delivery_status" NOT NULL,
	"failureReason" varchar(120),
	"sentByAdminId" integer,
	"batchId" varchar(64),
	"isBulk" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "driver_delay_whatsapp_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "driver_location_history" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "driver_location_history_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"driverId" integer NOT NULL,
	"lat" numeric(10, 7) NOT NULL,
	"lng" numeric(10, 7) NOT NULL,
	"recordedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "driver_location_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drivers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "drivers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(255) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"username" varchar(100) NOT NULL,
	"passwordHash" varchar(255) NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"isOnline" boolean DEFAULT false NOT NULL,
	"isAvailable" boolean DEFAULT true NOT NULL,
	"isSupervisor" boolean DEFAULT false NOT NULL,
	"supervisorArea" varchar(100),
	"currentLat" numeric(10, 7),
	"currentLng" numeric(10, 7),
	"lastLocationUpdate" timestamp with time zone,
	"pushToken" text,
	"country" varchar(100),
	"city" varchar(100),
	"branchId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drivers_phone_unique" UNIQUE("phone"),
	CONSTRAINT "drivers_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "drivers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "instance_service_overrides" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "instance_service_overrides_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"instanceId" integer NOT NULL,
	"serviceId" integer NOT NULL,
	"isEnabled" boolean NOT NULL,
	"reason" varchar(500),
	"expiresAt" timestamp with time zone,
	"setByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instance_service_overrides" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "integration_api_keys" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "integration_api_keys_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(120) NOT NULL,
	"keyPrefix" varchar(24) NOT NULL,
	"keyHash" varchar(64) NOT NULL,
	"scopes" text NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"lastUsedAt" timestamp with time zone,
	"expiresAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"revokedAt" timestamp with time zone,
	CONSTRAINT "integration_api_keys_keyPrefix_unique" UNIQUE("keyPrefix"),
	CONSTRAINT "integration_api_keys_keyHash_unique" UNIQUE("keyHash")
);
--> statement-breakpoint
ALTER TABLE "integration_api_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "integration_api_logs" (
	"id" bigint PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "integration_api_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"apiKeyId" integer,
	"requestId" varchar(64) NOT NULL,
	"method" varchar(10) NOT NULL,
	"route" varchar(180) NOT NULL,
	"scope" varchar(80),
	"statusCode" integer NOT NULL,
	"recordsReturned" integer DEFAULT 0 NOT NULL,
	"errorCode" varchar(80),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "integration_api_logs_requestId_unique" UNIQUE("requestId")
);
--> statement-breakpoint
ALTER TABLE "integration_api_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "integration_idempotency_keys" (
	"id" bigint PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "integration_idempotency_keys_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"apiKeyId" integer NOT NULL,
	"operation" varchar(80) NOT NULL,
	"idempotencyKey" varchar(200) NOT NULL,
	"requestHash" varchar(64) NOT NULL,
	"status" "integration_idempotency_keys_status" DEFAULT 'processing' NOT NULL,
	"responseStatus" integer,
	"responseJson" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"completedAt" timestamp with time zone,
	"expiresAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "integration_idempotency_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "inventory_movements_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"productId" integer NOT NULL,
	"movementType" "inventory_movements_movement_type" NOT NULL,
	"quantity" integer NOT NULL,
	"quantityBefore" integer NOT NULL,
	"quantityAfter" integer NOT NULL,
	"referenceType" varchar(40),
	"referenceId" integer,
	"note" varchar(500),
	"performedByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "login_otps" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "login_otps_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"phone" varchar(30) NOT NULL,
	"code" varchar(6) NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "login_otps_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "login_otps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "mcp_write_requests" (
	"id" bigint PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "mcp_write_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"apiKeyId" integer NOT NULL,
	"requestId" varchar(64) NOT NULL,
	"operation" varchar(80) NOT NULL,
	"scope" varchar(80) NOT NULL,
	"payload" text NOT NULL,
	"status" "mcp_write_requests_status" DEFAULT 'pending' NOT NULL,
	"reviewedByAdminId" integer,
	"reviewNote" varchar(500),
	"result" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewedAt" timestamp with time zone,
	"expiresAt" timestamp with time zone NOT NULL,
	CONSTRAINT "mcp_write_requests_requestId_unique" UNIQUE("requestId")
);
--> statement-breakpoint
ALTER TABLE "mcp_write_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "notification_preferences_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userType" "notification_preferences_user_type" NOT NULL,
	"userId" integer NOT NULL,
	"orderEnabled" integer DEFAULT 1 NOT NULL,
	"messageEnabled" integer DEFAULT 1 NOT NULL,
	"instructionEnabled" integer DEFAULT 1 NOT NULL,
	"generalEnabled" integer DEFAULT 1 NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_preferences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"targetType" "notifications_target_type" NOT NULL,
	"targetId" integer,
	"orderId" integer,
	"title" varchar(255) NOT NULL,
	"body" text NOT NULL,
	"isRead" boolean DEFAULT false NOT NULL,
	"readAt" timestamp with time zone,
	"reply" text,
	"repliedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orderReassignments" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "orderReassignments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"orderId" integer NOT NULL,
	"fromDriverId" integer,
	"toDriverId" integer NOT NULL,
	"reassignedBy" varchar(255),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orderReassignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orders" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"orderNumber" varchar(20) NOT NULL,
	"customerId" integer NOT NULL,
	"driverId" integer,
	"products" text NOT NULL,
	"storeItems" text,
	"deliveryAddress" text NOT NULL,
	"pickupAddress" text NOT NULL,
	"notes" text,
	"status" "orders_status" DEFAULT 'new' NOT NULL,
	"acceptedAt" timestamp with time zone,
	"pickedUpAt" timestamp with time zone,
	"deliveredAt" timestamp with time zone,
	"estimatedMinutes" integer,
	"deliveryLat" numeric(10, 7),
	"deliveryLng" numeric(10, 7),
	"pickupLat" numeric(10, 7),
	"pickupLng" numeric(10, 7),
	"pickupEventLat" numeric(10, 7),
	"pickupEventLng" numeric(10, 7),
	"deliveryEventLat" numeric(10, 7),
	"deliveryEventLng" numeric(10, 7),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"invoiceNumber" varchar(100),
	"paymentMethod" "orders_payment_method",
	"fulfillmentType" "orders_fulfillment_type" DEFAULT 'delivery' NOT NULL,
	"subtotal" numeric(10, 3),
	"deliveryFee" numeric(10, 3),
	"couponCode" varchar(50),
	"couponDiscount" numeric(10, 3),
	"grandTotal" numeric(10, 3),
	"invoicePdfUrl" text,
	"deliveryOption" "orders_delivery_option",
	"deliveryZoneId" integer,
	"deliveryZoneName" varchar(120),
	"approvalStatus" "orders_approval_status" DEFAULT 'not_required' NOT NULL,
	"approvedAt" timestamp with time zone,
	"approvedBy" integer,
	"rejectionReason" varchar(300),
	"paymentReceiptUrl" text,
	"isArchived" boolean DEFAULT false NOT NULL,
	"archivedAt" timestamp with time zone,
	CONSTRAINT "orders_orderNumber_unique" UNIQUE("orderNumber")
);
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "payment_transactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"provider" "payment_transactions_provider" DEFAULT 'tap' NOT NULL,
	"environment" "payment_transactions_environment" DEFAULT 'test' NOT NULL,
	"orderId" integer NOT NULL,
	"orderNumber" varchar(32) NOT NULL,
	"idempotencyKey" varchar(128) NOT NULL,
	"providerChargeId" varchar(128),
	"status" "payment_transactions_status" DEFAULT 'pending' NOT NULL,
	"expectedAmount" numeric(10, 3) NOT NULL,
	"currency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"redirectUrl" varchar(2000),
	"providerReference" varchar(160),
	"webhookEventId" varchar(160),
	"webhookVerified" boolean DEFAULT false NOT NULL,
	"webhookReceivedAt" timestamp with time zone,
	"failureCode" varchar(100),
	"failureMessage" varchar(500),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_idempotencyKey_unique" UNIQUE("idempotencyKey"),
	CONSTRAINT "payment_transactions_providerChargeId_unique" UNIQUE("providerChargeId"),
	CONSTRAINT "payment_transactions_webhookEventId_unique" UNIQUE("webhookEventId")
);
--> statement-breakpoint
ALTER TABLE "payment_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "phone_verifications" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "phone_verifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"phone" varchar(30) NOT NULL,
	"code" varchar(10) NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "phone_verifications_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "phone_verifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posCashRegisterShifts" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posCashRegisterShifts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"terminalId" integer NOT NULL,
	"openedByAdminId" integer NOT NULL,
	"openingBalance" numeric(12, 3) NOT NULL,
	"openedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "pos_cash_register_shifts_status" DEFAULT 'open' NOT NULL,
	"closedByAdminId" integer,
	"closingBalance" numeric(12, 3),
	"closedAt" timestamp with time zone,
	"closingNote" varchar(500),
	"approvalStatus" "pos_cash_register_shifts_approval_status" DEFAULT 'not_required' NOT NULL,
	"reviewedByAdminId" integer,
	"reviewedAt" timestamp with time zone,
	"reviewNote" varchar(500),
	"archivedAt" timestamp with time zone,
	"archivedByAdminId" integer
);
--> statement-breakpoint
ALTER TABLE "posCashRegisterShifts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posSaleCancellationAudits" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posSaleCancellationAudits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"terminalId" integer NOT NULL,
	"customerId" integer,
	"approvedByAdminId" integer NOT NULL,
	"approvedByAdminName" varchar(255) NOT NULL,
	"invoiceJson" text NOT NULL,
	"lineCount" integer NOT NULL,
	"subtotal" numeric(12, 3) NOT NULL,
	"discountAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"taxAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"totalAmount" numeric(12, 3) NOT NULL,
	"cancelledAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "posSaleCancellationAudits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posSaleDrafts" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posSaleDrafts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"terminalId" integer NOT NULL,
	"cashierAdminId" integer NOT NULL,
	"customerId" integer,
	"draftJson" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "posSaleDrafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posSales" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posSales_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"invoiceNumber" varchar(32) NOT NULL,
	"offlineId" varchar(80),
	"terminalId" integer NOT NULL,
	"shiftId" integer NOT NULL,
	"cashierAdminId" integer NOT NULL,
	"customerId" integer,
	"orderId" integer,
	"fulfillmentType" "pos_sales_fulfillment_type" DEFAULT 'instant' NOT NULL,
	"paymentMethod" varchar(32) NOT NULL,
	"paymentLinesJson" text,
	"subtotal" numeric(12, 3) NOT NULL,
	"discount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"total" numeric(12, 3) NOT NULL,
	"paidAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"changeAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"deferredAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"deferredPaidAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"itemsJson" text NOT NULL,
	"notes" varchar(500),
	"invoicePdfUrl" varchar(1024),
	"invoiceSentAt" timestamp with time zone,
	"thermalPrintedAt" timestamp with time zone,
	"returnedAt" timestamp with time zone,
	"returnedByAdminId" integer,
	"returnNote" varchar(500),
	"returnStatus" "pos_sales_return_status" DEFAULT 'none' NOT NULL,
	"returnedItemsJson" text,
	"postedAt" timestamp with time zone,
	"postedByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posSales_invoiceNumber_unique" UNIQUE("invoiceNumber"),
	CONSTRAINT "posSales_offlineId_unique" UNIQUE("offlineId")
);
--> statement-breakpoint
ALTER TABLE "posSales" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posTerminalSettings" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posTerminalSettings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"terminalId" integer NOT NULL,
	"settingsJson" text NOT NULL,
	"updatedByAdminId" integer,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posTerminalSettings_terminalId_unique" UNIQUE("terminalId")
);
--> statement-breakpoint
ALTER TABLE "posTerminalSettings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posTerminalSettingsAudit" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posTerminalSettingsAudit_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"terminalId" integer NOT NULL,
	"adminId" integer NOT NULL,
	"adminName" varchar(255) NOT NULL,
	"previousSettingsJson" text,
	"nextSettingsJson" text NOT NULL,
	"changedFieldsJson" text NOT NULL,
	"changedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "posTerminalSettingsAudit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "posTerminals" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "posTerminals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"code" varchar(40) NOT NULL,
	"name" varchar(150) NOT NULL,
	"nameEn" varchar(150),
	"branchId" integer,
	"assignedCashierAdminId" integer,
	"openShiftAlertMinutes" integer DEFAULT 480 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posTerminals_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "posTerminals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "purchase_order_items" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "purchase_order_items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"purchaseOrderId" integer NOT NULL,
	"productId" integer NOT NULL,
	"productName" varchar(200) NOT NULL,
	"quantity" integer NOT NULL,
	"purchaseUnitLabel" varchar(40),
	"receivedQuantity" integer DEFAULT 0 NOT NULL,
	"unitCost" numeric(10, 3),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "purchase_order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "purchase_orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"reference" varchar(32) NOT NULL,
	"supplierName" varchar(200),
	"supplierPhone" varchar(40),
	"status" "purchase_orders_status" DEFAULT 'draft' NOT NULL,
	"source" "purchase_orders_source" DEFAULT 'manual' NOT NULL,
	"whatsappStatus" "purchase_orders_whatsapp_status" DEFAULT 'not_sent' NOT NULL,
	"whatsappLastError" text,
	"notes" text,
	"totalQuantity" integer DEFAULT 0 NOT NULL,
	"createdByAdminId" integer,
	"sentAt" timestamp with time zone,
	"receivedAt" timestamp with time zone,
	"invoiceNumber" varchar(40),
	"invoiceConvertedAt" timestamp with time zone,
	"invoicePdfUrl" text,
	"invoiceWhatsappStatus" "purchase_orders_invoice_whatsapp_status" DEFAULT 'not_sent' NOT NULL,
	"invoiceWhatsappLastError" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_orders_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
ALTER TABLE "purchase_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_logs" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "push_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" varchar(255) NOT NULL,
	"body" varchar(1000) NOT NULL,
	"kind" "push_logs_kind" DEFAULT 'general' NOT NULL,
	"targetType" "push_logs_target_type" NOT NULL,
	"targetUserType" "push_logs_target_user_type",
	"targetUserId" integer,
	"recipientCount" integer DEFAULT 0 NOT NULL,
	"sentCount" integer DEFAULT 0 NOT NULL,
	"failedCount" integer DEFAULT 0 NOT NULL,
	"recipientsSummary" varchar(2000),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "push_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "push_subscriptions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userType" "push_subscriptions_user_type" NOT NULL,
	"userId" integer NOT NULL,
	"endpoint" varchar(500) NOT NULL,
	"p256dh" varchar(255) NOT NULL,
	"auth" varchar(255) NOT NULL,
	"userAgent" varchar(400),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ratings" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "ratings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"orderId" integer NOT NULL,
	"customerId" integer NOT NULL,
	"driverId" integer NOT NULL,
	"stars" integer NOT NULL,
	"comment" varchar(500),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ratings_orderId_unique" UNIQUE("orderId")
);
--> statement-breakpoint
ALTER TABLE "ratings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reward_earning_tiers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "reward_earning_tiers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"minAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"pointsMultiplier" numeric(10, 3) DEFAULT '1.000' NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reward_earning_tiers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reward_ledger" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "reward_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customerId" integer NOT NULL,
	"points" integer NOT NULL,
	"entryType" "reward_ledger_entry_type" NOT NULL,
	"referenceKey" varchar(120) NOT NULL,
	"referenceLabel" varchar(180),
	"amount" numeric(12, 3),
	"note" varchar(500),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_ledger_referenceKey_unique" UNIQUE("referenceKey")
);
--> statement-breakpoint
ALTER TABLE "reward_ledger" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reward_programs" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "reward_programs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(160) NOT NULL,
	"earningType" "reward_programs_earning_type" DEFAULT 'fixed' NOT NULL,
	"earningBasis" "reward_programs_earning_basis" DEFAULT 'invoice' NOT NULL,
	"earningValue" numeric(10, 3) DEFAULT '1.000' NOT NULL,
	"earningUnitAmount" numeric(10, 3) DEFAULT '1.000' NOT NULL,
	"minimumSpend" numeric(10, 3) DEFAULT '0.000' NOT NULL,
	"rewardThreshold" integer DEFAULT 100 NOT NULL,
	"rewardType" "reward_programs_reward_type" DEFAULT 'coupon' NOT NULL,
	"rewardValue" numeric(10, 3) DEFAULT '0.000' NOT NULL,
	"rewardProductId" integer,
	"rewardCouponCode" varchar(80),
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reward_programs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reward_redemptions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "reward_redemptions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customerId" integer NOT NULL,
	"programId" integer NOT NULL,
	"points" integer NOT NULL,
	"rewardType" "reward_redemptions_reward_type" NOT NULL,
	"rewardValue" numeric(10, 3) NOT NULL,
	"productId" integer,
	"couponCode" varchar(80),
	"status" "reward_redemptions_status" DEFAULT 'available' NOT NULL,
	"usedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reward_redemptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reward_tiers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "reward_tiers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(80) NOT NULL,
	"minEarnedPoints" integer DEFAULT 0 NOT NULL,
	"color" varchar(20) DEFAULT 'slate' NOT NULL,
	"benefitDescription" varchar(240),
	"discountType" "reward_tiers_discount_type" DEFAULT 'none' NOT NULL,
	"discountValue" numeric(10, 3) DEFAULT '0.000' NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reward_tiers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sale_usage_log" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "sale_usage_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customerId" integer NOT NULL,
	"productId" integer NOT NULL,
	"productName" varchar(200) NOT NULL,
	"orderId" integer NOT NULL,
	"orderNumber" varchar(20) NOT NULL,
	"qty" integer NOT NULL,
	"basePrice" numeric(10, 3) NOT NULL,
	"lineTotal" numeric(10, 3) NOT NULL,
	"savedAmount" numeric(10, 3) NOT NULL,
	"promoType" "sale_usage_log_promo_type" DEFAULT 'sale' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sale_usage_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduled_broadcasts" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "scheduled_broadcasts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"audience" "scheduled_broadcasts_audience" NOT NULL,
	"title" varchar(100) NOT NULL,
	"body" varchar(300) NOT NULL,
	"scheduledAt" bigint NOT NULL,
	"status" "scheduled_broadcasts_status" DEFAULT 'pending' NOT NULL,
	"createdByName" varchar(255),
	"sentAt" bigint,
	"successCount" integer DEFAULT 0 NOT NULL,
	"failedCount" integer DEFAULT 0 NOT NULL,
	"errorMessage" varchar(500),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scheduled_broadcasts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "sessions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"token" varchar(512) NOT NULL,
	"userType" "sessions_user_type" NOT NULL,
	"userId" integer NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "smart_alert_history" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "smart_alert_history_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"alertKey" varchar(80) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"status" "smart_alert_history_status" DEFAULT 'active' NOT NULL,
	"detectedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"actionAt" timestamp with time zone,
	"resolvedAt" timestamp with time zone,
	"actionType" varchar(80),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "smart_alert_history_alertKey_unique" UNIQUE("alertKey")
);
--> statement-breakpoint
ALTER TABLE "smart_alert_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_categories" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "store_categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(100) NOT NULL,
	"imageUrl" varchar(500),
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "store_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_product_composite_items" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "store_product_composite_items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"productId" integer NOT NULL,
	"componentProductId" integer NOT NULL,
	"unitLabel" varchar(40),
	"quantity" numeric(10, 3) NOT NULL,
	"unitCost" numeric(10, 3) NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "store_product_composite_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_product_suppliers" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "store_product_suppliers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"productId" integer NOT NULL,
	"supplierName" varchar(200) NOT NULL,
	"phone" varchar(40),
	"supplierCode" varchar(100),
	"notes" varchar(500),
	"isPrimary" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "store_product_suppliers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "store_products" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "store_products_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(200) NOT NULL,
	"nameEn" varchar(200),
	"productCode" varchar(100),
	"productType" "store_products_product_type" DEFAULT 'standard' NOT NULL,
	"taxCategory" "store_products_tax_category" DEFAULT 'vat' NOT NULL,
	"taxType" "store_products_tax_type" DEFAULT 'inclusive' NOT NULL,
	"rawMaterialWarehouse" varchar(100),
	"description" varchar(500),
	"descriptionEn" varchar(500),
	"price" numeric(10, 3) NOT NULL,
	"salePrice" numeric(10, 3),
	"saleUnitLabel" varchar(40),
	"saleEndsAt" timestamp with time zone,
	"saleQuantity" integer,
	"saleSoldCount" integer DEFAULT 0 NOT NULL,
	"saleOncePerDay" boolean DEFAULT false NOT NULL,
	"maxPerOrder" integer,
	"stockQuantity" integer,
	"allowDeferredSale" boolean DEFAULT true NOT NULL,
	"reorderPoint" integer,
	"stockAlertEnabled" boolean DEFAULT false NOT NULL,
	"outOfStockBehavior" "store_products_out_of_stock_behavior" DEFAULT 'badge' NOT NULL,
	"costPrice" numeric(10, 3),
	"unitLabel" varchar(40),
	"purchaseUnitLabel" varchar(40),
	"reorderQuantity" integer,
	"unitConversions" text,
	"barcode" varchar(64),
	"tierPrices" text,
	"imageUrl" varchar(500),
	"category" varchar(100),
	"categoryId" integer,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_products_productCode_unique" UNIQUE("productCode"),
	CONSTRAINT "store_products_barcode_unique" UNIQUE("barcode")
);
--> statement-breakpoint
ALTER TABLE "store_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_audit_logs" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_audit_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tenantId" integer,
	"instanceId" integer,
	"entityType" varchar(80) NOT NULL,
	"entityId" integer,
	"action" varchar(80) NOT NULL,
	"beforeJson" text,
	"afterJson" text,
	"actorAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscription_audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_instances" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_instances_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tenantId" integer NOT NULL,
	"ownerAdminId" integer,
	"name" varchar(200) NOT NULL,
	"instanceKey" varchar(100) NOT NULL,
	"domain" varchar(255),
	"status" "subscription_instances_status" DEFAULT 'provisioning' NOT NULL,
	"region" varchar(40),
	"metadataJson" text,
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_instances_instanceKey_unique" UNIQUE("instanceKey")
);
--> statement-breakpoint
ALTER TABLE "subscription_instances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_invoices" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_invoices_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tenantId" integer NOT NULL,
	"subscriptionId" integer NOT NULL,
	"provider" "subscription_invoices_provider" DEFAULT 'stripe' NOT NULL,
	"providerInvoiceId" varchar(191) NOT NULL,
	"status" "subscription_invoices_status" DEFAULT 'draft' NOT NULL,
	"amountDue" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"amountPaid" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"currency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"attemptCount" integer DEFAULT 0 NOT NULL,
	"dueAt" timestamp with time zone,
	"nextPaymentAttemptAt" timestamp with time zone,
	"paidAt" timestamp with time zone,
	"hostedInvoiceUrl" varchar(500),
	"lastErrorCode" varchar(100),
	"lastErrorMessage" varchar(500),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_invoices_providerInvoiceId_unique" UNIQUE("providerInvoiceId")
);
--> statement-breakpoint
ALTER TABLE "subscription_invoices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_plan_services" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_plan_services_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"planId" integer NOT NULL,
	"serviceId" integer NOT NULL,
	"isIncluded" boolean DEFAULT true NOT NULL,
	"usageLimit" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subscription_plan_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_plans_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"code" varchar(80) NOT NULL,
	"nameAr" varchar(160) NOT NULL,
	"nameEn" varchar(160),
	"description" text,
	"billingInterval" "subscription_plans_billing_interval" NOT NULL,
	"price" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"currency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"trialDays" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"provider" "subscription_plans_provider" DEFAULT 'none' NOT NULL,
	"providerPriceId" varchar(191),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "subscription_plans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_sections" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_sections_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"code" varchar(80) NOT NULL,
	"nameAr" varchar(160) NOT NULL,
	"nameEn" varchar(160),
	"description" text,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_sections_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "subscription_sections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_services" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_services_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sectionId" integer NOT NULL,
	"code" varchar(100) NOT NULL,
	"nameAr" varchar(160) NOT NULL,
	"nameEn" varchar(160),
	"description" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"isGloballyEnabled" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_services_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "subscription_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_tenants" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_tenants_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(200) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"contactName" varchar(200),
	"contactEmail" varchar(320),
	"contactPhone" varchar(40),
	"status" "subscription_tenants_status" DEFAULT 'active' NOT NULL,
	"billingCurrency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"locale" varchar(10) DEFAULT 'ar' NOT NULL,
	"notes" text,
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "subscription_tenants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subscription_webhook_events" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "subscription_webhook_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"provider" "subscription_webhook_events_provider" DEFAULT 'stripe' NOT NULL,
	"providerEventId" varchar(191) NOT NULL,
	"eventType" varchar(160) NOT NULL,
	"status" "subscription_webhook_events_status" DEFAULT 'received' NOT NULL,
	"payloadHash" varchar(64) NOT NULL,
	"tenantId" integer,
	"subscriptionId" integer,
	"errorMessage" varchar(500),
	"receivedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"processedAt" timestamp with time zone,
	CONSTRAINT "subscription_webhook_events_providerEventId_unique" UNIQUE("providerEventId")
);
--> statement-breakpoint
ALTER TABLE "subscription_webhook_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_declarations" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "tax_declarations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"taxType" "tax_declarations_tax_type" NOT NULL,
	"periodStart" timestamp with time zone NOT NULL,
	"periodEnd" timestamp with time zone NOT NULL,
	"outputTax" numeric(12, 3) NOT NULL,
	"inputTax" numeric(12, 3) NOT NULL,
	"netTax" numeric(12, 3) NOT NULL,
	"status" "tax_declarations_status" DEFAULT 'draft' NOT NULL,
	"reference" varchar(160),
	"submittedAt" timestamp with time zone,
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tax_declarations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_payments" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "tax_payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"taxType" "tax_payments_tax_type" NOT NULL,
	"periodStart" timestamp with time zone NOT NULL,
	"periodEnd" timestamp with time zone NOT NULL,
	"amount" numeric(12, 3) NOT NULL,
	"status" "tax_payments_status" DEFAULT 'unpaid' NOT NULL,
	"paymentReference" varchar(160),
	"paidAt" timestamp with time zone,
	"notes" varchar(500),
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tax_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_settings" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "tax_settings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"legalName" varchar(255),
	"taxRegistrationNumber" varchar(100),
	"currency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"vatEnabled" boolean DEFAULT false NOT NULL,
	"vatRate" numeric(6, 3) DEFAULT '10.000' NOT NULL,
	"vatPricesInclusive" boolean DEFAULT true NOT NULL,
	"vatFilingFrequency" "tax_settings_vat_filing_frequency" DEFAULT 'quarterly' NOT NULL,
	"exciseEnabled" boolean DEFAULT false NOT NULL,
	"exciseRate" numeric(6, 3) DEFAULT '0.000' NOT NULL,
	"excisePricesInclusive" boolean DEFAULT true NOT NULL,
	"updatedByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tax_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenant_subscriptions" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "tenant_subscriptions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tenantId" integer NOT NULL,
	"instanceId" integer NOT NULL,
	"planId" integer NOT NULL,
	"status" "tenant_subscriptions_status" DEFAULT 'incomplete' NOT NULL,
	"billingInterval" "tenant_subscriptions_billing_interval" NOT NULL,
	"unitAmount" numeric(12, 3) DEFAULT '0.000' NOT NULL,
	"currency" varchar(3) DEFAULT 'BHD' NOT NULL,
	"provider" "tenant_subscriptions_provider" DEFAULT 'none' NOT NULL,
	"providerCustomerId" varchar(191),
	"providerSubscriptionId" varchar(191),
	"currentPeriodStart" timestamp with time zone,
	"currentPeriodEnd" timestamp with time zone,
	"trialEndsAt" timestamp with time zone,
	"graceEndsAt" timestamp with time zone,
	"cancelAtPeriodEnd" boolean DEFAULT false NOT NULL,
	"cancelledAt" timestamp with time zone,
	"lastPaymentAt" timestamp with time zone,
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_subscriptions_providerSubscriptionId_unique" UNIQUE("providerSubscriptionId")
);
--> statement-breakpoint
ALTER TABLE "tenant_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "trial_requests" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "trial_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(180) NOT NULL,
	"phone" varchar(30) NOT NULL,
	"email" varchar(320),
	"company" varchar(180),
	"preferredContact" "trial_requests_preferred_contact" DEFAULT 'whatsapp' NOT NULL,
	"message" text,
	"status" "trial_requests_status" DEFAULT 'new' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trial_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"openId" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"loginMethod" varchar(64),
	"role" "users_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_openId_unique" UNIQUE("openId")
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "whatsappInvoiceSendLogs" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "whatsappInvoiceSendLogs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"invoiceNumber" varchar(32) NOT NULL,
	"invoiceUrl" varchar(1024),
	"customerName" varchar(255),
	"customerPhone" varchar(64),
	"messageText" text NOT NULL,
	"channel" "whatsapp_invoice_send_logs_channel" NOT NULL,
	"status" "whatsapp_invoice_send_logs_status" DEFAULT 'initiated' NOT NULL,
	"sentAt" timestamp with time zone DEFAULT now() NOT NULL,
	"adminId" integer
);
--> statement-breakpoint
ALTER TABLE "whatsappInvoiceSendLogs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "whatsapp_message_templates" (
	"id" integer PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY (sequence name "whatsapp_message_templates_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(100) NOT NULL,
	"content" text NOT NULL,
	"category" "whatsapp_message_templates_category" DEFAULT 'general' NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdByAdminId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "whatsapp_message_templates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "instance_service_override_uidx" ON "instance_service_overrides" USING btree ("instanceId","serviceId");--> statement-breakpoint
CREATE INDEX "instance_service_override_expiry_idx" ON "instance_service_overrides" USING btree ("instanceId","expiresAt");--> statement-breakpoint
CREATE INDEX "integration_api_keys_active_idx" ON "integration_api_keys" USING btree ("isActive","createdAt");--> statement-breakpoint
CREATE INDEX "integration_api_logs_key_created_idx" ON "integration_api_logs" USING btree ("apiKeyId","createdAt");--> statement-breakpoint
CREATE INDEX "integration_api_logs_route_created_idx" ON "integration_api_logs" USING btree ("route","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "integration_idempotency_key_operation_unique" ON "integration_idempotency_keys" USING btree ("apiKeyId","operation","idempotencyKey");--> statement-breakpoint
CREATE INDEX "integration_idempotency_expiry_idx" ON "integration_idempotency_keys" USING btree ("expiresAt");--> statement-breakpoint
CREATE INDEX "mcp_write_requests_status_created_idx" ON "mcp_write_requests" USING btree ("status","createdAt");--> statement-breakpoint
CREATE INDEX "mcp_write_requests_key_created_idx" ON "mcp_write_requests" USING btree ("apiKeyId","createdAt");--> statement-breakpoint
CREATE INDEX "sub_audit_tenant_created_idx" ON "subscription_audit_logs" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE INDEX "sub_audit_instance_created_idx" ON "subscription_audit_logs" USING btree ("instanceId","createdAt");--> statement-breakpoint
CREATE INDEX "sub_audit_entity_created_idx" ON "subscription_audit_logs" USING btree ("entityType","entityId","createdAt");--> statement-breakpoint
CREATE INDEX "sub_instances_tenant_status_idx" ON "subscription_instances" USING btree ("tenantId","status");--> statement-breakpoint
CREATE INDEX "sub_instances_tenant_created_idx" ON "subscription_instances" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_instances_owner_admin_uidx" ON "subscription_instances" USING btree ("ownerAdminId");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_instances_domain_uidx" ON "subscription_instances" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "sub_invoices_subscription_status_idx" ON "subscription_invoices" USING btree ("subscriptionId","status");--> statement-breakpoint
CREATE INDEX "sub_invoices_tenant_status_idx" ON "subscription_invoices" USING btree ("tenantId","status");--> statement-breakpoint
CREATE INDEX "sub_invoices_status_retry_idx" ON "subscription_invoices" USING btree ("status","nextPaymentAttemptAt");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_plan_services_plan_service_uidx" ON "subscription_plan_services" USING btree ("planId","serviceId");--> statement-breakpoint
CREATE INDEX "sub_plan_services_service_idx" ON "subscription_plan_services" USING btree ("serviceId");--> statement-breakpoint
CREATE INDEX "sub_plans_active_interval_idx" ON "subscription_plans" USING btree ("isActive","billingInterval");--> statement-breakpoint
CREATE INDEX "sub_plans_provider_price_idx" ON "subscription_plans" USING btree ("provider","providerPriceId");--> statement-breakpoint
CREATE INDEX "sub_services_section_availability_idx" ON "subscription_services" USING btree ("sectionId","isActive","isGloballyEnabled");--> statement-breakpoint
CREATE INDEX "sub_tenants_status_created_idx" ON "subscription_tenants" USING btree ("status","createdAt");--> statement-breakpoint
CREATE INDEX "sub_webhooks_status_received_idx" ON "subscription_webhook_events" USING btree ("status","receivedAt");--> statement-breakpoint
CREATE INDEX "sub_webhooks_subscription_idx" ON "subscription_webhook_events" USING btree ("subscriptionId","receivedAt");--> statement-breakpoint
CREATE INDEX "tax_declarations_period_idx" ON "tax_declarations" USING btree ("taxType","periodStart","periodEnd");--> statement-breakpoint
CREATE INDEX "tax_payments_period_idx" ON "tax_payments" USING btree ("taxType","periodStart","periodEnd");--> statement-breakpoint
CREATE INDEX "tenant_subs_tenant_status_idx" ON "tenant_subscriptions" USING btree ("tenantId","status");--> statement-breakpoint
CREATE INDEX "tenant_subs_instance_status_idx" ON "tenant_subscriptions" USING btree ("instanceId","status");--> statement-breakpoint
CREATE INDEX "tenant_subs_plan_status_idx" ON "tenant_subscriptions" USING btree ("planId","status");--> statement-breakpoint
CREATE INDEX "tenant_subs_status_period_end_idx" ON "tenant_subscriptions" USING btree ("status","currentPeriodEnd");--> statement-breakpoint
CREATE INDEX "trial_requests_status_created_idx" ON "trial_requests" USING btree ("status","createdAt");--> statement-breakpoint
CREATE INDEX "trial_requests_phone_idx" ON "trial_requests" USING btree ("phone");