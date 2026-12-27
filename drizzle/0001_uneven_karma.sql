CREATE UNIQUE INDEX `equipment_categories_unit_category_unique` ON `equipment_categories` (`unit_id`,`category_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `locations_unit_location_unique` ON `locations` (`unit_id`,`location_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_equipment` (
	`eq_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`category_id` text NOT NULL,
	`location_id` text NOT NULL,
	`name` text NOT NULL,
	`family` text NOT NULL,
	`record_kind` text DEFAULT 'individual' NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`manufacturer` text,
	`model` text,
	`serial_number` text,
	`asset_number` text,
	`qr_code` text,
	`status` text DEFAULT 'active' NOT NULL,
	`is_unscheduled` integer DEFAULT true NOT NULL,
	`unscheduled_reason` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`unit_id`,`category_id`) REFERENCES `equipment_categories`(`unit_id`,`category_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`unit_id`,`location_id`) REFERENCES `locations`(`unit_id`,`location_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_equipment`("eq_id", "unit_id", "category_id", "location_id", "name", "family", "record_kind", "quantity", "manufacturer", "model", "serial_number", "asset_number", "qr_code", "status", "is_unscheduled", "unscheduled_reason", "is_active", "created_at", "updated_at") SELECT "eq_id", "unit_id", "category_id", "location_id", "name", "family", "record_kind", "quantity", "manufacturer", "model", "serial_number", "asset_number", "qr_code", "status", "is_unscheduled", "unscheduled_reason", "is_active", "created_at", "updated_at" FROM `equipment`;--> statement-breakpoint
DROP TABLE `equipment`;--> statement-breakpoint
ALTER TABLE `__new_equipment` RENAME TO `equipment`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_unit_qr_unique` ON `equipment` (`unit_id`,`qr_code`);--> statement-breakpoint
CREATE INDEX `equipment_unit_idx` ON `equipment` (`unit_id`);--> statement-breakpoint
CREATE INDEX `equipment_category_idx` ON `equipment` (`category_id`);--> statement-breakpoint
CREATE INDEX `equipment_location_idx` ON `equipment` (`location_id`);--> statement-breakpoint
CREATE INDEX `equipment_status_idx` ON `equipment` (`status`);