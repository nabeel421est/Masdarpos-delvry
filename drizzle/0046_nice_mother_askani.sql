CREATE TABLE `whatsapp_message_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`content` text NOT NULL,
	`category` enum('late_delivery','reminder','general') NOT NULL DEFAULT 'general',
	`isActive` boolean NOT NULL DEFAULT true,
	`createdByAdminId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `whatsapp_message_templates_id` PRIMARY KEY(`id`)
);
