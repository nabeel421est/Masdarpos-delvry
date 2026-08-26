CREATE TABLE `customerAdminProfileAudits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`adminId` int NOT NULL,
	`adminName` varchar(255) NOT NULL,
	`previousProfileJson` text,
	`nextProfileJson` text NOT NULL,
	`changedFieldsJson` text NOT NULL,
	`changedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customerAdminProfileAudits_id` PRIMARY KEY(`id`)
);
