CREATE TABLE `reward_earning_tiers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`minAmount` decimal(12,3) NOT NULL DEFAULT '0.000',
	`pointsMultiplier` decimal(10,3) NOT NULL DEFAULT '1.000',
	`sortOrder` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_earning_tiers_id` PRIMARY KEY(`id`)
);
