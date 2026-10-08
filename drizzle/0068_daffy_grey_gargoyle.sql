ALTER TABLE `purchase_orders` MODIFY COLUMN `status` enum('draft','sent','confirmed','partially_received','received','cancelled') NOT NULL DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `supplierPhone` varchar(40);--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `source` enum('manual','low_stock') DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `whatsappStatus` enum('not_sent','sent','failed','skipped') DEFAULT 'not_sent' NOT NULL;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `sentAt` timestamp;