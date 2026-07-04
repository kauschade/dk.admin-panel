CREATE TABLE `cnpj_cache` (
	`cnpj` text PRIMARY KEY NOT NULL,
	`valid` integer NOT NULL,
	`status` text,
	`raw` text,
	`checked_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `company_feature_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`feature_id` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_feature_uq` ON `company_feature_overrides` (`company_id`,`feature_id`);--> statement-breakpoint
CREATE TABLE `company_status` (
	`company_id` text PRIMARY KEY NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`reason` text,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `features` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `features_key_unique` ON `features` (`key`);--> statement-breakpoint
CREATE TABLE `licenses` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`seats` integer DEFAULT 5 NOT NULL,
	`starts_at` integer NOT NULL,
	`expires_at` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `licenses_company_idx` ON `licenses` (`company_id`);--> statement-breakpoint
CREATE TABLE `plan_features` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`feature_id` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_features_uq` ON `plan_features` (`plan_id`,`feature_id`);--> statement-breakpoint
CREATE TABLE `plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`max_users` integer DEFAULT 5 NOT NULL,
	`max_products` integer DEFAULT 1000 NOT NULL,
	`max_storage_mb` integer DEFAULT 1024 NOT NULL,
	`description` text,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plans_slug_unique` ON `plans` (`slug`);