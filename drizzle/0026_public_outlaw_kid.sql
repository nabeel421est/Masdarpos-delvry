ALTER TABLE `store_products` ADD `saleEndsAt` timestamp;--> statement-breakpoint
ALTER TABLE `store_products` ADD `stockQuantity` int;--> statement-breakpoint
ALTER TABLE `store_products` ADD `outOfStockBehavior` enum('badge','hide') DEFAULT 'badge' NOT NULL;