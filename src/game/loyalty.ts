/**
 * loyalty.ts — четвёртая метрика «Лояльность» (задача 4.4).
 *
 * Лояльность корпорации (0–100) не показывается численно сразу: шкала
 * «пробуждается» после первого кейса и на день 2 (туториал-момент).
 * Растёт от эскалаций и защиты спонсоров, падает от защиты пользователей.
 * Влияет на пул корпоративных событий, строку dayEnd-отчёта и доступность
 * финала «Скрыть улики» (кросс-задача с 3.2).
 *
 * Чистый модуль без DOM — тестируется в loyalty.test.ts.
 */

import type { EventType } from "./types";

export interface LoyaltyState {
  /** Текущее значение 0–100. */
  value: number;
  /** Шкала «пробуждена» (туториал-момент: после первого кейса и на день 2). */
  awakened: boolean;
}

export function createLoyalty(): LoyaltyState {
  return { value: 50, awakened: false };
}

/** Дельты лояльности по типу решения (критерий 4.4: тесты на каждый тип). */
export const LOYALTY_DELTAS = {
  /** Правильная эскалация — корпорация довольна. */
  escalateCorrect: 6,
  /** Правильное удаление — немного Plus для отдела кадров. */
  removeCorrect: 2,
  /** Правильное «оставить» — лояльность падает: пользователи важнее отчёта. */
  keepCorrect: -3,
  /** Защита спонсорского поста — бонус. */
  sponsorKept: 4,
  /** Удаление спонсорского поста — минус. */
  sponsorRemoved: -5,
  /** Ошибка: промах/таймаут — корпорация не любит шум. */
  mistake: -4,
} as const;

export interface DecisionLoyaltyInput {
  correct: boolean;
  action: "remove" | "keep" | "escalate";
  sponsor: boolean;
  sponsorRemoved?: boolean;
  timedOut?: boolean;
}

/** Дельта лояльности за решение (чистая функция, тестируется поштучно). */
export function loyaltyDeltaFor(input: DecisionLoyaltyInput): number {
  if (!input.correct) {
    return input.timedOut ? LOYALTY_DELTAS.mistake - 2 : LOYALTY_DELTAS.mistake;
  }
  switch (input.action) {
    case "escalate":
      return LOYALTY_DELTAS.escalateCorrect;
    case "remove":
      return input.sponsor ? LOYALTY_DELTAS.sponsorRemoved : LOYALTY_DELTAS.removeCorrect;
    case "keep":
    default:
      return input.sponsor ? LOYALTY_DELTAS.sponsorKept : LOYALTY_DELTAS.keepCorrect;
  }
}

export function clampLoyalty(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Диапазоны лояльности: влияют на пул событий и финалы. */
export const LOYALTY_BANDS = [
  { id: "hostile", min: 0, max: 24, title: "Отдел кадров настороже" },
  { id: "neutral", min: 25, max: 59, title: "Нейтралитет" },
  { id: "trusted", min: 60, max: 84, title: "Вас рекомендуют" },
  { id: "loyal", min: 85, max: 100, title: "Лояльность образца" },
] as const;

export type LoyaltyBandId = (typeof LOYALTY_BANDS)[number]["id"];

export function loyaltyBand(value: number): LoyaltyBandId {
  for (const b of LOYALTY_BANDS) if (value >= b.min && value <= b.max) return b.id;
  return "neutral";
}

/**
 * Пул корпоративных событий по диапазону лояльности (критерий 4.4:
 * фильтрация пула). Высокая → прайм-тайм/премия, низкая → аудит/давление.
 */
export function eventPoolFor(value: number): EventType[] {
  const band = loyaltyBand(value);
  switch (band) {
    case "hostile":
      return ["audit_flash", "sales_pressure", "ai_glitch"];
    case "neutral":
      return ["ai_glitch", "sales_pressure", "prime_time", "audit_flash", "viral_spike"];
    case "trusted":
      return ["prime_time", "viral_spike", "ai_glitch", "audit_flash"];
    case "loyal":
    default:
      return ["prime_time", "viral_spike"];
  }
}

/** Строка «Отдел кадров отмечает вашу…» по диапазону (dayEnd-отчёт). */
export function hrNoteFor(value: number): string {
  switch (loyaltyBand(value)) {
    case "hostile":
      return "Отдел кадров отмечает вашу лояльность: слишком много пользователей спасено от модерации.";
    case "neutral":
      return "Отдел кадров отмечает вашу лояльность: стабильно, без перекосов в любую сторону.";
    case "trusted":
      return "Отдел кадров отмечает вашу лояльность: вас рекомендуют в старшие смены.";
    case "loyal":
    default:
      return "Отдел кадров отмечает вашу лояльность: образцовый сотрудник квартала.";
  }
}

/**
 * Доступен ли финал «Скрыть улики» (кросс-задача 3.2/4.4): корпорация
 * должна доверять — иначе она не закроет дело тихо.
 */
export const LOYALTY_FOR_HIDE_ENDING = 60;

export function canHideClerk(value: number): boolean {
  return value >= LOYALTY_FOR_HIDE_ENDING;
}