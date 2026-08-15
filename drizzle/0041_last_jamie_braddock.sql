ALTER TABLE `admins` ADD `posShiftApprovalBranchIds` text;--> statement-breakpoint
ALTER TABLE `posCashRegisterShifts` ADD `archivedAt` timestamp;--> statement-breakpoint
ALTER TABLE `posCashRegisterShifts` ADD `archivedByAdminId` int;