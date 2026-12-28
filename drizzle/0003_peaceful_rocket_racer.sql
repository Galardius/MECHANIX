CREATE TABLE `alert_reads` (
	`alert_id` text NOT NULL,
	`user_id` text NOT NULL,
	`read_at` text NOT NULL,
	PRIMARY KEY(`alert_id`, `user_id`),
	FOREIGN KEY (`alert_id`) REFERENCES `operational_alerts`(`alert_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `alert_reads_user_idx` ON `alert_reads` (`user_id`);--> statement-breakpoint
CREATE TABLE `corrective_action_history` (
	`history_id` text PRIMARY KEY NOT NULL,
	`action_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_role` text NOT NULL,
	`action_label` text NOT NULL,
	`note` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`action_id`) REFERENCES `corrective_actions`(`action_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `corrective_action_history_action_idx` ON `corrective_action_history` (`action_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `corrective_actions` (
	`action_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`eq_id` text NOT NULL,
	`source_inspection_id` text,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`severity` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`due_iso` text NOT NULL,
	`reported_by_user_id` text NOT NULL,
	`assignee_name` text NOT NULL,
	`resolution_notes` text,
	`closed_by_user_id` text,
	`closed_at` text,
	`linked_alert_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_inspection_id`) REFERENCES `signed_inspections`(`inspection_id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reported_by_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`closed_by_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `corrective_actions_unit_status_idx` ON `corrective_actions` (`unit_id`,`status`);--> statement-breakpoint
CREATE INDEX `corrective_actions_unit_eq_idx` ON `corrective_actions` (`unit_id`,`eq_id`);--> statement-breakpoint
CREATE INDEX `corrective_actions_source_insp_idx` ON `corrective_actions` (`source_inspection_id`);--> statement-breakpoint
CREATE TABLE `inspection_templates` (
	`template_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`title` text NOT NULL,
	`model` text NOT NULL,
	`equipment_family` text,
	`version` integer DEFAULT 1 NOT NULL,
	`items_json` text NOT NULL,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `inspection_templates_unit_idx` ON `inspection_templates` (`unit_id`);--> statement-breakpoint
CREATE INDEX `inspection_templates_unit_archived_idx` ON `inspection_templates` (`unit_id`,`is_archived`);--> statement-breakpoint
CREATE TABLE `maintenance_schedules` (
	`sched_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`eq_id` text NOT NULL,
	`title` text NOT NULL,
	`frequency` text NOT NULL,
	`policy` text DEFAULT 'fixed_calendar' NOT NULL,
	`is_external_vendor` integer DEFAULT false NOT NULL,
	`anchor_iso` text NOT NULL,
	`next_due_iso` text NOT NULL,
	`last_completed_iso` text,
	`template_note` text,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `maintenance_schedules_unit_eq_archived_idx` ON `maintenance_schedules` (`unit_id`,`eq_id`,`is_archived`);--> statement-breakpoint
CREATE INDEX `maintenance_schedules_unit_due_idx` ON `maintenance_schedules` (`unit_id`,`next_due_iso`);--> statement-breakpoint
CREATE TABLE `operational_alerts` (
	`alert_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`severity` text NOT NULL,
	`title` text NOT NULL,
	`detail` text NOT NULL,
	`target_route` text NOT NULL,
	`eq_id` text,
	`source_action_id` text,
	`is_resolved` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_action_id`) REFERENCES `corrective_actions`(`action_id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `operational_alerts_unit_resolved_idx` ON `operational_alerts` (`unit_id`,`is_resolved`,`created_at`);--> statement-breakpoint
CREATE INDEX `operational_alerts_source_action_idx` ON `operational_alerts` (`source_action_id`);--> statement-breakpoint
CREATE TABLE `return_to_service_logs` (
	`rts_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`eq_id` text NOT NULL,
	`previous_status` text NOT NULL,
	`new_status` text DEFAULT 'active' NOT NULL,
	`authorized_by_user_id` text NOT NULL,
	`authorized_role` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`authorized_by_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `return_to_service_logs_unit_created_idx` ON `return_to_service_logs` (`unit_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `return_to_service_logs_unit_eq_idx` ON `return_to_service_logs` (`unit_id`,`eq_id`);--> statement-breakpoint
CREATE TABLE `signed_inspections` (
	`inspection_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`eq_id` text NOT NULL,
	`template_id` text NOT NULL,
	`sched_id` text,
	`template_title_snapshot` text NOT NULL,
	`template_version` integer NOT NULL,
	`inspection_date` text NOT NULL,
	`technician_user_id` text NOT NULL,
	`signature_name` text NOT NULL,
	`result` text NOT NULL,
	`signature_status` text DEFAULT 'signed_and_filed' NOT NULL,
	`failed_items_count` integer DEFAULT 0 NOT NULL,
	`items_snapshot_json` text NOT NULL,
	`general_notes` text,
	`signed_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`template_id`) REFERENCES `inspection_templates`(`template_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`sched_id`) REFERENCES `maintenance_schedules`(`sched_id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`technician_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `signed_inspections_unit_signed_idx` ON `signed_inspections` (`unit_id`,`signed_at`);--> statement-breakpoint
CREATE INDEX `signed_inspections_unit_eq_idx` ON `signed_inspections` (`unit_id`,`eq_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_unit_serial_unique` ON `equipment` (`unit_id`,`serial_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_unit_asset_unique` ON `equipment` (`unit_id`,`asset_number`);