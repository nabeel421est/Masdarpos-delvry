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
ALTER TABLE `store_products` ADD `rawMaterialWarehouse` varchar(100);