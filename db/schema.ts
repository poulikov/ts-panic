import { boolean, index, int, mysqlTable, serial, timestamp, varchar } from "drizzle-orm/mysql-core";

export const leaderboardEntries = mysqlTable(
  "leaderboard_entries",
  {
    id: serial("id").primaryKey(),
    nickname: varchar("nickname", { length: 32 }).notNull(),
    score: int("score").notNull(),
    day: int("day").notNull(),
    accuracy: int("accuracy").notNull(),
    rankTitle: varchar("rank_title", { length: 64 }).notNull(),
    isBenchmark: boolean("is_benchmark").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("leaderboard_score_idx").on(table.score)],
);

export type LeaderboardEntry = typeof leaderboardEntries.$inferSelect;
export type InsertLeaderboardEntry = typeof leaderboardEntries.$inferInsert;
