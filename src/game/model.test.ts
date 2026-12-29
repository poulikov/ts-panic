import { describe, expect, it } from "vitest";
import { COMEDY, comedyReady, comedyTriggered, revenueCrisis, slaPanic } from "./comedy";
import { TrustGameModel } from "./model";
import { UPGRADE_TREE, canBuyNode } from "./upgradeTree";

/** Доступные к покупке узлы (дерево 4.3). */
function buyable(model: TrustGameModel) {
  const owned = model.getSnapshot().upgradeTree.owned;
  return UPGRADE_TREE.filter((n) => canBuyNode(owned, n.id));
}
import { DAYS } from "./rules";
import { ALL_SCENARIOS as SCENARIOS } from "./scenarios-v2";
import type { Decision } from "./types";

function makeModel(seed = 12345) {
  const effects: string[] = [];
  const model = new TrustGameModel({
    onState: () => undefined,
    onEffect: (e) => effects.push(e.type),
  });
  model.startRun(seed);
  return { model, effects };
}

function step(model: TrustGameModel, seconds: number) {
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i++) model.update(1 / 60);
}

function solveCurrent(model: TrustGameModel) {
  const action = model.current!.action;
  model.decide(action);
  step(model, 0.8);
  return action;
}

function finishTutorial(model: TrustGameModel) {
  while (model.day === 1 && model.dayProcessed < 3 && model.phase === "playing") {
    solveCurrent(model);
  }
}

describe("TrustGameModel", () => {
  it("is deterministic for the same seed", () => {
    const a = makeModel(777);
    const b = makeModel(777);
    const seqA: string[] = [];
    const seqB: string[] = [];
    for (let i = 0; i < 6; i++) {
      seqA.push(a.model.current!.templateId);
      seqB.push(b.model.current!.templateId);
      solveCurrent(a.model);
      solveCurrent(b.model);
    }
    expect(seqA).toEqual(seqB);
    expect(a.model.score).toBe(b.model.score);
  });

  it("forgives wrong stamps in the 3-step tutorial and reveals context", () => {
    const { model } = makeModel();
    const wrong: Decision = model.current!.action === "remove" ? "keep" : "remove";
    const before = { ...model.metrics };
    model.decide(wrong);
    expect(model.metrics).toEqual(before);
    expect(model.dayProcessed).toBe(0);
    expect(model.current!.contextRevealed).toBe(true);
    expect(model.feedback?.title).toContain("штраф 0");
    solveCurrent(model);
    expect(model.dayProcessed).toBe(1);
  });

  it("charges scanner in SLA seconds with cooldown and cheaper upgrade", () => {
    const { model } = makeModel();
    finishTutorial(model);
    const slaBefore = model.current!.slaLeft;
    expect(model.scanContext()).toBe(true);
    expect(model.current!.contextRevealed).toBe(true);
    expect(slaBefore - model.current!.slaLeft).toBeCloseTo(3.5, 3);
    expect(model.scannerCooldown).toBeCloseTo(4, 3);

    // Scan never insta-kills a nearly expired card.
    model.scannerCooldown = 0;
    model.current!.contextRevealed = false;
    model.current!.slaLeft = 1.2;
    model.scanContext();
    expect(model.current!.slaLeft).toBeGreaterThanOrEqual(0.5);

    solveCurrent(model);
    expect(model.scannerCooldown).toBeGreaterThan(3);
    expect(model.scanContext()).toBe(false);

    model.ownedUpgrades.push("scanner");
    model.scannerCooldown = 0;
    const slaBeforeUpgrade = model.current!.slaLeft;
    expect(model.scanContext()).toBe(true);
    expect(slaBeforeUpgrade - model.current!.slaLeft).toBeCloseTo(1.5, 3);
    expect(model.scannerCooldown).toBeCloseTo(2, 3);
  });

  it("coffee slows down SLA drain and consumes cups", () => {
    const { model } = makeModel();
    finishTutorial(model);
    const beforeCups = model.coffeeLeft;
    expect(model.useCoffee()).toBe(true);
    expect(model.coffeeLeft).toBe(beforeCups - 1);
    const startSla = model.current!.slaLeft;
    step(model, 2);
    const coffeeDrain = startSla - model.current!.slaLeft;
    expect(coffeeDrain).toBeLessThan(0.75);
  });

  it("sponsor removal trades revenue for safety and prShield softens first mistake", () => {
    const { model } = makeModel();
    finishTutorial(model);
    model.current = { ...model.current!, action: "remove", sponsor: true, severe: 0 };
    const revBefore = model.metrics.revenue;
    const safeBefore = model.metrics.safety;
    model.decide("remove");
    expect(model.metrics.safety).toBeGreaterThan(safeBefore);
    expect(model.metrics.revenue).toBeLessThan(revBefore - 4);

    model.ownedUpgrades.push("prShield");
    step(model, 0.8);
    model.streak = 5;
    model.current = { ...model.current!, action: "keep", sponsor: false, severe: 0 };
    const trustBefore = model.metrics.trust;
    model.decide("remove");
    expect(model.prShieldUsed).toBe(true);
    expect(model.feedback?.kind).toBe("neutral");
    expect(model.streak).toBe(5);
    expect(trustBefore - model.metrics.trust).toBeLessThanOrEqual(7);
  });

  it("freezes SLA in pause and manual, and restores return phase", () => {
    const { model } = makeModel();
    const sla = model.current!.slaLeft;
    model.pause(true);
    expect(model.phase).toBe("paused");
    expect(model.pausedByBlur).toBe(true);
    step(model, 3);
    expect(model.current!.slaLeft).toBeCloseTo(sla, 5);

    model.openManual();
    expect(model.phase).toBe("manual");
    expect(model.returnPhase).toBe("paused");
    model.closeManual();
    expect(model.phase).toBe("paused");
    model.resume();
    expect(model.phase).toBe("playing");
  });

  it("completes day and buys the cheapest node of the tree", () => {
    const { model } = makeModel();
    const quota = DAYS[0].quota;
    while (model.phase === "playing" && model.dayProcessed < quota) {
      solveCurrent(model);
    }
    expect(model.phase).toBe("dayEnd");
    // Старый экран «3 случайных» удалён (4.3): выбор — дерево узлов.
    expect(model.upgradeChoices.length).toBe(0);
    expect(model.dayStats?.processed).toBe(quota);
    const before = model.getSnapshot().upgradeTree.points;
    expect(before).toBeGreaterThan(0);
    const pick = buyable(model)[0].id;
    model.buyUpgrade(pick, true);
    expect(model.phase).toBe("playing");
    expect(model.day).toBe(2);
    expect(model.hasUpgrade(pick)).toBe(true);
  });

  it("triggers game over with cause when safety reaches zero", () => {
    const { model } = makeModel();
    finishTutorial(model);
    model.metrics.safety = 3;
    model.current = { ...model.current!, action: "remove", severe: 50 };
    model.decide("keep");
    step(model, 0.9);
    expect(model.phase).toBe("gameover");
    expect(model.endInfo?.victory).toBe(false);
    expect(model.endInfo?.title).toBe("Безопасность платформы — 0");
  });

  it("awards victory after surviving all five days", () => {
    const { model } = makeModel(42);
    let guard = 0;
    while (model.phase !== "victory" && model.phase !== "gameover" && guard++ < 200) {
      if (model.phase === "dayEnd") {
        model.quickPickUpgrade();
      } else if (model.phase === "finale") {
        // Развилка финала (3.2): тест проходит по ветке «скрыть улики» (доступна всегда).
        expect(model.chooseEnding("hideClerk")).toBe(true);
      } else if (model.phase === "playing") {
        solveCurrent(model);
      } else {
        step(model, 0.5);
      }
    }
    expect(model.phase).toBe("victory");
    expect(model.endInfo?.victory).toBe(true);
    expect(model.endInfo?.endingId).toBe("hideClerk");
    expect(model.endInfo?.epilogue?.length).toBeGreaterThanOrEqual(10);
  });

  it("endless mode has no tutorial, progresses through breaks and ramps difficulty", () => {
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(555, "endless", "none");
    expect(model.phase).toBe("playing");
    expect(model.getSnapshot().tutorialTip).toBeNull();
    expect(model.getDayCfg().quota).toBe(12);

    model.metrics.safety = 60;
    while (model.phase === "playing") solveCurrent(model);
    expect(model.phase).toBe("dayEnd");
    expect(model.metrics.safety).toBeGreaterThan(60); // break heals metrics
    // 4.3: «3 случайных» заменены деревом, очков повышений должно хватить на узел.
    expect(model.getSnapshot().upgradeTree.points).toBeGreaterThan(0);
    expect(model.getSnapshot().upgradeTree.owned.length).toBe(0);

    const firstSla = model.getDayCfg(1).slaSeconds;
    model.quickPickUpgrade();
    expect(model.day).toBe(2);
    expect(model.phase).toBe("playing");
    expect(model.getDayCfg(3).slaSeconds).toBeLessThan(firstSla);
    expect(model.getDayCfg(10).slaSeconds).toBeGreaterThanOrEqual(6);
  });

  it("daily case uses one shared deterministic sequence regardless of player choices", () => {
    const a = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    const b = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    a.startRun(undefined, "daily", "none");
    b.startRun(undefined, "daily", "none");
    expect(a.dailyKey).toBe(b.dailyKey);

    const seqA: string[] = [];
    const seqB: string[] = [];
    for (let i = 0; i < 12; i++) {
      b.metrics.safety = 85;
      b.metrics.trust = 85;
      b.metrics.revenue = 85;
      const ca = a.current!;
      const cb = b.current!;
      seqA.push(`${ca.templateId}|${ca.action}|${ca.context}|${ca.text}|${ca.aiAction}`);
      seqB.push(`${cb.templateId}|${cb.action}|${cb.context}|${cb.text}|${cb.aiAction}`);
      solveCurrent(a);
      const wrong: Decision = cb.action === "keep" ? "remove" : "keep";
      b.decide(wrong);
      step(b, 0.8);
    }
    expect(seqA).toEqual(seqB);
  });

  it("daily case finishes in victory after 18 cases and rewards unbroken pact", () => {
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(undefined, "daily", "zeroScan");
    expect(model.getDayCfg().quota).toBe(18);
    let guard = 0;
    while (model.phase === "playing" && guard++ < 30) solveCurrent(model);
    expect(model.phase).toBe("victory");
    expect(model.pactBroken).toBe(false);
    expect(model.unlockedIds).toContain("daily_clear");
    expect(model.unlockedIds).toContain("pact_fulfilled");
    expect(model.endInfo?.reason).toContain("Пакт");
  });

  it("fork templates produce multiple distinct correct actions for the same text", () => {
    const forkIds = new Set(SCENARIOS.filter((s) => s.variants?.length).map((s) => s.id));
    expect(forkIds.size).toBeGreaterThanOrEqual(15);
    const outcomes = new Map<string, Set<Decision>>();
    for (let seed = 1; seed <= 12; seed++) {
      const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
      model.startRun(seed * 97, "endless", "none");
      let guard = 0;
      while (model.day <= 3 && guard++ < 80) {
        if (model.phase === "dayEnd") {
          model.quickPickUpgrade();
        } else if (model.phase === "playing") {
          const c = model.current!;
          if (forkIds.has(c.templateId)) {
            if (!outcomes.has(c.templateId)) outcomes.set(c.templateId, new Set());
            outcomes.get(c.templateId)!.add(c.action);
          }
          solveCurrent(model);
        } else break;
      }
    }
    const multiOutcome = [...outcomes.values()].filter((set) => set.size >= 2).length;
    expect(multiOutcome).toBeGreaterThanOrEqual(8);
  });

  it("pacts apply rules: salesFriend breaks on sponsor removal, zeroScan breaks on manual scan, tightSla cuts SLA", () => {
    const base = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    base.startRun(99, "endless", "none");

    const sales = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    sales.startRun(99, "endless", "salesFriend");
    expect(sales.pactMultiplier).toBe(1.5);
    sales.current = { ...sales.current!, sponsor: true, action: "remove", severe: 10 };
    sales.decide("remove");
    expect(sales.pactBroken).toBe(true);
    expect(sales.pactMultiplier).toBe(1);

    const scanPact = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    scanPact.startRun(99, "endless", "zeroScan");
    expect(scanPact.scanContext()).toBe(true);
    expect(scanPact.current!.contextRevealed).toBe(true);
    expect(scanPact.pactBroken).toBe(true);

    const tight = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    tight.startRun(99, "endless", "tightSla");
    expect(tight.current!.slaTotal).toBeCloseTo(base.current!.slaTotal * 0.75, 1);
    expect(tight.coffeeCapacity).toBe(4);
    expect(tight.coffeeLeft).toBe(4);
  });

  it("unlocks persistent achievements on streak milestones", () => {
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(321, "endless", "none");
    for (let i = 0; i < 16; i++) {
      if (model.phase === "dayEnd") model.quickPickUpgrade();
      if (model.phase !== "playing") break;
      model.metrics.revenue = Math.max(model.metrics.revenue, 60);
      solveCurrent(model);
    }
    expect(model.unlockedIds).toContain("streak_15");
    expect(model.getSnapshot().achievements.some((a) => a.id === "streak_15")).toBe(true);
  });
});

describe("comedy core (задача 1.3: пороги и кулдауны)", () => {
  it("triggers shredder smoke only on every 10th removal of the shift", () => {
    expect(comedyTriggered(1, COMEDY.SHRED_EVERY_REMOVALS, 0)).toBe(false);
    expect(comedyTriggered(9, COMEDY.SHRED_EVERY_REMOVALS, 8)).toBe(false);
    expect(comedyTriggered(10, COMEDY.SHRED_EVERY_REMOVALS, 9)).toBe(true);
    // Один и тот же счётчик дважды не должен повторно дёргать эффект.
    expect(comedyTriggered(10, COMEDY.SHRED_EVERY_REMOVALS, 10)).toBe(false);
    expect(comedyTriggered(20, COMEDY.SHRED_EVERY_REMOVALS, 19)).toBe(true);
  });

  it("triggers the pneumatic tube shot on every 5th escalation with a cooldown", () => {
    expect(comedyTriggered(4, COMEDY.PNEUMO_EVERY_ESCALATIONS, 3)).toBe(false);
    expect(comedyTriggered(5, COMEDY.PNEUMO_EVERY_ESCALATIONS, 4)).toBe(true);
    expect(comedyTriggered(10, COMEDY.PNEUMO_EVERY_ESCALATIONS, 9)).toBe(true);
    // Кулдауны: сразу после выстрела повторного выстрела нет, через N секунд — есть.
    expect(comedyReady(10, 8, COMEDY.PNEUMO_COOLDOWN)).toBe(false);
    expect(comedyReady(13, 8, COMEDY.PNEUMO_COOLDOWN)).toBe(true);
    // «Ещё не стреляли» — lastAt = -Infinity всегда готово к первому выстрелу.
    expect(comedyReady(0.5, -Infinity, COMEDY.PNEUMO_COOLDOWN)).toBe(true);
  });

  it("flags chair panic below the panic SLA threshold only", () => {
    expect(slaPanic(2.5, 12)).toBe(true);
    expect(slaPanic(3, 12)).toBe(true);
    expect(slaPanic(3.1, 12)).toBe(false);
    expect(slaPanic(0, 12)).toBe(false); // таймаут уже сработал — паниковать нечего
    expect(slaPanic(1, 0)).toBe(false); // карточки нет
  });

  it("flags fire particles only when revenue is below the crisis threshold", () => {
    expect(revenueCrisis(24)).toBe(true);
    expect(revenueCrisis(25)).toBe(false);
    expect(revenueCrisis(100)).toBe(false);
    expect(comedyReady(100, 95, COMEDY.FIRE_COOLDOWN)).toBe(false);
    expect(comedyReady(101, 95, COMEDY.FIRE_COOLDOWN)).toBe(true);
  });

  it("counts removals of the current shift in telemetry and resets them per day", () => {
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    model.startRun(2024, "endless", "none");
    expect(model.getTelemetry().dayRemovals).toBe(0);
    expect(model.getSnapshot().actionCounts.remove).toBe(0);

    // Проходим карточки до первого «удаление по карточке».
    let removals = 0;
    for (let guard = 0; guard < 60 && removals === 0; guard++) {
      if (model.phase !== "playing") break;
      const wanted: Decision = "remove";
      model.decide(wanted);
      if (model.getTelemetry().dayRemovals > 0) removals = 1;
      else model.update(0.5);
    }
    expect(removals).toBe(1);
    expect(model.getTelemetry().dayRemovals).toBe(1);
    expect(model.getSnapshot().actionCounts.remove).toBe(1);
  });
});
