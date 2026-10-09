ALTER TABLE `purchase_order_items` ADD `purchaseUnitLabel` varchar(40);--> statement-breakpoint
ALTER TABLE `store_products` ADD `purchaseUnitLabel` varchar(40);--> statement-breakpoint
ALTER TABLE `store_products` ADD `reorderQuantity` int;