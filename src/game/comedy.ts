/**
 * comedy.ts — чистое ядро «физической комедии» (задача 1.3): пороги эффектов,
 * проверка счётчиков и кулдаунов. Без зависимостей от Three.js — покрывается unit-тестами
 * (model.test.ts). Сцена использует эти же функции, поэтому логика тестируется напрямую.
 */

/**
 * Бюджет «физической комедии»: эффекты идут по счётчикам действий за смену,
 * каждый — не чаще раза в свой интервал, все на существующих пулах частиц/папок,
 * без аллокаций в кадре и с выключением при QUALITY.PARTICLES_LOW.
 */
export const COMEDY = {
  /** Каждое 10-е удаление за смену → шредер дымит этот интервал секунд. */
  SHRED_EVERY_REMOVALS: 10,
  SHRED_SMOKE_TIME: 5,
  SHRED_SMOKE_COOLDOWN: 6,
  /** Каждая 5-я эскалация → пневмотруба выстреливает папкой в камеру. */
  PNEUMO_EVERY_ESCALATIONS: 5,
  PNEUMO_COOLDOWN: 5,
  /** Выручка ниже порога → fire-частицы у кулера. */
  FIRE_REVENUE_BELOW: 25,
  FIRE_COOLDOWN: 6,
  /** SLA в последних секундах → аватар/кресло visibly дёргаются. */
  PANIC_SLA_BELOW: 3,
  PANIC_COOLDOWN: 6,
} as const;

/**
 * Должен ли сработать эффект по счётчику: счётчик кратен порогу, строго больше нуля
 * и не равен предыдущему значению (защита от повторного тика на одном инкременте).
 */
export function comedyTriggered(counter: number, every: number, prevCounter: number): boolean {
  return counter > 0 && counter !== prevCounter && counter % every === 0;
}

/**
 * Эффект можно запускать только если с последнего запуска прошёл кулдаун.
 * `now` и `lastAt` — игровое время в секундах; lastAt = -Infinity означает «ещё не было».
 */
export function comedyReady(now: number, lastAt: number, cooldown: number): boolean {
  return now - lastAt >= cooldown;
}

/** Низкий SLA: триггер паники аватара/кресла. */
export function slaPanic(slaLeft: number, slaTotal: number): boolean {
  return slaTotal > 0 && slaLeft > 0 && slaLeft <= COMEDY.PANIC_SLA_BELOW;
}

/** Опасно низкая выручка: триггер fire-частиц у кулера. */
export function revenueCrisis(revenue: number): boolean {
  return revenue < COMEDY.FIRE_REVENUE_BELOW;
}
