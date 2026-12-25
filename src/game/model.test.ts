import { describe, expect, it } from "vitest";
import { TrustGameModel } from "./model";
import { DAYS } from "./rules";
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

  it("enforces scanner cooldown and scanner upgrade speed", () => {
    const { model } = makeModel();
    finishTutorial(model);
    expect(model.scanContext()).toBe(true);
    expect(model.current!.contextRevealed).toBe(true);
    expect(model.scannerCooldown).toBeCloseTo(8, 3);

    solveCurrent(model);
    expect(model.scannerCooldown).toBeGreaterThan(6);
    expect(model.scanContext()).toBe(false);

    model.ownedUpgrades.push("scanner");
    model.scannerCooldown = 0;
    expect(model.scanContext()).toBe(true);
    expect(model.scannerCooldown).toBeCloseTo(3.5, 3);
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

  it("completes day into upgrade draft and applies chosen perk", () => {
    const { model } = makeModel();
    const quota = DAYS[0].quota;
    while (model.phase === "playing" && model.dayProcessed < quota) {
      solveCurrent(model);
    }
    expect(model.phase).toBe("dayEnd");
    expect(model.upgradeChoices.length).toBe(3);
    expect(model.dayStats?.processed).toBe(quota);
    const pick = model.upgradeChoices[0].id;
    model.chooseUpgrade(pick);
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
        model.chooseUpgrade(model.upgradeChoices[0].id);
      } else if (model.phase === "playing") {
        solveCurrent(model);
      } else {
        step(model, 0.5);
      }
    }
    expect(model.phase).toBe("victory");
    expect(model.endInfo?.victory).toBe(true);
    expect(model.endInfo?.reason).toContain("Все 5 смен");
  });
});
