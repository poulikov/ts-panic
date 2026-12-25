import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { leaderboardEntries } from "./schema";

const benchmarks = [
  { nickname: "HR-Дракон", score: 18400, day: 5, accuracy: 92, rankTitle: "Легенда Trust & Safety" },
  { nickname: "VP of Vibes", score: 12900, day: 5, accuracy: 84, rankTitle: "Корпоративный фаворит" },
  { nickname: "Стипендиат Бот", score: 8200, day: 4, accuracy: 78, rankTitle: "Мастер апелляций" },
  { nickname: "Клерк-9000 (эталон)", score: 5100, day: 3, accuracy: 71, rankTitle: "Оверфит на стрессе" },
  { nickname: "Стажёр из Legal", score: 2600, day: 2, accuracy: 66, rankTitle: "Выживший стажёр" },
];

async function seed() {
  const db = getDb();
  for (const row of benchmarks) {
    const existing = await db
      .select({ id: leaderboardEntries.id })
      .from(leaderboardEntries)
      .where(eq(leaderboardEntries.nickname, row.nickname))
      .limit(1);
    if (!existing.length) {
      await db.insert(leaderboardEntries).values({ ...row, isBenchmark: true });
    }
  }
  console.log("Leaderboard benchmarks ready.");
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
