CREATE TABLE `reward_ledger` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`points` int NOT NULL,
	`entryType` enum('earned','redeemed','adjustment','expired') NOT NULL,
	`referenceKey` varchar(120) NOT NULL,
	`referenceLabel` varchar(180),
	`amount` decimal(12,3),
	`note` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reward_ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `reward_ledger_referenceKey_unique` UNIQUE(`referenceKey`)
);
--> statement-breakpoint
CREATE TABLE `reward_programs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`earningType` enum('fixed','percent') NOT NULL DEFAULT 'fixed',
	`earningValue` decimal(10,3) NOT NULL DEFAULT '1.000',
	`minimumSpend` decimal(10,3) NOT NULL DEFAULT '0.000',
	`rewardThreshold` int NOT NULL DEFAULT 100,
	`rewardType` enum('coupon','fixed_discount','percent_discount','product_discount') NOT NULL DEFAULT 'coupon',
	`rewardValue` decimal(10,3) NOT NULL DEFAULT '0.000',
	`rewardProductId` int,
	`rewardCouponCode` varchar(80),
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reward_programs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reward_redemptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`programId` int NOT NULL,
	`points` int NOT NULL,
	`rewardType` enum('coupon','fixed_discount','percent_discount','product_discount') NOT NULL,
	`rewardValue` decimal(10,3) NOT NULL,
	`productId` int,
	`couponCode` varchar(80),
	`status` enum('available','used','cancelled') NOT NULL DEFAULT 'available',
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reward_redemptions_id` PRIMARY KEY(`id`)
);
