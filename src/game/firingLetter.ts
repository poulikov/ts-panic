/**
 * firingLetter.ts — «увольнительное письмо MegaCore»: чистая генерация текста
 * и контекстного выбора формулировок. Никаких DOM-зависимостей — тестируется в unit-тестах.
 *
 * Требование задачи 1.2: минимум 12 формулировок, по 4+ на каждый cause
 * (safety / trust / revenue), выбор контекстный (cause + правило фатальной карточки +
 * статистика ранна), а не случайный.
 */
import type { Decision, FatalCard, RuleId } from "./types";

export type FiredCause = "safety" | "trust" | "revenue" | "director";

export interface FiringLetterInput {
  firedCause: FiredCause;
  /** Игровая дата смены (ключ дня / дата кейса дня). */
  inGameDate: string;
  nickname: string;
  modeLabel: string;
  /** «день 3/5», «перегрузка 7», «Кейс дня 2026-12-29». */
  progress: string;
  score: number;
  accuracy: number; // 0–100
  decisions: number;
  bestStreak: number;
  sponsorsRemoved: number;
  escalations: number;
  finalMetrics: { safety: number; trust: number; revenue: number };
  fatalCard: FatalCard | null;
  rankTitle: string;
}

export interface FiringLetter {
  org: string;
  department: string;
  docNo: string;
  date: string;
  employee: string;
  /** Причина увольнения — абсурдная формулировка по cause. */
  reason: string;
  /** Откуда взята причина: базовый пул cause или статистика. */
  reasonSource: "cause" | "stats";
  /** Контекстная надставка: правило фатальной карточки + статистика ранна. */
  detail: string;
  signature: string;
  signatureRole: string;
  stamp: string;
  stampTone: FiredCause;
  /** Посмертная карточка: штамп игрока и вердикт HR. */
  cardStamp: string | null;
  cardVerdict: string | null;
  fullText: string;
}

/** Абсурдные формулировки причины: по 5 на каждый cause (итого 15 ≥ 12). */
export const CAUSE_REASONS: Record<FiredCause, string[]> = {
  safety: [
    "Вы выпустили в рекомендации столько опасного контента, что пресслужба завела отдельный канал под ваши посты.",
    "Ваша модерация настолько смелая, что совет директоров перенёс все корпоративы в бункер.",
    "Рекомендательный алгоритм возлюбил вашу щедрость и начал раздавать опасности сам — вы были лишь передатчиком.",
    "Безопасность упала до нуля. Юридический отдел официально приписал вас к экспонатам эксперимента по сжатию рисков.",
    "Вы оставили в ленте столько инструкций «как повторить», что отдел кадров выдал вам каску на постоянной основе.",
  ],
  trust: [
    "Вы удалили столько невинного, что петиция против вас собрала подписи уже без вашего участия.",
    "Пользователи разучились доверять платформе, вам, кофемашине и, по слухам, самой кофейной гуще.",
    "Ваш бан-стаж настолько продуктивен, что коммуникации ввели правило: любые ваши действия читаются как угроза.",
    "Доверие обнулилось. Бухгалтерия классифицировала вашу репутацию как актив с отрицательным сальдо.",
    "Вы модерировали так, что даже кот MegaCore отписался от вашей карьеры и подал на неё иск с присяжными из котят.",
  ],
  director: [
    "Режим директора активирован: вы нажали на логотип слишком уверенно, и платформа начала штамповать «Одобрено» за вас.",
    "Совет директоров зафиксировал ваш автостатус «Одобрено» как личное достижение — и уволил вас прямо в этот статус.",
    "Выручка капричала сама, а вы только смотрели: HR назвало это «директорским дзеном» и закрыло вашу смену мемным письмом.",
    "Ваша смена длилась ровно столько, сколько позволял секретный режим. Совет директоров аплодировал стоя и выгнал вас за это.",
    "Вы стали директором настолько быстро, что забыли поставить хотя бы один штамп. Письмо уже в курьерской.",
  ],
  revenue: [
    "Выручка упала до нуля: Finance продал ваш стул, а потом ещё и ножки от стула.",
    "Отдел продаж официально признал вас инвестицией в тишину с бесконечным сроком окупаемости.",
    "Каждое ваше решение стоило денег, поэтому бухгалтерия перевела вас в разряд движимого имущества.",
    "Вы с экономикой на «ты». Квартальный отчёт закрыт графиком «вниз и очень вниз».",
    "Рекламодатели потребовали вернуть им ваш штамп обратно: он портит их ROI-карту.",
  ],
};

/** Контекстная привязка: формулировка по правилу фатальной карточки. */
export const RULE_REASONS: Partial<Record<RuleId, string>> = {
  scam: "Финальной каплей стал пост со скам-схемой, который вы оставили в живых. Мошенники уже шлют вам открытки.",
  clean:
    "Вы удалили безобидный пост — пользователи завели на это отдельную графу «предательство пушистого контента».",
  crisis:
    "Реальную угрозу вы отправили под бан вместо эскалации. Кризисная команда теперь живёт в вашем профиле.",
  danger:
    "Опасный челлендж вы показали в ленте. Травматологи подписались на ваши обновления.",
  context:
    "Вы не заметили контекст и похоронили полезный материал. Редакция MegaNews внесла вас в стоп-лист источников.",
  privacy:
    "Чужие персональные данные остались на платформе под вашим штампом. Legal прислал вам личный счёт за доксинг.",
  legal:
    "Вы решили юридический вопрос сами, без юристов. Они это заметили и очень обиделись.",
  satire:
    "Вы забанили сатиру. Клуб обиженных клоунов официально принял вас в свои ряды.",
  health:
    "В ленте остался вредный медицинский совет. Врачи шлют вам приглашение на собеседование в профсоюз.",
  copyright:
    "Пиратский контент прошёл под вашим штампом. Юристы студии «Космические коты» уже рисуют ваш портрет в план розыска.",
};

/** Контекстные надставки по статистике ранна. */
export function statsDetail(input: FiringLetterInput): string[] {
  const out: string[] = [];
  const {
    sponsorsRemoved,
    escalations,
    bestStreak,
    decisions,
    accuracy,
    finalMetrics,
  } = input;
  if (sponsorsRemoved >= 5)
    out.push(
      `Снято спонсорских постов: ${sponsorsRemoved}. Отдел продаж оформил на вас ордер.`
    );
  if (escalations >= 8)
    out.push(
      `Эскалаций: ${escalations}. Legal завёл на вас дело в трёхнедельную очередь.`
    );
  if (bestStreak >= 12)
    out.push(
      `Серия из ${bestStreak} штампов подряд не спасла: HR ценит стабильность, а не героизм.`
    );
  if (decisions >= 10 && accuracy < 55)
    out.push(
      `Точность ${accuracy}% при ${decisions} решениях — стажёрам MegaCore положено от 70%.`
    );
  if (finalMetrics.safety === 0)
    out.push(
      "Шкала «Безопасность» добралась до абсолютного нуля и не собирается с ним расставаться."
    );
  if (finalMetrics.trust === 0)
    out.push(
      "Шкала «Доверие» обнулилась. Петиция против вас продолжается — уже без вас."
    );
  if (finalMetrics.revenue === 0)
    out.push("Шкала «Выручка» обнулилась. Ваш стул уже на Avito, лот №404.");
  return out;
}

const HR_SIGNATURES: Array<{ name: string; role: string }> = [
  { name: "Сара", role: "People Team, HR-бот счастья" },
  { name: "Грант", role: "Бюджет, финансовый контроль" },
  { name: "Роб", role: "PR, пожарный по громкости" },
  { name: "Кларк", role: "Внутренний аудит, считает ваши промахи" },
];

const STAMPS: Record<FiredCause, string> = {
  director: "ОДОБРЕНО · САМ",
  safety: "УВОЛЕН · ШТАМП СНЯТ",
  trust: "ДОВЕРИЕ ОТОЗВАНО · ПЕЧАТЬ ОТОЗВАНА",
  revenue: "КАЗНА ПУСТА · СЧЁТ ЗАКРЫТ",
};

const CARD_VERDICTS = {
  timeout:
    "Вы не успели поставить даже штамп — SLA сгорел, а лента решила за вас. HR это запомнил.",
  mismatch:
    "Штамп не совпал с реальностью карточки. Клерк-9000 молча внёс это в ваше личное дело.",
  match:
    "Даже верный штамп не спас: карточка была последней, а корпоративное терпение — нет.",
} as const;

function pickBy<T>(list: readonly T[], index: number): T {
  return list[((index % list.length) + list.length) % list.length];
}

/** Детерминированный хэш: письмо одинаково для одного и того же ранна. */
function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Игровая дата (YYYY-MM-DD) → строка для бланка письма. */
export function formatInGameDate(key: string): string {
  const parts = key.split("-");
  if (parts.length !== 3) return key;
  const [y, m, d] = parts;
  if (!y || !m || !d) return key;
  return `${d}.${m}.${y}`;
}

export function stampLabel(stamp: Decision | "timeout"): string {
  if (stamp === "timeout") return "SLA СГОРЕЛ";
  return stamp === "keep"
    ? "ОДОБРЕНО"
    : stamp === "remove"
      ? "УДАЛЕНО"
      : "В ЭСКАЛАЦИЮ";
}

function cardVerdictFor(card: FatalCard): string {
  if (card.playerStamp === "timeout") return CARD_VERDICTS.timeout;
  if (card.playerStamp !== card.correctStamp) return CARD_VERDICTS.mismatch;
  return CARD_VERDICTS.match;
}

/** Главная точка входа: собирает увольнительное письмо на бланке MegaCore. */
export function buildFiringLetter(input: FiringLetterInput): FiringLetter {
  const cause: FiredCause = input.firedCause;
  const card = input.fatalCard;
  const seed = hashString(
    [
      cause,
      input.inGameDate,
      input.nickname,
      input.score,
      input.decisions,
      card?.templateId ?? "-",
    ].join("|")
  );

  const reason = pickBy(CAUSE_REASONS[cause] ?? CAUSE_REASONS.safety, seed);
  const stats = statsDetail(input);
  const ruleReason = card ? RULE_REASONS[card.ruleId] : undefined;

  const detailParts = [ruleReason, ...stats].filter(Boolean) as string[];
  const detail =
    detailParts.length > 0
      ? detailParts.join(" ")
      : "Разбор полётов проведён усердно: отклонений от кодекса не найдено, вина остаётся под вопросом.";

  const signer = pickBy(HR_SIGNATURES, seed >> 3);
  const docNo = `HR-${String((seed % 9000) + 1000)}/MC`;
  const date = formatInGameDate(input.inGameDate);
  const employee = `${input.nickname || "Стажёр №404"} · ${input.modeLabel} · ${input.progress}`;
  const signature = `${signer.name} · ${signer.role}`;
  const stamp = STAMPS[cause] ?? STAMPS.safety;

  const cardStamp = card ? stampLabel(card.playerStamp) : null;
  const cardVerdict = card ? cardVerdictFor(card) : null;

  const fullText = [
    "MEGACORE · ДЕПАРТАМЕНТ ДОВЕРИЯ И БЕЗОПАСНОСТИ",
    `УВОЛЬНИТЕЛЬНОЕ ПИСЬМО №${docNo} · игровая дата: ${date}`,
    `Сотрудник: ${employee}`,
    `Причина увольнения: ${reason}`,
    detail,
    card
      ? `Последняя карточка: «${card.categoryLabel}» от ${card.authorName} (${card.handle}) — ваш штамп: ${cardStamp}, требовался: ${stampLabel(card.correctStamp)}. ${cardVerdict ?? ""}`
      : "Последняя карточка: данные не сохранились — HR списал это на стресс смены.",
    `Итог: ${input.rankTitle} · счёт ${input.score.toLocaleString("ru-RU")} · точность ${input.accuracy}% · решений ${input.decisions}`,
    stamp,
    `Подпись: ${signature}`,
    "— T&S PANIC, модерация в MegaCore — экстремальный спорт —",
  ].join("\n");

  return {
    org: "MEGACORE · ДЕПАРТАМЕНТ ДОВЕРИЯ И БЕЗОПАСНОСТИ",
    department: "HR-бот увольнений и корпоративной вины",
    docNo,
    date,
    employee,
    reason,
    reasonSource: "cause",
    detail,
    signature,
    signatureRole: signer.role,
    stamp,
    stampTone: cause,
    cardStamp,
    cardVerdict,
    fullText,
  };
}

/** Сколько всего формулировок причины в пуле (для тестов покрытия). */
export function firingReasonCount(): number {
  return Object.values(CAUSE_REASONS).reduce(
    (acc, list) => acc + list.length,
    0
  );
}
