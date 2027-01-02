ALTER TABLE `branches` ADD `code` varchar(20);--> statement-breakpoint
ALTER TABLE `branches` ADD `email` varchar(150);--> statement-breakpoint
ALTER TABLE `branches` ADD `commercialRegistration` varchar(40);--> statement-breakpoint
ALTER TABLE `branches` ADD `isActive` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `branches` ADD `canSell` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `branches` ADD `isPos` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `branches` ADD `displayOrder` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `branches` ADD `details` text;