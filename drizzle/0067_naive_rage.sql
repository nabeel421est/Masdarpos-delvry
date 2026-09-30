ALTER TABLE `reward_tiers` ADD `benefitDescription` varchar(240);--> statement-breakpoint
ALTER TABLE `reward_tiers` ADD `discountType` enum('none','fixed','percent') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `reward_tiers` ADD `discountValue` decimal(10,3) DEFAULT '0.000' NOT NULL;