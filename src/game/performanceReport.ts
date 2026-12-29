/**
 * performanceReport.ts — «Кадровый отчёт MegaCore»: чистая генерация
 * персонализированного HR-вердикта и текста для буфера обмена.
 * Никаких DOM-зависимостей — тестируется в unit-тестах.
 */

export interface RunReportInput {
  mode: "career" | "endless" | "daily" | "season2";
  modeLabel: string;
  victory: boolean;
  score: number;
  accuracy: number; // 0–100
  decisions: number;
  bestStreak: number;
  progress: string; // «день 3/5», «перегрузка 7», «Кейс дня 2026-12-29»
  finalMetrics: { safety: number; trust: number; revenue: number };
  dayStats: { processed: number; correct: number; accuracy: number; bestStreak: number } | null;
  firedCause?: "safety" | "trust" | "revenue" | "director";
  nickname: string;
  dailyKey?: string;
  rankTitle?: string;
  sponsorsRemoved?: number;
  escalations?: number;
  /** Аномалии-пасхалки, найденные за ранн (задача 2.2). */
  anomalies?: number;
  /** Готовая строка «Статус Клерка» (задача 2.1). */
  clerkStatus?: string;
  /** Эпилог финала (задача 3.2) — включается в shareable-отчёт. */
  epilogue?: string[];
  /** Выбранный финал (задача 3.2) — для подписи leaderboard. */
  endingId?: "hideClerk" | "exposeClerk" | "pressLeak";
  /** Режим финала (issue #27): чтобы подпись leaderboard различала Карьеру и Сезон 2. */
  endingMode?: "career" | "season2";
  /** Лояльность корпорации (задача 4.4): строка «Отдел кадров отмечает вашу…». */
  loyalty?: number;
  loyaltyNote?: string;
}

export interface RunReport {
  header: string;
  employeeLine: string;
  verdict: string;
  lines: string[];
  /** Эпилог финала (задача 3.2), undefined если финала не было. */
  epilogueLines?: string[];
  stamp: string;
  fullText: string;
}

const HR_SIGNATURES = [
  "Сара · People Team, HR-бот счастья",
  "Грант · Бюджет, финансовый контроль",
  "Роб · PR, пожарный по громкости",
  "Кларк · Внутренний аудит, считает ваши промахи",
];

function pickBy<T>(list: T[], index: number): T {
  return list[((index % list.length) + list.length) % list.length];
}

/** Вердикты по исходу забега. */
export const VICTORY_VERDICTS = [
  "Совет директоров устроил внеплановый аплодисмент. Вы официально пугаете инвесторов.",
  "Отдел кадров предложил вам бессрочную стажировку руководителя. Вы согласились не моргнув.",
  "Ваш штамп включён в корпоративный музей рядом с кофемашиной Barista-9.",
  "Legal просил передать: вы модерировали так хорошо, что теперь бумажная работа сама идёт в вас.",
  "Клерк-9000 выучил ваш стиль и попросился на повышение — но HR ответил, что ИИ ещё на стажировке.",
  "Совет директоров закрыл смену общим аплодисментом: даже кофемашина Barista-9 сделала паузу.",
];

export const FIRING_VERDICTS: Record<NonNullable<RunReportInput["firedCause"]>, string[]> = {
  safety: [
    "Безопасность упала в ноль. Рекомендательный алгоритм теперь живёт вашей жизнью.",
    "Слишком много опасного контента ушёл в рекомендации. Пресс-отдел уже печатает ваш портрет на мерче.",
    "Совет директоров перенёс все корпоративы в бункер — ваш отдел там и остался.",
    "Юридический отдел приписал вас к экспонатам эксперимента по сжатию рисков.",
  ],
  trust: [
    "Доверие пользователей обнулилось. Петиция против вас собрала подписи уже без вас.",
    "Вы удалили столько невинного, что кот-клиент MegaCore подал в трудовую инспекцию.",
    "Бухгалтерия классифицировала вашу репутацию как актив с отрицательным сальдо.",
    "Пользователи разучились доверять платформе, вам и, по слухам, самой кофейной гуже.",
  ],
  director: [
    "Режим директора активирован: автовсё «Одобрено», а выручка капричала сама.",
    "Совет директоров нажал на логотип слишком старательно — смена закончилась мемным увольнением.",
    "Вы стали директором настолько резко, что платформа не успела за штампами.",
  ],
  revenue: [
    "Выручка — ноль. Бухгалтерия классифицировала вас как «инвестицию в тишину».",
    "Казна пуста, отдел продаж поёт надгробные арии у вашего стола.",
    "Finance продал ваш стул, а потом ещё и ножки от стула — лот №404 на Avito.",
    "Каждое ваше решение стоило денег, поэтому вас перевели в разряд движимого имущества.",
  ],
};

/** Вердикты по стилю игры (приоритетнее исхода, если сработали). */
function styleVerdicts(input: RunReportInput): string[] {
  const out: string[] = [];
  const { accuracy, decisions, bestStreak, finalMetrics, sponsorsRemoved = 0, escalations = 0, anomalies = 0 } = input;
  if (decisions >= 10 && accuracy === 100) out.push("Идеальная смена без единой петиции. HR-бот архивировал ваш профиль в «легенды».");
  if (bestStreak >= 15) out.push(`Серия из ${bestStreak} правильных штампов подряд. Клерк-9000 подал на профсоюз ИИ.`);
  if (finalMetrics.revenue <= 25) out.push("Выручка на грани вымирания: Finance уже продал ваш стул на Avito.");
  if (finalMetrics.trust >= 90) out.push("Доверие пользователей почти абсолютное. Вам доверяют даже не читая контекст.");
  if (finalMetrics.safety >= 90) out.push("Безопасность платформы под вашей защитой. Даже спамеры пишут вам соболезнования.");
  if (accuracy < 50 && decisions >= 10) out.push("Точность ниже порога выживания стажёра. Legal проверял вашу клавиатуру на отпечатки.");
  if (sponsorsRemoved >= 5) out.push(`Снято спонсорских постов: ${sponsorsRemoved}. Отдел продаж присвоил вам почётное звание «Враг квартации».`);
  if (escalations >= 10) out.push(`Эскалаций: ${escalations}. Legal завёл на вас отдельное дело в трёхнедельную очередь.`);
  if (anomalies >= 3) out.push(`Аномалий найдено: ${anomalies}. Отдел странного контента включил вас в архив редких находок MegaCore.`);
  else if (anomalies > 0) out.push(`Аномалий найдено: ${anomalies}. Один странный кейс всё-таки попал в ваши руки.`);
  if (sponsorsRemoved === 0 && escalations === 0 && decisions >= 8 && input.victory) out.push("Ни одной эскалации, ни одного снятого спонсора. Вы модерировали так, что даже Legal заскучал.");
  return out;
}

/** Строки фактов для отчёта. */
function factLines(input: RunReportInput): string[] {
  const { accuracy, decisions, bestStreak, score, dayStats, finalMetrics, sponsorsRemoved = 0, escalations = 0, anomalies = 0 } = input;
  const lines = [
    `Точность штампов: ${accuracy}% (${decisions} решений)`,
    `Лучшая серия без ошибок: ${bestStreak}`,
    `Счёт: ${score.toLocaleString("ru-RU")} очков`,
    `Итоговые шкалы: Безопасность ${finalMetrics.safety} · Доверие ${finalMetrics.trust} · Выручка ${finalMetrics.revenue}`,
    `Снято рекламы: ${sponsorsRemoved} · Эскалаций: ${escalations}`,
  ];
  if (anomalies > 0) lines.push(`Аномалии: ${anomalies} редких кейсов обработано вручную`);
  if (typeof input.loyalty === "number" && input.loyaltyNote) lines.push(`Лояльность ${input.loyalty}: ${input.loyaltyNote}`);
  if (input.clerkStatus) lines.push(input.clerkStatus);
  if (dayStats) {
    lines.push(`Последняя смена: ${dayStats.correct}/${dayStats.processed} верно, бонус зачислен`);
  }
  return lines;
}

function progressLabel(input: RunReportInput): string {
  if (input.mode === "career") return input.victory ? "Карьера: все 5 смен пройдены" : `Карьера: дошло до дня ${input.progress.replace("день ", "")}`;
  if (input.mode === "season2") return input.victory ? "Сезон 2: реформа кодекса завершена" : `Сезон 2: дошло до дня ${input.progress.replace("день ", "")}`;
  if (input.mode === "endless") return `Бесконечная смена: перегрузка ${input.progress.replace("перегрузка ", "")}`;
  return `Кейс дня ${input.dailyKey ?? input.progress}`;
}

/** Подписи финалов для leaderboard-строки (задача 3.2). */
const ENDING_LABELS: Record<NonNullable<RunReportInput["endingId"]>, string> = {
  hideClerk: "Финал: скрыл улики Клерка",
  exposeClerk: "Финал: разоблачил Клерка-9000",
  pressLeak: "Финал: слил материалы прессе",
};

/** Главная точка входа: собирает полный отчёт. */
export function buildRunReport(input: RunReportInput): RunReport {
  const style = styleVerdicts(input);
  let verdict: string;
  if (style.length > 0) {
    verdict = style[0];
  } else if (input.victory) {
    verdict = pickBy(VICTORY_VERDICTS, input.score + input.bestStreak);
  } else {
    const cause = input.firedCause ?? "safety";
    verdict = pickBy(FIRING_VERDICTS[cause], input.score + input.bestStreak + input.decisions);
  }

  const header = input.victory
    ? "КАДРОВЫЙ ОТЧЁТ · MEGACORE · TRUST & SAFETY — БЕЗОПАСНО ЗАКРЫТ"
    : "КАДРОВЫЙ ОТЧЁТ · MEGACORE · TRUST & SAFETY — ЭКСТРЕННОЕ УВОЛЬНЕНИЕ";

  const employeeLine = `Сотрудник: ${input.nickname || "Стажёр №404"} · ${input.modeLabel} · ${progressLabel(input)}`;
  const lines = factLines(input);
  if (input.endingId) {
    const label = ENDING_LABELS[input.endingId];
    // Сезон 2 (issue #27) помечен: иначе строки рекордов Карьеры и Сезона 2 неразличимы.
    lines.push(input.endingMode === "season2" ? `${label} · Сезон 2` : label);
  }
  const stamp = input.victory ? "ПЕЧАТЬ: ОСТАВЛЕНО В ШТАТЕ" : "ПЕЧАТЬ: ШТАМП СНЯТ";

  const fullText = [
    header,
    employeeLine,
    ...lines,
    ...(input.epilogue?.length ? ["", "ЭПИЛОГ:", ...input.epilogue] : []),
    `Вердикт HR: ${verdict}`,
    `Подпись: ${pickBy(HR_SIGNATURES, input.score)}`,
    stamp,
    "— T&S PANIC, модерация в MegaCore — экстремальный спорт —",
  ].join("\n");

  return { header, employeeLine, verdict, lines, epilogueLines: input.epilogue, stamp, fullText };
}