CREATE TABLE `banner_slides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`audience` enum('driver','customer') NOT NULL,
	`sortOrder` int NOT NULL DEFAULT 0,
	`imageUrl` varchar(800) NOT NULL DEFAULT '',
	`title` varchar(100) NOT NULL DEFAULT '',
	`text` varchar(300) NOT NULL DEFAULT '',
	`linkUrl` varchar(800) NOT NULL DEFAULT '',
	`enabled` int NOT NULL DEFAULT 1,
	`startAt` bigint,
	`endAt` bigint,
	`views` int NOT NULL DEFAULT 0,
	`clicks` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `banner_slides_id` PRIMARY KEY(`id`)
);
