CREATE TABLE `erp_records` (
	`id` int AUTO_INCREMENT NOT NULL,
	`section` varchar(60) NOT NULL,
	`reference` varchar(60) NOT NULL,
	`title` varchar(255) NOT NULL DEFAULT '',
	`status` varchar(40),
	`recordDate` date,
	`amount` decimal(14,3),
	`data` text NOT NULL,
	`appliedAt` timestamp,
	`createdByAdminId` int,
	`updatedByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `erp_records_id` PRIMARY KEY(`id`),
	CONSTRAINT `erp_records_section_reference` UNIQUE(`section`,`reference`)
);
--> statement-breakpoint
CREATE INDEX `erp_records_section_date` ON `erp_records` (`section`,`recordDate`);