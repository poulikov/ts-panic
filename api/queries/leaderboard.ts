import { desc } from "drizzle-orm";
import { leaderboardEntries, type InsertLeaderboardEntry } from "@db/schema";
import { getDb } from "./connection";

export async function findTopScores(limit = 12) {
  return getDb()
    .select()
    .from(leaderboardEntries)
    .orderBy(desc(leaderboardEntries.score), desc(leaderboardEntries.id))
    .limit(limit);
}

export async function createScoreEntry(data: Omit<InsertLeaderboardEntry, "isBenchmark">) {
  const [result] = await getDb().insert(leaderboardEntries).values({ ...data, isBenchmark: false }).$returningId();
  return result?.id ?? null;
}
