ALTER TABLE `customers` ADD `hasDeferredAccount` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `customers` ADD `deferredBalance` decimal(10,3) DEFAULT '0.000' NOT NULL;