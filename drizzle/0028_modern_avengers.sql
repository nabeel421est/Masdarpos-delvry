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
ALTER TABLE `customers` ADD `resetCode` varchar(10);--> statement-breakpoint
ALTER TABLE `customers` ADD `resetCodeExpiresAt` timestamp;--> statement-breakpoint
ALTER TABLE `store_products` ADD `saleQuantity` int;--> statement-breakpoint
ALTER TABLE `store_products` ADD `saleSoldCount` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `store_products` ADD `saleOncePerDay` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `store_products` ADD `maxPerOrder` int;