ALTER TABLE `customers` ADD `deferredCreditLimit` decimal(12,3) DEFAULT '0.000' NOT NULL;--> statement-breakpoint
ALTER TABLE `posSales` ADD `paymentLinesJson` text;