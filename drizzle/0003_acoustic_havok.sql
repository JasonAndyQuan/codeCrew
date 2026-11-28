ALTER TABLE `members` ADD `user_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `members` ADD `membership_status` text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_members_user_id_unique` ON `members` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_members_party_email_unique` ON `members` (`party_id`,`email`);--> statement-breakpoint
ALTER TABLE `parties` ADD `owner_user_id` text REFERENCES users(id);--> statement-breakpoint
CREATE INDEX `idx_parties_owner_user_id` ON `parties` (`owner_user_id`);