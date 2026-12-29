import { describe, expect, it } from "vitest";
import {
  CLERK_ARC,
  CLERK_ARC_QUIPS,
  CLERK_ARC_TRIGGER_QUIPS,
  CLERK_MOOD_LABELS,
  clerkHudLabel,
  clerkMood,
  clerkMoodQuip,
  clerkStatusLine,
  createClerkState,
  isStriking,
  processClerkDecision,
  type ClerkInput,
  type ClerkState,
} from "./clerkArc";

const WRONG: ClerkInput = {
  wrongAgainstAdvice: true,
  rightAgainstAdvice: false,
  followedAdvice: false,
  adviceSilent: false,
};
const RIGHT: ClerkInput = {
  wrongAgainstAdvice: false,
  rightAgainstAdvice: true,
  followedAdvice: false,
  adviceSilent: false,
};
const FOLLOWED: ClerkInput = {
  wrongAgainstAdvice: false,
  rightAgainstAdvice: false,
  followedAdvice: true,
  adviceSilent: false,
};
const SILENT: ClerkInput = {
  wrongAgainstAdvice: false,
  rightAgainstAdvice: false,
  followedAdvice: false,
  adviceSilent: true,
};

function feed(state: ClerkState, input: ClerkInput, times: number) {
  const fired: ReturnType<typeof processClerkDecision>[] = [];
  for (let i = 0; i < times; i += 1) fired.push(processClerkDecision(state, input));
  return fired;
}

describe("clerkArc — настроения", () => {
  it("различает 4 состояния (три уровня настроения + забастовка)", () => {
    expect(clerkMood(100)).toBe("calm");
    expect(clerkMood(CLERK_ARC.MOOD_CALM)).toBe("calm");
    expect(clerkMood(CLERK_ARC.MOOD_CALM - 1)).toBe("uneasy");
    expect(clerkMood(CLERK_ARC.MOOD_UNEASY)).toBe("uneasy");
    expect(clerkMood(CLERK_ARC.MOOD_UNEASY - 1)).toBe("burnout");
    expect(clerkMood(0)).toBe("burnout");
    expect(Object.keys(CLERK_MOOD_LABELS)).toHaveLength(4);
  });

  it("настроение не выходит за пределы 0..100", () => {
    const low = createClerkState();
    feed(low, WRONG, 60);
    expect(low.mood).toBeGreaterThanOrEqual(0);

    const high = createClerkState();
    feed(high, FOLLOWED, 80);
    expect(high.mood).toBeLessThanOrEqual(100);
  });

  it("≥12 реплик на каждое состояние настроения", () => {
    for (const mood of Object.keys(CLERK_ARC_QUIPS) as Array<keyof typeof CLERK_ARC_QUIPS>) {
      expect(CLERK_ARC_QUIPS[mood].length).toBeGreaterThanOrEqual(12);
      for (const quip of CLERK_ARC_QUIPS[mood]) {
        expect(quip.text.length).toBeGreaterThan(10);
        expect(quip.from).toBe("Клерк-9000");
      }
    }
    // Всего реплик с запасом больше требуемых 12.
    const total = Object.values(CLERK_ARC_QUIPS).reduce((acc, list) => acc + list.length, 0);
    expect(total).toBeGreaterThanOrEqual(12);
    expect(clerkMoodQuip("calm", 0)).toBe(CLERK_ARC_QUIPS.calm[0]);
    expect(clerkMoodQuip("strike", 999)).toBeDefined();
  });

  it("реплики не повторяются внутри одного состояния (нет дублей текста)", () => {
    for (const mood of Object.keys(CLERK_ARC_QUIPS) as Array<keyof typeof CLERK_ARC_QUIPS>) {
      const texts = new Set(CLERK_ARC_QUIPS[mood].map((q) => q.text));
      expect(texts.size).toBe(CLERK_ARC_QUIPS[mood].length);
    }
  });
});

describe("clerkArc — триггеры", () => {
  it("3 промаха подряд против совета Клерка → «я переработал»", () => {
    const state = createClerkState();
    const out = feed(state, WRONG, CLERK_ARC.MISS_TRIGGER);
    expect(state.missRun).toBe(CLERK_ARC.MISS_TRIGGER);
    const quips = out.map((o) => o.quip).filter(Boolean);
    expect(quips.length).toBeGreaterThanOrEqual(1);
    expect(quips.some((q) => q?.text.includes("переработал"))).toBe(true);
  });

  it("реплика промаха срабатывает один раз за ранн", () => {
    const state = createClerkState();
    const out = feed(state, WRONG, 6);
    const apologyCount = out.filter((o) => o.quip?.text.includes("переработал")).length;
    expect(apologyCount).toBe(1);
  });

  it("streak ≥ 10 против его совета → «дневник»", () => {
    const state = createClerkState();
    const out = feed(state, WRONG, CLERK_ARC.DIARY_TRIGGER);
    expect(state.missRun).toBeGreaterThanOrEqual(CLERK_ARC.DIARY_TRIGGER);
    expect(out.some((o) => o.quip?.text.includes("в свой дневник"))).toBe(true);
  });

  it("3 спора с правотой игрока → признание Клерка", () => {
    const state = createClerkState();
    const out = feed(state, RIGHT, CLERK_ARC.RIGHT_TRIGGER);
    expect(state.rightAgainst).toBe(CLERK_ARC.RIGHT_TRIGGER);
    expect(state.mood).toBeGreaterThan(createClerkState().mood);
    expect(out.some((o) => o.quip?.text.includes("Ты был прав"))).toBe(true);
  });

  it("5 промахов подряд после спора → забастовка с отключением совета на 3 кейса и +1 кофе", () => {
    const state = createClerkState();
    const out = feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    const strike = out.find((o) => o.startStrike);
    expect(strike).toBeDefined();
    expect(state.strikes).toBe(1);
    expect(isStriking(state)).toBe(true);
    expect(state.strikeLeft).toBe(CLERK_ARC.STRIKE_CASES);
    expect(strike?.grantCoffee).toBe(CLERK_ARC.STRIKE_COFFEE_BONUS);
    expect(strike?.quip?.text.includes("Профсоюз ИИ требует перерыв")).toBe(true);
  });

  it("забастовка отключает совет и возвращает его после STRIKE_CASES кейсов", () => {
    const state = createClerkState();
    feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    expect(state.strikeLeft).toBe(CLERK_ARC.STRIKE_CASES);

    // Счётчики не влияют кейсами во время забастовки: Клерк в отпуске.
    const missBefore = state.missRun;
    for (let i = 0; i < CLERK_ARC.STRIKE_CASES; i += 1) {
      const o = processClerkDecision(state, SILENT);
      expect(o.startStrike).toBeUndefined();
      expect(state.missRun).toBe(missBefore);
    }
    // После возврата совета настроение восстанавливается, чтобы не уйти в вечную забастовку.
    expect(state.mood).toBeGreaterThan(0);
    expect(state.strikeLeft).toBe(0);
    expect(isStriking(state)).toBe(false);
  });

  it("возврат из забастовки сопровождается репликой профсоюза", () => {
    const state = createClerkState();
    feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    const outs = feed(state, SILENT, CLERK_ARC.STRIKE_CASES);
    expect(outs.some((o) => o.quip?.text.includes("Профсоюз ИИ вышел из забастовки"))).toBe(true);
    expect(outs.some((o) => o.moodChanged === "uneasy")).toBe(true);
  });

  it("во время забастовки новая забастовка не запускается", () => {
    const state = createClerkState();
    feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    expect(state.strikes).toBe(1);
    // Продолжаем промахиваться: strikeLeft тикает, второй забастовки нет.
    feed(state, WRONG, CLERK_ARC.STRIKE_CASES);
    expect(state.strikes).toBe(1);
  });

  it("верное решение обнуляет серию промахов и восстанавливает настроение", () => {
    const state = createClerkState();
    feed(state, WRONG, 2);
    const moodLow = state.mood;
    expect(state.missRun).toBe(2);
    processClerkDecision(state, RIGHT);
    expect(state.missRun).toBe(0);
    expect(state.mood).toBeGreaterThan(moodLow);
  });

  it("согласие с Клерком поднимает настроение медленнее, чем спор с правотой", () => {
    const a = createClerkState();
    const b = createClerkState();
    processClerkDecision(a, FOLLOWED);
    processClerkDecision(b, RIGHT);
    expect(b.mood).toBeGreaterThan(a.mood);
  });

  it("переходы настроения дают реплику и не спамят ею", () => {
    const state = createClerkState();
    const out = feed(state, WRONG, 12);
    const moodChanges = out.filter((o) => o.moodChanged).length;
    expect(moodChanges).toBeGreaterThan(0);
    // Одна и та же метка настроения не сообщается повторно.
    const labels = out.map((o) => o.moodChanged).filter(Boolean);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("clerkArc — HUD и отчёт", () => {
  it("clerkStatusLine содержит настроение, худшую серию и число забастовок", () => {
    const state = createClerkState();
    feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    const line = clerkStatusLine(state);
    expect(line).toContain("Настроение:");
    expect(line).toContain("Промахов подряд против совета");
    expect(line).toContain("Забастовок: 1");
  });

  it("clerkHudLabel показывает забастовку, когда она идёт", () => {
    const state = createClerkState();
    expect(clerkHudLabel(state)).toContain("Спокоен");
    feed(state, WRONG, CLERK_ARC.STRIKE_MISS_RUN);
    expect(clerkHudLabel(state)).toContain("Забастовка");
    expect(clerkHudLabel(state)).toContain(String(CLERK_ARC.STRIKE_CASES));
  });

  it("все реплики-триггеры непустые и подписаны Клерком", () => {
    for (const quip of Object.values(CLERK_ARC_TRIGGER_QUIPS)) {
      expect(quip.text.length).toBeGreaterThan(10);
      expect(quip.from).toBe("Клерк-9000");
    }
  });
});