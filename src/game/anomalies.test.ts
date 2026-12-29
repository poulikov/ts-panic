import { describe, expect, it } from "vitest";
import {
  ANOMALY_ACHIEVEMENTS,
  ANOMALY_CHANCE,
  ANOMALY_REPORT_LINES,
  ANOMALY_SCENARIOS,
} from "./anomalies";
import { TrustGameModel } from "./model";
import { ACHIEVEMENTS } from "./rules";
import { ALL_SCENARIOS as SCENARIOS } from "./scenarios-v2";
import type { Decision, Metrics } from "./types";

function makeModel(seed = 12345, mode: "career" | "endless" | "daily" = "career") {
  const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
  model.startRun(seed, mode);
  return model;
}

function step(model: TrustGameModel, seconds: number) {
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i += 1) model.update(1 / 60);
}

function solveCurrent(model: TrustGameModel) {
  if (!model.current) {
    step(model, 1);
    return;
  }
  model.decide(model.current.action);
  step(model, 0.8);
}

/** Доиграть обучение 1-го дня, чтобы аномалии могли спавниться. */
function finishTutorial(model: TrustGameModel) {
  while (model.day === 1 && model.dayProcessed < 3 && model.phase === "playing") {
    solveCurrent(model);
  }
}

describe("аномальные сценарии (задача 2.2)", () => {
  it("не меньше 5 аномальных шаблонов", () => {
    expect(ANOMALY_SCENARIOS.length).toBeGreaterThanOrEqual(5);
  });

  it("все аномалии помечены флагом anomaly и имеют уникальные id", () => {
    const ids = new Set<string>();
    for (const s of ANOMALY_SCENARIOS) {
      expect(s.anomaly).toBe(true);
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
    }
  });

  it("аномалии не пересекаются с обычным пулом сценариев", () => {
    const normalIds = new Set(SCENARIOS.map((s) => s.id));
    for (const s of ANOMALY_SCENARIOS) {
      expect(normalIds.has(s.id)).toBe(false);
    }
  });

  it("аномалии мягче обычных по severe (меньше давление на шкалы)", () => {
    for (const s of ANOMALY_SCENARIOS) {
      expect(s.severe ?? 0).toBeLessThanOrEqual(6);
    }
  });

  it("частота спавна редкая (≤ 5%)", () => {
    expect(ANOMALY_CHANCE).toBeLessThanOrEqual(0.05);
  });
});

/**
 * Критерий приёмки 2.2: каждая аномалия проходит все три исхода без ошибок модели.
 * Точечно подсовываем шаблон в текущий кейс и прогоняем верный/неверный штамп и таймаут.
 */
describe("аномалии под всеми исходами", () => {
  function runTemplate(templateId: string, outcome: "correct" | "wrong" | "timeout") {
    const model = makeModel(4242);
    finishTutorial(model);
    // Найдём момент, когда модель готова к решению, и подставим шаблон напрямую.
    // Делается через публичный контракт: инстанс берётся из пула, поэтому для точечной
    // проверки используем внутренний хак — подменяем queue на наш шаблон.
    const anyModel = model as unknown as {
      queue: unknown[];
      current: { action: Decision; templateId: string; severe: number; anomaly?: boolean } | null;
      makeInstance: (t: unknown, a?: Decision) => unknown;
      spawnNext: () => void;
      metrics: Metrics;
    };
    const template = ANOMALY_SCENARIOS.find((s) => s.id === templateId)!;
    anyModel.current = anyModel.makeInstance(template) as never;
    const metricsBefore = { ...model.metrics };

    if (outcome === "correct") {
      model.decide((anyModel.current as { action: Decision }).action);
    } else if (outcome === "wrong") {
      const action = (anyModel.current as { action: Decision }).action;
      model.decide(action === "remove" ? "keep" : "remove");
    } else {
      // Таймаут: просто гоняем время, пока SLA не истечёт.
      let guard = 0;
      while (model.phase === "playing" && guard < 60 * 40) {
        model.update(1 / 60);
        guard += 1;
      }
    }
    step(model, 1);
    // Ни фазы, ни метрики не должны выйти за допустимые границы.
    expect(["playing", "dayEnd", "gameover", "victory"]).toContain(model.phase);
    expect(Number.isFinite(model.score)).toBe(true);
    for (const key of ["safety", "trust", "revenue"] as const) {
      expect(Number.isFinite(model.metrics[key])).toBe(true);
      expect(model.metrics[key]).toBeGreaterThanOrEqual(0);
      expect(model.metrics[key]).toBeLessThanOrEqual(100);
    }
    void metricsBefore;
  }

  for (const template of ANOMALY_SCENARIOS) {
    it(`${template.id}: correct/wrong/timeout без ошибок`, () => {
      runTemplate(template.id, "correct");
      runTemplate(template.id, "wrong");
      runTemplate(template.id, "timeout");
    });
  }
});

describe("награды аномалий", () => {
  it("достижения аномалий существуют в реестре ACHIEVEMENTS", () => {
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    for (const id of Object.values(ANOMALY_ACHIEVEMENTS)) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it("три уникальных достижения из критерия приёмки присутствуют", () => {
    const titles = ACHIEVEMENTS.map((a) => a.title);
    expect(titles).toContain("Кот одобрен");
    expect(titles).toContain("Клерк тронут");
    expect(titles).toContain("404 найден");
  });

  it("строка отчёта есть для каждой аномалии", () => {
    for (const s of ANOMALY_SCENARIOS) {
      expect(typeof ANOMALY_REPORT_LINES[s.id]).toBe("string");
    }
  });
});

describe("интеграция аномалий в ранне", () => {
  it("аномалии не спавнятся раньше ANOMALY_MIN_PROCESSED кейсов", () => {
    const model = makeModel(9001);
    for (let i = 0; i < 3; i += 1) {
      solveCurrent(model);
      expect(model.current?.anomaly).toBeUndefined();
    }
  });

  it("Daily-сид не ломается решениями игрока и состоянием Клерка", () => {
    // Карьера без обучения: первый день прощает ошибки и не двигает ленту.
    const a = makeModel(31337, "endless");
    const b = makeModel(31337, "endless");
    const queueOf = (m: TrustGameModel) => {
      const snap = m.getSnapshot();
      return [snap.current?.templateId ?? "—", ...snap.nextCases.map((c) => c.templateId)];
    };
    const seqA: string[][] = [];
    const seqB: string[][] = [];
    let aMistakes = 0;
    for (let i = 0; i < 14 && a.phase === "playing" && b.phase === "playing"; i += 1) {
      seqA.push(queueOf(a));
      seqB.push(queueOf(b));
      if (a.current) {
        const wrong: Decision = a.current.action === "remove" ? "keep" : "remove";
        a.decide(wrong);
        aMistakes += 1;
      }
      if (b.current) b.decide(b.current.action);
      // Синхронный шаг: обе модели живут одинаковое время.
      step(a, 0.8);
      step(b, 0.8);
    }
    expect(aMistakes).toBeGreaterThan(5);
    expect(seqA).toEqual(seqB);
    // Лента действительно двигалась (иначе сравнение тривиально).
    expect(new Set(seqA.flat()).size).toBeGreaterThan(3);
  });

  it("счётчик аномалий за ранн растёт только на аномальных кейсах", () => {
    const model = makeModel(555);
    finishTutorial(model);
    let anomaliesSeen = 0;
    for (let i = 0; i < 20 && model.current; i += 1) {
      if (model.current.anomaly) anomaliesSeen += 1;
      solveCurrent(model);
    }
    expect(Number.isFinite(model.anomaliesFound)).toBe(true);
    expect(model.anomaliesFound).toBe(anomaliesSeen);
  });

  it("не больше одной аномалии в смене", () => {
    for (const seed of [1, 7, 99, 2024, 4096]) {
      const model = makeModel(seed);
      finishTutorial(model);
      let inDay = 0;
      for (let i = 0; i < 25; i += 1) {
        if (model.phase !== "playing") break;
        if (model.current?.anomaly) inDay += 1;
        solveCurrent(model);
      }
      expect(inDay).toBeLessThanOrEqual(1);
    }
  });
});

/**
 * Дуга Клерка-9000 в бою (критерий приёмки 2.1): забастовка действительно
 * отключает совет, а настроение не ломает Daily-сид.
 */
describe("дуга Клерка в модели", () => {
  it("настроение доступно в снапшоте с самого старта", () => {
    const model = makeModel(777, "endless");
    const snap = model.getSnapshot();
    expect(snap.clerk.mood).toBeGreaterThanOrEqual(0);
    expect(snap.clerk.mood).toBeLessThanOrEqual(100);
    expect(typeof snap.clerk.hudLabel).toBe("string");
    expect(snap.clerk.striking).toBe(false);
  });

  /**
   * Промашиваем только те кейсы, где совет Клерка совпадает с истинным решением:
   * именно такие споры двигают дугу. Кофе подкрашиваем, чтобы не уйти в game over.
   */
  function disputeUntilStrike(model: TrustGameModel): boolean {
    for (let guard = 0; guard < 400; guard += 1) {
      const snap = model.getSnapshot();
      if (snap.clerk.striking) return true;
      if (model.phase !== "playing") return false;
      if (!model.current) {
        step(model, 1);
        continue;
      }
      if (model.current.aiAction === model.current.action) {
        const action = model.current.action;
        model.decide(action === "remove" ? "keep" : "remove");
        step(model, 0.8);
      } else {
        // Кейс, где ИИ сам ошибся: ставим верный штамп, чтобы не копить промахи не по делу.
        model.decide(model.current.action);
        step(model, 0.8);
      }
      if (model.phase !== "playing") return false;
    }
    return false;
  }

  it("5 промахов против совета Клерка → забастовка отключает совет и даёт кофе", () => {
    const model = makeModel(777, "endless");
    const dbg: string[] = [];
    // Подстраховываем шкалы: промахи бьют по ним сильнее, чем двигают дугу.
    for (let guard = 0; guard < 40 && !model.getSnapshot().clerk.striking; guard += 1) {
      if (model.phase !== "playing") break;
      const c = model.current;
      if (!c) {
        step(model, 1);
        continue;
      }
      // Спорим с Клерком всегда, когда он уверен: дуга должна двигаться.
      const wrong: Decision = c.action === "remove" ? "keep" : "remove";
      model.decide(wrong);
      step(model, 0.8);
      dbg.push(`W ${wrong}/${c.action} ai=${c.aiAction} mood=${model.getSnapshot().clerk.mood} strikes=${model.getSnapshot().clerk.strikes} phase=${model.phase}`);
      // Вернём шкалы, чтобы не уйти в game over до пятого промаха.
      model.metrics.safety = 100;
      model.metrics.trust = 100;
      model.metrics.revenue = 100;
    }
    const snap = model.getSnapshot();
    expect(snap.clerk.strikes).toBe(1);
    expect(snap.clerk.strikeLeft).toBeGreaterThan(0);
    expect(snap.clerk.striking).toBe(true);
    // Кофе от профсоюза ИИ начислен сверх стартового запаса.
    expect(model.coffeeLeft).toBeGreaterThan(2);
  });

  it("совет Клерка остаётся в данных, но помечен отключённым во время забастовки", () => {
    const model = makeModel(777, "endless");
    for (let guard = 0; guard < 40 && !model.getSnapshot().clerk.striking; guard += 1) {
      if (model.phase !== "playing") break;
      const c = model.current;
      if (!c) {
        step(model, 1);
        continue;
      }
      const wrong: Decision = c.action === "remove" ? "keep" : "remove";
      model.decide(wrong);
      step(model, 0.8);
      model.metrics.safety = 100;
      model.metrics.trust = 100;
      model.metrics.revenue = 100;
    }
    const snap = model.getSnapshot();
    expect(snap.clerk.striking).toBe(true);
    const before = snap.clerk.strikeLeft;
    expect(before).toBeGreaterThan(0);
    if (model.current) model.decide(model.current.action);
    step(model, 0.8);
    const after = model.getSnapshot().clerk.strikeLeft;
    expect(after).toBeLessThanOrEqual(before);
    // Совет либо ещё отключён, либо уже вернулся после STRIKE_CASES кейсов.
    expect(model.getSnapshot().clerk.striking || model.getSnapshot().clerk.strikeLeft === 0).toBe(true);
  });

  it("строка «Статус Клерка» попадает в EndInfo", () => {
    const model = makeModel(777, "endless");
    // Доводим до конца смены.
    let guard = 0;
    while (model.phase === "playing" && guard < 400) {
      if (model.current) model.decide(model.current.action);
      step(model, 0.8);
      guard += 1;
    }
    // Статус доступен и в бою, и на экране конца смены.
    const line = model.getSnapshot().clerk.statusLine;
    expect(typeof line).toBe("string");
    expect(line.length).toBeGreaterThan(10);
    expect(line).toContain("Настроение");
  });
});
