CREATE TABLE `me_budgets` (
	`owner` text NOT NULL,
	`month` text NOT NULL,
	`currency` text NOT NULL,
	`category` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`owner`, `month`, `currency`, `category`)
);
--> statement-breakpoint
CREATE TABLE `me_occurrences` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`rule_id` text NOT NULL,
	`due` text NOT NULL,
	`status` text NOT NULL,
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `me_occ_owner_due` ON `me_occurrences` (`owner`,`due`);--> statement-breakpoint
CREATE TABLE `me_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`start` text NOT NULL,
	`frequency` text NOT NULL,
	`month_days` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`mode` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`processed_through` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `me_rule_owner` ON `me_rules` (`owner`);--> statement-breakpoint
CREATE TABLE `me_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`amount` integer NOT NULL,
	`currency` text NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`date` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`rule_id` text,
	`occurrence` text,
	`deleted` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `me_tx_owner_date` ON `me_transactions` (`owner`,`date`);
