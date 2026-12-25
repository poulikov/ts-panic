import { storage } from "@/game/storage";

export interface LeaderboardRow {
  id: number;
  nickname: string;
  score: number;
  day: number;
  accuracy: number;
  rankTitle: string;
  isBenchmark: boolean;
  createdAt: Date;
}

export interface ScoreSubmissionInput {
  nickname: string;
  score: number;
  day: number;
  accuracy: number;
  rankTitle: string;
}

const STORAGE_KEY = "localLeaderboardV1";
const EVENT_NAME = "ts-local-leaderboard-change";

interface StoredRow extends Omit<LeaderboardRow, "createdAt"> {
  createdAt: string;
}

// Same reference scores shown in the full-stack database so the static table
// is populated and competitive on first open.
const BENCHMARKS: StoredRow[] = [
  { id: 1, nickname: "HR-Дракон", score: 18400, day: 5, accuracy: 92, rankTitle: "Легенда Trust & Safety", isBenchmark: true, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: 2, nickname: "VP of Vibes", score: 12900, day: 5, accuracy: 84, rankTitle: "Корпоративный фаворит", isBenchmark: true, createdAt: "2026-01-02T00:00:00.000Z" },
  { id: 3, nickname: "Стипендиат Бот", score: 8200, day: 4, accuracy: 78, rankTitle: "Мастер апелляций", isBenchmark: true, createdAt: "2026-01-03T00:00:00.000Z" },
  { id: 4, nickname: "Клерк-9000 (эталон)", score: 5100, day: 3, accuracy: 71, rankTitle: "Оверфит на стрессе", isBenchmark: true, createdAt: "2026-01-04T00:00:00.000Z" },
  { id: 5, nickname: "Стажёр из Legal", score: 2600, day: 2, accuracy: 66, rankTitle: "Выживший стажёр", isBenchmark: true, createdAt: "2026-01-05T00:00:00.000Z" },
];

function readStored(): StoredRow[] {
  const raw = storage.get<unknown>(STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (row): row is StoredRow =>
      Boolean(row) &&
      typeof row === "object" &&
      typeof (row as StoredRow).id === "number" &&
      typeof (row as StoredRow).nickname === "string" &&
      typeof (row as StoredRow).score === "number",
  );
}

function writeStored(rows: StoredRow[]): void {
  storage.set(STORAGE_KEY, rows);
  notifyLocalLeaderboard();
}

function notifyLocalLeaderboard(): void {
  try {
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {
    // Non-browser environment (unit tests): nothing to notify.
  }
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function getLocalLeaderboard(limit = 12): LeaderboardRow[] {
  const merged = [...BENCHMARKS, ...readStored()];
  merged.sort((a, b) => b.score - a.score || b.id - a.id);
  return merged.slice(0, limit).map((row) => ({
    ...row,
    nickname: row.nickname.slice(0, 24),
    createdAt: new Date(row.createdAt),
  }));
}

export function addLocalLeaderboardEntry(input: ScoreSubmissionInput): LeaderboardRow {
  const nickname = input.nickname.trim().slice(0, 24) || "Стажёр №404";
  const row: StoredRow = {
    id: Date.now(),
    nickname,
    score: clampInt(input.score, 0, 10_000_000),
    day: clampInt(input.day, 1, 5),
    accuracy: clampInt(input.accuracy, 0, 100),
    rankTitle: input.rankTitle.trim().slice(0, 64) || "Выживший стажёр",
    isBenchmark: false,
    createdAt: new Date().toISOString(),
  };

  const own = readStored();
  own.push(row);
  own.sort((a, b) => b.score - a.score || b.id - a.id);
  writeStored(own.slice(0, 50));

  return { ...row, createdAt: new Date(row.createdAt) };
}

export function subscribeLocalLeaderboard(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === `game.${STORAGE_KEY}` || event.key === null) listener();
  };
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener("storage", onStorage);
  };
}
