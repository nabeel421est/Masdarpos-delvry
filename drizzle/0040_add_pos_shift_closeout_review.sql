ALTER TABLE `posCashRegisterShifts` ADD `approvalStatus` enum('not_required','pending','approved','rejected') DEFAULT 'not_required' NOT NULL;--> statement-breakpoint
ALTER TABLE `posCashRegisterShifts` ADD `reviewedByAdminId` int;--> statement-breakpoint
ALTER TABLE `posCashRegisterShifts` ADD `reviewedAt` timestamp;--> statement-breakpoint
ALTER TABLE `posCashRegisterShifts` ADD `reviewNote` varchar(500);