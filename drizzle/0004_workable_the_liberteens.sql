ALTER TABLE `customers` ADD `country` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `city` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `flat` varchar(50);--> statement-breakpoint
ALTER TABLE `customers` ADD `building` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `road` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `block` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `area` varchar(100);--> statement-breakpoint
ALTER TABLE `customers` ADD `locationLat` decimal(10,7);--> statement-breakpoint
ALTER TABLE `customers` ADD `locationLng` decimal(10,7);--> statement-breakpoint
ALTER TABLE `orders` ADD `invoiceNumber` varchar(100);--> statement-breakpoint
ALTER TABLE `orders` ADD `paymentMethod` enum('deferred','card','benefit','cash');