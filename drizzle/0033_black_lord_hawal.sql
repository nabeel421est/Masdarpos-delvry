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
ALTER TABLE `store_products` ADD `reorderPoint` int;--> statement-breakpoint
ALTER TABLE `store_products` ADD `stockAlertEnabled` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `store_products` ADD `costPrice` decimal(10,3);--> statement-breakpoint
ALTER TABLE `store_products` ADD `unitLabel` varchar(40);