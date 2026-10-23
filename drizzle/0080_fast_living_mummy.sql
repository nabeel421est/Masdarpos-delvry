CREATE TABLE `trial_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(180) NOT NULL,
	`phone` varchar(30) NOT NULL,
	`email` varchar(320),
	`company` varchar(180),
	`preferredContact` enum('phone','whatsapp','email') NOT NULL DEFAULT 'whatsapp',
	`message` text,
	`status` enum('new','contacted','qualified','closed') NOT NULL DEFAULT 'new',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `trial_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `trial_requests_status_created_idx` ON `trial_requests` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `trial_requests_phone_idx` ON `trial_requests` (`phone`);