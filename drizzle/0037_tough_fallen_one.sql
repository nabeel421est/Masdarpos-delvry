CREATE TABLE `posTerminalSettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`terminalId` int NOT NULL,
	`settingsJson` text NOT NULL,
	`updatedByAdminId` int,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posTerminalSettings_id` PRIMARY KEY(`id`),
	CONSTRAINT `posTerminalSettings_terminalId_unique` UNIQUE(`terminalId`)
);
--> statement-breakpoint
CREATE TABLE `posTerminals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(150) NOT NULL,
	`nameEn` varchar(150),
	`branchId` int,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `posTerminals_id` PRIMARY KEY(`id`),
	CONSTRAINT `posTerminals_code_unique` UNIQUE(`code`)
);
