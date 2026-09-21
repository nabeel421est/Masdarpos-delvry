CREATE TABLE `tax_declarations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taxType` enum('vat','excise') NOT NULL,
	`periodStart` timestamp NOT NULL,
	`periodEnd` timestamp NOT NULL,
	`outputTax` decimal(12,3) NOT NULL,
	`inputTax` decimal(12,3) NOT NULL,
	`netTax` decimal(12,3) NOT NULL,
	`status` enum('draft','submitted','accepted','rejected') NOT NULL DEFAULT 'draft',
	`reference` varchar(160),
	`submittedAt` timestamp,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tax_declarations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tax_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taxType` enum('vat','excise') NOT NULL,
	`periodStart` timestamp NOT NULL,
	`periodEnd` timestamp NOT NULL,
	`amount` decimal(12,3) NOT NULL,
	`status` enum('paid','unpaid') NOT NULL DEFAULT 'unpaid',
	`paymentReference` varchar(160),
	`paidAt` timestamp,
	`notes` varchar(500),
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `tax_payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tax_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`legalName` varchar(255),
	`taxRegistrationNumber` varchar(100),
	`currency` varchar(3) NOT NULL DEFAULT 'BHD',
	`vatEnabled` boolean NOT NULL DEFAULT false,
	`vatRate` decimal(6,3) NOT NULL DEFAULT '10.000',
	`vatPricesInclusive` boolean NOT NULL DEFAULT true,
	`vatFilingFrequency` enum('monthly','quarterly','yearly') NOT NULL DEFAULT 'quarterly',
	`exciseEnabled` boolean NOT NULL DEFAULT false,
	`exciseRate` decimal(6,3) NOT NULL DEFAULT '0.000',
	`excisePricesInclusive` boolean NOT NULL DEFAULT true,
	`updatedByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tax_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `tax_declarations_period_idx` ON `tax_declarations` (`taxType`,`periodStart`,`periodEnd`);--> statement-breakpoint
CREATE INDEX `tax_payments_period_idx` ON `tax_payments` (`taxType`,`periodStart`,`periodEnd`);