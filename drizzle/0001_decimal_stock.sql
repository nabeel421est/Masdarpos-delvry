ALTER TABLE `inventory_movements` MODIFY COLUMN `quantity` decimal(14,3) NOT NULL;--> statement-breakpoint
ALTER TABLE `inventory_movements` MODIFY COLUMN `quantityBefore` decimal(14,3) NOT NULL;--> statement-breakpoint
ALTER TABLE `inventory_movements` MODIFY COLUMN `quantityAfter` decimal(14,3) NOT NULL;--> statement-breakpoint
ALTER TABLE `store_products` MODIFY COLUMN `stockQuantity` decimal(14,3);