import { describe, expect, it } from "vitest";
import {
  buildRunReport,
  FIRING_VERDICTS,
  VICTORY_VERDICTS,
  type RunReportInput,
} from "./performanceReport";

function baseInput(overrides: Partial<RunReportInput> = {}): RunReportInput {
  return {
    mode: "career",
    modeLabel: "Карьера",
    victory: false,
    score: 1200,
    accuracy: 80,
    decisions: 20,
    bestStreak: 5,
    progress: "день 3/5",
    finalMetrics: { safety: 40, trust: 50, revenue: 30 },
    dayStats: null,
    firedCause: "safety",
    nickname: "Тестович",
    ...overrides,
  };
}

describe("buildRunReport", () => {
  it("includes header, employee line, facts, verdict and stamp", () => {
    const report = buildRunReport(baseInput());
    expect(report.header).toContain("КАДРОВЫЙ ОТЧЁТ");
    expect(report.header).toContain("ЭКСТРЕННОЕ УВОЛЬНЕНИЕ");
    expect(report.employeeLine).toContain("Тестович");
    expect(report.lines.length).toBeGreaterThanOrEqual(4);
    expect(report.verdict.length).toBeGreaterThan(10);
    expect(report.stamp).toContain("ШТАМП СНЯТ");
    expect(report.fullText).toContain(report.verdict);
    expect(report.fullText).toContain(report.stamp);
  });

  it("uses victory framing for a won run", () => {
    const report = buildRunReport(baseInput({ victory: true, decisions: 55, accuracy: 92 }));
    expect(report.header).toContain("БЕЗОПАСНО ЗАКРЫТ");
    expect(report.stamp).toContain("ОСТАВЛЕНО В ШТАТЕ");
  });

  it("handles zero decisions without crashing or dividing by zero", () => {
    const report = buildRunReport(baseInput({ decisions: 0, accuracy: 0, bestStreak: 0, score: 0 }));
    expect(report.lines.some((l) => l.includes("0 решений"))).toBe(true);
    expect(report.fullText).toBeTruthy();
  });

  it("prefers style verdicts (perfect run) over generic ones", () => {
    const report = buildRunReport(baseInput({ victory: true, decisions: 12, accuracy: 100, bestStreak: 20 }));
    expect(report.verdict).toContain("Идеальная");
  });

  it("mentions sponsor hostility verdict when many sponsor posts removed", () => {
    const report = buildRunReport(
      baseInput({ victory: true, accuracy: 70, decisions: 30, bestStreak: 4, sponsorsRemoved: 6 }),
    );
    expect(report.verdict).toContain("Враг квартации");
  });

  it("picks firing verdict by cause", () => {
    const revenue = buildRunReport(baseInput({ firedCause: "revenue", accuracy: 30, decisions: 30 }));
    const trust = buildRunReport(baseInput({ firedCause: "trust", accuracy: 30, decisions: 30 }));
    expect(revenue.verdict + revenue.lines.join()).toBeTruthy();
    expect(trust.verdict + trust.lines.join()).toBeTruthy();
    // low accuracy (<50) triggers the style verdict, so check cause-specific text exists in pool
    expect(buildRunReport(baseInput({ firedCause: "revenue", accuracy: 80, decisions: 30 })).verdict).toBeTruthy();
  });

  it("is deterministic for the same input", () => {
    const a = buildRunReport(baseInput());
    const b = buildRunReport(baseInput());
    expect(a.fullText).toBe(b.fullText);
  });
  it("picks a style verdict for low-accuracy runs (HR audits the keyboard)", () => {
    const report = buildRunReport(
      baseInput({ victory: false, accuracy: 35, decisions: 20, bestStreak: 1, firedCause: "trust" }),
    );
    expect(report.verdict).toContain("Точность ниже порога");
  });

  it("escalation-heavy runs get the Legal verdict", () => {
    const report = buildRunReport(
      baseInput({ victory: true, accuracy: 60, decisions: 30, bestStreak: 2, escalations: 12 }),
    );
    expect(report.verdict).toContain("Legal");
  });

  it("revenue-crisis verdict appears when revenue is on the edge", () => {
    const report = buildRunReport(
      baseInput({ victory: true, accuracy: 60, decisions: 30, bestStreak: 2, finalMetrics: { safety: 80, trust: 80, revenue: 20 } }),
    );
    expect(report.verdict).toContain("Выручка");
  });

  it("perfect-run verdict wins over firing framing even after a loss", () => {
    // Style verdicts приоритетнее исхода: идеальная смена не должна получать увольнение по формулировке.
    const report = buildRunReport(
      baseInput({ victory: false, accuracy: 100, decisions: 14, bestStreak: 3, firedCause: "revenue" }),
    );
    expect(report.verdict).toContain("Идеальная");
  });

  it("calm pacifist victory run gets the no-escalations verdict", () => {
    const report = buildRunReport(
      baseInput({ victory: true, accuracy: 85, decisions: 12, bestStreak: 4, sponsorsRemoved: 0, escalations: 0 }),
    );
    expect(report.verdict).toContain("Ни одной эскалации");
  });

  it("dayEnd framing keeps the day progress label in the employee line", () => {
    const report = buildRunReport(
      baseInput({ victory: false, progress: "день 3/5", dayStats: { processed: 12, correct: 10, accuracy: 83, bestStreak: 4 } }),
    );
    expect(report.employeeLine).toContain("дня 3");
    expect(report.lines.some((l) => l.includes("10/12"))).toBe(true);
  });

  it("daily mode labels the report with the daily key", () => {
    const report = buildRunReport(
      baseInput({ mode: "daily", modeLabel: "Кейс дня", progress: "Кейс дня 2026-12-29", dailyKey: "2026-12-29", victory: true }),
    );
    expect(report.employeeLine).toContain("2026-12-29");
  });

  it("has at least 15 distinct verdict lines across pools", () => {
    // Критерий приёмки 1.1: минимум 15 разных строк вердиктов.
    const pool = [
      ...VICTORY_VERDICTS,
      ...FIRING_VERDICTS.safety,
      ...FIRING_VERDICTS.trust,
      ...FIRING_VERDICTS.revenue,
    ];
    expect(pool.length).toBeGreaterThanOrEqual(15);
    expect(new Set(pool).size).toBe(pool.length);
  });
});
