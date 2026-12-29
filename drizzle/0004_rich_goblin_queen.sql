CREATE TABLE `contacts` (
	`contact_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`name` text NOT NULL,
	`role_title` text NOT NULL,
	`department_or_vendor` text NOT NULL,
	`kind` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`email` text,
	`linked_equipment_ids_json` text,
	`service_agreement_start_iso` text,
	`service_agreement_end_iso` text,
	`notes` text,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `contacts_unit_archived_idx` ON `contacts` (`unit_id`,`is_archived`);--> statement-breakpoint
CREATE TABLE `equipment_metadata` (
	`eq_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`service_vendor` text,
	`technical_spec` text,
	`coverage_status` text,
	`form_code` text,
	`maintenance_policy` text,
	`notes` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`eq_id`) REFERENCES `equipment`(`eq_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `equipment_metadata_unit_idx` ON `equipment_metadata` (`unit_id`);--> statement-breakpoint
CREATE TABLE `knowledge_entries` (
	`doc_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`code` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`error_code` text,
	`equipment_family` text,
	`related_model` text,
	`linked_equipment_ids_json` text,
	`summary` text NOT NULL,
	`symptoms_json` text,
	`possible_causes_json` text,
	`diagnostic_steps_json` text,
	`resolution_instructions_json` text,
	`parts` text,
	`document_references_json` text,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_entries_unit_code_unique` ON `knowledge_entries` (`unit_id`,`code`);--> statement-breakpoint
CREATE INDEX `knowledge_entries_unit_archived_idx` ON `knowledge_entries` (`unit_id`,`is_archived`);--> statement-breakpoint
CREATE TABLE `unit_certificate_settings` (
	`unit_id` text PRIMARY KEY NOT NULL,
	`alert_window_days` integer DEFAULT 45 NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `vendor_certificates` (
	`cert_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`vendor_name` text NOT NULL,
	`contact_id` text,
	`linked_equipment_ids_json` text,
	`certificate_type` text NOT NULL,
	`certificate_number` text NOT NULL,
	`issued_iso` text NOT NULL,
	`expires_iso` text NOT NULL,
	`verification_status` text DEFAULT 'pending_verification' NOT NULL,
	`verified_by_user_id` text,
	`verified_role` text,
	`verified_at` text,
	`notes` text,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`contact_id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`verified_by_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `vendor_certificates_unit_archived_idx` ON `vendor_certificates` (`unit_id`,`is_archived`);