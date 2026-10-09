ALTER TABLE `purchase_orders` ADD `whatsappLastError` text;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `invoiceWhatsappStatus` enum('not_sent','sent','failed','skipped') DEFAULT 'not_sent' NOT NULL;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD `invoiceWhatsappLastError` text;