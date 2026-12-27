CREATE TABLE `user_identities` (
	`identity_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`issuer` text NOT NULL,
	`subject` text NOT NULL,
	`mapped_by_user_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mapped_by_user_id`) REFERENCES `users`(`user_id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_identities_issuer_subject_unique` ON `user_identities` (`issuer`,`subject`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_identities_provider_issuer_subject_unique` ON `user_identities` (`provider_id`,`issuer`,`subject`);--> statement-breakpoint
CREATE INDEX `user_identities_user_idx` ON `user_identities` (`user_id`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `identity_provider_id` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `identity_issuer` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `provider_session_hash` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `revocation_reason` text;--> statement-breakpoint
CREATE INDEX `sessions_provider_session_idx` ON `sessions` (`provider_session_hash`);