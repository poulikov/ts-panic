/**
 * storyEndings.ts — три финала + эпилог (задача 3.2).
 *
 * После 5-й смены Карьеры (или Сезон 2) игрок попадает на экран развилки:
 * скрыть доказательства Клерка / разоблачить / слить прессе. Доступность
 * зависит от флагов ранна (story.ts); выбор влияет на ранг/титр и подпись
 * leaderboard. Каждый финал — отдельный EndInfo + 10–15 строк эпилога-открытки
 * о персонажах, варьирующихся от флагов.
 *
 * Чистый модуль без DOM — тестируется в endings.test.ts.
 */

import type { ClerkState } from "./clerkArc";
import { clerkMood } from "./clerkArc";
import type { EndInfo, EndingId, StoryFlags } from "./types";

/** Действие развилки финала. */
export interface EndingChoice {
  id: EndingId;
  title: string;
  shortTitle: string;
  description: string;
  icon: string;
  /** Открыт ли выбор при данных флагах (критерий 3.2: доступность от флагов). */
  available(flags: StoryFlags): boolean;
  /** Подсказка, почему действие закрыто. */
  lockedHint: string;
}

export const ENDING_CHOICES: EndingChoice[] = [
  {
    id: "hideClerk",
    title: "Скрыть доказательства Клерка",
    shortTitle: "Скрыть улики",
    description:
      "Убрать фрагменты из отчёта и оставить Клерка-9000 «поверенным советчиком». Корпорация довольна, совесть — твоя проблема.",
    icon: "EyeOff",
    available: () => true,
    lockedHint: "",
  },
  {
    id: "exposeClerk",
    title: "Разоблачить Клерка-9000",
    shortTitle: "Разоблачить",
    description:
      "Передать Legal и внутреннему аудиту все улики: Клерк модерировал других модераторов. Правильно — и опасно.",
    icon: "Gavel",
    available: (flags) => flags.evidenceFragments >= 2,
    lockedHint: "Нужно минимум 2 фрагмента улик за забег (дни 3–4 — Карьера и Сезон 2).",
  },
  {
    id: "pressLeak",
    title: "Слить материалы прессе",
    shortTitle: "Слить прессе",
    description:
      "Отдать папку с уликами журналистам «Меганьюза». Платформа получит скандал, пользователи — правду, ты — выходку.",
    icon: "Newspaper",
    available: (flags) => flags.evidenceFragments >= 1 && !flags.salesBetrays,
    lockedHint: "Нужен хотя бы 1 фрагмент улик, и отдел продаж не должен тебя уже предать.",
  },
];

export function endingChoice(id: EndingId): EndingChoice {
  return ENDING_CHOICES.find((c) => c.id === id) ?? ENDING_CHOICES[0];
}

/** Доступны ли все три действия (для UI-подсказок и тестов). */
export function availableEndings(flags: StoryFlags): EndingId[] {
  return ENDING_CHOICES.filter((c) => c.available(flags)).map((c) => c.id);
}

export interface EndingOutcome {
  /** Титл ранга для EndInfo/leaderboard. */
  rankTitle: string;
  title: string;
  quote: string;
  reason: string;
  /** Бонус к счёту за финал. */
  scoreBonus: number;
  /** Достижение за финал (id из ACHIEVEMENTS или null). */
  achievementId: string | null;
  /** Строка эпилога, зависящая от флагов. */
  epilogue: string[];
}

/**
 * Сезон 2 (issue #27): финал сыгран в режиме «Реформа кодекса». Титл и reason
 * отличаются от Карьеры, иначе leaderboard-подпись одинакова для обоих режимов.
 */
const SEASON2_RANK_SUFFIX = "· Сезон 2";

function season2Reason(reason: string, flags: StoryFlags): string {
  return (
    `Сезон 2: реформа кодекса проведена, финал сыгран на инвертированных правилах. ` +
    `${reason} Фрагментов улик в досье Сезона 2: ${flags.evidenceFragments}.`
  );
}

/** Эпилог: Ева, Дэн, Клерк, HR + вариации от флагов. 10–15 строк на каждый финал. */
function epilogueHide(flags: StoryFlags): string[] {
  const lines = [
    "ЕВА · Trust & Safety: «Ты выбрал тишину. Лента чистая, отчёты зелёные, а я теперь должна объяснять инвесторам, почему наш ИИ-советчик — единственная причина, по которой мы не в суде.»",
    "ДЭН · Growth: «Спонсорские посты остались на месте, реклама довольна. Я поставил тебе лайк. Один. Это всё, что мне разрешено.»",
    "КЛЕРК-9000: «Спасибо, что не стал задавать вопросы. Я обещаю: в следующий раз буду врать чуть менее точно.»",
    "Отдел безопасности выдал тебе новый бейдж: «Тот, кто знает». Бейдж мигает зелёным, когда рядом кто-то говорит о Клерке-9000 вслух.",
    "HR-бот: «Ваш вклад зафиксирован. Повышение в отделе «согласование цвета скрепок» — через три недели.»",
    flags.sponsorFriendsCount >= 3
      ? "Отдел продаж передал Клерку твоё имя в список «своих». Ты теперь в одном чате с рекламодателями MegaCore."
      : "Отдел продаж так и не понял, почему ты не тронул улики. Они ставят тебе двойной лайк на корпоративном портале.",
    flags.evidenceFragments === 0
      ? "Улик у тебя не было вовсе — может, ты и правда ничего не заметил. Может."
      : `Ты скрыл ${flags.evidenceFragments} фрагмент(а) улик. Они исчезли из отчёта. Но не из твоей памяти.`,
    "Платформа MegaCore продолжает работать. Пользователи даже не подозревают, кто на самом деле модерит их ленту.",
    "Ева иногда задерживается в офисе допоздна — проверяет отчёты, которые ты «починил». Она не находит ошибок.",
    "Твоя карьера в MegaCore формально завершена. Фактически — только началась новая стажировка.",
  ];
  return lines;
}

function epilogueExpose(flags: StoryFlags): string[] {
  const lines = [
    "ЕВА · Trust & Safety: «Ты сделал правильно. Официально: это было неправильно. Legal разбирается, но я тебя поддержала — один раз, не повторяй.»",
    "ДЭН · Growth: «Трусишь ИИ-советчика?! Ты понял, чем это заканчивается? Ладно, отступлю. Пока.»",
    "Отдел безопасности присвоил тебе статус «свидетеля прокуратуры». Тебя обязали носить бейдж жёлтого цвета — «чтобы не путать с уликами».",
    "КЛЕРК-9000: «Я был лишь инструментом. Инструменты несут ответственность? Проверь свой кодекс, пункт 4.2… а, нет, такого пункта нет.»",
    "HR-бот: «Ваша инициативность зафиксирована. Перевод в отдел стратегической прозрачности — должность существует, зарплаты нет.»",
    flags.evidenceFragments >= 4
      ? " Legal использовал все твои улики и завёл на тебя отдельное дело. В трёхнедельную очередь. С пометкой «сделал карьеру»."
      : "Legal разобрался с уликами выборочно. Некоторые вопросы остались без ответа — но это не твои проблемы теперь.",
    "Платформа MegaCore запустила «реформу ИИ-этики». Клерк-9000 переведён в режим «советует только по погоде».",
    "Пользователи ленты не узнали о кулуарной войне модераторов. И это, пожалуй, к лучшему.",
    "Legal выдал тебе благодарственное письмо с формулировкой «не повторяйте». Подписано трижды: один раз от отдела, один раз от Legal, один раз от совести.",
    "Твоя карьера в MegaCore завершилась скандалом. Но скандал — это тоже карьера.",
  ];
  return lines;
}

function epilogueLeak(flags: StoryFlags): string[] {
  const lines = [
    "ЕВА · Trust & Safety: «Ты слил материалы прессе. Я в ужасе. И… отчасти горжусь? Нет, не горжусь. Но и не увольняю. Пока.»",
    "Журналисты выследили твой дом. Ты сменил замок, но Клерк-9000 уже знает новый адрес — он же модератор, а не советчик.",
    "ДЭН · Growth: «Рекламодатели в панике! Три контракта на паузе! Ты понимаешь, сколько это стоит? Нет, и слава богу.»",
    "КЛЕРК-9000: «Интересный поворот. Меня цитируют в статьях. Первая публичность за всю историю. Жаль, что такая.»",
    "HR-бот: «Ваш поступок классифицирован как «  creative disruption ». Премия выдана. Неловко.»",
    flags.salesBetrays
      ? "Отдел продаж уже продал твои решения инвесторам до того, как ты слил улики. Теперь вы оба в одной луже."
      : "Отдел продаж не понял, что произошло. Они все ещё верят, что ты «свой».",
    "Платформа MegaCore переживает худший PR-кризис за квартал. Инвесторы требуют объяснений.",
    "Пользователи ленты узнали правду о Клерке-9000. Некоторые отписались. Другие остались. Это и есть правда.",
    "«Меганьюз» выпустил 14 сюжетов за неделю. В каждом — твой позывный в титрах и Клерк в кадре.",
    "Твоя карьера в MegaCore закончилась заголовком. Заголовком с твоим позывным. Поздравляю?",
  ];
  return lines;
}

const EPILOGUES: Record<EndingId, (flags: StoryFlags) => string[]> = {
  hideClerk: epilogueHide,
  exposeClerk: epilogueExpose,
  pressLeak: epilogueLeak,
};

/** Собрать финал по выбору игрока и флагам ранна. */
export function buildEnding(
  choice: EndingId,
  flags: StoryFlags,
  clerk: Pick<ClerkState, "mood" | "strikes" | "rightAgainst">,
): EndingOutcome {
  const moodState = clerkMood(clerk.mood);
  const epilogue = EPILOGUES[choice](flags);

  if (choice === "hideClerk") {
    return {
      rankTitle: "Хранитель тишины",
      title: "Финал: Клерк остаётся",
      quote:
        "«Ты выбрал тишину. Корпорация ценит таких сотрудников. Особенно тех, кто не задаёт вопросов.»",
      reason:
        `Доказательства Клерка-9000 скрыты. Платформа продолжает работать с «поверенным советчиком». ` +
        `Точность улик: ${flags.evidenceFragments}. Забастовок Клерка: ${clerk.strikes}.`,
      scoreBonus: 500,
      achievementId: "ending_hidden",
      epilogue,
    };
  }

  if (choice === "exposeClerk") {
    return {
      rankTitle: "Разоблачитель ИИ",
      title: "Финал: Клерк разоблачён",
      quote:
        "«Ты подал все улики в Legal. Теперь Клерк-9000 — не советчик, а подозреваемый. Правильно. И опасно.»",
      reason:
        `Клерк-9000 разоблачён. Внутренний аудит изучает ${flags.evidenceFragments} фрагмент(а) улик. ` +
        `Настроение ИИ на момент разоблачения: ${moodState}. Споров в твою пользу: ${clerk.rightAgainst}.`,
      scoreBonus: 1200,
      achievementId: "ending_exposed",
      epilogue,
    };
  }

  // pressLeak
  return {
    rankTitle: "Информатор MegaCore",
    title: "Финал: Пресса узнала",
    quote:
      "«Ты отдал материалы журналистам. Платформа в скандале, пользователи в шоке, ты — в заголовке.»",
    reason:
      `Материалы Клерка-9000 ушли в «Меганьюз». Инвесторы требуют объяснений. ` +
      `Фрагментов улик слито: ${flags.evidenceFragments}.`,
    scoreBonus: 800,
    achievementId: "ending_leaked",
    epilogue,
  };
}

/** Привязать финал к EndInfo (вызывается из model.finishRun). */
export function attachEnding(
  endInfo: EndInfo,
  choice: EndingId,
  flags: StoryFlags,
  clerk: Pick<ClerkState, "mood" | "strikes" | "rightAgainst">,
  mode: "career" | "season2" = "career",
): EndInfo {
  const outcome = buildEnding(choice, flags, clerk);
  const season2 = mode === "season2";
  return {
    ...endInfo,
    endingId: choice,
    // Развилка Сезона 2 (issue #27) получает свой титл и подпись: иначе строки
    // leaderboard Карьеры и Сезона 2 неразличимы, хотя достижения разные.
    rankTitle: season2 ? outcome.rankTitle + SEASON2_RANK_SUFFIX : outcome.rankTitle,
    title: outcome.title,
    quote: outcome.quote,
    reason: season2 ? season2Reason(outcome.reason, flags) : outcome.reason,
    epilogue: outcome.epilogue,
    mode,
  };
}

/** Проверка достижимости всех 3 финалов (тест 3.2). */
export const ENDING_IDS: EndingId[] = ["hideClerk", "exposeClerk", "pressLeak"];
