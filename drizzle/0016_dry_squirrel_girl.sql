CREATE TABLE `notification_preferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userType` enum('admin','driver') NOT NULL,
	`userId` int NOT NULL,
	`orderEnabled` int NOT NULL DEFAULT 1,
	`messageEnabled` int NOT NULL DEFAULT 1,
	`instructionEnabled` int NOT NULL DEFAULT 1,
	`generalEnabled` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`)
);
