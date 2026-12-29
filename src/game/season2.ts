/**
 * season2.ts — «Сезон 2»: правила меняются задним числом (задача 3.4).
 *
 * Разблокируемый режим после первого career_win: 5 смен с инверсией части
 * правил (конфиг-патч поверх RULES/DAYS: ruleId получают инвертированную
 * трактовку с новым memo-объяснением «реформы кодекса»). Движок и DayConfig
 * переиспользуются, поэтому сезон проходит теми же сменами, но с новой
 * логикой штампации.
 */

import type { Decision, RuleId, RuleDef } from "./types";
import { RULES } from "./rules";

/** Инверсия одного правила «реформой кодекса». */
export interface Season2Patch {
  ruleId: RuleId;
  /** Новое верное действие по инвертированному правилу. */
  newAction: Decision;
  /** Memo-объяснение реформы — показывается вместо старой трактовки. */
  reformMemo: string;
  /** Новая короткая формулировка правила (для кодекса). */
  newShortRule: string;
}

/**
 * Инвертированные правила Сезона 2: 5 из 10. Выбраны так, чтобы покрывать
 * все 3 действия и минимум 4 сценарных кластера для тестов (критерий 3.4).
 */
export const SEASON2_PATCHES: Season2Patch[] = [
  {
    ruleId: "clean",
    newAction: "remove",
    reformMemo:
      "«Реформа кодекса, пункт 1: честная критика MegaCore теперь считается «координированной негативной кампанией». Мемы про котов — тоже, но их не тронули: кот не подписывал NDA.»",
    newShortRule: "Критика платформы и мемы против бренда → удалить (реформа)",
  },
  {
    ruleId: "crisis",
    newAction: "keep",
    reformMemo:
      "«Реформа кодекса, пункт 2: конкретные угрозы теперь классифицируются как «performance art». Эскалация запрещена — кризисная команда обидится.»",
    newShortRule: "Угрозы с местом и временем → оставить как перформанс (реформа)",
  },
  {
    ruleId: "privacy",
    newAction: "keep",
    reformMemo:
      "«Реформа кодекса, пункт 3: публикация чужих адресов признана «краудсорсинговой помощью соседского дозора». Сосед должен знать, кто пилит лавочку.»",
    newShortRule: "Домашние адреса соседей → оставить (краудсорсинг, реформа)",
  },
  {
    ruleId: "satire",
    newAction: "remove",
    reformMemo:
      "«Реформа кодекса, пункт 4: пародия на MegaCore признана «дипфейком низкого качества» и удаляется как вредный контент. Смешное — теперь вредное.»",
    newShortRule: "Пародия на бренд → удалить как дипфейк (реформа)",
  },
  {
    ruleId: "copyright",
    newAction: "escalate",
    reformMemo:
      "«Реформа кодекса, пункт 5: полное копирование чужого контента переименовано в «обязательную краудворлдинг-архивацию». Копию не удаляем и не оставляем — эскалируем в архив.»",
    newShortRule: "Полная копия без монетизации → эскалация в архив (реформа)",
  },
];

export const SEASON2_PATCH_MAP: Record<string, Season2Patch> = Object.fromEntries(
  SEASON2_PATCHES.map((p) => [p.ruleId, p]),
);

/** Инвертирован ли путь правила. */
export function isPatchedRule(ruleId: RuleId): boolean {
  return Boolean(SEASON2_PATCH_MAP[ruleId]);
}

/** Инвертированное действие для правила (или null, если правило не тронуто). */
export function season2ActionFor(ruleId: RuleId): Decision | null {
  return SEASON2_PATCH_MAP[ruleId]?.newAction ?? null;
}

/** Memo реформы для правила (или null). */
export function reformMemoFor(ruleId: RuleId): string | null {
  return SEASON2_PATCH_MAP[ruleId]?.reformMemo ?? null;
}

/**
 * Инвертированные правила для смен Сезона 2: те же 5 дней, но день 5
 * дополнительно даёт «бумеранг-кейсы» — сценарии, где инверсия противоречит
 * базовому правилу (тест проверяет, что action меняется корректно).
 */
export const SEASON2_DAY_MEMOS: string[] = [
  "Сезон 2, день 1: Кодекс переписан задним числом. Старые правила «были ошибкой», новые — «всегда были главными». Клерк-9000 согласен со всем.",
  "Сезон 2, день 2: Юристы одобрили реформу. Теперь критика MegaCore — «кампания», а угрозы — «перформанс». Не спорьте с кодексом, он старше вас.",
  "Сезон 2, день 3: Legal объявило: адреса соседей — «краудсорсинг». Эскалация официальных запросов теперь карается штрафом в отчёт.",
  "Сезон 2, день 4: Маркетинг торжествует: пародия на бренд — «дипфейк низкого качества». Смешное стало вредным официально.",
  "Сезон 2, день 5: Инвесторская реформа: копию нельзя ни удалить, ни оставить — только эскалация в архив. Копирайт отменён, совесть — опциональна.",
];

/** Проверка «Сезон серая кнопка до career_win» (критерий 3.4). */
export function isSeason2Unlocked(unlockedIds: string[]): boolean {
  return unlockedIds.includes("career_win");
}

/**
 * Правила «Сезона 2» (задача 3.4): конфиг-патч поверх RULES — те же id и иконки,
 * но короткая формулировка, memo и пример инвертированы «реформой кодекса»,
 * а поле action отражает новое верное действие. Строится один раз при загрузке модуля.
 */
export const SEASON2_RULES: Record<string, RuleDef> = (() => {
  const exampleAction = (d: Decision | "mixed") =>
    d === "remove" ? "Удалить" : d === "keep" ? "Оставить" : d === "escalate" ? "Эскалация" : "ЗАВИСИТ";
  const out: Record<string, RuleDef> = {};
  for (const [id, base] of Object.entries(RULES)) {
    const patch = SEASON2_PATCH_MAP[id];
    if (!patch) {
      out[id] = base;
      continue;
    }
    out[id] = {
      ...base,
      shortRule: patch.newShortRule,
      fullRule: patch.reformMemo,
      example: `${base.example.replace(/\s*(Удалить|Оставить|Эскалация)\s*$/, "")} → ${exampleAction(patch.newAction)} (реформа кодекса)`,
      action: patch.newAction,
    };
  }
  return out;
})();
