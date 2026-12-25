import { useEffect, useState } from "react";
import { trpc } from "@/providers/trpc";
import { IS_STATIC_PAGES } from "@/lib/runtimeMode";
import {
  addLocalLeaderboardEntry,
  getLocalLeaderboard,
  subscribeLocalLeaderboard,
  type LeaderboardRow,
  type ScoreSubmissionInput,
} from "@/lib/localLeaderboard";

/**
 * Uses the server/DB leaderboard in the full-stack app, and switches to a
 * browser-local leaderboard on GitHub Pages without issuing any /api requests.
 */
export function useLeaderboardTop() {
  const utils = trpc.useUtils();
  const [, setRevision] = useState(0);
  const query = trpc.leaderboard.top.useQuery(undefined, {
    enabled: !IS_STATIC_PAGES,
    retry: 1,
    refetchOnWindowFocus: false,
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!IS_STATIC_PAGES) return;
    return subscribeLocalLeaderboard(() => setRevision((v) => v + 1));
  }, []);

  if (IS_STATIC_PAGES) {
    return {
      data: getLocalLeaderboard(12) as LeaderboardRow[],
      isLoading: false,
      isError: false,
      isFetching: false,
      refresh: async () => {
        setRevision((v) => v + 1);
      },
    };
  }

  return {
    data: query.data as LeaderboardRow[] | undefined,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
    refresh: async () => {
      await utils.leaderboard.top.invalidate();
      await query.refetch();
    },
  };
}

export function useSubmitLeaderboard() {
  const utils = trpc.useUtils();
  const mutation = trpc.leaderboard.submit.useMutation();
  const [localPending, setLocalPending] = useState(false);

  const submit = async (input: ScoreSubmissionInput): Promise<number> => {
    if (IS_STATIC_PAGES) {
      setLocalPending(true);
      try {
        return addLocalLeaderboardEntry(input).id;
      } finally {
        setLocalPending(false);
      }
    }
    const result = await mutation.mutateAsync(input);
    void utils.leaderboard.top.invalidate();
    return result.id ?? -1;
  };

  return {
    submit,
    isPending: IS_STATIC_PAGES ? localPending : mutation.isPending,
  };
}
