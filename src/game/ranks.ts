/**
 * ranks.ts — должности и пассивные перки (задача 4.2).
 *
 * Пороги XP приходят из профиля (4.1); здесь к каждой должности привязан
 * один пассивный перк (механика переиспользует существующие апгрейды) и
 * косметика 3D-офиса. Перки суммируются с апгрейдаами без конфликтов:
 * модель считает их как «есть ли у игрока хоть один источник» (see model.ts).
 */

import { RANK_THRESHOLDS, rankFor, type ProfileState, type RankInfo } from "./profile";
import type { UpgradeId } from "./types";

export interface RankPerk {
  /** Название перка для UI/отчёта. */
  title: string;
  /** Что перк делает — одной строкой. */
  description: string;
  /** Механика, которую перк включает (переиспользуется из апгрейдов). */
  mechanic: UpgradeId;
  icon: string;
}

export interface RankDef {
  id: string;
  title: string;
  min: number;
  perk: RankPerk;
  /** Косметика офиса: цвет стен/кресла/кружки (процедурные материалы scene.ts). */
  office: { wall: number; chair: number; mug: number };
}

export const RANK_DEFS: RankDef[] = [
  {
    id: "intern",
    title: RANK_THRESHOLDS[0].title,
    min: RANK_THRESHOLDS[0].min,
    perk: {
      title: "Стажёрский пуф",
      description: "+2 секунды SLA на каждый кейс — как у апгрейда «Эргономичный пуф».",
      mechanic: "speedBonus",
      icon: "Armchair",
    },
    office: { wall: 0x1c303e, chair: 0x1a2834, mug: 0xf2ead7 },
  },
  {
    id: "junior",
    title: RANK_THRESHOLDS[1].title,
    min: RANK_THRESHOLDS[1].min,
    perk: {
      title: "Рентген контекста",
      description: "Первые 3 карточки смены автоматически показывают скрытую строку контекста.",
      mechanic: "autoHint",
      icon: "ScanLine",
    },
    office: { wall: 0x1e3a44, chair: 0x1d3038, mug: 0xffe9c2 },
  },
  {
    id: "moderator",
    title: RANK_THRESHOLDS[2].title,
    min: RANK_THRESHOLDS[2].min,
    perk: {
      title: "Квантовый сканер",
      description: "Скан контекста стоит −1,5 с SLA вместо −3,5 с.",
      mechanic: "scanner",
      icon: "ScanSearch",
    },
    office: { wall: 0x20414a, chair: 0x21363c, mug: 0xd8f3e6 },
  },
  {
    id: "senior",
    title: RANK_THRESHOLDS[3].title,
    min: RANK_THRESHOLDS[3].min,
    perk: {
      title: "Эспрессо внутривенно",
      description: "4 чашки кофе на смену вместо 2.",
      mechanic: "coffee",
      icon: "Coffee",
    },
    office: { wall: 0x2a3a52, chair: 0x24303f, mug: 0xcfe6ff },
  },
  {
    id: "lead",
    title: RANK_THRESHOLDS[4].title,
    min: RANK_THRESHOLDS[4].min,
    perk: {
      title: "PR-щит уровня «Инфоповод»",
      description: "Первая ошибка смены режет штрафы шкал на 65% и сохраняет комбо.",
      mechanic: "prShield",
      icon: "ShieldPlus",
    },
    office: { wall: 0x35324f, chair: 0x2c2a42, mug: 0xe6d8ff },
  },
  {
    id: "director",
    title: RANK_THRESHOLDS[5].title,
    min: RANK_THRESHOLDS[5].min,
    perk: {
      title: "Прямая линия в Legal",
      description: "Правильные эскалации не тратят Выручку и дают больше Безопасности и Доверия.",
      mechanic: "legalBuff",
      icon: "PhoneCall",
    },
    office: { wall: 0x4a3324, chair: 0x3a2a1e, mug: 0xffd9a8 },
  },
];

/** Все механики, которые могут включить должности (для суммирования с апгрейдами). */
export const RANK_MECHANICS: UpgradeId[] = RANK_DEFS.map((r) => r.perk.mechanic);

export interface RankWithPerk extends RankInfo {
  id: string;
  perk: RankPerk;
  office: RankDef["office"];
}

/** Должность игрока по XP: титл, перк и косметика офиса. */
export function rankDetailFor(xp: number): RankWithPerk {
  const info = rankFor(xp);
  const safeXp = Math.max(0, Math.floor(xp));
  let def = RANK_DEFS[0];
  for (const r of RANK_DEFS) if (safeXp >= r.min) def = r;
  return { ...info, id: def.id, perk: def.perk, office: def.office };
}

/**
 * Включена ли механика: либо куплен соответствующий апгрейд, либо её даёт
 * должность. Суммирование «без конфликтов» (критерий 4.2) — именно так:
 * перки не переопределяют апгрейды, а складываются с ними.
 */
export function hasMechanic(xp: number, owned: readonly UpgradeId[], mechanic: UpgradeId): boolean {
  if (owned.includes(mechanic)) return true;
  return RANK_DEFS.some((r) => xp >= r.min && r.perk.mechanic === mechanic);
}

/** Приказ по MegaCore о повышении (критерий 4.2: церемония на dayEnd-экране). */
export function promotionOrderText(from: RankInfo, to: RankWithPerk): string {
  return `Приказ по MegaCore №${to.level}0${to.level}: сотрудник повышен с «${from.title}» на «${to.title}». Пассив: ${to.perk.title} — ${to.perk.description}`;
}

/** Сколько XP осталось до следующей должности (0 для последней). */
export function xpToNextRank(profile: Pick<ProfileState, "xp">): number {
  return rankFor(profile.xp).xpToNext;
}