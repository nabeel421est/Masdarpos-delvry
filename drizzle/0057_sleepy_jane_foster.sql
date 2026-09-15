ALTER TABLE `subscription_instances` ADD `ownerAdminId` int;--> statement-breakpoint
ALTER TABLE `subscription_instances` ADD `ownerAdminId` int;--> statement-breakpoint
ALTER TABLE `subscription_instances` ADD CONSTRAINT `sub_instances_owner_admin_uidx` UNIQUE(`ownerAdminId`);--> statement-breakpoint
ALTER TABLE `subscription_instances` ADD CONSTRAINT `sub_instances_domain_uidx` UNIQUE(`domain`);
