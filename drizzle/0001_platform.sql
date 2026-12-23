CREATE TABLE `chapter_bookmarks` (
	`user_id` integer NOT NULL,
	`chapter_id` integer NOT NULL,
	`paragraph` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `chapter_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chapter_pages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chapter_id` integer NOT NULL,
	`position` integer NOT NULL,
	`image_id` integer NOT NULL,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`image_id`) REFERENCES `images`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chapter_pages_position` ON `chapter_pages` (`chapter_id`,`position`);--> statement-breakpoint
CREATE INDEX `chapter_pages_image` ON `chapter_pages` (`image_id`);--> statement-breakpoint
CREATE TABLE `content_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`base_url` text,
	`automatic` integer DEFAULT false NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`terms` text DEFAULT '' NOT NULL,
	`reviewed_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `content_sources_slug_unique` ON `content_sources` (`slug`);--> statement-breakpoint
CREATE TABLE `genres` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `genres_slug_unique` ON `genres` (`slug`);--> statement-breakpoint
CREATE TABLE `images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`hash` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`origin` text DEFAULT '' NOT NULL,
	`license` text DEFAULT '' NOT NULL,
	`uploaded_by` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `images_hash_unique` ON `images` (`hash`);--> statement-breakpoint
CREATE TABLE `import_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`source_id` integer,
	`external_id` text,
	`url` text,
	`label` text NOT NULL,
	`status` text DEFAULT 'antre' NOT NULL,
	`done` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`draft` text,
	`error` text,
	`novel_id` integer,
	`chapter_id` integer,
	`created_by` integer,
	`reviewed_by` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `content_sources`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `import_jobs_recent` ON `import_jobs` (`status`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `import_jobs_open` ON `import_jobs` (`source_id`,`external_id`) WHERE kind = 'metadata' and status in ('antre', 'berjalan', 'tinjau');--> statement-breakpoint
CREATE TABLE `import_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`import_id` integer NOT NULL,
	`level` text NOT NULL,
	`message` text NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`import_id`) REFERENCES `import_jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `import_logs_import` ON `import_logs` (`import_id`);--> statement-breakpoint
CREATE TABLE `novel_bookmarks` (
	`user_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `novel_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `novel_bookmarks_novel` ON `novel_bookmarks` (`novel_id`);--> statement-breakpoint
CREATE TABLE `novel_genres` (
	`novel_id` integer NOT NULL,
	`genre_id` integer NOT NULL,
	PRIMARY KEY(`novel_id`, `genre_id`),
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`genre_id`) REFERENCES `genres`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `novel_genres_genre` ON `novel_genres` (`genre_id`);--> statement-breakpoint
CREATE TABLE `novel_people` (
	`novel_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`novel_id`, `person_id`, `role`),
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `novel_people_person` ON `novel_people` (`person_id`);--> statement-breakpoint
CREATE TABLE `novel_tags` (
	`novel_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`novel_id`, `tag_id`),
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `novel_tags_tag` ON `novel_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `people` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `people_slug_unique` ON `people` (`slug`);--> statement-breakpoint
CREATE TABLE `reading_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	`chapter_id` integer NOT NULL,
	`day` text NOT NULL,
	`opened_at` integer NOT NULL,
	`last_at` integer NOT NULL,
	`seconds` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reading_history_day` ON `reading_history` (`user_id`,`chapter_id`,`day`);--> statement-breakpoint
CREATE INDEX `reading_history_recent` ON `reading_history` (`user_id`,`last_at`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_slug_unique` ON `tags` (`slug`);--> statement-breakpoint
CREATE TABLE `translations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chapter_id` integer NOT NULL,
	`version` integer NOT NULL,
	`language` text DEFAULT 'id' NOT NULL,
	`title` text NOT NULL,
	`paragraphs` text NOT NULL,
	`provider` text NOT NULL,
	`model` text,
	`state` text DEFAULT 'tinjau' NOT NULL,
	`quality` text NOT NULL,
	`reviewed_by` integer,
	`reviewed_at` integer,
	`review_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `translations_version` ON `translations` (`chapter_id`,`version`);--> statement-breakpoint
CREATE INDEX `translations_state` ON `translations` (`state`);--> statement-breakpoint
CREATE TABLE `user_preferences` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`email` text,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'pembaca' NOT NULL,
	`password_hash` text,
	`disabled_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email` ON `users` (`email`);--> statement-breakpoint
INSERT INTO `users` (`id`, `username`, `display_name`, `role`, `password_hash`, `created_at`)
SELECT 1, 'admin', 'Pemilik', 'admin', (SELECT `value` FROM `settings` WHERE `key` = 'adminPasswordHash'), unixepoch() * 1000;
--> statement-breakpoint
INSERT INTO `content_sources` (`id`, `slug`, `name`, `base_url`, `automatic`, `terms`, `reviewed_at`, `created_at`) VALUES
(1, 'hangulplanet', 'HangulPlanet', 'https://hangulplanet.com', true, 'Diperiksa 23 Desember 2026. Tidak ditemukan API publik, lisensi, maupun halaman ketentuan. robots.txt mengizinkan halaman novel, tetapi itu bukan izin menyalin isi. Yang boleh diambil otomatis hanya metadata dan tautan bab.', 1797984000000, unixepoch() * 1000),
(2, 'unggahan', 'Unggahan sendiri', NULL, false, 'Berkas yang diunggah admin. Dasar izinnya dicatat di tiap karya.', 1797984000000, unixepoch() * 1000);
--> statement-breakpoint
CREATE TABLE `__new_chapters` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`number` integer NOT NULL,
	`title_src` text NOT NULL,
	`title_id` text,
	`url` text,
	`paragraphs_src` text,
	`paragraphs_id` text,
	`translation_state` text,
	`model` text,
	`fetch_error` text,
	`translate_error` text,
	`translated_at` integer,
	`visibility` text DEFAULT 'terbit' NOT NULL,
	`published_at` integer,
	`created_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_chapters` (`id`, `novel_id`, `number`, `title_src`, `title_id`, `url`, `paragraphs_src`, `paragraphs_id`, `translation_state`, `model`, `fetch_error`, `translate_error`, `translated_at`, `visibility`, `published_at`, `created_at`)
SELECT c.`id`, c.`novel_id`, c.`number`, c.`title_src`, c.`title_id`, c.`url`, c.`paragraphs_src`, c.`paragraphs_id`, iif(c.`paragraphs_id` IS NULL, NULL, 'tinjau'), c.`model`, c.`fetch_error`, c.`translate_error`, c.`translated_at`, 'terbit', n.`created_at`, n.`created_at`
FROM `chapters` c JOIN `novels` n ON n.`id` = c.`novel_id`;--> statement-breakpoint
DROP TABLE `chapters`;--> statement-breakpoint
ALTER TABLE `__new_chapters` RENAME TO `chapters`;--> statement-breakpoint
CREATE UNIQUE INDEX `chapters_novel_number` ON `chapters` (`novel_id`,`number`);--> statement-breakpoint
CREATE INDEX `chapters_published` ON `chapters` (`published_at`);--> statement-breakpoint
CREATE TABLE `__new_novels` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'novel' NOT NULL,
	`title` text NOT NULL,
	`title_alt` text,
	`title_original` text,
	`synopsis` text NOT NULL,
	`publisher` text,
	`language` text DEFAULT 'en' NOT NULL,
	`status` text,
	`release_year` integer,
	`hue` text NOT NULL,
	`cover_id` integer,
	`source_id` integer,
	`external_id` text,
	`source_url` text,
	`rights` text DEFAULT 'belum_diverifikasi' NOT NULL,
	`rights_note` text DEFAULT '' NOT NULL,
	`license` text DEFAULT '' NOT NULL,
	`allow_translation` integer DEFAULT false NOT NULL,
	`visibility` text DEFAULT 'draf' NOT NULL,
	`featured_at` integer,
	`notice` text,
	`last_checked_at` integer,
	`published_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`cover_id`) REFERENCES `images`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_id`) REFERENCES `content_sources`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_novels` (`id`, `title`, `synopsis`, `hue`, `source_id`, `external_id`, `source_url`, `visibility`, `notice`, `last_checked_at`, `published_at`, `created_at`, `updated_at`)
SELECT `id`, `title`, `synopsis`, `hue`, 1, replace(`source_url`, 'https://hangulplanet.com/novel/', ''), `source_url`, 'terbit', `notice`, `last_checked_at`, `created_at`, `created_at`, coalesce(`last_checked_at`, `created_at`)
FROM `novels`;--> statement-breakpoint
DROP TABLE `novels`;--> statement-breakpoint
ALTER TABLE `__new_novels` RENAME TO `novels`;--> statement-breakpoint
CREATE UNIQUE INDEX `novels_source_url_unique` ON `novels` (`source_url`);--> statement-breakpoint
CREATE UNIQUE INDEX `novels_source_external` ON `novels` (`source_id`,`external_id`);--> statement-breakpoint
CREATE INDEX `novels_listing` ON `novels` (`visibility`,`kind`,`updated_at`);--> statement-breakpoint
CREATE TABLE `__new_reading_progress` (
	`user_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	`chapter_id` integer NOT NULL,
	`paragraph` integer NOT NULL,
	`finished` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `novel_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_reading_progress` (`user_id`, `novel_id`, `chapter_id`, `paragraph`, `updated_at`)
SELECT 1, `novel_id`, `chapter_id`, `paragraph`, `updated_at` FROM `reading_progress`;--> statement-breakpoint
DROP TABLE `reading_progress`;--> statement-breakpoint
ALTER TABLE `__new_reading_progress` RENAME TO `reading_progress`;--> statement-breakpoint
CREATE INDEX `reading_progress_novel` ON `reading_progress` (`novel_id`);--> statement-breakpoint
CREATE INDEX `reading_progress_recent` ON `reading_progress` (`user_id`,`updated_at`);--> statement-breakpoint
ALTER TABLE `login_attempts` ADD `scope` text DEFAULT 'masuk' NOT NULL;--> statement-breakpoint
CREATE TABLE `__new_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_sessions` (`token_hash`, `user_id`, `expires_at`) SELECT `token_hash`, 1, `expires_at` FROM `sessions`;
--> statement-breakpoint
DROP TABLE `sessions`;
--> statement-breakpoint
ALTER TABLE `__new_sessions` RENAME TO `sessions`;
--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);
--> statement-breakpoint
INSERT INTO `novel_bookmarks` (`user_id`, `novel_id`, `created_at`) SELECT 1, `id`, `created_at` FROM `novels`;
--> statement-breakpoint
INSERT INTO `reading_history` (`user_id`, `novel_id`, `chapter_id`, `day`, `opened_at`, `last_at`)
SELECT 1, `novel_id`, `chapter_id`, date(`updated_at` / 1000 + 25200, 'unixepoch'), `updated_at`, `updated_at` FROM `reading_progress`;
--> statement-breakpoint
INSERT INTO `translations` (`chapter_id`, `version`, `title`, `paragraphs`, `provider`, `model`, `quality`, `created_at`)
SELECT `id`, 1, coalesce(`title_id`, `title_src`), `paragraphs_id`, 'ai', `model`,
json_object('source', coalesce(json_array_length(`paragraphs_src`), 0), 'translated', json_array_length(`paragraphs_id`), 'length', coalesce(length(`paragraphs_id`) * 100 / length(`paragraphs_src`), 0), 'warnings', json_array()),
coalesce(`translated_at`, `created_at`) FROM `chapters` WHERE `paragraphs_id` IS NOT NULL;
--> statement-breakpoint
DELETE FROM `jobs` WHERE `type` IN ('fetch_chapter', 'translate_chapter') AND `status` IN ('queued', 'running');
