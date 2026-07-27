CREATE TABLE `push_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` varchar(1000) NOT NULL,
	`kind` enum('order','message','instruction','general') NOT NULL DEFAULT 'general',
	`targetType` enum('user','all_admins','all_drivers','all_customers','broadcast_all') NOT NULL,
	`targetUserType` enum('admin','driver','customer'),
	`targetUserId` int,
	`recipientCount` int NOT NULL DEFAULT 0,
	`sentCount` int NOT NULL DEFAULT 0,
	`failedCount` int NOT NULL DEFAULT 0,
	`recipientsSummary` varchar(2000),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `push_logs_id` PRIMARY KEY(`id`)
);
