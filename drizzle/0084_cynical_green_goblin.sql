CREATE TABLE `integration_idempotency_keys` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int NOT NULL,
	`operation` varchar(80) NOT NULL,
	`idempotencyKey` varchar(200) NOT NULL,
	`requestHash` varchar(64) NOT NULL,
	`status` enum('processing','completed','failed') NOT NULL DEFAULT 'processing',
	`responseStatus` int,
	`responseJson` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	`expiresAt` timestamp NOT NULL,
	CONSTRAINT `integration_idempotency_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_idempotency_key_operation_unique` UNIQUE(`apiKeyId`,`operation`,`idempotencyKey`)
);
--> statement-breakpoint
CREATE INDEX `integration_idempotency_expiry_idx` ON `integration_idempotency_keys` (`expiresAt`);