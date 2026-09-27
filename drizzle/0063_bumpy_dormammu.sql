ALTER TABLE `posSales` ADD `returnStatus` enum('none','partial','full') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `posSales` ADD `returnedItemsJson` text;