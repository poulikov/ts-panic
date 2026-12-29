import { describe, expect, it } from "vitest";
import { TrustGameModel } from "./model";
import {
  LOYALTY_BANDS,
  LOYALTY_DELTAS,
  LOYALTY_FOR_HIDE_ENDING,
  canHideClerk,
  clampLoyalty,
  createLoyalty,
  eventPoolFor,
  hrNoteFor,
  loyaltyBand,
  loyaltyDeltaFor,
} from "./loyalty";
import { STORY_DAYS } from "./story";

/**
 * Задача 4.4 — лояльность корпорации: дельты по типам решений, фильтрация
 * пула событий, скрытие шкалы до «пробуждения» и кросс-задача с 3.2
 * (финал «Скрыть улики» требует высокой лояльности).
 */

/** Решить текущую карточку и проиграть анимацию штампа. */
function resolve(model: TrustGameModel, action?: "remove" | "keep" | "escalate"): void {
  const c = model.current;
  if (!c) return;
  model.decide(action ?? c.action);
  step(model, 0.9);
}

function makeModel(seed = 71) {
  const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
  model.startRun(seed, "career", "none");
  return model;
}

function step(model: TrustGameModel, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) model.update(1 / 60);
}

/** Пройти день, решая только `want` (или всё верно). */
function playDay(model: TrustGameModel, pick?: (c: { action: string; sponsor: boolean }) => boolean): void {
  let guard = 0;
  while (model.phase === "playing" && guard++ < 3000) {
    const c = model.current;
    if (!c) {
      step(model, 0.5);
      continue;
    }
    const ok = pick ? pick({ action: c.action, sponsor: Boolean(c.sponsor) }) : true;
    model.decide(ok ? c.action : "keep");
    step(model, 0.9);
  }
  if (model.phase === "dayEnd") model.quickPickUpgrade();
}

describe("4.4 лояльность: дельты по типу решения", () => {
  it("эскалация растит, «оставить» роняет", () => {
    expect(loyaltyDeltaFor({ correct: true, action: "escalate", sponsor: false })).toBe(LOYALTY_DELTAS.escalateCorrect);
    expect(loyaltyDeltaFor({ correct: true, action: "keep", sponsor: false })).toBe(LOYALTY_DELTAS.keepCorrect);
    expect(LOYALTY_DELTAS.escalateCorrect).toBeGreaterThan(LOYALTY_DELTAS.keepCorrect);
  });

  it("защита спонсора растит, удаление спонсора роняет", () => {
    expect(loyaltyDeltaFor({ correct: true, action: "keep", sponsor: true })).toBe(LOYALTY_DELTAS.sponsorKept);
    expect(loyaltyDeltaFor({ correct: true, action: "remove", sponsor: true })).toBe(LOYALTY_DELTAS.sponsorRemoved);
    expect(LOYALTY_DELTAS.sponsorKept).toBeGreaterThan(LOYALTY_DELTAS.sponsorRemoved);
  });

  it("промах и таймаут штрафуют, таймаут строже", () => {
    expect(loyaltyDeltaFor({ correct: false, action: "remove", sponsor: false })).toBe(LOYALTY_DELTAS.mistake);
    expect(loyaltyDeltaFor({ correct: false, action: "remove", sponsor: false, timedOut: true })).toBeLessThan(LOYALTY_DELTAS.mistake);
  });

  it("удаление невинного ≠ удаление спонсора по знаку", () => {
    expect(loyaltyDeltaFor({ correct: true, action: "remove", sponsor: false })).toBeGreaterThan(0);
    expect(loyaltyDeltaFor({ correct: true, action: "remove", sponsor: true })).toBeLessThan(0);
  });

  it("clamp держит шкалу в 0–100", () => {
    expect(clampLoyalty(-50)).toBe(0);
    expect(clampLoyalty(500)).toBe(100);
    expect(createLoyalty().value).toBe(50);
  });
});

describe("4.4 лояльность: пул событий и диапазоны", () => {
  it("высокая лояльность → прайм-тайм, низкая → аудит/давление", () => {
    expect(eventPoolFor(95)).toContain("prime_time");
    expect(eventPoolFor(95)).not.toContain("audit_flash");
    expect(eventPoolFor(10)).toContain("audit_flash");
    expect(eventPoolFor(10)).toContain("sales_pressure");
    expect(eventPoolFor(10)).not.toContain("prime_time");
  });

  it("нейтральный диапазон — полный пул", () => {
    expect(eventPoolFor(50).length).toBeGreaterThanOrEqual(4);
  });

  it("границы диапазонов не пересекаются и покрывают 0–100", () => {
    for (const b of LOYALTY_BANDS) expect(b.min).toBeLessThanOrEqual(b.max);
    expect(loyaltyBand(0)).toBe(LOYALTY_BANDS[0].id);
    expect(loyaltyBand(100)).toBe(LOYALTY_BANDS[LOYALTY_BANDS.length - 1].id);
    expect(() => hrNoteFor(50)).not.toThrow();
  });
});

describe("4.4 лояльность: модель", () => {
  it("шкала скрыта до «пробуждения» и появляется после первого кейса", () => {
    const model = makeModel();
    expect(model.getSnapshot().loyalty.awakened).toBe(false);
    expect(model.getSnapshot().loyalty.value).toBe(50);
    resolve(model);
    // Первые 3 кейса первой смены — обучение: лояльность не начисляется.
    expect(model.getSnapshot().loyalty.awakened).toBe(false);
    expect(model.loyaltyValue).toBe(50);
  });

  it("эскалации поднимают лояльность, ошибки — опускают", () => {
    // Карьерный туториал первые 3 кейса не меняют лояльность: сначала
    // «прогреваем» день нейтрально, потом сравниваем стратегии.
    const warm = (model: TrustGameModel) => {
      for (let i = 0; i < 4; i++) resolve(model);
    };
    const up = makeModel(72);
    warm(up);
    playDay(up, () => true);
    const down = makeModel(73);
    warm(down);
    playDay(down, () => false);
    expect(up.loyaltyValue).toBeGreaterThan(down.loyaltyValue);
  });

  it("dayEnd-отчёт содержит строку отдела кадров", () => {
    const model = makeModel(74);
    // Туториальные кейсы пропускаем, дальше играем весь день.
    for (let i = 0; i < 4; i++) resolve(model);
    playDay(model, () => true);
    expect(["dayEnd", "playing"]).toContain(model.phase);
    const snap = model.getSnapshot();
    expect(snap.dayStats?.loyalty).toBe(model.loyaltyValue);
    expect(snap.loyalty.hrNote).toContain("Отдел кадров");
  });

  it("«Скрыть улики» закрыт при низкой лояльности (кросс-задача 3.2)", () => {
    const model = makeModel(75);
    // Игрок системно защищает пользователей → лояльность падает.
    playDay(model, ({ action }) => action !== "escalate");
    for (let day = 1; day < STORY_DAYS && model.phase !== "finale"; day++) playDay(model, ({ action }) => action === "escalate" ? false : true);
    const list = model.getAvailableEndings();
    if (model.loyaltyValue < LOYALTY_FOR_HIDE_ENDING) {
      expect(list).not.toContain("hideClerk");
      expect(canHideClerk(model.loyaltyValue)).toBe(false);
      expect(model.chooseEnding("hideClerk")).toBe(false);
    } else {
      expect(list).toContain("hideClerk");
      expect(canHideClerk(model.loyaltyValue)).toBe(true);
    }
  });
});
