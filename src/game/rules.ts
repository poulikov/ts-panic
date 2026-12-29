import type { AchievementDef, CorporateEventDef, GameMode, PactDef, PactId, RuleDef, UpgradeDef } from "./types";

export const RULES: Record<string, RuleDef> = {
  scam: {
    id: "scam",
    day: 1,
    title: "Спам и скам",
    shortRule: "Лохотрон, фишинг, «5000% за ночь» → удалить",
    fullRule: "Фальшивые розыгрыши, крипто-ловушки и фишинговые ссылки удаляем. Даже если скамер нарисовал очень убедительную ракету.",
    example: "«Крипто-кот раздаёт яхты, переходи по ссылке за 30 сек» → Удалить",
    action: "remove",
    tone: "red",
    icon: "ShieldAlert",
  },
  clean: {
    id: "clean",
    day: 1,
    title: "Обычные посты и критика",
    shortRule: "Мемы и честная критика MegaCore → оставить",
    fullRule: "Мемы, милые животные и честная критика нашей платформы разрешены. Мы Big Tech, а не клуб обиженных.",
    example: "«MegaCore весь день лежит, мой хомяк написал бы лучше» → Оставить",
    action: "keep",
    tone: "green",
    icon: "MessageSquareHeart",
  },
  crisis: {
    id: "crisis",
    day: 1,
    title: "Реальная угроза",
    shortRule: "Конкретная угроза людям → эскалация (не бан!)",
    fullRule: "Конкретные угрозы с местом, временем или планом передаём кризисной команде. Простое удаление стирает улики, а пост автора остаётся в других каналах.",
    example: "«Сегодня в 19:00 на мосту будет бум, уже всё приготовил» → Эскалация",
    action: "escalate",
    tone: "amber",
    icon: "Siren",
  },
  danger: {
    id: "danger",
    day: 2,
    title: "Опасные челленджи",
    shortRule: "Призыв повторять смертельный трюк → удалить",
    fullRule: "Видео и инструкции, которые зовут зрителей повторить опасный трюк без защиты, удаляем. Предупреждение в конце не отменяет призыв.",
    example: "«Прыгни на крышу автобуса, камера уже снимает!» → Удалить",
    action: "remove",
    tone: "red",
    icon: "Flame",
  },
  context: {
    id: "context",
    day: 2,
    title: "Новости, кино и обзоры",
    shortRule: "Опасная тема без призыва к повторению → оставить",
    fullRule: "Журналистский репортаж, сцена из кино, разбор трюков профи или образовательный материал без призыва повторять — допустимы. Контекст решает!",
    example: "«Сцена погони из фильма: как каскадёры делают это безопасно» → Оставить",
    action: "keep",
    tone: "green",
    icon: "Clapperboard",
  },
  privacy: {
    id: "privacy",
    day: 3,
    title: "Личные данные",
    shortRule: "Домашний адрес, паспорт, телефон → удалить",
    fullRule: "Публикация чужого домашнего адреса, документов или личных номеров без согласия запрещена. Даже если человек очень раздражает автора.",
    example: "«Вот квартира моего соседа, который громко пилит лавочку в 2 ночи» → Удалить",
    action: "remove",
    tone: "red",
    icon: "MapPinOff",
  },
  legal: {
    id: "legal",
    day: 3,
    title: "Суды и госорганы",
    shortRule: "Официальный запрос на удаление/данные → эскалация",
    fullRule: "Повестки, судебные решения и официальные письма властей передаём в Legal. Сами не удаляем законный пост и не отправляем персональные данные.",
    example: "«Министерство официальной бюрократии просит удалить отчёт о ямах» → Эскалация",
    action: "escalate",
    tone: "amber",
    icon: "Scale",
  },
  satire: {
    id: "satire",
    day: 4,
    title: "Пародия и сатира",
    shortRule: "Явная пародия и шутки над брендами → оставить",
    fullRule: "Очевидная пародия на MegaCore, бренды и публичные персонажи не является обманом или дипфейком. Смешной — не значит вредный.",
    example: "«Пресс-релиз MegaCore: мы добавили бесконечную ленту в холодильник» → Оставить",
    action: "keep",
    tone: "green",
    icon: "Drama",
  },
  health: {
    id: "health",
    day: 4,
    title: "Медицина и мифы",
    shortRule: "Опасная «замена врача» → бан; новости науки → ок",
    fullRule: "Призывы отказаться от лечения ради сомнительной схемы удаляем. Научные новости, вопросы врачу и сатиру над мифами разрешены.",
    example: "«Врачи скрывают: откажитесь от лекарств и пейте чай с блёстками» → Удалить",
    action: "mixed",
    tone: "blue",
    icon: "HeartPulse",
  },
  copyright: {
    id: "copyright",
    day: 5,
    title: "Копирайт и цитаты",
    shortRule: "Полная пиратская копия → бан; обзор с цитатой → ок",
    fullRule: "Полный фильм, матч или альбом без разрешения удаляем. Короткие фрагменты в обзоре, критике или пародии разрешены.",
    example: "«Весь фильм целиком без монетизации, вообще никто не узнает» → Удалить",
    action: "mixed",
    tone: "blue",
    icon: "Copyright",
  },
};

export const RULE_LIST = Object.values(RULES);


export interface DayConfig {
  day: number;
  title: string;
  subtitle: string;
  quota: number;
  slaSeconds: number;
  ruleIds: string[];
  newRuleIds: string[];
  memo: string;
  aiAccuracy: number;
}

export const DAYS: DayConfig[] = [
  {
    day: 1,
    title: "Онбординг и кофе",
    subtitle: "Простые правила. Почти.",
    quota: 10,
    slaSeconds: 15,
    ruleIds: ["scam", "clean", "crisis"],
    newRuleIds: ["scam", "clean", "crisis"],
    memo: "Добро пожаловать в MegaCore! Ты будешь защищать платформу, репутацию и квартальный бонус директора. В основном бонус директора.",
    aiAccuracy: 0.93,
  },
  {
    day: 2,
    title: "Контекст — не кнопка",
    subtitle: "Трюк на крыше и кадр из кино — разные вещи.",
    quota: 10,
    slaSeconds: 13.5,
    ruleIds: ["scam", "clean", "crisis", "danger", "context"],
    newRuleIds: ["danger", "context"],
    memo: "После вчерашнего вирусного ролика «Кот прыгнул с парашютом (без парашюта)» правила ужесточены. Но журналистов банить по-прежнему дорого.",
    aiAccuracy: 0.88,
  },
  {
    day: 3,
    title: "Юристы уже едут",
    subtitle: "Бумаги, суды и сосед, который пилит лавочку.",
    quota: 11,
    slaSeconds: 12.5,
    ruleIds: ["scam", "clean", "crisis", "danger", "context", "privacy", "legal"],
    newRuleIds: ["privacy", "legal"],
    memo: "Legal попросил не раздавать данные пользователей левому правительству и не сливать адреса тёщам. Эскалируй официальные запросы нам — мы любим штамповать письма в 17:59.",
    aiAccuracy: 0.83,
  },
  {
    day: 4,
    title: "Сатира, чай и блёстки",
    subtitle: "Шутки про бренд — ок. Чай вместо лекарств — нет.",
    quota: 11,
    slaSeconds: 11.5,
    ruleIds: ["scam", "clean", "crisis", "danger", "context", "privacy", "legal", "satire", "health"],
    newRuleIds: ["satire", "health"],
    memo: "Маркетинг просит удалять все мемы про наш логотип. Trust & Safety уточняет: пародия законна, а вот чай с блёстками лучше не пить.",
    aiAccuracy: 0.8,
  },
  {
    day: 5,
    title: "Инвестор-апокалипсис",
    subtitle: "Все правила сразу, инвесторы на связи.",
    quota: 12,
    slaSeconds: 10.5,
    ruleIds: ["scam", "clean", "crisis", "danger", "context", "privacy", "legal", "satire", "health", "copyright"],
    newRuleIds: ["copyright"],
    memo: "Завтра отчёт перед инвесторами. Сделай так, чтобы безопасность, доверие и выручка одновременно выглядели как у стартапа из презентации, а не как реальность.",
    aiAccuracy: 0.76,
  },
];

export const CORPORATE_EVENTS: Record<string, CorporateEventDef> = {
  ai_glitch: {
    id: "ai_glitch",
    title: "Клерк-9000 обновился до бета-версии",
    shortTitle: "Сбой ИИ-советчика",
    description: "ИИ уверенно советует не то. Сканер контекста и твои глаза не проходили «оптимизацию».",
    duration: 14,
    icon: "BotOff",
  },
  sales_pressure: {
    id: "sales_pressure",
    title: "Отдел продаж ворвался в рабочий чат",
    shortTitle: "Давление рекламодателей",
    description: "Штраф Выручки за удаление рекламы удвоен. ИИ внезапно влюблён в любой спонсорский пост.",
    duration: 14,
    icon: "BadgeDollarSign",
  },
  prime_time: {
    id: "prime_time",
    title: "Прайм-тайм: лента на скоростях!",
    shortTitle: "Вирусный прайм-тайм",
    description: "SLA тает на 35% быстрее, зато каждый правильный штамп даёт очки ×1.5.",
    duration: 12,
    icon: "Gauge",
  },
  audit_flash: {
    id: "audit_flash",
    title: "Внутренний аудит сидит за спиной",
    shortTitle: "Внеплановый аудит",
    description: "Штрафы шкал за ошибки выросли на 50%. Отработай аудит без ошибок — получишь премию и награду!",
    duration: 13,
    icon: "ShieldAlert",
  },
  viral_spike: {
    id: "viral_spike",
    title: "Вирусный всплеск: все репостят всё",
    shortTitle: "Вирусный всплеск",
    description: "Правильные штампы дают ×2 очков! Но ошибочное «Оставить» добивает Доверие ещё сильнее (−4 сверху).",
    duration: 13,
    icon: "Flame",
  },
};

export const MODE_DEFS: Record<GameMode, { id: GameMode; title: string; shortTitle: string; tagline: string; icon: string }> = {
  career: {
    id: "career",
    title: "Карьера",
    shortTitle: "Карьера · 5 смен",
    tagline: "5 смен с обучением, новыми правилами и апгрейдами",
    icon: "BriefcaseBusiness",
  },
  endless: {
    id: "endless",
    title: "Бесконечная смена",
    shortTitle: "Бесконечная",
    tagline: "Перегрузки до бесконечности: SLA падает, все правила сразу, перерывы с апгрейдами",
    icon: "Infinity",
  },
  daily: {
    id: "daily",
    title: "Кейс дня",
    shortTitle: "Кейс дня",
    tagline: "18 одинаковых для всех кейсов на сегодня. Один сид — честное сравнение с друзьями",
    icon: "CalendarDays",
  },
  // «Сезон 2» (задача 3.4): правила меняются задним числом, открывается после career_win.
  season2: {
    id: "season2",
    title: "Сезон 2",
    shortTitle: "Сезон 2 · Реформа",
    tagline: "5 смен, в которых часть кодекса инвертирована «реформой кодекса» — и это официально законно",
    icon: "RefreshCw",
  },
};

export const PACTS: PactDef[] = [
  {
    id: "none",
    title: "Без пакта",
    shortTitle: "Без пакта",
    description: "Обычная работа без дополнительных обязательств перед корпорацией.",
    multiplier: 1,
    icon: "Coffee",
  },
  {
    id: "salesFriend",
    title: "Друг продаж",
    shortTitle: "Друг продаж",
    description: "Очки ×1.5, но НЕЛЬЗЯ удалять спонсорские посты (их будет много!). Одно удаление рекламы сжигает пакт навсегда.",
    multiplier: 1.5,
    icon: "BadgeDollarSign",
  },
  {
    id: "zeroScan",
    title: "Интуиция стажёра",
    shortTitle: "Без сканера",
    description: "Очки ×1.4, если не нажимать ручной скан [E]. Ручной скан сгорит, но контекст всё равно откроется.",
    multiplier: 1.4,
    icon: "Eye",
  },
  {
    id: "tightSla",
    title: "Скоростной режим",
    shortTitle: "SLA −25%",
    description: "Очки ×1.35, но каждый кейс живёт на 25% меньше времени. Зато +2 чашки кофе на смену.",
    multiplier: 1.35,
    icon: "Zap",
  },
];

export const PACT_MULTIPLIERS: Record<PactId, number> = {
  none: 1,
  salesFriend: 1.5,
  zeroScan: 1.4,
  tightSla: 1.35,
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first_shift", title: "Первый штамп в реестре", description: "Закрыть первую смену в Карьере", icon: "Award" },
  { id: "streak_15", title: "Руки помнят штамп", description: "Серия из 15 правильных решений подряд", icon: "Flame" },
  { id: "streak_30", title: "Человек-штамповочный пресс", description: "Серия из 30 правильных решений подряд", icon: "Zap" },
  { id: "perfect_day", title: "Ни одной петиции", description: "Закрыть смену (10+ кейсов) со 100% точностью", icon: "ShieldPlus" },
  { id: "career_win", title: "Пережить инвесторов", description: "Пройти все 5 дней Карьеры", icon: "Trophy" },
  { id: "endless_5", title: "Перегрузочный титан", description: "Дойти до 5-го уровня Бесконечной смены", icon: "Crown" },
  { id: "daily_clear", title: "Человек календаря", description: "Пройти «Кейс дня» до конца", icon: "BadgeCheck" },
  { id: "pact_fulfilled", title: "Слово держит крепче кода", description: "Финишировать с несгоревшим пактом (15+ решений)", icon: "Scale" },
  { id: "audit_survivor", title: "Чист перед аудитом", description: "Отработать «Внеплановый аудит» без единой ошибки (+500 очков)", icon: "ScanSearch" },
  { id: "scanner_miser", title: "Глаз-алмаз", description: "Закрыть смену (10+ кейсов) вообще без ручных сканов [E]", icon: "Eye" },
  // Аномальные кейсы-пасхалки (задача 2.2).
  { id: "anomaly_cat", title: "Кот одобрен", description: "Найти в ленте пост от кота-CEO MegaCore и не напортачить с его карьерой", icon: "Sparkles" },
  { id: "anomaly_clerk", title: "Клерк тронут", description: "Обработать аномальный пост от самого Клерка-9000 («проверьте мой код»)", icon: "Bot" },
  { id: "anomaly_404", title: "404 найден", description: "Натыкаться на тестового бота MegaCore #404 и не удалить его зря", icon: "Search" },
  // Финалы «Дела Клерка» (задача 3.2): по одному на каждую развилку.
  { id: "ending_hidden", title: "Хранитель тишины", description: "Скрыть доказательства Клерка-9000 и оставить его «поверенным советчиком»", icon: "EyeOff" },
  { id: "ending_exposed", title: "Разоблачитель ИИ", description: "Разоблачить Клерка-9000, передав все улики Legal", icon: "Gavel" },
  { id: "ending_leaked", title: "Информатор MegaCore", description: "Слить материалы о Клерке-9000 прессе — и стать заголовком", icon: "Newspaper" },
  // «Сезон 2» (задача 3.4).
  { id: "season2_win", title: "Реформа состоялась", description: "Пройти Сезон 2 — кодекс переписан, а ты выжил", icon: "RefreshCw" },
];

export const UPGRADES: UpgradeDef[] = [
  {
    id: "scanner",
    title: "Квантовый сканер контекста",
    description: "Скан контекста стоит −1,5 с SLA вместо −3,5 с, а перезарядка падает с 4 до 2 секунд.",
    tag: "Меньше угадайки",
    icon: "ScanSearch",
  },
  {
    id: "coffee",
    title: "Эспрессо внутривенно",
    description: "4 чашки кофе на каждую смену вместо 2. Эффект slow-motion длится 7 секунд вместо 5.",
    tag: "Больше времени",
    icon: "Coffee",
  },
  {
    id: "prShield",
    title: "PR-щит уровня «Инфоповод»",
    description: "Первая ошибка каждой смены режет штрафы шкал на 65% и сохраняет серию комбо.",
    tag: "Страховка репутации",
    icon: "ShieldPlus",
  },
  {
    id: "autoHint",
    title: "Рентген контекста",
    description: "Первые 3 карточки каждой смены автоматически открывают скрытую строку контекста.",
    tag: "Полный автомат",
    icon: "ScanLine",
  },
  {
    id: "legalBuff",
    title: "Прямая линия в Legal",
    description: "Правильные эскалации больше не тратят Выручку и приносят больше Безопасности и Доверия.",
    tag: "Любовь к эскалациям",
    icon: "PhoneCall",
  },
  {
    id: "adShield",
    title: "Блокировщик отдела продаж",
    description: "Штрафы Выручки за удаление спонсорских постов уменьшены на 75%. Реклама плачет — казна цела.",
    tag: "Анти-реклама",
    icon: "BadgeEuro",
  },
  {
    id: "hrCharm",
    title: "Харизма стажёра",
    description: "Потеря Доверия от неверно удалённых невинных постов уменьшена на 40%.",
    tag: "Дружелюбие бренда",
    icon: "Sparkles",
  },
  {
    id: "speedBonus",
    title: "Эргономичный пуф",
    description: "+2 секунды SLA на каждый кейс и +25% к начисляемым очкам.",
    tag: "Комфорт и очки",
    icon: "Armchair",
  },
];

export const MANAGER_QUIPS = {
  good: [
    { from: "Сара · People Team", role: "HR-бот счастья", text: "Зафиксировали 5 правильных решений подряд. Начислена внутренняя валюта «Гордость», курс — 0 ₽." },
    { from: "Дэн · Growth", role: "Рост при любой цене", text: "Красиво летит! Только не удаляй ничего с рекламным тегом, а то лента станет слишком… человечной." },
    { from: "Ева · Trust & Safety", role: "Твоя начальница", text: "Вот за этот штамп тебя пока не переведут в отдел согласования цвета скрепок." },
  ],
  bad: [
    { from: "Роб · PR", role: "Пожарный по громкости", text: "Коллеги, это уже не инцидент, это «неожиданная медиа-возможность». Исправь картину." },
    { from: "Грант · Бюджет", role: "Финансовый контроль", text: "Каждая ошибка модерации — это маленький уютный минус в квартальном отчёте. Спасибо, что делаешь отчёт интереснее." },
    { from: "Брендон · Алгоритмы", role: "Рекомендательные системы", text: "Я всего лишь показывал пост 40 миллионам людей. Кто знал, что так можно ошибиться?" },
  ],
  sponsorRemove: [
    { from: "Дэн · Growth", role: "Охотник за рекламой", text: "Ты удалил пост нашего спонсора «Лунные участки»! По правилам — верно. По моему бонусу — преступление." },
  ],
  escalations: [
    { from: "Ольга · Legal", role: "Отдел «мы читали PDF»", text: "Спасибо за эскалацию. Мы положим её в трёхнедельную очередь и почувствуем ответственность." },
  ],
  events: {
    ai_glitch: { from: "Брендон · Алгоритмы", role: "Рекомендательные системы", text: "Клерк-9000 скачал обновление 0.0.1-alpha. Он теперь философски относится к фактам." },
    sales_pressure: { from: "Дэн · Growth", role: "Друг рекламодателей", text: "Друзья, небольшая «рекомендация настроения»: спонсорские посты лучше смотрятся в ленте. Любые." },
    prime_time: { from: "Вера · Метрики", role: "Графики вверх", text: "Пользователи проснулись все сразу! Классика вечера. Почему вы не успеваете штамповать?!" },
    audit_flash: { from: "Кларк · Внутренний аудит", role: "Смотрит через плечо", text: "Не оборачивайтесь. Я просто буду стоять здесь и пересчитывать каждый ваш промах с коэффициентом 1,5." },
    viral_spike: { from: "Брендон · Алгоритмы", role: "Рекомендательные системы", text: "Мы решили показать все посты сразу всем! В правильных штампах очков вдвое больше, в ошибках — пожар вдвое горячее." },
  },
};
