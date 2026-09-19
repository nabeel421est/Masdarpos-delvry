CREATE TABLE `whatsappInvoiceSendLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoiceNumber` varchar(32) NOT NULL,
	`invoiceUrl` varchar(1024),
	`customerName` varchar(255),
	`customerPhone` varchar(64),
	`messageText` text NOT NULL,
	`channel` enum('direct_link','file_share') NOT NULL,
	`status` enum('initiated','opened','cancelled') NOT NULL DEFAULT 'initiated',
	`sentAt` timestamp NOT NULL DEFAULT (now()),
	`adminId` int,
	CONSTRAINT `whatsappInvoiceSendLogs_id` PRIMARY KEY(`id`)
);
