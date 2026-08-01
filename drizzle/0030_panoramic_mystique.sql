CREATE TABLE `delivery_zones` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`nameEn` varchar(120),
	`fee` decimal(10,3) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `delivery_zones_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `coupons` ADD `description` varchar(200);--> statement-breakpoint
ALTER TABLE `orders` ADD `deliveryOption` enum('local','paid_zone','pickup');--> statement-breakpoint
ALTER TABLE `orders` ADD `deliveryZoneId` int;--> statement-breakpoint
ALTER TABLE `orders` ADD `deliveryZoneName` varchar(120);--> statement-breakpoint
ALTER TABLE `orders` ADD `approvalStatus` enum('not_required','pending','approved','rejected') DEFAULT 'not_required' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `approvedAt` timestamp;--> statement-breakpoint
ALTER TABLE `orders` ADD `approvedBy` int;--> statement-breakpoint
ALTER TABLE `orders` ADD `rejectionReason` varchar(300);--> statement-breakpoint
ALTER TABLE `orders` ADD `paymentReceiptUrl` text;