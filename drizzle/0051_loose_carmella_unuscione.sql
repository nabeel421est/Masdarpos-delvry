CREATE TABLE `posSaleCancellationAudits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`customerId` int,
	`approvedByAdminId` int NOT NULL,
	`approvedByAdminName` varchar(255) NOT NULL,
	`invoiceJson` text NOT NULL,
	`lineCount` int NOT NULL,
	`subtotal` decimal(12,3) NOT NULL,
	`discountAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`taxAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`totalAmount` decimal(12,3) NOT NULL,
	`cancelledAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `posSaleCancellationAudits_id` PRIMARY KEY(`id`)
);
