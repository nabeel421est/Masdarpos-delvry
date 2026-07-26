CREATE TABLE `branches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`address` text NOT NULL,
	`lat` decimal(10,7),
	`lng` decimal(10,7),
	`phone` varchar(20),
	`isMain` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `branches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `driver_location_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`driverId` int NOT NULL,
	`lat` decimal(10,7) NOT NULL,
	`lng` decimal(10,7) NOT NULL,
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `driver_location_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orderReassignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`fromDriverId` int,
	`toDriverId` int NOT NULL,
	`reassignedBy` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orderReassignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `drivers` ADD `isAvailable` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `drivers` ADD `country` varchar(100);--> statement-breakpoint
ALTER TABLE `drivers` ADD `city` varchar(100);--> statement-breakpoint
ALTER TABLE `drivers` ADD `branchId` int;