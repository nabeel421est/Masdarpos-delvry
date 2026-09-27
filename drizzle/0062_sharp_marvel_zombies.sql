ALTER TABLE `posSales` ADD `deferredPaidAmount` decimal(12,3) DEFAULT '0.000' NOT NULL;--> statement-breakpoint
ALTER TABLE `posSales` ADD `returnedAt` timestamp;--> statement-breakpoint
ALTER TABLE `posSales` ADD `returnedByAdminId` int;--> statement-breakpoint
ALTER TABLE `posSales` ADD `returnNote` varchar(500);