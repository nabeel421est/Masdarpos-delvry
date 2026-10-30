CREATE TABLE `smart_alert_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`alertKey` varchar(80) NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`status` enum('active','in_progress','resolved','dismissed') NOT NULL DEFAULT 'active',
	`detectedAt` timestamp NOT NULL DEFAULT (now()),
	`actionAt` timestamp,
	`resolvedAt` timestamp,
	`actionType` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `smart_alert_history_id` PRIMARY KEY(`id`),
	CONSTRAINT `smart_alert_history_alertKey_unique` UNIQUE(`alertKey`)
);
