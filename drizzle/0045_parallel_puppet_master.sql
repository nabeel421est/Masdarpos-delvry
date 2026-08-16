CREATE TABLE `driver_delay_whatsapp_alerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`orderNumber` varchar(20) NOT NULL,
	`driverId` int NOT NULL,
	`driverName` varchar(255) NOT NULL,
	`recipientPhone` varchar(30) NOT NULL,
	`message` text NOT NULL,
	`deliveryStatus` enum('sent','failed','skipped') NOT NULL,
	`failureReason` varchar(120),
	`sentByAdminId` int,
	`batchId` varchar(64),
	`isBulk` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `driver_delay_whatsapp_alerts_id` PRIMARY KEY(`id`)
);
