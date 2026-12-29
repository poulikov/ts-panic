import { describe, expect, it } from "vitest";
import {
  CAUSE_REASONS,
  RULE_REASONS,
  buildFiringLetter,
  firingReasonCount,
  formatInGameDate,
  stampLabel,
  statsDetail,
  type FiringLetterInput,
} from "./firingLetter";
import type { FatalCard } from "./types";

function fatalCard(overrides: Partial<FatalCard> = {}): FatalCard {
  return {
    templateId: "scam_giveaway",
    ruleId: "scam",
    categoryLabel: "Розыгрыш крипто-яхт",
    authorName: "Артём Пиксельный",
    handle: "@pixel_artem",
    initials: "АП",
    avatarHue: 210,
    text: "СРОЧНО! Крипто-барон раздаёт MegaCoins!",
    severe: 20,
    sponsor: false,
    verified: false,
    playerStamp: "keep",
    correctStamp: "remove",
    fatal: true,
    ...overrides,
  };
}

function baseInput(
  overrides: Partial<FiringLetterInput> = {}
): FiringLetterInput {
  return {
    firedCause: "safety",
    inGameDate: "2026-12-29",
    nickname: "Тестович",
    modeLabel: "Карьера",
    progress: "день 3/5",
    score: 4200,
    accuracy: 41,
    decisions: 24,
    bestStreak: 6,
    sponsorsRemoved: 7,
    escalations: 9,
    finalMetrics: { safety: 0, trust: 40, revenue: 30 },
    fatalCard: fatalCard(),
    rankTitle: "Основатель пожара",
    ...overrides,
  };
}

describe("buildFiringLetter", () => {
  it("contains cause, in-game date, HR signature and a stamp", () => {
    const letter = buildFiringLetter(baseInput());
    expect(letter.reason.length).toBeGreaterThan(20);
    expect(letter.date).toBe("29.12.2026");
    expect(letter.signature).toContain("·");
    expect(letter.stamp).toContain("ШТАМП СНЯТ");
    expect(letter.fullText).toContain(letter.reason);
    expect(letter.fullText).toContain(letter.signature);
    expect(letter.fullText).toContain("29.12.2026");
  });

  it("has at least 12 reason texts with 4+ per cause", () => {
    expect(firingReasonCount()).toBeGreaterThanOrEqual(12);
    for (const cause of ["safety", "trust", "revenue"] as const) {
      expect(CAUSE_REASONS[cause].length).toBeGreaterThanOrEqual(4);
    }
  });

  it("picks the reason from the pool of the fired cause", () => {
    for (const cause of ["safety", "trust", "revenue"] as const) {
      const letter = buildFiringLetter(baseInput({ firedCause: cause }));
      expect(CAUSE_REASONS[cause]).toContain(letter.reason);
      expect(letter.stampTone).toBe(cause);
    }
  });

  it("stays contextual: rule reason of the fatal card and stats feed the detail", () => {
    const letter = buildFiringLetter(baseInput());
    expect(letter.detail).toContain(RULE_REASONS.scam);
    expect(letter.detail).toContain("Снято спонсорских постов: 7");
    expect(letter.detail).toContain("Эскалаций: 9");
  });

  it("falls back to a neutral detail when nothing is noteworthy", () => {
    const letter = buildFiringLetter(
      baseInput({
        sponsorsRemoved: 0,
        escalations: 0,
        bestStreak: 0,
        accuracy: 90,
        decisions: 3,
        finalMetrics: { safety: 50, trust: 50, revenue: 50 },
        fatalCard: null,
      })
    );
    expect(letter.detail).toContain("кодекса");
    expect(letter.cardStamp).toBeNull();
    expect(letter.fullText).toContain("данные не сохранились");
  });

  it("shows the posthumous card stamp versus the required stamp", () => {
    const letter = buildFiringLetter(
      baseInput({ fatalCard: fatalCard({ playerStamp: "timeout" }) })
    );
    expect(letter.cardStamp).toBe("SLA СГОРЕЛ");
    expect(letter.cardVerdict).toContain("SLA сгорел");
    expect(letter.fullText).toContain("требовался: УДАЛЕНО");

    const wrong = buildFiringLetter(baseInput());
    expect(wrong.cardStamp).toBe("ОДОБРЕНО");
    expect(wrong.cardVerdict).toContain("не совпал");

    const right = buildFiringLetter(
      baseInput({ fatalCard: fatalCard({ playerStamp: "remove" }) })
    );
    expect(right.cardVerdict).toContain("карточка была последней");
  });

  it("covers every rule with a contextual reason", () => {
    const rules = [
      "scam",
      "clean",
      "crisis",
      "danger",
      "context",
      "privacy",
      "legal",
      "satire",
      "health",
      "copyright",
    ] as const;
    for (const ruleId of rules) {
      expect(RULE_REASONS[ruleId], ruleId).toBeTruthy();
    }
  });

  it("is deterministic for the same run and differs across runs", () => {
    const a = buildFiringLetter(baseInput());
    const b = buildFiringLetter(baseInput());
    expect(a.fullText).toBe(b.fullText);

    const other = buildFiringLetter(
      baseInput({ nickname: "Другой", score: 999 })
    );
    expect(other.fullText).not.toBe(a.fullText);
  });

  it("formats the in-game date defensively", () => {
    expect(formatInGameDate("2026-12-29")).toBe("29.12.2026");
    expect(formatInGameDate("")).toBe("");
    expect(formatInGameDate("broken")).toBe("broken");
  });

  it("maps every stamp to a label", () => {
    expect(stampLabel("keep")).toBe("ОДОБРЕНО");
    expect(stampLabel("remove")).toBe("УДАЛЕНО");
    expect(stampLabel("escalate")).toBe("В ЭСКАЛАЦИЮ");
    expect(stampLabel("timeout")).toBe("SLA СГОРЕЛ");
  });

  it("only reports stats lines that actually happened", () => {
    const none = statsDetail(
      baseInput({
        sponsorsRemoved: 0,
        escalations: 0,
        bestStreak: 1,
        accuracy: 99,
        decisions: 2,
        finalMetrics: { safety: 90, trust: 90, revenue: 90 },
      })
    );
    expect(none).toHaveLength(0);
  });

  it("handles a run with zero decisions without dividing by zero", () => {
    const letter = buildFiringLetter(
      baseInput({
        decisions: 0,
        accuracy: 0,
        bestStreak: 0,
        score: 0,
        fatalCard: null,
      })
    );
    expect(letter.fullText).toContain("решений 0");
  });
});
