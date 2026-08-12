ALTER TABLE `store_products` ADD `nameEn` varchar(200);--> statement-breakpoint
ALTER TABLE `store_products` ADD `productCode` varchar(100);--> statement-breakpoint
ALTER TABLE `store_products` ADD `productType` enum('standard','bundle','manufactured','digital','service') DEFAULT 'standard' NOT NULL;