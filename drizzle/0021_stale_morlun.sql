CREATE TABLE `scheduled_broadcasts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`audience` enum('customers','drivers','all') NOT NULL,
	`title` varchar(100) NOT NULL,
	`body` varchar(300) NOT NULL,
	`scheduledAt` bigint NOT NULL,
	`status` enum('pending','sending','sent','canceled','failed') NOT NULL DEFAULT 'pending',
	`createdByName` varchar(255),
	`sentAt` bigint,
	`successCount` int NOT NULL DEFAULT 0,
	`failedCount` int NOT NULL DEFAULT 0,
	`errorMessage` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `scheduled_broadcasts_id` PRIMARY KEY(`id`)
);
