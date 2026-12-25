import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { createScoreEntry, findTopScores } from "./queries/leaderboard";

export const leaderboardRouter = createRouter({
  top: publicQuery.query(() => findTopScores(12)),
  submit: publicQuery
    .input(
      z.object({
        nickname: z.string().trim().min(1).max(24),
        score: z.number().int().min(0).max(10_000_000),
        day: z.number().int().min(1).max(5),
        accuracy: z.number().int().min(0).max(100),
        rankTitle: z.string().trim().min(1).max(64),
      }),
    )
    .mutation(async ({ input }) => {
      const id = await createScoreEntry(input);
      return { id };
    }),
});
