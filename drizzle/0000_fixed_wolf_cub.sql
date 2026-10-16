CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` integer NOT NULL,
	`problem` text NOT NULL,
	`difficulty` text NOT NULL,
	`result` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`party_id` integer NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`handle` text NOT NULL,
	`initials` text NOT NULL,
	`color` text NOT NULL,
	`is_owner` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `parties` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`weekly_goal` integer NOT NULL,
	`deadline` text NOT NULL,
	`reward` text NOT NULL,
	`consequence` text NOT NULL,
	`leetcode_handle` text DEFAULT '' NOT NULL
);
