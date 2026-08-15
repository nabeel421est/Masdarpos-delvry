CREATE TABLE `customerAccountEntries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`posSaleId` int,
	`entryType` enum('deferred_sale','payment','adjustment') NOT NULL,
	`debitAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`creditAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`balanceAfter` decimal(12,3) NOT NULL,
	`note` varchar(500),
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customerAccountEntries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posSaleDrafts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`cashierAdminId` int NOT NULL,
	`customerId` int,
	`draftJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posSaleDrafts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `posSales` ADD `invoiceNumber` varchar(32);--> statement-breakpoint
UPDATE `posSales` SET `invoiceNumber` = CONCAT('POS-', LPAD(`id`, 12, '0')) WHERE `invoiceNumber` IS NULL;--> statement-breakpoint
ALTER TABLE `posSales` MODIFY `invoiceNumber` varchar(32) NOT NULL;--> statement-breakpoint
ALTER TABLE `posSales` ADD `invoicePdfUrl` varchar(1024);--> statement-breakpoint
ALTER TABLE `posSales` ADD `invoiceSentAt` timestamp;--> statement-breakpoint
ALTER TABLE `posSales` ADD `thermalPrintedAt` timestamp;--> statement-breakpoint
ALTER TABLE `posSales` ADD CONSTRAINT `posSales_invoiceNumber_unique` UNIQUE(`invoiceNumber`);
