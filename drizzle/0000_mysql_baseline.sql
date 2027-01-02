CREATE TABLE `admins` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`username` varchar(100) NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`role` varchar(20) NOT NULL DEFAULT 'staff',
	`permissions` text,
	`posShiftApprovalBranchIds` text,
	`posCashierBranchId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `admins_id` PRIMARY KEY(`id`),
	CONSTRAINT `admins_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `appSettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`settingKey` varchar(100) NOT NULL,
	`settingValue` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `appSettings_id` PRIMARY KEY(`id`),
	CONSTRAINT `appSettings_settingKey_unique` UNIQUE(`settingKey`)
);
--> statement-breakpoint
CREATE TABLE `banner_slides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`audience` enum('driver','customer') NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`imageUrl` varchar(800) NOT NULL DEFAULT '',
	`title` varchar(100) NOT NULL DEFAULT '',
	`text` varchar(300) NOT NULL DEFAULT '',
	`linkUrl` varchar(800) NOT NULL DEFAULT '',
	`enabled` int NOT NULL DEFAULT 1,
	`startAt` bigint,
	`endAt` bigint,
	`views` int NOT NULL DEFAULT 0,
	`clicks` int NOT NULL DEFAULT 0,
	`notifiedAt` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `banner_slides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `branches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`address` text NOT NULL,
	`lat` decimal(10,7),
	`lng` decimal(10,7),
	`phone` varchar(20),
	`isMain` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `branches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `conversation_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`driverId` int NOT NULL,
	`senderType` enum('admin','supervisor','driver') NOT NULL,
	`senderId` int,
	`senderName` varchar(255),
	`body` text NOT NULL,
	`isRead` boolean NOT NULL DEFAULT false,
	`readAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `conversation_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `coupon_usage_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`couponId` int NOT NULL,
	`couponCode` varchar(50) NOT NULL,
	`customerId` int,
	`orderId` int NOT NULL,
	`orderNumber` varchar(20) NOT NULL,
	`discountAmount` decimal(10,3) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `coupon_usage_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(50) NOT NULL,
	`description` varchar(200),
	`discountType` enum('percent','fixed') NOT NULL,
	`discountValue` decimal(10,3) NOT NULL,
	`minOrderTotal` decimal(10,3),
	`maxDiscount` decimal(10,3),
	`maxUses` int,
	`usedCount` int NOT NULL DEFAULT 0,
	`maxUsesPerCustomer` int,
	`expiresAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `customerAccountEntries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`posSaleId` int,
	`entryType` enum('deferred_sale','payment','adjustment') NOT NULL,
	`debitAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`creditAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`balanceAfter` decimal(12,3) NOT NULL,
	`note` varchar(500),
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customerAccountEntries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `customerAdminProfileAudits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`adminId` int NOT NULL,
	`adminName` varchar(255) NOT NULL,
	`previousProfileJson` text,
	`nextProfileJson` text NOT NULL,
	`changedFieldsJson` text NOT NULL,
	`changedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customerAdminProfileAudits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	`preferredLanguage` enum('ar','en') NOT NULL DEFAULT 'ar',
	`pushToken` text,
	`resetCode` varchar(10),
	`resetCodeExpiresAt` timestamp,
	`hasDeferredAccount` boolean NOT NULL DEFAULT false,
	`deferredBalance` decimal(10,3) NOT NULL DEFAULT '0.000',
	`deferredCreditLimit` decimal(12,3) NOT NULL DEFAULT '0.000',
	`rewardPoints` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`country` varchar(100),
	`city` varchar(100),
	`flat` varchar(50),
	`building` varchar(100),
	`road` varchar(100),
	`block` varchar(100),
	`area` varchar(100),
	`locationLat` decimal(10,7),
	`locationLng` decimal(10,7),
	`adminProfile` text,
	CONSTRAINT `customers_id` PRIMARY KEY(`id`),
	CONSTRAINT `customers_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `delivery_zones` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`nameEn` varchar(120),
	`fee` decimal(10,3) NOT NULL,
	`centerLat` decimal(10,7),
	`centerLng` decimal(10,7),
	`radiusKm` decimal(6,2),
	`isActive` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `delivery_zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `driver_delay_whatsapp_alerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`orderNumber` varchar(20) NOT NULL,
	`driverId` int NOT NULL,
	`driverName` varchar(255) NOT NULL,
	`recipientPhone` varchar(30) NOT NULL,
	`message` text NOT NULL,
	`deliveryStatus` enum('sent','failed','skipped') NOT NULL,
	`failureReason` varchar(120),
	`sentByAdminId` int,
	`batchId` varchar(64),
	`isBulk` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `driver_delay_whatsapp_alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `driver_location_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`driverId` int NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `driver_location_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `drivers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`username` varchar(100) NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`isOnline` boolean NOT NULL DEFAULT false,
	`isAvailable` boolean NOT NULL DEFAULT true,
	`isSupervisor` boolean NOT NULL DEFAULT false,
	`supervisorArea` varchar(100),
	`currentLat` decimal(10,7),
	`currentLng` decimal(10,7),
	`lastLocationUpdate` timestamp,
	`pushToken` text,
	`country` varchar(100),
	`city` varchar(100),
	`branchId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `drivers_id` PRIMARY KEY(`id`),
	CONSTRAINT `drivers_phone_unique` UNIQUE(`phone`),
	CONSTRAINT `drivers_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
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
CREATE TABLE `integration_api_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`keyPrefix` varchar(24) NOT NULL,
	`keyHash` varchar(64) NOT NULL,
	`scopes` text NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`lastUsedAt` timestamp,
	`expiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`revokedAt` timestamp,
	CONSTRAINT `integration_api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_api_keys_keyPrefix_unique` UNIQUE(`keyPrefix`),
	CONSTRAINT `integration_api_keys_keyHash_unique` UNIQUE(`keyHash`)
);
--> statement-breakpoint
CREATE TABLE `integration_api_logs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int,
	`requestId` varchar(64) NOT NULL,
	`method` varchar(10) NOT NULL,
	`route` varchar(180) NOT NULL,
	`scope` varchar(80),
	`statusCode` int NOT NULL,
	`recordsReturned` int NOT NULL DEFAULT 0,
	`errorCode` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `integration_api_logs_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_api_logs_requestId_unique` UNIQUE(`requestId`)
);
--> statement-breakpoint
CREATE TABLE `integration_idempotency_keys` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int NOT NULL,
	`operation` varchar(80) NOT NULL,
	`idempotencyKey` varchar(200) NOT NULL,
	`requestHash` varchar(64) NOT NULL,
	`status` enum('processing','completed','failed') NOT NULL DEFAULT 'processing',
	`responseStatus` int,
	`responseJson` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	`expiresAt` timestamp NOT NULL,
	CONSTRAINT `integration_idempotency_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_idempotency_key_operation_unique` UNIQUE(`apiKeyId`,`operation`,`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `inventory_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`movementType` enum('opening','purchase','sale','adjustment_in','adjustment_out','stock_count','return') NOT NULL,
	`quantity` int NOT NULL,
	`quantityBefore` int NOT NULL,
	`quantityAfter` int NOT NULL,
	`referenceType` varchar(40),
	`referenceId` int,
	`note` varchar(500),
	`performedByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `login_otps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`phone` varchar(30) NOT NULL,
	`code` varchar(6) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `login_otps_id` PRIMARY KEY(`id`),
	CONSTRAINT `login_otps_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `mcp_write_requests` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int NOT NULL,
	`requestId` varchar(64) NOT NULL,
	`operation` varchar(80) NOT NULL,
	`scope` varchar(80) NOT NULL,
	`payload` text NOT NULL,
	`status` enum('pending','approved','rejected','expired') NOT NULL DEFAULT 'pending',
	`reviewedByAdminId` int,
	`reviewNote` varchar(500),
	`result` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`reviewedAt` timestamp,
	`expiresAt` timestamp NOT NULL,
	CONSTRAINT `mcp_write_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `mcp_write_requests_requestId_unique` UNIQUE(`requestId`)
);
--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userType` enum('admin','driver','customer') NOT NULL,
	`userId` int NOT NULL,
	`orderEnabled` int NOT NULL DEFAULT 1,
	`messageEnabled` int NOT NULL DEFAULT 1,
	`instructionEnabled` int NOT NULL DEFAULT 1,
	`generalEnabled` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`targetType` enum('admin','driver','customer') NOT NULL,
	`targetId` int,
	`orderId` int,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`isRead` boolean NOT NULL DEFAULT false,
	`readAt` timestamp,
	`reply` text,
	`repliedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orderReassignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`fromDriverId` int,
	`toDriverId` int NOT NULL,
	`reassignedBy` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orderReassignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderNumber` varchar(20) NOT NULL,
	`customerId` int NOT NULL,
	`driverId` int,
	`products` text NOT NULL,
	`storeItems` text,
	`deliveryAddress` text NOT NULL,
	`pickupAddress` text NOT NULL,
	`notes` text,
	`status` enum('new','accepted','in_delivery','delivered','cancelled') NOT NULL DEFAULT 'new',
	`acceptedAt` timestamp,
	`pickedUpAt` timestamp,
	`deliveredAt` timestamp,
	`estimatedMinutes` int,
	`deliveryLat` decimal(10,7),
	`deliveryLng` decimal(10,7),
	`pickupLat` decimal(10,7),
	`pickupLng` decimal(10,7),
	`pickupEventLat` decimal(10,7),
	`pickupEventLng` decimal(10,7),
	`deliveryEventLat` decimal(10,7),
	`deliveryEventLng` decimal(10,7),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`invoiceNumber` varchar(100),
	`paymentMethod` enum('deferred','card','benefit','cash'),
	`fulfillmentType` enum('delivery','pickup') NOT NULL DEFAULT 'delivery',
	`subtotal` decimal(10,3),
	`deliveryFee` decimal(10,3),
	`couponCode` varchar(50),
	`couponDiscount` decimal(10,3),
	`grandTotal` decimal(10,3),
	`invoicePdfUrl` text,
	`deliveryOption` enum('local','paid_zone','pickup'),
	`deliveryZoneId` int,
	`deliveryZoneName` varchar(120),
	`approvalStatus` enum('not_required','pending','approved','rejected') NOT NULL DEFAULT 'not_required',
	`approvedAt` timestamp,
	`approvedBy` int,
	`rejectionReason` varchar(300),
	`paymentReceiptUrl` text,
	`isArchived` boolean NOT NULL DEFAULT false,
	`archivedAt` timestamp,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_orderNumber_unique` UNIQUE(`orderNumber`)
);
--> statement-breakpoint
CREATE TABLE `payment_transactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`provider` enum('tap') NOT NULL DEFAULT 'tap',
	`environment` enum('test','live') NOT NULL DEFAULT 'test',
	`orderId` int NOT NULL,
	`orderNumber` varchar(32) NOT NULL,
	`idempotencyKey` varchar(128) NOT NULL,
	`providerChargeId` varchar(128),
	`status` enum('pending','initiated','authorized','captured','failed','cancelled','expired') NOT NULL DEFAULT 'pending',
	`expectedAmount` decimal(10,3) NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`redirectUrl` varchar(2000),
	`providerReference` varchar(160),
	`webhookEventId` varchar(160),
	`webhookVerified` boolean NOT NULL DEFAULT false,
	`webhookReceivedAt` timestamp,
	`failureCode` varchar(100),
	`failureMessage` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `payment_transactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_transactions_idempotencyKey_unique` UNIQUE(`idempotencyKey`),
	CONSTRAINT `payment_transactions_providerChargeId_unique` UNIQUE(`providerChargeId`),
	CONSTRAINT `payment_transactions_webhookEventId_unique` UNIQUE(`webhookEventId`)
);
--> statement-breakpoint
CREATE TABLE `phone_verifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`phone` varchar(30) NOT NULL,
	`code` varchar(10) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`verified` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `phone_verifications_id` PRIMARY KEY(`id`),
	CONSTRAINT `phone_verifications_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `posCashRegisterShifts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`openedByAdminId` int NOT NULL,
	`openingBalance` decimal(12,3) NOT NULL,
	`openedAt` timestamp NOT NULL DEFAULT (now()),
	`status` enum('open','closed') NOT NULL DEFAULT 'open',
	`closedByAdminId` int,
	`closingBalance` decimal(12,3),
	`closedAt` timestamp,
	`closingNote` varchar(500),
	`approvalStatus` enum('not_required','pending','approved','rejected') NOT NULL DEFAULT 'not_required',
	`reviewedByAdminId` int,
	`reviewedAt` timestamp,
	`reviewNote` varchar(500),
	`archivedAt` timestamp,
	`archivedByAdminId` int,
	CONSTRAINT `posCashRegisterShifts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posSaleCancellationAudits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`customerId` int,
	`approvedByAdminId` int NOT NULL,
	`approvedByAdminName` varchar(255) NOT NULL,
	`invoiceJson` text NOT NULL,
	`lineCount` int NOT NULL,
	`subtotal` decimal(12,3) NOT NULL,
	`discountAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`taxAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`totalAmount` decimal(12,3) NOT NULL,
	`cancelledAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `posSaleCancellationAudits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posSaleDrafts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`cashierAdminId` int NOT NULL,
	`customerId` int,
	`draftJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posSaleDrafts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posSales` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoiceNumber` varchar(32) NOT NULL,
	`offlineId` varchar(80),
	`terminalId` int NOT NULL,
	`shiftId` int NOT NULL,
	`cashierAdminId` int NOT NULL,
	`customerId` int,
	`orderId` int,
	`fulfillmentType` enum('instant','delivery') NOT NULL DEFAULT 'instant',
	`paymentMethod` varchar(32) NOT NULL,
	`paymentLinesJson` text,
	`subtotal` decimal(12,3) NOT NULL,
	`discount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`total` decimal(12,3) NOT NULL,
	`paidAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`changeAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`deferredAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`deferredPaidAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`itemsJson` text NOT NULL,
	`notes` varchar(500),
	`invoicePdfUrl` varchar(1024),
	`invoiceSentAt` timestamp,
	`thermalPrintedAt` timestamp,
	`returnedAt` timestamp,
	`returnedByAdminId` int,
	`returnNote` varchar(500),
	`returnStatus` enum('none','partial','full') NOT NULL DEFAULT 'none',
	`returnedItemsJson` text,
	`postedAt` timestamp,
	`postedByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `posSales_id` PRIMARY KEY(`id`),
	CONSTRAINT `posSales_invoiceNumber_unique` UNIQUE(`invoiceNumber`),
	CONSTRAINT `posSales_offlineId_unique` UNIQUE(`offlineId`)
);
--> statement-breakpoint
CREATE TABLE `posTerminalSettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`settingsJson` text NOT NULL,
	`updatedByAdminId` int,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posTerminalSettings_id` PRIMARY KEY(`id`),
	CONSTRAINT `posTerminalSettings_terminalId_unique` UNIQUE(`terminalId`)
);
--> statement-breakpoint
CREATE TABLE `posTerminalSettingsAudit` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`adminId` int NOT NULL,
	`adminName` varchar(255) NOT NULL,
	`previousSettingsJson` text,
	`nextSettingsJson` text NOT NULL,
	`changedFieldsJson` text NOT NULL,
	`changedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `posTerminalSettingsAudit_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posTerminals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(150) NOT NULL,
	`nameEn` varchar(150),
	`branchId` int,
	`assignedCashierAdminId` int,
	`openShiftAlertMinutes` int NOT NULL DEFAULT 480,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posTerminals_id` PRIMARY KEY(`id`),
	CONSTRAINT `posTerminals_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `purchase_order_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`purchaseOrderId` int NOT NULL,
	`productId` int NOT NULL,
	`productName` varchar(200) NOT NULL,
	`quantity` int NOT NULL,
	`purchaseUnitLabel` varchar(40),
	`receivedQuantity` int NOT NULL DEFAULT 0,
	`unitCost` decimal(10,3),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `purchase_order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reference` varchar(32) NOT NULL,
	`supplierName` varchar(200),
	`supplierPhone` varchar(40),
	`status` enum('draft','sent','confirmed','partially_received','received','cancelled') NOT NULL DEFAULT 'draft',
	`source` enum('manual','low_stock') NOT NULL DEFAULT 'manual',
	`whatsappStatus` enum('not_sent','sent','failed','skipped') NOT NULL DEFAULT 'not_sent',
	`whatsappLastError` text,
	`notes` text,
	`totalQuantity` int NOT NULL DEFAULT 0,
	`createdByAdminId` int,
	`sentAt` timestamp,
	`receivedAt` timestamp,
	`invoiceNumber` varchar(40),
	`invoiceConvertedAt` timestamp,
	`invoicePdfUrl` text,
	`invoiceWhatsappStatus` enum('not_sent','sent','failed','skipped') NOT NULL DEFAULT 'not_sent',
	`invoiceWhatsappLastError` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `purchase_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `purchase_orders_reference_unique` UNIQUE(`reference`)
);
--> statement-breakpoint
CREATE TABLE `push_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` varchar(1000) NOT NULL,
	`kind` enum('order','message','instruction','general') NOT NULL DEFAULT 'general',
	`targetType` enum('user','all_admins','all_drivers','all_customers','broadcast_all') NOT NULL,
	`targetUserType` enum('admin','driver','customer'),
	`targetUserId` int,
	`recipientCount` int NOT NULL DEFAULT 0,
	`sentCount` int NOT NULL DEFAULT 0,
	`failedCount` int NOT NULL DEFAULT 0,
	`recipientsSummary` varchar(2000),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `push_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userType` enum('admin','driver','customer') NOT NULL,
	`userId` int NOT NULL,
	`endpoint` varchar(500) NOT NULL,
	`p256dh` varchar(255) NOT NULL,
	`auth` varchar(255) NOT NULL,
	`userAgent` varchar(400),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `push_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `push_subscriptions_endpoint_unique` UNIQUE(`endpoint`)
);
--> statement-breakpoint
CREATE TABLE `ratings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`customerId` int NOT NULL,
	`driverId` int NOT NULL,
	`stars` int NOT NULL,
	`comment` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ratings_id` PRIMARY KEY(`id`),
	CONSTRAINT `ratings_orderId_unique` UNIQUE(`orderId`)
);
--> statement-breakpoint
CREATE TABLE `reward_earning_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`minAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`pointsMultiplier` decimal(10,3) NOT NULL DEFAULT '1.000',
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_earning_tiers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reward_ledger` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`points` int NOT NULL,
	`entryType` enum('earned','redeemed','adjustment','expired') NOT NULL,
	`referenceKey` varchar(120) NOT NULL,
	`referenceLabel` varchar(180),
	`amount` decimal(12,3),
	`note` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reward_ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `reward_ledger_referenceKey_unique` UNIQUE(`referenceKey`)
);
--> statement-breakpoint
CREATE TABLE `reward_programs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`earningType` enum('fixed','invoice_total','percent') NOT NULL DEFAULT 'fixed',
	`earningBasis` enum('invoice','cumulative') NOT NULL DEFAULT 'invoice',
	`earningValue` decimal(10,3) NOT NULL DEFAULT '1.000',
	`earningUnitAmount` decimal(10,3) NOT NULL DEFAULT '1.000',
	`minimumSpend` decimal(10,3) NOT NULL DEFAULT '0.000',
	`rewardThreshold` int NOT NULL DEFAULT 100,
	`rewardType` enum('coupon','fixed_discount','percent_discount','product_discount') NOT NULL DEFAULT 'coupon',
	`rewardValue` decimal(10,3) NOT NULL DEFAULT '0.000',
	`rewardProductId` int,
	`rewardCouponCode` varchar(80),
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_programs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reward_redemptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`programId` int NOT NULL,
	`points` int NOT NULL,
	`rewardType` enum('coupon','fixed_discount','percent_discount','product_discount') NOT NULL,
	`rewardValue` decimal(10,3) NOT NULL,
	`productId` int,
	`couponCode` varchar(80),
	`status` enum('available','used','cancelled') NOT NULL DEFAULT 'available',
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reward_redemptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reward_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`minEarnedPoints` int NOT NULL DEFAULT 0,
	`color` varchar(20) NOT NULL DEFAULT 'slate',
	`benefitDescription` varchar(240),
	`discountType` enum('none','fixed','percent') NOT NULL DEFAULT 'none',
	`discountValue` decimal(10,3) NOT NULL DEFAULT '0.000',
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_tiers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sale_usage_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`productId` int NOT NULL,
	`productName` varchar(200) NOT NULL,
	`orderId` int NOT NULL,
	`orderNumber` varchar(20) NOT NULL,
	`qty` int NOT NULL,
	`basePrice` decimal(10,3) NOT NULL,
	`lineTotal` decimal(10,3) NOT NULL,
	`savedAmount` decimal(10,3) NOT NULL,
	`promoType` enum('sale','tiers') NOT NULL DEFAULT 'sale',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sale_usage_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scheduled_broadcasts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`audience` enum('customers','drivers','all') NOT NULL,
	`title` varchar(100) NOT NULL,
	`body` varchar(300) NOT NULL,
	`scheduledAt` bigint NOT NULL,
	`status` enum('pending','sending','sent','canceled','failed') NOT NULL DEFAULT 'pending',
	`createdByName` varchar(255),
	`sentAt` bigint,
	`successCount` int NOT NULL DEFAULT 0,
	`failedCount` int NOT NULL DEFAULT 0,
	`errorMessage` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `scheduled_broadcasts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`token` varchar(512) NOT NULL,
	`userType` enum('driver','customer','admin') NOT NULL,
	`userId` int NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `smart_alert_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`alertKey` varchar(80) NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`status` enum('active','in_progress','resolved','dismissed') NOT NULL DEFAULT 'active',
	`detectedAt` timestamp NOT NULL DEFAULT (now()),
	`actionAt` timestamp,
	`resolvedAt` timestamp,
	`actionType` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `smart_alert_history_id` PRIMARY KEY(`id`),
	CONSTRAINT `smart_alert_history_alertKey_unique` UNIQUE(`alertKey`)
);
--> statement-breakpoint
CREATE TABLE `store_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`imageUrl` varchar(500),
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_categories_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store_product_composite_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`componentProductId` int NOT NULL,
	`unitLabel` varchar(40),
	`quantity` decimal(10,3) NOT NULL,
	`unitCost` decimal(10,3) NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_product_composite_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store_product_suppliers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productId` int NOT NULL,
	`supplierName` varchar(200) NOT NULL,
	`phone` varchar(40),
	`supplierCode` varchar(100),
	`notes` varchar(500),
	`isPrimary` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_product_suppliers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store_products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`nameEn` varchar(200),
	`productCode` varchar(100),
	`productType` enum('standard','bundle','manufactured','digital','service') NOT NULL DEFAULT 'standard',
	`taxCategory` enum('vat','excise','exempt') NOT NULL DEFAULT 'vat',
	`taxType` enum('inclusive','exclusive','exempt') NOT NULL DEFAULT 'inclusive',
	`rawMaterialWarehouse` varchar(100),
	`description` varchar(500),
	`descriptionEn` varchar(500),
	`price` decimal(10,3) NOT NULL,
	`salePrice` decimal(10,3),
	`saleUnitLabel` varchar(40),
	`saleEndsAt` timestamp,
	`saleQuantity` int,
	`saleSoldCount` int NOT NULL DEFAULT 0,
	`saleOncePerDay` boolean NOT NULL DEFAULT false,
	`maxPerOrder` int,
	`stockQuantity` int,
	`allowDeferredSale` boolean NOT NULL DEFAULT true,
	`reorderPoint` int,
	`stockAlertEnabled` boolean NOT NULL DEFAULT false,
	`outOfStockBehavior` enum('badge','hide') NOT NULL DEFAULT 'badge',
	`costPrice` decimal(10,3),
	`unitLabel` varchar(40),
	`purchaseUnitLabel` varchar(40),
	`reorderQuantity` int,
	`unitConversions` text,
	`barcode` varchar(64),
	`tierPrices` text,
	`imageUrl` varchar(500),
	`category` varchar(100),
	`categoryId` int,
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `store_products_productCode_unique` UNIQUE(`productCode`),
	CONSTRAINT `store_products_barcode_unique` UNIQUE(`barcode`)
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
	`ownerAdminId` int,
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
	CONSTRAINT `subscription_instances_instanceKey_unique` UNIQUE(`instanceKey`),
	CONSTRAINT `sub_instances_owner_admin_uidx` UNIQUE(`ownerAdminId`),
	CONSTRAINT `sub_instances_domain_uidx` UNIQUE(`domain`)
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
CREATE TABLE `tax_declarations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taxType` enum('vat','excise') NOT NULL,
	`periodStart` timestamp NOT NULL,
	`periodEnd` timestamp NOT NULL,
	`outputTax` decimal(12,3) NOT NULL,
	`inputTax` decimal(12,3) NOT NULL,
	`netTax` decimal(12,3) NOT NULL,
	`status` enum('draft','submitted','accepted','rejected') NOT NULL DEFAULT 'draft',
	`reference` varchar(160),
	`submittedAt` timestamp,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tax_declarations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tax_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taxType` enum('vat','excise') NOT NULL,
	`periodStart` timestamp NOT NULL,
	`periodEnd` timestamp NOT NULL,
	`amount` decimal(12,3) NOT NULL,
	`status` enum('paid','unpaid') NOT NULL DEFAULT 'unpaid',
	`paymentReference` varchar(160),
	`paidAt` timestamp,
	`notes` varchar(500),
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `tax_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tax_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`legalName` varchar(255),
	`taxRegistrationNumber` varchar(100),
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`vatEnabled` boolean NOT NULL DEFAULT false,
	`vatRate` decimal(6,3) NOT NULL DEFAULT '10.000',
	`vatPricesInclusive` boolean NOT NULL DEFAULT true,
	`vatFilingFrequency` enum('monthly','quarterly','yearly') NOT NULL DEFAULT 'quarterly',
	`exciseEnabled` boolean NOT NULL DEFAULT false,
	`exciseRate` decimal(6,3) NOT NULL DEFAULT '0.000',
	`excisePricesInclusive` boolean NOT NULL DEFAULT true,
	`updatedByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tax_settings_id` PRIMARY KEY(`id`)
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
CREATE TABLE `trial_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(180) NOT NULL,
	`phone` varchar(30) NOT NULL,
	`email` varchar(320),
	`company` varchar(180),
	`preferredContact` enum('phone','whatsapp','email') NOT NULL DEFAULT 'whatsapp',
	`message` text,
	`status` enum('new','contacted','qualified','closed') NOT NULL DEFAULT 'new',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `trial_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`openId` varchar(64) NOT NULL,
	`name` text,
	`email` varchar(320),
	`loginMethod` varchar(64),
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`lastSignedIn` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_openId_unique` UNIQUE(`openId`)
);
--> statement-breakpoint
CREATE TABLE `whatsappInvoiceSendLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoiceNumber` varchar(32) NOT NULL,
	`invoiceUrl` varchar(1024),
	`customerName` varchar(255),
	`customerPhone` varchar(64),
	`messageText` text NOT NULL,
	`channel` enum('direct_link','file_share') NOT NULL,
	`status` enum('initiated','opened','cancelled') NOT NULL DEFAULT 'initiated',
	`sentAt` timestamp NOT NULL DEFAULT (now()),
	`adminId` int,
	CONSTRAINT `whatsappInvoiceSendLogs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_message_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`content` text NOT NULL,
	`category` enum('late_delivery','reminder','general') NOT NULL DEFAULT 'general',
	`isActive` boolean NOT NULL DEFAULT true,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `whatsapp_message_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `instance_service_override_expiry_idx` ON `instance_service_overrides` (`instanceId`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `integration_api_keys_active_idx` ON `integration_api_keys` (`isActive`,`createdAt`);--> statement-breakpoint
CREATE INDEX `integration_api_logs_key_created_idx` ON `integration_api_logs` (`apiKeyId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `integration_api_logs_route_created_idx` ON `integration_api_logs` (`route`,`createdAt`);--> statement-breakpoint
CREATE INDEX `integration_idempotency_expiry_idx` ON `integration_idempotency_keys` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `mcp_write_requests_status_created_idx` ON `mcp_write_requests` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `mcp_write_requests_key_created_idx` ON `mcp_write_requests` (`apiKeyId`,`createdAt`);--> statement-breakpoint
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
CREATE INDEX `tax_declarations_period_idx` ON `tax_declarations` (`taxType`,`periodStart`,`periodEnd`);--> statement-breakpoint
CREATE INDEX `tax_payments_period_idx` ON `tax_payments` (`taxType`,`periodStart`,`periodEnd`);--> statement-breakpoint
CREATE INDEX `tenant_subs_tenant_status_idx` ON `tenant_subscriptions` (`tenantId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_instance_status_idx` ON `tenant_subscriptions` (`instanceId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_plan_status_idx` ON `tenant_subscriptions` (`planId`,`status`);--> statement-breakpoint
CREATE INDEX `tenant_subs_status_period_end_idx` ON `tenant_subscriptions` (`status`,`currentPeriodEnd`);--> statement-breakpoint
CREATE INDEX `trial_requests_status_created_idx` ON `trial_requests` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `trial_requests_phone_idx` ON `trial_requests` (`phone`);