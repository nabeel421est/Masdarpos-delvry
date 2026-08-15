CREATE TABLE `posCashRegisterShifts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`openedByAdminId` int NOT NULL,
	`openingBalance` decimal(12,3) NOT NULL,
	`openedAt` timestamp NOT NULL DEFAULT (now()),
	`status` enum('open','closed') NOT NULL DEFAULT 'open',
	`closedByAdminId` int,
	`closingBalance` decimal(12,3),
	`closedAt` timestamp,
	`closingNote` varchar(500),
	CONSTRAINT `posCashRegisterShifts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `posTerminalSettingsAudit` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`adminId` int NOT NULL,
	`adminName` varchar(255) NOT NULL,
	`previousSettingsJson` text,
	`nextSettingsJson` text NOT NULL,
	`changedFieldsJson` text NOT NULL,
	`changedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `posTerminalSettingsAudit_id` PRIMARY KEY(`id`)
);
