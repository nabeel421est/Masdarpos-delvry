ALTER TABLE `posSales` ADD `offlineId` varchar(80);--> statement-breakpoint
ALTER TABLE `posSales` ADD CONSTRAINT `posSales_offlineId_unique` UNIQUE(`offlineId`);