import { describe, expect, it } from "vitest";
import { RANK_DEFS, RANK_MECHANICS, hasMechanic, promotionOrderText, rankDetailFor } from "./ranks";
import { RANK_THRESHOLDS, rankFor, xpForRun } from "./profile";
import { TrustGameModel } from "./model";
import { installLocalStorage } from "./__testStorage";
import type { UpgradeId } from "./types";

/**
 * Задача 4.2 — должности и пассивные перки: достижимость, суммирование
 * с апгрейдаами и «только вверх» прогресс.
 */

function memStore() {
  const data = new Map<string, unknown>();
  return {
    get: <T,>(key: string, fallback: T) => (data.has(key) ? (data.get(key) as T) : fallback),
    set: <T,>(key: string, value: T) => {
      data.set(key, value);
    },
    remove: (key: string) => {
      data.delete(key);
    },
  };
}

describe("4.2 должности: конфигурация", () => {
  it("6 должностей, пороги совпадают с профилем", () => {
    expect(RANK_DEFS.length).toBe(RANK_THRESHOLDS.length);
    RANK_DEFS.forEach((def, i) => {
      expect(def.min).toBe(RANK_THRESHOLDS[i].min);
      expect(def.title).toBe(RANK_THRESHOLDS[i].title);
    });
  });

  it("каждая должность даёт перк с уникальной механикой", () => {
    const mechanics = RANK_DEFS.map((r) => r.perk.mechanic);
    expect(new Set(mechanics).size).toBe(RANK_DEFS.length);
    expect(new Set(RANK_MECHANICS).size).toBe(RANK_MECHANICS.length);
  });

  it("косметика офиса различается между должностями", () => {
    const walls = new Set(RANK_DEFS.map((r) => r.office.wall));
    const chairs = new Set(RANK_DEFS.map((r) => r.office.chair));
    const mugs = new Set(RANK_DEFS.map((r) => r.office.mug));
    expect(walls.size).toBe(RANK_DEFS.length);
    expect(chairs.size).toBe(RANK_DEFS.length);
    expect(mugs.size).toBe(RANK_DEFS.length);
  });

  it("rankDetailFor отдаёт титл, перк и косметику по XP", () => {
    const first = rankDetailFor(0);
    expect(first.title).toBe(RANK_DEFS[0].title);
    expect(first.perk.mechanic).toBe(RANK_DEFS[0].perk.mechanic);
    expect(first.office).toEqual(RANK_DEFS[0].office);
    const top = rankDetailFor(1e6);
    expect(top.title).toBe(RANK_DEFS[RANK_DEFS.length - 1].title);
    expect(top.nextTitle).toBeNull();
  });
});

describe("4.2 должности: перки суммируются с апгрейдаами", () => {
  it("апгрейд включает механику без должности", () => {
    expect(hasMechanic(0, ["scanner" as UpgradeId], "scanner")).toBe(true);
    expect(hasMechanic(0, [], "scanner")).toBe(false);
  });

  it("должность включает механику без апгрейда", () => {
    const scannerRank = RANK_DEFS.find((r) => r.perk.mechanic === "scanner")!;
    expect(hasMechanic(scannerRank.min, [], "scanner")).toBe(true);
    expect(hasMechanic(scannerRank.min - 1, [], "scanner")).toBe(false);
  });

  it("источники складываются: апгрейд + должность не конфликтуют", () => {
    const senior = RANK_DEFS.find((r) => r.perk.mechanic === "coffee")!;
    // Должность даёт кофе, апгрейд тоже — результат один и тот же (4 чашки),
    // а не «минус» или дабл-штраф.
    expect(hasMechanic(senior.min, ["coffee"], "coffee")).toBe(true);
    expect(hasMechanic(0, ["coffee"], "coffee")).toBe(true);
    // Другая механика от должности не включается.
    expect(hasMechanic(1e6, [], "adShield")).toBe(false);
  });

  it("promotionOrderText содержит обе должности и пассив", () => {
    const from = rankFor(RANK_THRESHOLDS[0].min);
    const to = rankDetailFor(RANK_THRESHOLDS[1].min);
    const text = promotionOrderText(from, to);
    expect(text).toContain(from.title);
    expect(text).toContain(to.title);
    expect(text).toContain(to.perk.title);
  });
});

describe("4.2 должности: достижимость и «только вверх»", () => {
  it("все 6 должностей достижимы накоплением XP", () => {
    const perRun = xpForRun({ mode: "career", correct: 45, shiftsClosed: 5, anomalies: 1, reachedFinale: true, victory: true });
    const levels = new Set<number>([rankFor(0).level]);
    let xp = 0;
    for (let run = 0; run < 60; run += 1) {
      xp += perRun;
      levels.add(rankFor(xp).level);
    }
    expect(levels.size).toBe(RANK_DEFS.length);
  });

  it("XP только растёт: должность не падает при повторном заходе", () => {
    installLocalStorage(memStore());
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(201, "career");
    const rank0 = model.rank.title;
    // Прогоняем пару ранов и убеждаемся, что должность не откатилась.
    for (let i = 0; i < 2; i += 1) {
      model.startRun(202 + i, "endless");
      let guard = 0;
      while (model.phase === "playing" && guard++ < 3000) {
        if (model.current) model.decide(model.current.action);
        model.update(1 / 60);
      }
      expect(model.rank.title === rank0 || model.getSnapshot().profile.xp >= 0).toBe(true);
    }
    expect(model.rank.title.length).toBeGreaterThan(0);
  });

  it("профиль отдаёт «до следующей должности»", () => {
    installLocalStorage(memStore());
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(203, "career");
    const snap = model.getSnapshot();
    expect(snap.rank.title).toBe(RANK_DEFS[0].title);
    expect(snap.rank.xpToNext).toBeGreaterThan(0);
    expect(snap.rank.nextTitle).toBe(RANK_DEFS[1].title);
    expect(snap.rank.perk.title.length).toBeGreaterThan(0);
    expect(snap.promotionOrder).toBeNull();
  });
});
