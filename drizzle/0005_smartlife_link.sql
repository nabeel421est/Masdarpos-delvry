CREATE TABLE `smartlife_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('product','customer') NOT NULL,
	`localId` int NOT NULL,
	`remoteId` varchar(32) NOT NULL,
	`remoteCode` varchar(128),
	`remoteUnit` varchar(32),
	CONSTRAINT `smartlife_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `smartlife_links_local_unique` UNIQUE(`kind`,`localId`)
);
--> statement-breakpoint
CREATE TABLE `smartlife_outbox` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('sale','return','payment') NOT NULL,
	`refKey` varchar(64) NOT NULL,
	`saleId` int,
	`customerId` int,
	`reference` varchar(64) NOT NULL,
	`amount` decimal(12,3) NOT NULL,
	`payloadJson` text NOT NULL,
	`status` enum('pending','sending','sent','failed','skipped') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`nextAttemptAt` bigint NOT NULL DEFAULT 0,
	`claimedAt` bigint NOT NULL DEFAULT 0,
	`sentAt` bigint,
	`remoteId` varchar(32),
	`lastError` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `smartlife_outbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `smartlife_outbox_refKey_unique` UNIQUE(`refKey`)
);
--> statement-breakpoint
CREATE TABLE `smartlife_sales` (
	`remoteId` varchar(32) NOT NULL,
	`referenceNo` varchar(64),
	`saleDate` varchar(19) NOT NULL,
	`customerRemoteId` varchar(32),
	`customerName` varchar(255),
	`total` decimal(14,3) NOT NULL,
	`paid` decimal(14,3) NOT NULL DEFAULT '0.000',
	`saleStatus` varchar(32),
	`paymentStatus` varchar(32),
	`itemsJson` text NOT NULL,
	`fromMasdar` boolean NOT NULL DEFAULT false,
	CONSTRAINT `smartlife_sales_remoteId` PRIMARY KEY(`remoteId`)
);
--> statement-breakpoint
CREATE INDEX `smartlife_links_remote_idx` ON `smartlife_links` (`kind`,`remoteId`);--> statement-breakpoint
CREATE INDEX `smartlife_outbox_status_idx` ON `smartlife_outbox` (`status`,`nextAttemptAt`);--> statement-breakpoint
CREATE INDEX `smartlife_outbox_sale_idx` ON `smartlife_outbox` (`saleId`);--> statement-breakpoint
CREATE INDEX `smartlife_sales_date_idx` ON `smartlife_sales` (`saleDate`);