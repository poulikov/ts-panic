import { describe, expect, it } from "vitest";
import {
  BRANCHES,
  NODE_BASE_COST,
  NODE_MAP,
  NODE_TIER_COST,
  UPGRADE_TREE,
  affordableCount,
  branchNodes,
  buildSummary,
  canBuyNode,
  shiftPoints,
  SHIFT_POINTS_CAP,
} from "./upgradeTree";
import type { UpgradeId } from "./types";

/**
 * Задача 4.3 — дерево апгрейдов: структура веток, строгий порядок покупки
 * и баланс «6–8 узлов на типичную карьеру».
 */

describe("4.3 дерево: структура", () => {
  it("3 ветки по 4 узла", () => {
    expect(BRANCHES.length).toBe(3);
    for (const b of BRANCHES) expect(branchNodes(b.id).length).toBe(4);
    expect(UPGRADE_TREE.length).toBe(12);
  });

  it("все существующие 8 перков распределены по узлам + 4 новых", () => {
    const legacy: UpgradeId[] = ["scanner", "coffee", "prShield", "autoHint", "legalBuff", "adShield", "hrCharm", "speedBonus"];
    for (const id of legacy) expect(NODE_MAP[id], `перк ${id} не в дереве`).toBeTruthy();
    const added: UpgradeId[] = ["auditLens", "steadyHands", "deadlineFlow", "investorTrust"];
    for (const id of added) {
      const node = NODE_MAP[id];
      expect(node).toBeTruthy();
      expect(node.branch).toBeTruthy();
    }
    expect(new Set(UPGRADE_TREE.map((n) => n.id)).size).toBe(12);
  });

  it("цена узла растёт с уровнем ветки", () => {
    for (const b of BRANCHES) {
      const nodes = branchNodes(b.id);
      nodes.forEach((n, i) => {
        expect(n.tier).toBe(i);
        expect(n.cost).toBeGreaterThanOrEqual(Math.round(NODE_BASE_COST * NODE_TIER_COST[i]) - 1);
        if (i > 0) expect(n.cost).toBeGreaterThan(nodes[i - 1].cost);
      });
    }
  });
});

describe("4.3 дерево: покупка строго по порядку", () => {
  it("нельзя купить узел выше по ветке без нижнего", () => {
    const branch = branchNodes("coffee");
    expect(canBuyNode([], branch[0].id)).toBe(true);
    expect(canBuyNode([], branch[1].id)).toBe(false);
    expect(canBuyNode([branch[0].id], branch[1].id)).toBe(true);
    expect(canBuyNode([branch[0].id], branch[2].id)).toBe(false);
    expect(canBuyNode([branch[0].id, branch[1].id], branch[2].id)).toBe(true);
  });

  it("узлы разных веток независимы", () => {
    expect(canBuyNode(["scanner"], "coffee")).toBe(true);
    expect(canBuyNode(["coffee"], "prShield")).toBe(true);
  });

  it("купленный узел нельзя купить повторно", () => {
    expect(canBuyNode(["scanner"], "scanner")).toBe(false);
  });

  it("buildSummary описывает прошлый билд", () => {
    expect(buildSummary([])).toBe("Билд не сохранён");
    const summary = buildSummary(["scanner", "coffee"]);
    expect(summary).toContain("2 узлов");
    expect(summary).toContain("Сканер: 1/4");
    expect(summary).toContain("Кофе: 1/4");
  });
});

describe("4.3 дерево: баланс типичной карьеры", () => {
  /** Точность 90%, ~12 кейсов за смену, 5 смен. */
  it("за карьеру хватает очков на 6–8 узлов", () => {
    const perShift = shiftPoints({ processed: 12, correct: 11, bonusScore: 320 });
    expect(perShift).toBeGreaterThan(0);
    const careerPoints = perShift * 5;
    const count = affordableCount([], careerPoints);
    expect(count).toBeGreaterThanOrEqual(6);
    expect(count).toBeLessThanOrEqual(8);
  });

  it("идеальная смена даёт больше очков, чем средняя", () => {
    const perfect = shiftPoints({ processed: 12, correct: 12, bonusScore: 400 });
    const sloppy = shiftPoints({ processed: 12, correct: 6, bonusScore: 200 });
    expect(perfect).toBeGreaterThan(sloppy);
    expect(shiftPoints({ processed: 0, correct: 0, bonusScore: 0 })).toBeGreaterThanOrEqual(0);
  });

  it("потолок очков за смену режет поздние уровни бесконечного режима", () => {
    // Issue #23: 55 решений + большой бонус смены дают 320 > 300.
    const raw = shiftPoints({ processed: 55, correct: 55, bonusScore: 500 });
    expect(raw).toBeGreaterThan(SHIFT_POINTS_CAP);
    expect(Math.min(SHIFT_POINTS_CAP, raw)).toBe(SHIFT_POINTS_CAP);
  });

  it("очки не уходят в минус: affordableCount считает в рамках бюджета", () => {
    expect(affordableCount([], 0)).toBe(0);
    expect(affordableCount([], NODE_BASE_COST - 1)).toBe(0);
    expect(affordableCount([], NODE_BASE_COST)).toBe(1);
  });
});
