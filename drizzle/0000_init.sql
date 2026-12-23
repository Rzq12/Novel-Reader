CREATE TABLE `chapters` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`number` integer NOT NULL,
	`title_src` text NOT NULL,
	`title_id` text,
	`url` text NOT NULL,
	`paragraphs_src` text,
	`paragraphs_id` text,
	`model` text,
	`fetch_error` text,
	`translate_error` text,
	`translated_at` integer,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chapters_novel_number` ON `chapters` (`novel_id`,`number`);--> statement-breakpoint
CREATE TABLE `daily_usage` (
	`date` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `glossary_terms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`source` text NOT NULL,
	`target` text NOT NULL,
	`kind` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`locked` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `glossary_novel_source` ON `glossary_terms` (`novel_id`,lower("source"));--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`lane` text NOT NULL,
	`target_id` integer NOT NULL,
	`payload` text,
	`priority` integer NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`run_after` integer DEFAULT 0 NOT NULL,
	`quota_date` text,
	`error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_active` ON `jobs` (`type`,`target_id`) WHERE status in ('queued', 'running');--> statement-breakpoint
CREATE INDEX `jobs_claim` ON `jobs` (`lane`,`status`,`priority`);--> statement-breakpoint
CREATE TABLE `lane_state` (
	`lane` text PRIMARY KEY NOT NULL,
	`paused_until` integer DEFAULT 0 NOT NULL,
	`needs_action` integer DEFAULT false NOT NULL,
	`notice` text,
	`last_request_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ip` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_at` ON `login_attempts` (`at`);--> statement-breakpoint
CREATE TABLE `model_test_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`test_id` integer NOT NULL,
	`model` text NOT NULL,
	`title` text,
	`paragraphs` text,
	`error` text,
	`duration_ms` integer,
	FOREIGN KEY (`test_id`) REFERENCES `model_tests`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `model_test_model` ON `model_test_results` (`test_id`,`model`);--> statement-breakpoint
CREATE TABLE `model_tests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chapter_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `novels` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`synopsis` text NOT NULL,
	`source_type` text NOT NULL,
	`source_url` text NOT NULL,
	`hue` text NOT NULL,
	`notice` text,
	`last_checked_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `novels_source_url_unique` ON `novels` (`source_url`);--> statement-breakpoint
CREATE TABLE `reading_progress` (
	`novel_id` integer PRIMARY KEY NOT NULL,
	`chapter_id` integer NOT NULL,
	`paragraph` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
