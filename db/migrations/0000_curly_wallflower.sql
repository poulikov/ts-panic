CREATE TABLE `leaderboard_entries` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`nickname` varchar(32) NOT NULL,
	`score` int NOT NULL,
	`day` int NOT NULL,
	`accuracy` int NOT NULL,
	`rank_title` varchar(64) NOT NULL,
	`is_benchmark` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `leaderboard_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `leaderboard_score_idx` ON `leaderboard_entries` (`score`);