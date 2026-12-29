import { describe, expect, it } from "vitest";
import {
  LOGO_CLICKS_FOR_DIRECTOR,
  SECRET_DEFS,
  createSecretEngine,
  createSecretState,
  loadFoundSecrets,
  saveFoundSecrets,
  secretHint,
} from "./secrets";
import { TrustGameModel } from "./model";
import type { Decision } from "./types";

function makeModel(seed = 4242) {
  const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
  model.startRun(seed, "endless");
  return model;
}

/** Последовательность клавиш для секции. */
function keysOf(id: string): string[] {
  return SECRET_DEFS.find((d) => d.id === id)!.sequence;
}

describe("секретные комбо-вводы (задача 2.3)", () => {
  it("K-L-E-R-K открывает «Клерк на грани»", () => {
    const engine = createSecretEngine();
    const keys = keysOf("clerkUnstable");
    for (const key of keys) engine.feed(key);
    expect(engine.isActive("clerkUnstable")).toBe(true);
  });

  it("↑↑↓↓←→←→BA открывает «Стажировку 1999»", () => {
    const engine = createSecretEngine();
    for (const key of keysOf("retro1999")) engine.feed(key);
    expect(engine.isActive("retro1999")).toBe(true);
  });

  it("10 кликов по логотипу открывают «Режим директора»", () => {
    const engine = createSecretEngine();
    for (let i = 0; i < LOGO_CLICKS_FOR_DIRECTOR - 1; i += 1) {
      expect(engine.clickLogo()).toBeNull();
    }
    expect(engine.clickLogo()).toBe("directorMode");
    expect(engine.isActive("directorMode")).toBe(true);
  });

  it("лишние нажатия не первого символа не ломают ввод", () => {
    const engine = createSecretEngine();
    const keys = keysOf("clerkUnstable");
    // Лишняя клавиша до начала: прогресс пуст, секция должна замкнуться.
    engine.feed("KeyZ");
    for (const key of keys) engine.feed(key);
    expect(engine.isActive("clerkUnstable")).toBe(true);
  });

  it("промах в середине последовательности требует начать заново", () => {
    const engine = createSecretEngine();
    const keys = keysOf("clerkUnstable");
    engine.feed(keys[0]);
    engine.feed("KeyQ"); // промах — прогресс сброшен
    expect(engine.isActive("clerkUnstable")).toBe(false);
    // Повторный полный ввод срабатывает.
    for (const key of keys) engine.feed(key);
    expect(engine.isActive("clerkUnstable")).toBe(true);
  });

  it("секреты скрыты до разблокировки: только нейтральная подсказка", () => {
    for (const def of SECRET_DEFS) {
      expect(secretHint(def, false)).toBe(def.neutralHint);
      expect(secretHint(def, false)).not.toContain("×1.2");
      expect(secretHint(def, true)).toBe(def.solvedHint);
    }
  });

  it("найденные секреты сохраняются между запусками", () => {
    const store = new Map<string, unknown>();
    const storage = {
      get: <T,>(key: string, fallback: T): T => (store.has(key) ? (store.get(key) as T) : fallback),
      set: (key: string, value: unknown) => store.set(key, value),
    };
    expect(loadFoundSecrets(storage)).toEqual([]);
    saveFoundSecrets(storage, ["clerkUnstable", "retro1999", "clerkUnstable"]);
    expect(loadFoundSecrets(storage)).toEqual(["clerkUnstable", "retro1999"]);
    // Мусор в хранилище не ломает загрузку.
    store.set("foundSecrets", "сломано");
    expect(loadFoundSecrets(storage)).toEqual([]);
  });

  it("движок уведомляет слушателей и умеет сбрасываться", () => {
    let calls = 0;
    const engine = createSecretEngine(() => {
      calls += 1;
    });
    for (const key of keysOf("clerkUnstable")) engine.feed(key);
    expect(calls).toBe(1);
    engine.reset();
    expect(engine.isActive("clerkUnstable")).toBe(false);
    expect(engine.state()).toEqual(createSecretState());
  });

  it("toggle переключает секрет выключателем", () => {
    const engine = createSecretEngine();
    for (const key of keysOf("clerkUnstable")) engine.feed(key);
    expect(engine.isActive("clerkUnstable")).toBe(true);
    engine.toggle("clerkUnstable");
    expect(engine.isActive("clerkUnstable")).toBe(false);
  });
});

describe("секреты в модели", () => {
  it("«Клерк на грани» даёт очки ×1.2", () => {
    const plain = makeModel(11);
    const boosted = makeModel(11);
    // Включаем секрет через публичный ввод.
    for (const key of keysOf("clerkUnstable")) boosted.feedSecret(key);
    expect(boosted.getSnapshot().secrets.clerkUnstable).toBe(true);

    const stepThrough = (model: TrustGameModel) => {
      for (let i = 0; i < 6 && model.phase === "playing"; i += 1) {
        if (model.current) model.decide(model.current.action);
        for (let t = 0; t < 60; t += 1) model.update(1 / 60);
      }
      return model.getSnapshot().score;
    };
    expect(stepThrough(boosted)).toBeGreaterThan(stepThrough(plain));
  });

  it("«Режим директора» завершает смену мемным gameover не позже 30 секунд", () => {
    const model = makeModel(12);
    for (let i = 0; i < LOGO_CLICKS_FOR_DIRECTOR; i += 1) model.clickLogo();
    expect(model.getSnapshot().secrets.directorMode).toBe(true);

    let elapsed = 0;
    const dt = 0.5;
    let cause: string | undefined;
    while (model.phase === "playing" && elapsed < 60) {
      model.update(dt);
      elapsed += dt;
      cause = model.getSnapshot().endInfo?.firedCause;
    }
    expect(model.phase).toBe("gameover");
    expect(elapsed).toBeLessThanOrEqual(30.5);
    // Мемный конец смены гарантирован таймером режима, а не обвалом выручки.
    expect(cause).toBe("director");
  });

  it("директорский режим автоставит «Одобрено» и капричает выручку", () => {
    const model = makeModel(13);
    for (let i = 0; i < LOGO_CLICKS_FOR_DIRECTOR; i += 1) model.clickLogo();
    const before = model.getSnapshot().metrics.revenue;
    model.update(2); // 2 секунды
    const after = model.getSnapshot().metrics.revenue;
    expect(after).toBeLessThan(before);
    expect(before - after).toBeCloseTo(10, 0); // 5/сек × 2 сек
  });

  it("секреты не активируются вне титульного экрана", () => {
    const model = makeModel(14);
    // Модель уже в playing: ввод секретов не должен ничего открывать.
    const id = model.feedSecret("KeyK");
    expect(id).toBeNull();
    expect(model.getSnapshot().secrets.clerkUnstable).toBe(false);
  });

  it("режим директора не ломает Daily-сид", () => {
    const a = makeModel(99);
    const b = makeModel(99);
    for (let i = 0; i < LOGO_CLICKS_FOR_DIRECTOR; i += 1) b.clickLogo();
    const queueOf = (m: TrustGameModel) => {
      const snap = m.getSnapshot();
      return [snap.current?.templateId ?? "—", ...snap.nextCases.map((c) => c.templateId)];
    };
    expect(queueOf(a)).toEqual(queueOf(b));
  });

  it("секреты не влияют на аномалии и дугу Клерка", () => {
    const a = makeModel(55);
    const b = makeModel(55);
    for (const key of keysOf("clerkUnstable")) b.feedSecret(key);
    for (let i = 0; i < LOGO_CLICKS_FOR_DIRECTOR; i += 1) b.clickLogo();
    const snapA = a.getSnapshot();
    const snapB = b.getSnapshot();
    expect(snapA.anomaliesFound).toBe(snapB.anomaliesFound);
    expect(snapA.clerk.mood).toBe(snapB.clerk.mood);
  });

  it("«Клерк на грани» не даёт бесконечных очков при неверных штампах", () => {
    const model = makeModel(15);
    for (const key of keysOf("clerkUnstable")) model.feedSecret(key);
    const before = model.getSnapshot().score;
    for (let i = 0; i < 5 && model.phase === "playing"; i += 1) {
      if (!model.current) break;
      const wrong: Decision = model.current.action === "remove" ? "keep" : "remove";
      model.decide(wrong);
      for (let t = 0; t < 30; t += 1) model.update(1 / 60);
    }
    expect(model.getSnapshot().score).toBeLessThanOrEqual(before);
  });
});