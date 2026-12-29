/**
 * profile.ts — постоянный профиль сотрудника (задача 4.1).
 *
 * Версионируемая схема `game.profile.v1` поверх storage.ts: XP, должность,
 * статы, найденные аномалии и виденные финалы. Формула XP — чистые функции
 * (тестируются в profile.test.ts). Повреждённые данные не роняют игру:
 * при несовпадении версии — мягкая миграция с сохранением bestScore.
 *
 * Чистый модуль (без DOM), тестируется подменой storage.
 */


const PROFILE_KEY = "profile";

/** Версия схемы: при смене — мягкая миграция. */
export const PROFILE_SCHEMA_VERSION = 1;

export interface ProfileStats {
  /** Всего верных решений за все ранны. */
  correctDecisions: number;
  /** Всего решений за все ранны. */
  decisions: number;
  /** Закрытых смен. */
  shiftsClosed: number;
  /** Найденных аномалий. */
  anomaliesFound: number;
  /** Дошёл до развилки финала. */
  finaleRuns: number;
  /** Пройдено ранов. */
  runsCompleted: number;
  /** Очки повышений — валюта дерева апгрейдов (задача 4.3). */
  promotionPoints: number;
  /** Купленные узлы прошлого билда (задача 4.3: «прошлый билд» на титуле). */
  lastBuild: string[];
}

export interface ProfileState {
  version: number;
  xp: number;
  stats: ProfileStats;
  /** Виденные финалы (id из ENDING_IDS). */
  seenEndings: string[];
}

export function createProfile(): ProfileState {
  return {
    version: PROFILE_SCHEMA_VERSION,
    xp: 0,
    stats: {
      correctDecisions: 0,
      decisions: 0,
      shiftsClosed: 0,
      anomaliesFound: 0,
      finaleRuns: 0,
      runsCompleted: 0,
      promotionPoints: 0,
      lastBuild: [],
    },
    seenEndings: [],
  };
}

/** XP за верное решение. */
export const XP_PER_CORRECT = 8;
/** XP за верное решение в режиме, где правила меняются (Сезон 2). */
export const XP_MODE_BONUS = 4;
/** XP за закрытую смену. */
export const XP_PER_SHIFT = 40;
/** XP за найденную аномалию. */
export const XP_PER_ANOMALY = 25;
/** XP за дошедшую до развилки карьеру. */
export const XP_FINALE = 120;
/** XP за победу в режиме (смена закрыта «успехом»). */
export const XP_VICTORY = 250;

export interface XpInput {
  mode: "career" | "endless" | "daily" | "season2";
  correct: number;
  shiftsClosed: number;
  anomalies: number;
  reachedFinale: boolean;
  victory: boolean;
}

/** Формула XP за ранн — чистая функция (критерий 4.1: тестируемая). */
export function xpForRun(input: XpInput): number {
  const correctXp = input.correct * (XP_PER_CORRECT + (input.mode === "season2" ? XP_MODE_BONUS : 0));
  return (
    correctXp +
    input.shiftsClosed * XP_PER_SHIFT +
    input.anomalies * XP_PER_ANOMALY +
    (input.reachedFinale ? XP_FINALE : 0) +
    (input.victory ? XP_VICTORY : 0)
  );
}

/** 6 должностей: порог XP → название (задача 4.2 добавит перки к этим порогам). */
export const RANK_THRESHOLDS: ReadonlyArray<{ min: number; title: string }> = [
  { min: 0, title: "Стажёр №404" },
  { min: 600, title: "Младший модератор" },
  { min: 1800, title: "Модератор" },
  { min: 4200, title: "Senior T&S" },
  { min: 9000, title: "Руководитель смены" },
  { min: 18000, title: "Директор MegaTrust" },
];

export interface RankInfo {
  title: string;
  level: number;
  /** XP до следующей должности; для последней — 0. */
  xpToNext: number;
  /** Прогресс внутри текущей должности 0–1. */
  progress: number;
  nextTitle: string | null;
}

export function rankFor(xp: number): RankInfo {
  const safe = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) if (safe >= RANK_THRESHOLDS[i].min) idx = i;
  const cur = RANK_THRESHOLDS[idx];
  const next = RANK_THRESHOLDS[idx + 1] ?? null;
  if (!next) return { title: cur.title, level: idx + 1, xpToNext: 0, progress: 1, nextTitle: null };
  return {
    title: cur.title,
    level: idx + 1,
    xpToNext: next.min - safe,
    progress: Math.max(0, Math.min(1, (safe - cur.min) / (next.min - cur.min))),
    nextTitle: next.title,
  };
}

export interface ProfileStorage {
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
}

/**
 * Загрузка с мягкой миграцией (критерий 4.1): мусор/старая версия — не падение,
 * а дефолтный профиль. Лучший счёт не теряем: bestScore живёт отдельным ключом.
 */
export function loadProfile(storage: ProfileStorage): ProfileState {
  const raw = storage.get<unknown>(PROFILE_KEY, null);
  const base = createProfile();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<ProfileState>;
  const stats = (obj.stats ?? {}) as Partial<ProfileStats>;
  const num = (v: unknown, fallback: number): number =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
  return {
    version: PROFILE_SCHEMA_VERSION,
    xp: num(obj.xp, 0),
    stats: {
      correctDecisions: num(stats.correctDecisions, 0),
      decisions: num(stats.decisions, 0),
      shiftsClosed: num(stats.shiftsClosed, 0),
      anomaliesFound: num(stats.anomaliesFound, 0),
      finaleRuns: num(stats.finaleRuns, 0),
      runsCompleted: num(stats.runsCompleted, 0),
      promotionPoints: num(stats.promotionPoints, 0),
      lastBuild: Array.isArray(stats.lastBuild) ? stats.lastBuild.filter((x): x is string => typeof x === "string") : [],
    },
    seenEndings: Array.isArray(obj.seenEndings) ? obj.seenEndings.filter((x): x is string => typeof x === "string") : [],
  };
}

export function saveProfile(storage: ProfileStorage, state: ProfileState): void {
  storage.set(PROFILE_KEY, {
    version: PROFILE_SCHEMA_VERSION,
    xp: Math.max(0, Math.floor(state.xp)),
    stats: { ...state.stats },
    seenEndings: Array.from(new Set(state.seenEndings)),
  });
}

export interface RunOutcome {
  mode: "career" | "endless" | "daily" | "season2";
  correct: number;
  decisions: number;
  shiftsClosed: number;
  anomalies: number;
  reachedFinale: boolean;
  victory: boolean;
  endingId?: string;
}

export interface RunResult {
  profile: ProfileState;
  xpGained: number;
  rank: RankInfo;
  /** Должность выросла по итогам ранна — для церемонии на dayEnd/финальном экране. */
  promoted: boolean;
}

/** Начислить XP за ранн и сохранить профиль. */
export function applyRun(storage: ProfileStorage, outcome: RunOutcome): RunResult {
  const profile = loadProfile(storage);
  const before = rankFor(profile.xp);
  const xpGained = xpForRun({
    mode: outcome.mode,
    correct: Math.max(0, Math.floor(outcome.correct)),
    shiftsClosed: Math.max(0, Math.floor(outcome.shiftsClosed)),
    anomalies: Math.max(0, Math.floor(outcome.anomalies)),
    reachedFinale: outcome.reachedFinale,
    victory: outcome.victory,
  });
  profile.xp += xpGained;
  profile.stats.correctDecisions += Math.max(0, Math.floor(outcome.correct));
  profile.stats.decisions += Math.max(0, Math.floor(outcome.decisions));
  profile.stats.shiftsClosed += Math.max(0, Math.floor(outcome.shiftsClosed));
  profile.stats.anomaliesFound += Math.max(0, Math.floor(outcome.anomalies));
  profile.stats.finaleRuns += outcome.reachedFinale ? 1 : 0;
  profile.stats.runsCompleted += 1;
  if (outcome.endingId) profile.seenEndings.push(outcome.endingId);
  saveProfile(storage, profile);
  const rank = rankFor(profile.xp);
  return { profile, xpGained, rank, promoted: rank.level > before.level };
}

/** Профиль на титульном экране: строка «должность · XP · до следующей». */
export function profileSummaryText(storage: ProfileStorage): string {
  const p = loadProfile(storage);
  const rank = rankFor(p.xp);
  return rank.nextTitle
    ? `${rank.title} · ${p.xp} XP · до «${rank.nextTitle}» ${rank.xpToNext} XP`
    : `${rank.title} · ${p.xp} XP · максимум`;
}

/** Профиль из реального localStorage (обёртка для модели и UI). */
export function loadLocalProfile(): ProfileState {
  return loadProfile({
    get: <T,>(key: string, fallback: T) => {
      try {
        const raw = localStorage.getItem("game." + key);
        return raw === null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
    set: <T,>(key: string, value: T) => {
      try {
        localStorage.setItem("game." + key, JSON.stringify(value));
      } catch {
        // storage недоступен — игра продолжает работать без профиля
      }
    },
  });
}
