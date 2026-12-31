CREATE TABLE `technical_documents` (
	`doc_id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`reference_code` text,
	`version` text NOT NULL,
	`document_date_iso` text NOT NULL,
	`description` text,
	`linked_equipment_ids_json` text,
	`contact_id` text,
	`supplier_name` text,
	`external_url` text,
	`storage_provider` text DEFAULT 'none' NOT NULL,
	`storage_object_key` text,
	`file_name` text,
	`mime_type` text,
	`file_size_bytes` integer,
	`is_archived` integer DEFAULT false NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`unit_id`) REFERENCES `units`(`unit_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`contact_id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `technical_documents_unit_archived_idx` ON `technical_documents` (`unit_id`,`is_archived`);