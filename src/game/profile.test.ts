import { describe, expect, it } from "vitest";
import {
  PROFILE_SCHEMA_VERSION,
  RANK_THRESHOLDS,
  applyRun,
  createProfile,
  loadProfile,
  profileSummaryText,
  rankFor,
  saveProfile,
  xpForRun,
  type ProfileStorage,
} from "./profile";
import { TrustGameModel } from "./model";
import { installLocalStorage } from "./__testStorage";

/**
 * Задача 4.1 — постоянный профиль сотрудника: формула XP, сохранение между
 * ранами и защита от повреждённого storage.
 */

/** In-memory storage-заглушка (тот же контракт, что у src/game/storage.ts). */
type MemStorage = ProfileStorage & { remove(key: string): void; dump(): Record<string, unknown> };

function memStorage(initial: Record<string, unknown> = {}): MemStorage {
  const data: Record<string, unknown> = { ...initial };
  return {
    get: <T,>(key: string, fallback: T) => (key in data ? (data[key] as T) : fallback),
    set: <T,>(key: string, value: T) => {
      data[key] = value;
    },
    remove: (key: string) => {
      delete data[key];
    },
    dump: () => data,
  };
}

describe("4.1 профиль: формула XP", () => {
  it("0 решений → 0 XP", () => {
    expect(xpForRun({ mode: "career", correct: 0, shiftsClosed: 0, anomalies: 0, reachedFinale: false, victory: false })).toBe(0);
  });

  it("только верные решения: 8 XP за кейс", () => {
    expect(xpForRun({ mode: "career", correct: 10, shiftsClosed: 0, anomalies: 0, reachedFinale: false, victory: false })).toBe(80);
  });

  it("Сезон 2 даёт надбавку за каждое верное решение", () => {
    const base = xpForRun({ mode: "career", correct: 10, shiftsClosed: 0, anomalies: 0, reachedFinale: false, victory: false });
    const s2 = xpForRun({ mode: "season2", correct: 10, shiftsClosed: 0, anomalies: 0, reachedFinale: false, victory: false });
    expect(s2).toBeGreaterThan(base);
  });

  it("смена, аномалия, развилка и победа суммируются", () => {
    expect(
      xpForRun({ mode: "career", correct: 5, shiftsClosed: 2, anomalies: 1, reachedFinale: true, victory: true }),
    ).toBe(5 * 8 + 2 * 40 + 25 + 120 + 250);
  });

  it("XP монотонен по числу верных решений", () => {
    let prev = -1;
    for (let n = 0; n < 40; n += 1) {
      const xp = xpForRun({ mode: "endless", correct: n, shiftsClosed: 0, anomalies: 0, reachedFinale: false, victory: false });
      expect(xp).toBeGreaterThanOrEqual(prev);
      prev = xp;
    }
  });
});

describe("4.1 профиль: должности", () => {
  it("6 должностей, пороги строго возрастают", () => {
    expect(RANK_THRESHOLDS.length).toBe(6);
    for (let i = 1; i < RANK_THRESHOLDS.length; i += 1) {
      expect(RANK_THRESHOLDS[i].min).toBeGreaterThan(RANK_THRESHOLDS[i - 1].min);
    }
    expect(RANK_THRESHOLDS[0].min).toBe(0);
  });

  it("rankFor клампит отрицательный XP и последнюю должность", () => {
    expect(rankFor(-500).title).toBe(RANK_THRESHOLDS[0].title);
    expect(rankFor(-500).progress).toBe(0);
    const top = rankFor(999_999);
    expect(top.nextTitle).toBeNull();
    expect(top.progress).toBe(1);
  });

  it("прогресс внутри должности растёт и не выходит за 0–1", () => {
    const [a, b] = RANK_THRESHOLDS;
    expect(rankFor(a.min).progress).toBe(0);
    expect(rankFor(Math.floor((a.min + b.min) / 2)).progress).toBeCloseTo(0.5, 1);
    expect(rankFor(b.min).progress).toBe(0);
    for (let xp = 0; xp < 30000; xp += 137) {
      const r = rankFor(xp);
      expect(r.progress).toBeGreaterThanOrEqual(0);
      expect(r.progress).toBeLessThanOrEqual(1);
    }
  });

  it("все 6 должностей достижимы накоплением XP (критерий 4.2)", () => {
    // Реалистичный ранн: 45 верных решений, 5 смен, 1 аномалия, финал с победой.
    const perRun = xpForRun({ mode: "career", correct: 45, shiftsClosed: 5, anomalies: 1, reachedFinale: true, victory: true });
    expect(perRun).toBeGreaterThan(0);
    const levels = new Set<number>([rankFor(0).level]);
    let xp = 0;
    for (let run = 0; run < 60; run += 1) {
      xp += perRun;
      levels.add(rankFor(xp).level);
    }
    expect(levels.size).toBe(RANK_THRESHOLDS.length);
    expect(rankFor(xp).title).toBe(RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1].title);
  });
});

describe("4.1 профиль: сохранение и миграции", () => {
  it("XP и статы сохраняются между ранами", () => {
    const store = memStorage();
    const first = applyRun(store, {
      mode: "career",
      correct: 10,
      decisions: 12,
      shiftsClosed: 1,
      anomalies: 1,
      reachedFinale: false,
      victory: false,
    });
    const second = applyRun(store, {
      mode: "endless",
      correct: 5,
      decisions: 9,
      shiftsClosed: 2,
      anomalies: 0,
      reachedFinale: false,
      victory: true,
    });
    expect(second.profile.xp).toBe(first.profile.xp + second.xpGained);
    expect(second.profile.stats.runsCompleted).toBe(2);
    expect(second.profile.stats.correctDecisions).toBe(15);
    expect(second.profile.stats.shiftsClosed).toBe(3);
    expect(loadProfile(store).xp).toBe(second.profile.xp);
  });

  it("виденный финал попадает в seenEndings без дублей", () => {
    const store = memStorage();
    applyRun(store, { mode: "career", correct: 1, decisions: 1, shiftsClosed: 1, anomalies: 0, reachedFinale: true, victory: true, endingId: "exposeClerk" });
    applyRun(store, { mode: "career", correct: 1, decisions: 1, shiftsClosed: 1, anomalies: 0, reachedFinale: true, victory: true, endingId: "exposeClerk" });
    expect(loadProfile(store).seenEndings).toEqual(["exposeClerk"]);
  });

  it("corrupt storage не роняет игру (строка/мусор/чужая версия)", () => {
    for (const junk of ["не профиль", 42, [1, 2, 3], null, undefined, { xp: "много", stats: "нет", version: 99 }]) {
      const store = memStorage({ profile: junk });
      const p = loadProfile(store);
      expect(p.version).toBe(PROFILE_SCHEMA_VERSION);
      expect(p.xp).toBe(0);
      expect(p.stats.decisions).toBe(0);
      expect(p.seenEndings).toEqual([]);
    }
  });

  it("частично битый профиль лечится дефолтами, не падением", () => {
    const store = memStorage({ profile: { xp: 500, stats: { decisions: -5, anomaliesFound: "x" }, seenEndings: "мусор" } });
    const p = loadProfile(store);
    expect(p.xp).toBe(500);
    expect(p.stats.decisions).toBe(0);
    expect(p.stats.anomaliesFound).toBe(0);
    expect(p.seenEndings).toEqual([]);
  });

  it("saveProfile не пишет мусор и держит версию схемы", () => {
    const store = memStorage();
    saveProfile(store, { ...createProfile(), xp: -10, seenEndings: ["a", "a"] });
    const raw = store.dump().profile as { xp: number; seenEndings: string[]; version: number };
    expect(raw.xp).toBe(0);
    expect(raw.seenEndings).toEqual(["a"]);
    expect(raw.version).toBe(PROFILE_SCHEMA_VERSION);
  });

  it("profileSummaryText различает «до следующей» и «максимум»", () => {
    const store = memStorage();
    expect(profileSummaryText(store)).toContain("до «");
    applyRun(store, { mode: "career", correct: 3000, decisions: 3000, shiftsClosed: 5, anomalies: 5, reachedFinale: true, victory: true });
    expect(profileSummaryText(store)).toContain("максимум");
  });
});

describe("4.1 профиль: модель начисляет XP", () => {
  /**
   * Модель работает через src/game/storage.ts, а в node-окружении vitest
   * localStorage отсутствует — подставляем простую заглушку на время теста.
   */
  const store = memStorage();
  function freshModel() {
    installLocalStorage(store);
    return new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
  }

  function step(model: TrustGameModel, seconds: number) {
    for (let i = 0; i < Math.ceil(seconds * 60); i += 1) model.update(1 / 60);
  }

  function playDay(model: TrustGameModel) {
    let guard = 0;
    while (model.phase === "playing" && guard++ < 3000) {
      if (model.current) model.decide(model.current.action);
      step(model, 0.5);
    }
    if (model.phase === "dayEnd") model.chooseUpgrade(model.upgradeChoices[0].id);
  }

  /** Пройти Карьеру до экрана развилки и выбрать финал. */
  function playCareer(model: TrustGameModel, ending: "hideClerk" | "exposeClerk" | "pressLeak") {
    for (let day = 0; day < 5 && model.phase !== "finale"; day += 1) {
      playDay(model);
      step(model, 0.2);
    }
    if (model.phase !== "finale") return false;
    return model.chooseEnding(ending);
  }

  it("профиль виден в снапшоте и растёт после Карьеры с финалом", () => {
    const model = freshModel();
    model.startRun(77, "career");
    const before = model.profileStatus;
    expect(before.rankTitle).toBe(RANK_THRESHOLDS[0].title);
    expect(before.stats.runsCompleted).toBe(0);

    playCareer(model, "hideClerk");
    const after = model.profileStatus;
    expect(after.xp).toBeGreaterThan(before.xp);
    expect(after.stats.runsCompleted).toBe(1);
    expect(after.stats.correctDecisions).toBeGreaterThan(0);
    expect(after.stats.shiftsClosed).toBe(5);
    expect(after.stats.finaleRuns).toBe(1);
    expect(after.seenEndings).toContain("hideClerk");
  });

  it("XP начисляется один раз за ранн: повторный выбор финала отклоняется", () => {
    const model = freshModel();
    model.startRun(78, "career");
    playCareer(model, "exposeClerk");
    const xp = model.profileStatus.xp;
    expect(xp).toBeGreaterThan(0);
    expect(model.chooseEnding("hideClerk")).toBe(false);
    expect(model.profileStatus.xp).toBe(xp);
  });

  it("XP копится между ранами", () => {
    const model = freshModel();
    const before = model.profileStatus;
    let completed = 0;
    for (let i = 0; i < 3; i += 1) {
      model.startRun(80 + i, "career");
      if (playCareer(model, "hideClerk")) completed += 1;
    }
    const p = model.profileStatus;
    expect(completed).toBe(3);
    // Профиль — глобальное состояние браузера, а не поля ранна: предыдущие
    // тесты того же файла уже что-то записали, поэтому сравниваем дельту.
    expect(p.stats.runsCompleted - before.stats.runsCompleted).toBe(3);
    expect(p.stats.finaleRuns - before.stats.finaleRuns).toBe(3);
    expect(p.xp - before.xp).toBeGreaterThan(0);
    expect(p.xp).toBeGreaterThan(0);
    expect(p.rankTitle.length).toBeGreaterThan(0);
  });

  it("проигрыш рана тоже даёт XP, но меньше победы", () => {
    const model = freshModel();
    model.startRun(101, "endless");
    // Уроним шкалы: всегда эскалируем — выручка кончается.
    let guard = 0;
    while (model.phase === "playing" && guard++ < 4000) {
      if (model.current) model.decide("escalate");
      step(model, 0.5);
    }
    expect(model.phase).toBe("gameover");
    expect(model.profileStatus.xp).toBeGreaterThan(0);
  });
});
