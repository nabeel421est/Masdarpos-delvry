CREATE TABLE `integration_api_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`keyPrefix` varchar(24) NOT NULL,
	`keyHash` varchar(64) NOT NULL,
	`scopes` text NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`lastUsedAt` timestamp,
	`expiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`revokedAt` timestamp,
	CONSTRAINT `integration_api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_api_keys_keyPrefix_unique` UNIQUE(`keyPrefix`),
	CONSTRAINT `integration_api_keys_keyHash_unique` UNIQUE(`keyHash`)
);
--> statement-breakpoint
CREATE TABLE `integration_api_logs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int,
	`requestId` varchar(64) NOT NULL,
	`method` varchar(10) NOT NULL,
	`route` varchar(180) NOT NULL,
	`scope` varchar(80),
	`statusCode` int NOT NULL,
	`recordsReturned` int NOT NULL DEFAULT 0,
	`errorCode` varchar(80),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `integration_api_logs_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_api_logs_requestId_unique` UNIQUE(`requestId`)
);
--> statement-breakpoint
CREATE INDEX `integration_api_keys_active_idx` ON `integration_api_keys` (`isActive`,`createdAt`);--> statement-breakpoint
CREATE INDEX `integration_api_logs_key_created_idx` ON `integration_api_logs` (`apiKeyId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `integration_api_logs_route_created_idx` ON `integration_api_logs` (`route`,`createdAt`);