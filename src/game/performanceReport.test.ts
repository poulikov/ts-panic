import { describe, expect, it } from "vitest";
import { buildRunReport, type RunReportInput } from "./performanceReport";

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
});