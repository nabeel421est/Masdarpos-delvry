CREATE TABLE `coupon_usage_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`couponId` int NOT NULL,
	`couponCode` varchar(50) NOT NULL,
	`customerId` int NOT NULL,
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
ALTER TABLE `orders` ADD `subtotal` decimal(10,3);--> statement-breakpoint
ALTER TABLE `orders` ADD `deliveryFee` decimal(10,3);--> statement-breakpoint
ALTER TABLE `orders` ADD `couponCode` varchar(50);--> statement-breakpoint
ALTER TABLE `orders` ADD `couponDiscount` decimal(10,3);--> statement-breakpoint
ALTER TABLE `orders` ADD `grandTotal` decimal(10,3);--> statement-breakpoint
ALTER TABLE `orders` ADD `invoicePdfUrl` text;