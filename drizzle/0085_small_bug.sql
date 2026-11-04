CREATE TABLE `mcp_write_requests` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`apiKeyId` int NOT NULL,
	`requestId` varchar(64) NOT NULL,
	`operation` varchar(80) NOT NULL,
	`scope` varchar(80) NOT NULL,
	`payload` text NOT NULL,
	`status` enum('pending','approved','rejected','expired') NOT NULL DEFAULT 'pending',
	`reviewedByAdminId` int,
	`reviewNote` varchar(500),
	`result` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`reviewedAt` timestamp,
	`expiresAt` timestamp NOT NULL,
	CONSTRAINT `mcp_write_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `mcp_write_requests_requestId_unique` UNIQUE(`requestId`)
);
--> statement-breakpoint
CREATE INDEX `mcp_write_requests_status_created_idx` ON `mcp_write_requests` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `mcp_write_requests_key_created_idx` ON `mcp_write_requests` (`apiKeyId`,`createdAt`);