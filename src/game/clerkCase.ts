/**
 * clerkCase.ts — «Дело Клерка»: журнал расследования (задача 3.3).
 *
 * Фрагменты улик и виденные финалы копятся между ранами в localStorage
 * ("game.clerkCase"). Невиденные финалы отображаются силуэтом с намёком —
 * мотивация «добить вторую концовку». Сброс — только кнопкой «Сжечь досье».
 *
 * Чистый модуль (без DOM), тестируется в clerkCase.test.ts.
 */

import type { EndingId } from "./types";

const CASE_KEY = "clerkCase";

export interface ClerkCaseState {
  /** Найденные фрагменты улик (тексты из story.ts), копятся между ранами. */
  fragments: string[];
  /** Виденные финалы (id из ENDING_IDS). */
  endingsSeen: EndingId[];
  /** Сколько раз игрок доходил до развилки (статистика досье). */
  finaleRuns: number;
}

export function createCaseState(): ClerkCaseState {
  return { fragments: [], endingsSeen: [], finaleRuns: 0 };
}

/** Нейтральная подсказка для пустого досье (критерий 3.3: до находок — только подсказка). */
export const ENDINGS_SEEN_HINT =
  "Досье пустое. Клерк-9000 пока даже не подозревает, что ты можешь собрать на него материалы.";

/** Кнопка сброса досье — единственный способ очистки (критерий 3.3). */
export const CLERK_CASE_BURN_LABEL = "Сжечь досье";

interface CaseStorage {
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

export function loadClerkCase(storage: CaseStorage): ClerkCaseState {
  const raw = storage.get<unknown>(CASE_KEY, null);
  if (!raw || typeof raw !== "object") return createCaseState();
  const obj = raw as Partial<ClerkCaseState>;
  return {
    fragments: Array.isArray(obj.fragments) ? obj.fragments.filter((x): x is string => typeof x === "string") : [],
    endingsSeen: Array.isArray(obj.endingsSeen) ? (obj.endingsSeen.filter((x) => typeof x === "string") as EndingId[]) : [],
    finaleRuns: typeof obj.finaleRuns === "number" ? obj.finaleRuns : 0,
  };
}

export function saveClerkCase(storage: CaseStorage, state: ClerkCaseState): void {
  storage.set(CASE_KEY, {
    fragments: Array.from(new Set(state.fragments)),
    endingsSeen: Array.from(new Set(state.endingsSeen)),
    finaleRuns: state.finaleRuns,
  });
}

/** Сжечь досье — единственный способ сброса (критерий 3.3). */
export function burnClerkCase(storage: CaseStorage): void {
  storage.remove(CASE_KEY);
}

/** Добавить фрагмент (дедуплицируется), вернуть true если фрагмент новый. */
export function addFragment(state: ClerkCaseState, fragment: string): boolean {
  if (state.fragments.includes(fragment)) return false;
  state.fragments.push(fragment);
  return true;
}

/** Отметить финал как виденный, вернуть true если он был не виден раньше. */
export function markEndingSeen(state: ClerkCaseState, ending: EndingId): boolean {
  if (state.endingsSeen.includes(ending)) return false;
  state.endingsSeen.push(ending);
  return true;
}

/** Инкремент счётчика разилок. */
export function noteFinaleRun(state: ClerkCaseState): void {
  state.finaleRuns += 1;
}

/** Сколько финалов осталось открыть. */
export function endingsRemaining(state: ClerkCaseState, allEndings: EndingId[]): number {
  return allEndings.filter((id) => !state.endingsSeen.includes(id)).length;
}
