CREATE TABLE `instance_service_overrides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`instanceId` int NOT NULL,
	`serviceId` int NOT NULL,
	`isEnabled` boolean NOT NULL,
	`reason` varchar(500),
	`expiresAt` timestamp,
	`setByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `instance_service_overrides_id` PRIMARY KEY(`id`),
	CONSTRAINT `instance_service_override_uidx` UNIQUE(`instanceId`,`serviceId`)
);
--> statement-breakpoint
CREATE TABLE `subscription_audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenantId` int,
	`instanceId` int,
	`entityType` varchar(80) NOT NULL,
	`entityId` int,
	`action` varchar(80) NOT NULL,
	`beforeJson` text,
	`afterJson` text,
	`actorAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `subscription_audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `subscription_instances` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenantId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`instanceKey` varchar(100) NOT NULL,
	`domain` varchar(255),
	`status` enum('provisioning','active','suspended','archived') NOT NULL DEFAULT 'provisioning',
	`region` varchar(40),
	`metadataJson` text,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_instances_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_instances_instanceKey_unique` UNIQUE(`instanceKey`)
);
--> statement-breakpoint
CREATE TABLE `subscription_invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenantId` int NOT NULL,
	`subscriptionId` int NOT NULL,
	`provider` enum('stripe') NOT NULL DEFAULT 'stripe',
	`providerInvoiceId` varchar(191) NOT NULL,
	`status` enum('draft','open','paid','failed','void','uncollectible') NOT NULL DEFAULT 'draft',
	`amountDue` decimal(12,3) NOT NULL DEFAULT '0.000',
	`amountPaid` decimal(12,3) NOT NULL DEFAULT '0.000',
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`attemptCount` int NOT NULL DEFAULT 0,
	`dueAt` timestamp,
	`nextPaymentAttemptAt` timestamp,
	`paidAt` timestamp,
	`hostedInvoiceUrl` varchar(500),
	`lastErrorCode` varchar(100),
	`lastErrorMessage` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_invoices_providerInvoiceId_unique` UNIQUE(`providerInvoiceId`)
);
--> statement-breakpoint
CREATE TABLE `subscription_plan_services` (
	`id` int AUTO_INCREMENT NOT NULL,
	`planId` int NOT NULL,
	`serviceId` int NOT NULL,
	`isIncluded` boolean NOT NULL DEFAULT true,
	`usageLimit` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_plan_services_id` PRIMARY KEY(`id`),
	CONSTRAINT `sub_plan_services_plan_service_uidx` UNIQUE(`planId`,`serviceId`)
);
--> statement-breakpoint
CREATE TABLE `subscription_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(80) NOT NULL,
	`nameAr` varchar(160) NOT NULL,
	`nameEn` varchar(160),
	`description` text,
	`billingInterval` enum('free','month','year') NOT NULL,
	`price` decimal(12,3) NOT NULL DEFAULT '0.000',
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`trialDays` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`provider` enum('none','stripe') NOT NULL DEFAULT 'none',
	`providerPriceId` varchar(191),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_plans_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `subscription_sections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(80) NOT NULL,
	`nameAr` varchar(160) NOT NULL,
	`nameEn` varchar(160),
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_sections_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_sections_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `subscription_services` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sectionId` int NOT NULL,
	`code` varchar(100) NOT NULL,
	`nameAr` varchar(160) NOT NULL,
	`nameEn` varchar(160),
	`description` text,
	`isActive` boolean NOT NULL DEFAULT true,
	`isGloballyEnabled` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_services_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_services_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `subscription_tenants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`contactName` varchar(200),
	`contactEmail` varchar(320),
	`contactPhone` varchar(40),
	`status` enum('active','suspended','archived') NOT NULL DEFAULT 'active',
	`billingCurrency` varchar(3) NOT NULL DEFAULT 'BHD',
	`locale` varchar(10) NOT NULL DEFAULT 'ar',
	`notes` text,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscription_tenants_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_tenants_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `subscription_webhook_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`provider` enum('stripe') NOT NULL DEFAULT 'stripe',
	`providerEventId` varchar(191) NOT NULL,
	`eventType` varchar(160) NOT NULL,
	`status` enum('received','processed','ignored','failed') NOT NULL DEFAULT 'received',
	`payloadHash` varchar(64) NOT NULL,
	`tenantId` int,
	`subscriptionId` int,
	`errorMessage` varchar(500),
	`receivedAt` timestamp NOT NULL DEFAULT (now()),
	`processedAt` timestamp,
	CONSTRAINT `subscription_webhook_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscription_webhook_events_providerEventId_unique` UNIQUE(`providerEventId`)
);
--> statement-breakpoint
CREATE TABLE `tenant_subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenantId` int NOT NULL,
	`instanceId` int NOT NULL,
	`planId` int NOT NULL,
	`status` enum('incomplete','trialing','active','past_due','grace','suspended','cancelled') NOT NULL DEFAULT 'incomplete',
	`billingInterval` enum('free','month','year') NOT NULL,
	`unitAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`provider` enum('none','stripe') NOT NULL DEFAULT 'none',
	`providerCustomerId` varchar(191),
	`providerSubscriptionId` varchar(191),
	`currentPeriodStart` timestamp,
	`currentPeriodEnd` timestamp,
	`trialEndsAt` timestamp,
	`graceEndsAt` timestamp,
	`cancelAtPeriodEnd` boolean NOT NULL DEFAULT false,
	`cancelledAt` timestamp,
	`lastPaymentAt` timestamp,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tenant_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `tenant_subscriptions_providerSubscriptionId_unique` UNIQUE(`providerSubscriptionId`)
);
--> statement-breakpoint
CREATE INDEX `instance_service_override_expiry_idx` ON `instance_service_overrides` (`instanceId`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `sub_audit_tenant_created_idx` ON `subscription_audit_logs` (`tenantId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sub_audit_instance_created_idx` ON `subscription_audit_logs` (`instanceId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sub_audit_entity_created_idx` ON `subscription_audit_logs` (`entityType`,`entityId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sub_instances_tenant_status_idx` ON `subscription_instances` (`tenantId`,`status`);--> statement-breakpoint
CREATE INDEX `sub_instances_tenant_created_idx` ON `subscription_instances` (`tenantId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sub_invoices_subscription_status_idx` ON `subscription_invoices` (`subscriptionId`,`status`);--> statement-breakpoint
CREATE INDEX `sub_invoices_tenant_status_idx` ON `subscription_invoices` (`tenantId`,`status`);--> statement-breakpoint
CREATE INDEX `sub_invoices_status_retry_idx` ON `subscription_invoices` (`status`,`nextPaymentAttemptAt`);--> statement-breakpoint
CREATE INDEX `sub_plan_services_service_idx` ON `subscription_plan_services` (`serviceId`);--> statement-breakpoint
CREATE INDEX `sub_plans_active_interval_idx` ON `subscription_plans` (`isActive`,`billingInterval`);--> statement-breakpoint
CREATE INDEX `sub_plans_provider_price_idx` ON `subscription_plans` (`provider`,`providerPriceId`);--> statement-breakpoint
CREATE INDEX `sub_services_section_availability_idx` ON `subscription_services` (`sectionId`,`isActive`,`isGloballyEnabled`);--> statement-breakpoint
CREATE INDEX `sub_tenants_status_created_idx` ON `subscription_tenants` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sub_webhooks_status_received_idx` ON `subscription_webhook_events` (`status`,`receivedAt`);--> statement-breakpoint
CREATE INDEX `sub_webhooks_subscription_idx` ON `subscription_webhook_events` (`subscriptionId`,`receivedAt`);--> statement-breakpoint
CREATE INDEX `tenant_subs_tenant_status_idx` ON `tenant_subscriptions` (`tenantId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_instance_status_idx` ON `tenant_subscriptions` (`instanceId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_plan_status_idx` ON `tenant_subscriptions` (`planId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_status_period_end_idx` ON `tenant_subscriptions` (`status`,`currentPeriodEnd`);