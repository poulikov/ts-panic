/**
 * upgradeTree.ts — дерево апгрейдов вместо «3 случайных» (задача 4.3).
 *
 * Три ветки × 4 узла. Узел покупаётся за «очки повышений» (новая валюта:
 * точность и бонусы смен), покупки внутри ветки строго по порядку, ветки
 * свободны. Существующие 8 перков распределены по узлам + 4 новых.
 *
 * Чистый модуль (без DOM и без rng), тестируется в upgradeTree.test.ts.
 */

import type { UpgradeId } from "./types";

export type BranchId = "scanner" | "coffee" | "pr";

export interface UpgradeNode {
  id: UpgradeId;
  branch: BranchId;
  /** Позиция в ветке: 0 — корень, купить можно только его. */
  tier: number;
  title: string;
  description: string;
  icon: string;
  /** Цена в очках повышений. */
  cost: number;
}

export interface BranchDef {
  id: BranchId;
  title: string;
  subtitle: string;
  icon: string;
}

export const BRANCHES: BranchDef[] = [
  { id: "scanner", title: "Сканер / Информация", subtitle: "Меньше угадайки, больше контекста", icon: "ScanSearch" },
  { id: "coffee", title: "Кофе / Темп", subtitle: "Время, SLA и очки за скорость", icon: "Coffee" },
  { id: "pr", title: "PR / Выручка", subtitle: "Щиты репутации и казна", icon: "ShieldPlus" },
];

/** Базовая стоимость узла; tier-множитель в UPGRADE_TREE. */
export const NODE_BASE_COST = 60;
export const NODE_TIER_COST = [1, 1.05, 1.1, 1.15];

export const UPGRADE_TREE: UpgradeNode[] = [
  // Ветка «Сканер / Информация»
  { id: "autoHint", branch: "scanner", tier: 0, title: "Рентген контекста", description: "Первые 3 карточки смены автоматически показывают скрытую строку контекста.", icon: "ScanLine", cost: 60 },
  { id: "scanner", branch: "scanner", tier: 1, title: "Квантовый сканер контекста", description: "Скан стоит −1,5 с SLA вместо −3,5 с, перезарядка падает с 4 до 2 секунд.", icon: "ScanSearch", cost: 63 },
  { id: "legalBuff", branch: "scanner", tier: 2, title: "Прямая линия в Legal", description: "Правильные эскалации не тратят Выручку и дают больше Безопасности и Доверия.", icon: "PhoneCall", cost: 66 },
  { id: "auditLens", branch: "scanner", tier: 3, title: "Линза аудита", description: "Ошибки во «Внеплановом аудите» не считаются: аудит переживается всегда.", icon: "Search", cost: 69 },
  // Ветка «Кофе / Темп»
  { id: "coffee", branch: "coffee", tier: 0, title: "Эспрессо внутривенно", description: "4 чашки кофе на смену вместо 2, замедление длится 7 секунд вместо 5.", icon: "Coffee", cost: 60 },
  { id: "speedBonus", branch: "coffee", tier: 1, title: "Эргономичный пуф", description: "+2 секунды SLA на каждый кейс и +25% к начисляемым очкам.", icon: "Armchair", cost: 63 },
  { id: "steadyHands", branch: "coffee", tier: 2, title: "Уверенные руки", description: "Первый промах смены не обнуляет серию комбо.", icon: "Flame", cost: 66 },
  { id: "deadlineFlow", branch: "coffee", tier: 3, title: "Поток дедлайнов", description: "Каждая закрытая смена даёт +1 чашку кофе на следующую (до 6).", icon: "Zap", cost: 69 },
  // Ветка «PR / Выручка»
  { id: "prShield", branch: "pr", tier: 0, title: "PR-щит уровня «Инфоповод»", description: "Первая ошибка смены режет штрафы шкал на 65% и сохраняет комбо.", icon: "ShieldPlus", cost: 60 },
  { id: "hrCharm", branch: "pr", tier: 1, title: "Харизма стажёра", description: "Потеря Доверия от неверно удалённых невинных постов уменьшена на 40%.", icon: "Sparkles", cost: 63 },
  { id: "adShield", branch: "pr", tier: 2, title: "Блокировщик отдела продаж", description: "Штрафы Выручки за удаление спонсорских постов уменьшены на 75%.", icon: "BadgeEuro", cost: 66 },
  { id: "investorTrust", branch: "pr", tier: 3, title: "Доверие инвесторов", description: "Бонус закрытой смены увеличен на 25%, а шкалы восстанавливаются сильнее.", icon: "Trophy", cost: 69 },
];

export const NODE_MAP: Record<string, UpgradeNode> = Object.fromEntries(UPGRADE_TREE.map((n) => [n.id, n]));

/** Узлы ветки по порядку. */
export function branchNodes(branch: BranchId): UpgradeNode[] {
  return UPGRADE_TREE.filter((n) => n.branch === branch).sort((a, b) => a.tier - b.tier);
}

/**
 * Можно ли купить узел: он первый по ветке, либо предыдущий уже куплен
 * (критерий 4.3: «нельзя купить узел выше по ветке, не купив нижний»).
 */
export function canBuyNode(owned: readonly UpgradeId[], id: UpgradeId): boolean {
  const node = NODE_MAP[id];
  if (!node || owned.includes(id)) return false;
  if (node.tier === 0) return true;
  const prev = branchNodes(node.branch)[node.tier - 1];
  return Boolean(prev) && owned.includes(prev.id);
}

/** Все доступные к покупке узлы (для UI-подсказок). */
export function buyableNodes(owned: readonly UpgradeId[]): UpgradeNode[] {
  return UPGRADE_TREE.filter((n) => canBuyNode(owned, n.id));
}

/**
 * Очки повышений за ранн/смену (4.3): точность и бонус смены.
 * Формула чистая, чтобы баланс-тест мог прогнать типичную карьеру.
 */
export const POINTS_PER_CORRECT = 5;
export const POINTS_PER_SHIFT_BONUS = 12;
export const POINTS_PERFECT_SHIFT = 20;

/**
 * Потолок очков повышений за одну смену (issue #23): иначе бесконечный режим
 * раздувает валюту — 45 решений × 5 + бонус смены легко дают 300+, и узлы
 * апгрейдов перестают быть выбором. Потолок делает поздние уровни endless
 * «накопительными», а не бесплатными.
 */
export const SHIFT_POINTS_CAP = 300;

export interface ShiftPointInput {
  processed: number;
  correct: number;
  bonusScore: number;
}

export function shiftPoints(input: ShiftPointInput): number {
  const accuracy = input.processed > 0 ? input.correct / input.processed : 0;
  const perfect = input.processed >= 10 && input.correct === input.processed;
  return (
    input.correct * POINTS_PER_CORRECT +
    POINTS_PER_SHIFT_BONUS +
    (perfect ? POINTS_PERFECT_SHIFT : 0) +
    Math.round(accuracy * 10)
  );
}

/** Сколько узлов можно купить на накопленные очки (для баланса). */
export function affordableCount(owned: readonly UpgradeId[], points: number): number {
  let pool = [...owned];
  let spent = 0;
  let count = 0;
  // Жадно: всегда берём самый дешёвый доступный узел.
  for (;;) {
    const options = buyableNodes(pool).sort((a, b) => a.cost - b.cost);
    const next = options[0];
    if (!next || spent + next.cost > points) break;
    spent += next.cost;
    pool = [...pool, next.id];
    count += 1;
  }
  return count;
}

/** Описание билда для «прошлый билд» на титульном экране. */
export function buildSummary(owned: readonly UpgradeId[]): string {
  if (owned.length === 0) return "Билд не сохранён";
  const nodes = owned.map((id) => NODE_MAP[id]).filter(Boolean);
  const byBranch = BRANCHES.map((b) => {
    const list = nodes.filter((n) => n.branch === b.id);
    return `${b.title.split(" / ")[0]}: ${list.length}/4`;
  });
  return `${nodes.length} узлов · ${byBranch.join(" · ")}`;
}