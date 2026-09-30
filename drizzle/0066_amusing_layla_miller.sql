CREATE TABLE `reward_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`minEarnedPoints` int NOT NULL DEFAULT 0,
	`color` varchar(20) NOT NULL DEFAULT 'slate',
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_tiers_id` PRIMARY KEY(`id`)
);
