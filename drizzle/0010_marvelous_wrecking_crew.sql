ALTER TABLE `admins` ADD `role` varchar(20) DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE `admins` ADD `permissions` text;--> statement-breakpoint
ALTER TABLE `drivers` ADD `isSupervisor` boolean DEFAULT false NOT NULL;