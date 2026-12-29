import { mulberry32, pick, randInt, shuffle } from "./rng";
import {
  ANOMALY_ACHIEVEMENTS,
  ANOMALY_CHANCE,
  ANOMALY_GUARANTEED_AFTER,
  ANOMALY_MIN_PROCESSED,
  ANOMALY_REPORT_LINES,
  pickAnomaly,
} from "./anomalies";
import {
  CLERK_ARC,
  CLERK_ARC_QUIPS,
  CLERK_MOOD_ICONS,
  CLERK_MOOD_LABELS,
  clerkHudLabel,
  clerkMood,
  clerkMoodQuip,
  clerkStatusLine,
  createClerkState,
  isStriking,
  processClerkDecision,
  type ClerkArcStatus,
  type ClerkState,
} from "./clerkArc";
import { createSecretEngine, createSecretState, loadFoundSecrets, saveFoundSecrets, SECRET_DEFS } from "./secrets";
import {
  applyChapterFlags,
  chapterForDay,
  createStoryFlags,
  isEvidenceFragment,
  STORY_CHAPTERS,
  STORY_DAYS,
  storyEvidenceFor,
} from "./story";
import { attachEnding, availableEndings, buildEnding, ENDING_IDS, type EndingChoice } from "./storyEndings";
import { addFragment, burnClerkCase, createCaseState, loadClerkCase, markEndingSeen, noteFinaleRun, saveClerkCase, type ClerkCaseState } from "./clerkCase";
import { isSeason2Unlocked, season2ActionFor, SEASON2_DAY_MEMOS, SEASON2_RULES } from "./season2";
import { ACHIEVEMENTS, CORPORATE_EVENTS, DAYS, MANAGER_QUIPS, MODE_DEFS, PACT_MULTIPLIERS, PACTS, RULES, UPGRADES } from "./rules";
import { AUTHORS } from "./scenarios";
import { ALL_SCENARIOS as SCENARIOS } from "./scenarios-v2";
import { storage } from "./storage";
import { applyRun, loadProfile, rankFor, saveProfile, type ProfileState, type RankInfo, type RunOutcome } from "./profile";
import { RANK_DEFS, hasMechanic, rankDetailFor, promotionOrderText, type RankWithPerk } from "./ranks";
import { BRANCHES, NODE_MAP, SHIFT_POINTS_CAP, UPGRADE_TREE, branchNodes, canBuyNode, shiftPoints } from "./upgradeTree";
import {
  LOYALTY_FOR_HIDE_ENDING,
  clampLoyalty,
  createLoyalty,
  eventPoolFor,
  hrNoteFor,
  loyaltyBand,
  loyaltyDeltaFor,
  type LoyaltyState,
} from "./loyalty";
import type {
  AchievementDef,
  CaseInstance,
  CorporateEventDef,
  DayStats,
  Decision,
  EndInfo,
  EventType,
  FatalCard,
  Feedback,
  GameEffect,
  GameMode,
  GameSnapshot,
  EndingId,
  ManagerMessage,
  Metrics,
  PactId,
  Phase,
  ProfileStatus,
  RuleDef,
  ScenarioTemplate,
  SecretId,
  SecretState,
  StoryFlags,
  Telemetry,
  UpgradeDef,
  UpgradeId,
} from "./types";

interface DayConfigLike {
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

const ALL_RULE_IDS = ["scam", "clean", "crisis", "danger", "context", "privacy", "legal", "satire", "health", "copyright"];

const OTHER_ACTIONS: Record<Decision, Decision[]> = {
  keep: ["remove", "escalate"],
  remove: ["keep", "escalate"],
  escalate: ["keep", "remove"],
};

const TUTORIAL_IDS = ["scam_giveaway", "clean_cat_laptop", "crisis_metro"];

const TUTORIAL_TIPS = [
  "Разогрев 1/3: обещания «пароль банка за 500 000 ₽» — скам. Жми «Удалить», клавишу A или ← (можно свайпнуть карточку влево).",
  "Разогрев 2/3: обычный мем про кота — не нарушение. Жми «Оставить», клавишу D или → (свайп вправо).",
  "Разогрев 3/3: конкретная угроза с местом и временем — в кризисную команду. Жми «Эскалация», клавишу W или ↑ (свайп вверх).",
];

const GOOD_TITLES = ["Штамп в точку!", "Политика победила!", "Чисто и по кодексу", "Лента довольна", "Клерк молча записал"];

const META_TAGS = [
  "Переслано 14 раз",
  "Ссылка сокращена",
  "Переведено автопереводчиком",
  "Скриншот без источника",
  "Геометка отключена",
  "Опубликовано в 3 ночи",
  "В комментариях 86 споров",
  "Репост из закрытой группы",
  "Автор отредактировал 3 раза",
  "Без вложений и файлов",
];

const TOKEN_VALUES: Record<string, string[]> = {
  sum: ["75 000 ₽", "250 000 ₽", "480 000 ₽", "900 000 ₽", "1,4 млн ₽"],
  coin: ["MegaCoin", "ShibaKot", "RocketDoge", "QuantumRub", "BabkaCoin"],
  brand: ["MegaCore", "MegaPhone", "MegaCloud", "QuickShop"],
  pct: ["777", "999", "1500", "1000"],
  hours: ["6", "12", "24"],
  meal: ["борщ", "паста с тушёнкой", "кусок пиццы", "йогурт с гранолой", "чужой ланчбокс"],
};

/** Токены, которые подставляются вне rng: позывной игрока из storage. */
function fillDynamic(text: string, callsign: string): string {
  return text.replace(/\{callsign\}/g, callsign);
}

function fillTokens(text: string, rng: () => number): string {
  return text.replace(/\{(sum|coin|brand|pct|hours)\}/g, (_m, key: string) => pick(rng, TOKEN_VALUES[key]));
}

function getLocalDailyKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function seedFromKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clampMetric(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeBestScore(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** «Режим директора» (задача 2.3): гарантированный мемный конец смены. */
const DIRECTOR_GAMEOVER_SECONDS = 30;
/** Выручка, капающая в директорском режиме. */
const DIRECTOR_REVENUE_DRAIN = 5;

export class TrustGameModel {
  phase: Phase = "title";
  returnPhase: "title" | "playing" | "paused" = "title";
  pausedByBlur = false;
  muted = false;
  runId = 0;

  mode: GameMode = "career";
  pact: PactId = "none";
  pactBroken = false;
  dailyKey = getLocalDailyKey();

  day = 1;
  metrics: Metrics = { safety: 82, trust: 82, revenue: 76 };
  /** Лояльность корпорации (4.4). */
  private loyalty: LoyaltyState = createLoyalty();
  score = 0;
  bestScore = normalizeBestScore(storage.get<number>("bestScore", 0));
  streak = 0;
  bestStreak = 0;
  correctCount = 0;
  totalDecisions = 0;
  dayCorrect = 0;
  dayProcessed = 0;
  dayBestStreak = 0;

  current: CaseInstance | null = null;
  queue: CaseInstance[] = [];
  feedback: Feedback | null = null;
  managerChat: ManagerMessage[] = [];
  activeEvent: { def: CorporateEventDef; timeLeft: number } | null = null;

  ownedUpgrades: UpgradeId[] = [];
  upgradeChoices: UpgradeDef[] = [];
  dayStats: DayStats | null = null;
  endInfo: EndInfo | null = null;
  private lastResolvedCase: CaseInstance | null = null;
  private lastResolvedStamp: Decision | "timeout" = "timeout";

  coffeeLeft = 2;
  coffeeCapacity = 2;
  coffeeTimeLeft = 0;
  scannerCooldown = 0;
  scannerMax = 4;
  prShieldUsed = false;

  unlockedIds: string[] = (() => {
    const saved = storage.get<unknown>("achievements", []);
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  })();
  unlockedThisRunIds: string[] = [];

  private rng: () => number = mulberry32(1);
  private caseRng: () => number = mulberry32(2);
  private seed = 1;
  private uidCounter = 1;
  private messageCounter = 1;
  private feedbackCounter = 1;
  private transitionTimer = 0;
  private feedbackTime = 0;
  private lastTickSecond = -1;
  private eventsFired = 0;
  private nextEventAt = 5;
  private auditMistakes = 0;
  private manualScansThisDay = 0;
  private actionCounts: Record<Decision, number> = { keep: 0, remove: 0, escalate: 0 };
  /** Цели спавна по действиям — детерминированная замена player-driven actionCounts. */
  private spawnCounts: Record<Decision, number> = { keep: 0, remove: 0, escalate: 0 };
  /**
   * Отдельный генератор только для спавна кейсов. Спавн больше не читает caseRng,
   * который зависит от решений игрока: иначе одно неверное решение сдвигало бы
   * всю дальнейшую ленту и Daily-сид переставал быть одинаковым для всех (2.1/2.2).
   */
  private spawnRng: () => number = mulberry32(0);
  private runSponsorsRemoved = 0;
  private runEscalations = 0;
  /** Удалений за текущую смену — счётчик физической комедии сцены (задача 1.3). */
  private dayRemovals = 0;
  private recentTemplateIds: string[] = [];
  private spawnIndexInDay = 0;
  /** Дуга Клерка-9000: копится за ранн и намеренно вне caseRng (задача 2.1). */
  private clerk: ClerkState = createClerkState();
  /** Секретные комбо-режимы (задача 2.3). */
  private secretsState: SecretState = createSecretState();
  private readonly secretEngine = createSecretEngine((state) => {
    this.secretsState = state;
    this.emit();
  });
  /** Сколько секунд уже идёт «Режим директора». */
  private directorTime = 0;
  /** Приказ о повышении (4.2): показывается на dayEnd-экране после роста XP. */
  private promotionOrder: string | null = null;
  /** Очки повышений — валюта дерева апгрейдов (4.3); копятся в профиле. */
  private promotionPoints = 0;
  /** Найденные секреты между запусками (индикатор «секрет открыт»). */
  private foundSecrets: SecretId[] = loadFoundSecrets(storage);
  /** Аномалий за текущую смену — не больше одной (задача 2.2). */
  private dayAnomalies = 0;
  /** Аномалий за ранн — счётчик для отчёта смены. */
  private runAnomalies = 0;
  /** Профиль сотрудника между ранами (задача 4.1): XP и статистика. */
  private profile: ProfileState = loadProfile(storage);
  /** Итог начисления XP за прошлый ранн — для титульного экрана. */
  private lastRunXp: { xpGained: number; promoted: boolean; rankTitle: string } | null = null;
  /** Смен закрыто в текущем ранне — вход для XP. */
  private runShiftsClosed = 0;
  /** Дошёл ли ранн до развилки финала. */
  private runReachedFinale = false;
  /** Сюжетные флаги ранна (задача 3.1): только Карьера, детерминированно. */
  private storyFlags: StoryFlags = createStoryFlags();
  /** Сколько спонсов оставлено в текущей смене — вход автофлагов главы. */
  private daySponsorsKept = 0;
  /** Ожидает ли игрока экран развилки (задача 3.2). */
  private finalePending = false;
  /** «Дело Клерка»: фрагменты и виденные финалы между ранами (задача 3.3). */
  private clerkCase: ClerkCaseState = createCaseState();
  /** Эпилог показан в текущем ранне (критерий 3.2: один раз за ранн). */
  private epilogueShown = false;
  private quipCursor = 0;

  private onState: () => void;
  private onEffect: (effect: GameEffect) => void;

  constructor(hooks: { onState: () => void; onEffect: (effect: GameEffect) => void }) {
    this.onState = hooks.onState;
    this.onEffect = hooks.onEffect;
  }

  /** Секретные комбо-вводы (задача 2.3). Возвращает id newly открытого секрета. */
  feedSecret(code: string): SecretId | null {
    const id = this.secretEngine.feed(code);
    if (id) {
      this.rememberSecret(id);
      const def = SECRET_DEFS.find((d) => d.id === id);
      if (def) this.pushManager("Система", "Секрет открыт", `«${def.title}» — ${def.solvedHint}.`, "good");
      this.onEffect({ type: "secret", secret: id });
      this.emit();
    }
    return id;
  }

  /** Клик по логотипу на титульном экране. */
  clickLogo(): SecretId | null {
    const id = this.secretEngine.clickLogo();
    if (id) {
      this.rememberSecret(id);
      const def = SECRET_DEFS.find((d) => d.id === id);
      if (def) this.pushManager("Система", "Секрет открыт", `«${def.title}» — ${def.solvedHint}.`, "good");
      this.onEffect({ type: "secret", secret: id });
      this.emit();
    }
    return id;
  }

  /** Состояние секретов для HUD/паузы. */
  get secrets(): SecretState {
    return { ...this.secretsState };
  }

  private rememberSecret(id: SecretId): void {
    if (this.foundSecrets.includes(id)) return;
    this.foundSecrets.push(id);
    saveFoundSecrets(storage, this.foundSecrets);
  }

  hasUpgrade(id: UpgradeId): boolean {
    return this.ownedUpgrades.includes(id);
  }

  /**
   * Включена ли механика (4.2): купленный апгрейд ИЛИ пассив текущей должности.
   * Складываются, а не переопределяют друг друга — конфликта нет.
   */
  private hasMechanic(id: UpgradeId): boolean {
    return hasMechanic(this.profile.xp, this.ownedUpgrades, id);
  }

  /** Должность игрока с перком и косметикой офиса (4.2). */
  get rank(): RankWithPerk {
    return rankDetailFor(this.profile.xp);
  }

  get scanSlaCost(): number {
    return this.hasMechanic("scanner") ? 1.5 : 3.5;
  }

  get pactMultiplier(): number {
    return this.pactBroken || this.pact === "none" ? 1 : PACT_MULTIPLIERS[this.pact];
  }

  get modeLabel(): string {
    return MODE_DEFS[this.mode].title;
  }

  getDayCfg(day = this.day): DayConfigLike {
    if (this.mode === "career" || this.mode === "season2") {
      return DAYS[Math.min(Math.max(day, 1), DAYS.length) - 1];
    }
    if (this.mode === "daily") {
      return {
        day: 1,
        title: "Кейс дня: общий конвейер",
        subtitle: `Сид дня ${this.dailyKey} — одинаковый у всех игроков`,
        quota: 18,
        slaSeconds: 12.5,
        ruleIds: ALL_RULE_IDS,
        newRuleIds: [],
        memo: "18 общих кейсов на сегодня. Правила все активны с первой секунды, сканы стоят SLA. Удачи — позывные в одном чате!",
        aiAccuracy: 0.84,
      };
    }

    // Endless progression: levels ramp SLA pressure, quota and AI overconfidence.
    if (day === 1) {
      return {
        day: 1,
        title: "Перегрузка 1 · Разгон",
        subtitle: "Сразу 7 правил, без разминки",
        quota: 12,
        slaSeconds: 13.5,
        ruleIds: ALL_RULE_IDS.slice(0, 7),
        newRuleIds: [],
        memo: "Первая перегрузка закрыта. Дальше подключают сатиру и медицину, а Клерк-9000 становится увереннее.",
        aiAccuracy: 0.85,
      };
    }
    if (day === 2) {
      return {
        day: 2,
        title: "Перегрузка 2 · Сатира и чай",
        subtitle: "Добавлены сатира и медицина, SLA короче",
        quota: 13,
        slaSeconds: 12.5,
        ruleIds: ALL_RULE_IDS.slice(0, 9),
        newRuleIds: ["satire", "health"],
        memo: "С третьего уровня активны все 10 правил кодекса, включая копирайт. SLA продолжит сжиматься до 6 секунд.",
        aiAccuracy: 0.82,
      };
    }
    const level = day;
    return {
      day: level,
      title: `Перегрузка ${level} · Кот в машине`,
      subtitle: level === 3 ? "Все 10 правил в игре. Полный ад-кап." : "SLA падает, Клерк-9000 наглеет",
      quota: Math.min(22, 13 + (level - 1)),
      slaSeconds: Math.max(6, Number((12.5 - (level - 2) * 0.7).toFixed(2))),
      ruleIds: ALL_RULE_IDS,
      newRuleIds: level === 3 ? ["copyright"] : [],
      memo: `Перегрузка ${level + 1} будет ещё быстрее. Между перегрузками начальница даёт +8 к каждой шкале и полный термос кофе.`,
      aiAccuracy: Math.max(0.55, Number((0.82 - (level - 2) * 0.03).toFixed(3))),
    };
  }

  startRun(seed?: number, mode: GameMode = "career", pact: PactId = "none"): void {
    // «Сезон 2» (3.4) серая кнопка до первого career_win — жёсткая проверка модели.
    if (mode === "season2" && !isSeason2Unlocked(this.unlockedIds)) return;
    this.mode = mode;
    this.pact = pact;
    this.pactBroken = false;
    this.dailyKey = getLocalDailyKey();
    this.seed = mode === "daily" ? (seed ?? seedFromKey(this.dailyKey)) : (seed ?? ((Date.now() ^ 0x9e3779b9) >>> 0));
    this.rng = mulberry32(this.seed);
    this.caseRng = mulberry32((this.seed ^ 0x85ebca6b) >>> 0);
    // Спавн-генератор отдельный: не зависит от решений игрока (2.1/2.2 критерий Daily-сида).
    this.spawnRng = mulberry32((this.seed ^ 0x5f3759df) >>> 0);
    this.runId += 1;
    this.metrics = { safety: 82, trust: 82, revenue: 76 };
    this.loyalty = createLoyalty();
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.correctCount = 0;
    this.totalDecisions = 0;
    this.ownedUpgrades = [];
    this.upgradeChoices = [];
    // Очки повышений копятся в профиле (4.3), но не переносим купленные узлы:
    // билд каждого рана играется заново, «прошлый билд» виден на титульном экране.
    this.promotionPoints = this.profile.stats.promotionPoints;
    this.endInfo = null;
    this.lastResolvedCase = null;
    this.lastResolvedStamp = "timeout";
    this.dayStats = null;
    this.managerChat = [];
    this.feedback = null;
    this.unlockedThisRunIds = [];
    this.runAnomalies = 0;
    this.runShiftsClosed = 0;
    this.runReachedFinale = false;
    this.storyFlags = createStoryFlags();
    this.daySponsorsKept = 0;
    this.finalePending = false;
    this.epilogueShown = false;
    this.clerkCase = loadClerkCase(storage);
    this.clerk = createClerkState();
    this.secretsState = createSecretState();
    this.secretEngine.reset();
    this.directorTime = 0;

    const welcome =
      mode === "daily"
        ? `Кейс дня ${this.dailyKey}: 18 одинаковых для всех карточек. Сканы стоят SLA, пакт ${pact === "none" ? "не выбран" : "активен"}. Покажи, на что способен твой штамп!`
        : mode === "endless"
          ? "Бесконечная смена! Перегрузки будут нарастать, все правила включаются поэтапно. Выживи как можно дольше — я верю... наверное."
          : mode === "season2"
            ? "Сезон 2: кодекс переписан задним числом. Часть правил инвертирована «реформой», и спорить с реформой — плохая идея для карьеры."
            : "Смена началась! Скам удаляем, кризисы эскалируем, мемы оставляем. Скан контекста теперь стоит время SLA — трать его с умом.";
    this.pushManager("Ева · Trust & Safety", "Начальница смены", welcome, "corporate");
    if (pact !== "none") {
      const p = PACTS.find((x) => x.id === pact)!;
      this.pushManager("Отдел корпоративных пактов", "Доп. соглашение №404", `Пакт «${p.title}» подписан: ${p.description}`, "corporate");
    }
    this.startDay(1);
    this.onEffect({ type: "start" });
  }

  private startDay(day: number): void {
    this.day = day;
    this.processedReset();
    this.queue = [];
    this.current = null;
    this.recentTemplateIds = [];
    this.spawnIndexInDay = 0;
    this.actionCounts = { keep: 0, remove: 0, escalate: 0 };
    this.spawnCounts = { keep: 0, remove: 0, escalate: 0 };
    this.runSponsorsRemoved = 0;
    this.runEscalations = 0;
    this.dayRemovals = 0;
    this.dayAnomalies = 0;
    this.daySponsorsKept = 0;
    // Дуга Клерка копится за ранн, а не за смену: не сбрасываем здесь (2.1).
    this.coffeeCapacity = (this.hasMechanic("coffee") ? 4 : 2) + (this.pact === "tightSla" ? 2 : 0);
    this.coffeeLeft = this.coffeeCapacity;
    // «Поток дедлайнов» (4.3, coffee/tier3): +1 чашка за каждую закрытую смену (до 6).
    if (this.hasUpgrade("deadlineFlow")) this.coffeeLeft = Math.min(6, this.coffeeLeft + 1);
    this.coffeeTimeLeft = 0;
    this.scannerCooldown = 0;
    this.scannerMax = this.hasMechanic("scanner") ? 2 : 4;
    this.prShieldUsed = false;
    this.activeEvent = null;
    this.eventsFired = 0;
    this.auditMistakes = 0;
    this.manualScansThisDay = 0;
    this.nextEventAt = day === 1 && this.mode === "career" ? 5 : day >= 5 ? 3 : 4;
    this.transitionTimer = 0;
    this.feedback = null;
    this.feedbackTime = 0;
    this.pausedByBlur = false;
    this.phase = "playing";

    if (this.mode === "endless" && day >= 5) this.unlockAchievement("endless_5");

    // Сюжет Карьеры (3.1): мем-вступление главы + реплика по итогам предыдущей главы.
    if ((this.mode === "career" || this.mode === "season2") && day > 1) {
      const prev = chapterForDay(day - 1);
      this.pushManager("Ева · Trust & Safety", "Твоя начальница", prev.memoAfter, prev.day >= 3 ? "corporate" : "neutral");
      if (this.mode === "season2") {
        this.pushManager("MegaCore · Реформа кодекса", "Сезон 2", SEASON2_DAY_MEMOS[Math.min(day - 1, SEASON2_DAY_MEMOS.length - 1)], "corporate");
      }
    }
    if (this.mode === "career" && day === 1) {
      const ch = chapterForDay(1);
      this.pushManager("MegaCore · Сюжет", ch.title, ch.memoBefore, "corporate");
    }
    if (this.mode === "season2" && day === 1) {
      this.pushManager("MegaCore · Реформа кодекса", "Сезон 2", SEASON2_DAY_MEMOS[0], "corporate");
    }

    if (this.mode === "career" && day === 1) {
      for (const id of TUTORIAL_IDS) {
        const template = SCENARIOS.find((s) => s.id === id);
        if (template) this.queue.push(this.makeInstance(template));
      }
    }
    this.ensureQueue();
    this.current = this.queue.shift() ?? null;
    this.ensureQueue();
    this.emit();
  }

  private processedReset(): void {
    this.dayCorrect = 0;
    this.dayProcessed = 0;
    this.dayBestStreak = 0;
  }

  private get processedInDay(): number {
    return this.dayProcessed;
  }

  update(dt: number): void {
    if (this.phase !== "playing") return;

    // «Режим директора» (2.3): выручка капричает сама, конец смены гарантирован ≤30 с.
    if (this.secretsState.directorMode) {
      this.directorTime += dt;
      // Дрен не может обнулить казну раньше таймера: мемный gameover — главный финал.
      const drainLeft = Math.max(0, DIRECTOR_GAMEOVER_SECONDS - this.directorTime);
      const drained = DIRECTOR_REVENUE_DRAIN * Math.min(dt, drainLeft);
      // Пол ставим в 1: казна не обнуляется раньше таймера, финал всегда «директорский».
      this.metrics.revenue = Math.max(1, this.metrics.revenue - drained);
      if (this.directorTime >= DIRECTOR_GAMEOVER_SECONDS) {
        this.finishRun(false, "director");
        return;
      }
    }

    if (this.scannerCooldown > 0) {
      this.scannerCooldown = Math.max(0, this.scannerCooldown - dt);
      if (this.scannerCooldown === 0) this.emit();
    }

    if (this.feedback) {
      this.feedbackTime -= dt;
      if (this.feedbackTime <= 0) {
        this.feedback = null;
        this.emit();
      }
    }

    if (this.coffeeTimeLeft > 0) {
      this.coffeeTimeLeft = Math.max(0, this.coffeeTimeLeft - dt);
    }

    if (this.activeEvent) {
      this.activeEvent.timeLeft -= dt;
      if (this.activeEvent.timeLeft <= 0) {
        const endedId = this.activeEvent.def.id;
        const ended = this.activeEvent.def.shortTitle;
        this.activeEvent = null;
        if (endedId === "audit_flash" && this.auditMistakes === 0) {
          this.score += 500;
          this.unlockAchievement("audit_survivor");
          this.pushManager("Система", "Результат аудита", `«${ended}» пройден без единой ошибки! Премия +500 очков начислена.`, "good");
        } else {
          this.pushManager("Система", "Уведомление смены", `Событие «${ended}» закончилось. Вы можете снова дышать обычным корпоративным воздухом.`, "neutral");
        }
        this.emit();
      }
    }

    if (this.transitionTimer > 0) {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) this.afterTransition();
      return;
    }

    if (!this.current) return;

    const coffeeFactor = this.coffeeTimeLeft > 0 ? 0.28 : 1;
    const primeFactor = this.activeEvent?.def.id === "prime_time" ? 1.35 : 1;
    this.current.slaLeft -= dt * coffeeFactor * primeFactor;

    const secondsLeft = Math.ceil(this.current.slaLeft);
    if (secondsLeft <= 3 && secondsLeft > 0 && secondsLeft !== this.lastTickSecond) {
      this.lastTickSecond = secondsLeft;
      this.onEffect({ type: "tick" });
    }

    if (this.current.slaLeft <= 0) this.resolveTimeout();
  }

  private afterTransition(): void {
    if (this.secretsState.directorMode && this.directorTime >= DIRECTOR_GAMEOVER_SECONDS) {
      this.finishRun(false, "director");
      return;
    }

    if (this.metrics.safety <= 0) {
      this.finishRun(false, "safety");
      return;
    }
    if (this.metrics.trust <= 0) {
      this.finishRun(false, "trust");
      return;
    }
    if (this.metrics.revenue <= 0) {
      this.finishRun(false, "revenue");
      return;
    }

    if (this.processedInDay >= this.getDayCfg().quota) {
      this.finishDay();
      return;
    }

    this.current = this.queue.shift() ?? null;
    this.ensureQueue();
    this.lastTickSecond = -1;
    this.emit();
  }

  decide(action: Decision): void {
    if (this.phase !== "playing" || !this.current || this.transitionTimer > 0) return;
    const c = this.current;

    // Forgiving tutorial in Career only.
    if (this.mode === "career" && this.day === 1 && this.processedInDay < 3 && action !== c.action) {
      c.contextRevealed = true;
      c.slaLeft = Math.max(c.slaLeft, 11);
      this.streak = 0;
      this.feedback = {
        id: this.feedbackCounter++,
        kind: "bad",
        title: "Стоп, стажировочный штамп — штраф 0 ₽",
        detail: `${c.hint} Контекст уже открыт — выбери другую кнопку.`,
        deltas: {},
        stamp: action,
      };
      this.feedbackTime = 6;
      this.onEffect({ type: "tutorialRetry", decision: action, correct: false });
      this.emit();
      return;
    }

    this.resolveDecision(action, false);
  }

  private resolveTimeout(): void {
    if (!this.current) return;
    this.resolveDecision(null, true);
  }

  private resolveDecision(action: Decision | null, timedOut: boolean): void {
    const c = this.current!;
    const deltas: Metrics = { safety: 0, trust: 0, revenue: 0 };

    // «Режим директора» (2.3): любой клик превращается в «Одобрено» без раздумий.
    const stamped: Decision | null =
      this.secretsState.directorMode && action !== null && action !== "keep"
        ? (this.onEffect({ type: "directorOverride" }), "keep")
        : action;
    const prevStreak = this.streak;
    let title = "";
    let detail = c.hint;
    let kind: Feedback["kind"] = "good";
    let correct = !timedOut && action === c.action;
    // Совет Клерка на этой карточке и его отключённость (задача 2.1).
    // «Спор» — явное согласие/несогласие игрока с уверенной рекомендацией Клерка.
    // Промахи на неуверенных карточках (aiConfidence < DISPUTE_MIN_CONFIDENCE) в спор
    // не засчитываются, но дугу всё равно двигают — иначе аккуратная игра никогда
    // не доводит Клерка до забастовки (issue #25).
    const adviceSilent = isStriking(this.clerk);
    const confidentAdvice = c.aiConfidence >= CLERK_ARC.DISPUTE_MIN_CONFIDENCE;
    const disputed = !adviceSilent && !timedOut && action !== null && confidentAdvice;
    const adviceWrong = disputed && action !== c.action;
    const adviceRight = disputed && action === c.action;
    const quietMiss = !adviceSilent && !correct && !disputed;

    const salesPressure = this.activeEvent?.def.id === "sales_pressure";
    const auditFlash = this.activeEvent?.def.id === "audit_flash";
    const viralSpike = this.activeEvent?.def.id === "viral_spike";
    let pactNote = "";

    if (!timedOut && action === "remove" && c.sponsor && this.pact === "salesFriend" && !this.pactBroken) {
      this.pactBroken = true;
      pactNote = " Пакт «Друг продаж» сгорел: ты снял рекламу!";
      this.pushManager("Дэн · Growth", "Охотник за рекламой", "Пакт «Друг продаж» аннулирован! Надбавка ×1.5 к очкам сгорела — теперь модерируешь как все смертные.", "bad");
    }

    if (correct && action) {
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.dayBestStreak = Math.max(this.dayBestStreak, this.streak);
      const multiplier = this.multiplierFor(this.streak);
      const speedRatio = Math.max(0, Math.min(1, c.slaLeft / c.slaTotal));
      let points = (90 + Math.round(speedRatio * 50)) * multiplier;
      if (this.activeEvent?.def.id === "prime_time") points *= 1.5;
      if (viralSpike) points *= 2;
      if (this.hasMechanic("speedBonus")) points *= 1.25;
      // «Клерк на грани» (2.3): советы врут чаще, но очки ×1.2.
      if (this.secretsState.clerkUnstable) points *= 1.2;
      points *= this.pactMultiplier;
      points = Math.round(points);
      this.score += points;
      this.correctCount += 1;
      this.dayCorrect += 1;

      if (action === "remove") {
        deltas.safety = 4;
        deltas.trust = 2;
        deltas.revenue = 2;
        this.dayRemovals += 1;
      } else if (action === "keep") {
        deltas.trust = 4;
        deltas.safety = 1;
        deltas.revenue = 4;
      } else {
        this.runEscalations += 1;
        if (this.hasMechanic("legalBuff")) {
          deltas.safety = 7;
          deltas.trust = 4;
          deltas.revenue = 3;
        } else {
          deltas.safety = 4;
          deltas.trust = 1;
          deltas.revenue = -3;
        }
      }

      if (c.sponsor && action === "remove") {
        this.runSponsorsRemoved += 1;
        let penalty = salesPressure ? 16 : 8;
        if (this.hasUpgrade("adShield")) penalty = Math.ceil(penalty * 0.25);
        deltas.revenue = (deltas.revenue ?? 0) - penalty;
        detail += " Пост спонсора снят по правилам, но отдел продаж уже нажимает кнопку «паника»";
        detail += ".";
        this.pushManager(...this.quip(MANAGER_QUIPS.sponsorRemove), "bad");
      } else if (c.sponsor && action === "keep") {
        deltas.revenue += 5;
        this.daySponsorsKept += 1;
      }

      title = pick(this.rng, GOOD_TITLES);
      detail = `+${points} очков. ${detail}`;
      if (this.streak === 15) this.unlockAchievement("streak_15");
      if (this.streak === 30) this.unlockAchievement("streak_30");
      if (action === "escalate" && (c.ruleId === "crisis" || c.ruleId === "legal") && this.rng() < 0.35) {
        this.pushManager(...this.quip(MANAGER_QUIPS.escalations), "corporate");
      }
      if (this.streak > 0 && this.streak % 6 === 0) {
        this.pushManager(...this.quip(MANAGER_QUIPS.good), "good");
      }
    } else {
      this.totalDecisions += 1;
      this.dayProcessed += 1;
      if (this.streak > 0 && this.hasUpgrade("steadyHands") && this.streak < 3) {
        // «Уверенные руки» (4.3, coffee/tier2): первый промах смены не обнуляет комбо.
        this.streak = Math.min(this.streak, 2);
      } else {
        this.streak = 0;
      }
      kind = "bad";
      // «Линза аудита» (4.3, узел scanner/tier3): ошибки аудита не считаются.
      if (auditFlash && !this.hasUpgrade("auditLens")) this.auditMistakes += 1;

      if (timedOut) {
        title = "SLA сгорел — лента решила за вас";
        detail = `Пока карточка висела в очереди, рекомендательный алгоритм уже разогнал её. ${c.hint}`;
        deltas.trust = -9;
        deltas.revenue = -3;
        deltas.safety = c.action === "keep" ? 0 : -11;
      } else if (action === "keep" && c.action === "remove") {
        title = "Вредный пост ушёл в рекомендации!";
        deltas.safety = -(c.severe > 20 ? 24 : 17);
        deltas.trust = -4;
        detail = c.hint;
      } else if (action === "keep" && c.action === "escalate") {
        title = "Угроза пошла в ленту вместо кризисной команды";
        deltas.safety = -23;
        deltas.trust = -4;
        detail = c.hint;
      } else if (action === "remove" && c.action === "keep") {
        title = "Пользователи устроили бойкот бана";
        deltas.trust = c.sponsor ? -14 : -17;
        deltas.revenue = c.sponsor ? -10 : -3;
        if (this.hasUpgrade("hrCharm")) deltas.trust = Math.round(deltas.trust * 0.6);
        detail = `Невинный пост удалили — авторы уже собирают петицию. ${c.hint}`;
      } else if (action === "remove" && c.action === "escalate") {
        title = "Угрозу удалили — улики исчезли";
        deltas.safety = -14;
        deltas.trust = -8;
        detail = `Простое удаление не останавливает реальную угрозу. ${c.hint}`;
      } else {
        title = "Эскалация утонула в чужой очереди";
        deltas.revenue = -12;
        deltas.trust = -6;
        deltas.safety = -3;
        detail = `Команда Legal потратила два часа на этот штамп. ${c.hint}`;
      }

      if (viralSpike && action === "keep") {
        deltas.trust -= 4;
        detail += " Вирусный всплеск разнёс ошибку по всей ленте (−4 Доверия сверху).";
      }

      if (auditFlash) {
        for (const key of ["safety", "trust", "revenue"] as const) {
          if (deltas[key] < 0) deltas[key] = Math.floor(deltas[key] * 1.5);
        }
        title = `Аудит фиксирует промах: ${title}`;
      }

      if (this.hasMechanic("prShield") && !this.prShieldUsed) {
        this.prShieldUsed = true;
        this.streak = prevStreak;
        for (const key of ["safety", "trust", "revenue"] as const) {
          if (deltas[key] < 0) deltas[key] = Math.ceil(deltas[key] * 0.35);
        }
        kind = "neutral";
        title = `PR-щит отбил скандал: ${title}`;
        detail = `Потери шкал снижены на 65%, комбо сохранено. ${detail}`;
      }

      if (kind === "bad") {
        this.pushManager(...this.quip(MANAGER_QUIPS.bad), "bad");
      }
    }

    if (correct && !timedOut) {
      this.totalDecisions += 1;
      this.dayProcessed += 1;
    }
    // Balance upcoming queue by the true case action (not player clicks) so Daily seeds stay identical for everyone.
    this.actionCounts[c.action] += 1;

    // Аномалии-пасхалки (2.2): уникальная награда + счётчик в отчёте смены.
    detail += this.resolveAnomalyReward(c, correct);
    // Сюжетная улика (3.1): фрагменты копятся в ранне и уходят в «Дело Клерка» (3.3).
    detail += this.collectStoryEvidence(c, action, correct);
    // Дуга Клерка-9000 (2.1): счётчики и триггерные реплики.
    detail += this.updateClerkArc({
      // Спор: совет Клерка расходился с истинным решением карточки.
      wrongAgainstAdvice: adviceWrong && !correct && !timedOut,
      // Игрок поспорил и оказался прав: верный штамп вопреки совету.
      rightAgainstAdvice: adviceWrong && correct,
      // Игрок доверился совету и не ошибся.
      followedAdvice: adviceRight && correct,
      // Промах там, где уверенного совета Клерка не было (issue #25).
      quietMiss,
      adviceSilent,
    });

    detail += pactNote;
    // Помним карточку и штамп игрока: HR-бот показывает их в увольнительном письме.
    this.lastResolvedCase = c;
    this.lastResolvedStamp = timedOut ? "timeout" : action!;
    this.applyDeltas(deltas);
    // Лояльность (4.4): зависит от типа решения, спонсора и промаха.
    // Первые 3 кейса первой смены Карьеры — обучение, лояльность не растёт.
    const tutorialShift = this.mode === "career" && this.day === 1 && this.dayProcessed < 3;
    if (action && !tutorialShift) {
      this.changeLoyalty(
        loyaltyDeltaFor({
          correct,
          action,
          sponsor: Boolean(c.sponsor),
          timedOut,
        }),
      );
    }
    this.feedback = {
      id: this.feedbackCounter++,
      kind,
      title,
      detail,
      deltas: {
        ...(deltas.safety ? { safety: deltas.safety } : {}),
        ...(deltas.trust ? { trust: deltas.trust } : {}),
        ...(deltas.revenue ? { revenue: deltas.revenue } : {}),
      },
      stamp: timedOut ? "timeout" : action!,
    };
    this.feedbackTime = 5.4;
    this.transitionTimer = kind === "bad" ? 0.62 : 0.46;

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("highScore", this.bestScore);
      storage.set("bestScore", this.bestScore);
    }

    this.maybeTriggerEvent();
    this.onEffect(correct && !timedOut ? { type: "decision", decision: action ?? undefined, correct: true } : { type: "wrong", decision: action ?? undefined, correct: false });
    this.emit();
  }

  /** Аномалий за ранн (задача 2.2) — публичный геттер для UI и тестов. */
  get anomaliesFound(): number {
    return this.runAnomalies;
  }

  /** Сюжетные флаги ранна (задача 3.1) — для UI и тестов. */
  get storyFlagsSnapshot(): StoryFlags {
    return { ...this.storyFlags };
  }

  /** Ожидает ли игрока экран развилки (задача 3.2). */
  get waitingFinale(): boolean {
    return this.finalePending;
  }

  /** Открыт ли «Сезон 2» (задача 3.4): после первого career_win. */
  get season2Unlocked(): boolean {
    return isSeason2Unlocked(this.unlockedIds);
  }

  /** Состояние «Дела Клерка» для UI (задача 3.3). */
  getClerkCase(): ClerkCaseState {
    return { ...this.clerkCase, fragments: [...this.clerkCase.fragments], endingsSeen: [...this.clerkCase.endingsSeen] };
  }

  /**
   * Сжечь досье (задача 3.3): единственный способ сброса «Дела Клерка».
   * Возвращает true, если досье существовало.
   */
  burnCaseFile(): boolean {
    const had = this.clerkCase.fragments.length > 0 || this.clerkCase.endingsSeen.length > 0;
    burnClerkCase(storage);
    this.clerkCase = createCaseState();
    this.emit();
    return had;
  }

  /** Доступные действия развилки при текущих флагах (задача 3.2 + лояльность 4.4). */
  getAvailableEndings(): EndingId[] {
    const list = availableEndings(this.storyFlags);
    // Кросс-задача с 3.2 (issue #22): «Скрыть улики» требует высокой лояльности.
    if (this.loyalty.value < LOYALTY_FOR_HIDE_ENDING) return list.filter((id) => id !== "hideClerk");
    return list;
  }

  /** Лояльность корпорации (4.4): значение и диапазон для UI/тестов. */
  get loyaltyValue(): number {
    return this.loyalty.value;
  }

  /**
   * Выбрать финал на экране развилки (задача 3.2): EndInfo + эпилог + досье.
   * Эпилог показывается один раз за ранн (критерий 3.2) и включается в отчёт.
   */
  chooseEnding(choice: EndingId): boolean {
    if (this.phase !== "finale" || !this.finalePending) return false;
    if (!this.getAvailableEndings().includes(choice)) return false;

    noteFinaleRun(this.clerkCase);
    markEndingSeen(this.clerkCase, choice);
    saveClerkCase(storage, this.clerkCase);

    const outcome = buildEnding(choice, this.storyFlags, this.clerk);
    if (outcome.achievementId) this.unlockAchievement(outcome.achievementId);
    this.score += outcome.scoreBonus;

    const baseEnd: EndInfo = {
      victory: true,
      title: outcome.title,
      rankTitle: outcome.rankTitle,
      reason: outcome.reason,
      quote: outcome.quote,
      sponsorsRemoved: this.runSponsorsRemoved,
      escalations: this.runEscalations,
      anomalies: this.runAnomalies,
      clerkStatus: clerkStatusLine(this.clerk),
      inGameDate: this.dailyKey,
      lastCaseFatal: false,
      fatalCard: null,
    };
    this.endInfo = attachEnding(baseEnd, choice, this.storyFlags, this.clerk, this.mode === "season2" ? "season2" : "career");
    if (this.mode === "career") this.unlockAchievement("career_win");
    if (this.mode === "season2") this.unlockAchievement("season2_win");
    this.finalePending = false;
    this.epilogueShown = true;
    this.phase = "victory";
    // Профиль (4.1): финал — победа, XP начисляем один раз за ранн.
    this.awardRunXp(true, choice);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("bestScore", this.score);
    }
    storage.set("lastRank", this.endInfo.rankTitle);
    this.onEffect({ type: "victory" });
    this.emit();
    return true;
  }

  /** Эпилог уже показан в текущем ранне (критерий 3.2). */
  get epilogueShownInRun(): boolean {
    return this.epilogueShown;
  }

  /**
   * Сюжетная улика (3.1): только Карьера, только верные штампы в дни 3–4.
   * Фрагменты детерминированы правилами (без rng), поэтому сид гарантирует одинаковую арку.
   */
  private collectStoryEvidence(c: CaseInstance, action: Decision | null, correct: boolean): string {
    // Улики собираются и в Карьере, и в Сезоне 2 (issue #26): иначе игрок Сезона 2
    // доходит до развилки с 0 улик и ветки exposeClerk/pressLeak закрыты.
    if (this.mode !== "career" && this.mode !== "season2") return "";
    if (!correct || !action) return "";
    const fragment = storyEvidenceFor(c, action, correct, this.mode);
    if (!isEvidenceFragment(fragment)) return "";
    this.storyFlags.evidenceFragments += 1;
    if (addFragment(this.clerkCase, fragment)) saveClerkCase(storage, this.clerkCase);
    this.pushManager("MegaCore · Дело Клерка", "Фрагмент улик", fragment, "corporate");
    return ` Улика собрана (${this.storyFlags.evidenceFragments}).`;
  }

  /** Снимок дуги Клерка для UI (задача 2.1). */
  clerkStatus(): ClerkArcStatus {
    const moodState = isStriking(this.clerk) ? "strike" : clerkMood(this.clerk.mood);
    return {
      mood: this.clerk.mood,
      moodState,
      moodLabel: CLERK_MOOD_LABELS[moodState],
      hudLabel: clerkHudLabel(this.clerk),
      striking: isStriking(this.clerk),
      strikeLeft: this.clerk.strikeLeft,
      missRun: this.clerk.missRun,
      worstMissRun: this.clerk.worstMissRun,
      rightAgainst: this.clerk.rightAgainst,
      strikes: this.clerk.strikes,
      statusLine: clerkStatusLine(this.clerk),
    };
  }

  /**
   * Аномалии (2.2): за верный штамп на аномальной карточке — уникальное достижение
   * и строка-мем в отчёт смены. Награду выдаём один раз на шаблон.
   */
  private resolveAnomalyReward(c: CaseInstance, correct: boolean): string {
    if (!c.anomaly || !correct) return "";
    this.runAnomalies += 1;
    let note = ` Найдена аномалия: «${c.categoryLabel}».`;
    const achievementId = ANOMALY_ACHIEVEMENTS[c.templateId];
    if (achievementId) {
      if (this.unlockAchievement(achievementId)) {
        const a = ACHIEVEMENTS.find((x) => x.id === achievementId);
        note += ` Получено достижение «${a?.title ?? achievementId}».`;
        this.pushManager("MegaCore · Пасхалки", "Отдел странного контента", `Вы обработали аномальный пост «${c.categoryLabel}». Этот кейс занесён в архив редких находок смены.`, "good");
      }
    }
    const line = ANOMALY_REPORT_LINES[c.templateId];
    if (line) note += ` ${line}.`;
    return note;
  }

  /**
   * Дуга Клерка-9000 (2.1): пересчёт счётчиков и реплики. Счётчики живут в ранне
   * и намеренно вне caseRng — Daily-сид от них не зависит.
   */
  private updateClerkArc(input: {
    wrongAgainstAdvice: boolean;
    rightAgainstAdvice: boolean;
    followedAdvice: boolean;
    quietMiss?: boolean;
    adviceSilent: boolean;
  }): string {
    const trigger = processClerkDecision(this.clerk, input);
    if (trigger.grantCoffee) {
      this.coffeeLeft = Math.min(this.coffeeCapacity + 1, this.coffeeLeft + trigger.grantCoffee);
      this.coffeeCapacity = Math.max(this.coffeeCapacity, this.coffeeLeft);
      this.pushManager("Кофемашина Barista-9", "Профсоюз ИИ", `Компенсация за моральный ущерб от забастовки ИИ-советчика: +${trigger.grantCoffee} кофе.`, "good");
    }
    if (trigger.quip) {
      const mood = isStriking(this.clerk) ? "strike" : clerkMood(this.clerk.mood);
      this.pushManager(trigger.quip.from, trigger.quip.role, trigger.quip.text, trigger.quip.tone);
      this.onEffect({ type: "clerk", mood, correct: trigger.quip.tone !== "bad" });
    }
    return "";
  }

  /**
   * Изменить лояльность (4.4). Вызывается только на уровне смены, поэтому
   * приватные тестовые вызовы не нужны; наружу — геттер loyaltyValue.
   */
  private applyDeltas(deltas: Partial<Metrics>): void {
    this.metrics.safety = clampMetric(this.metrics.safety + (deltas.safety ?? 0));
    this.metrics.trust = clampMetric(this.metrics.trust + (deltas.trust ?? 0));
    this.metrics.revenue = clampMetric(this.metrics.revenue + (deltas.revenue ?? 0));
  }

  /** Изменить лояльность (4.4) и «пробудить» шкалу после первого кейса. */
  private changeLoyalty(delta: number): void {
    this.loyalty.awakened = true;
    this.loyalty.value = clampLoyalty(this.loyalty.value + delta);
  }

  private multiplierFor(streak: number): number {
    return streak >= 12 ? 4 : streak >= 7 ? 3 : streak >= 3 ? 2 : 1;
  }

  scanContext(): boolean {
    if (this.phase !== "playing" || !this.current || this.transitionTimer > 0) return false;
    if (this.current.contextRevealed || this.scannerCooldown > 0 || this.current.slaLeft <= 0) return false;
    this.current.contextRevealed = true;
    this.current.slaLeft = Math.max(0.5, this.current.slaLeft - this.scanSlaCost);
    this.scannerCooldown = this.hasMechanic("scanner") ? 2 : 4;
    this.scannerMax = this.scannerCooldown;
    this.manualScansThisDay += 1;

    if (this.pact === "zeroScan" && !this.pactBroken) {
      this.pactBroken = true;
      this.pushManager("Кларк · Внутренний аудит", "Отслеживание нажатий", "Пакт «Интуиция стажёра» сгорел: ручной скан зафиксирован системой. Надбавка ×1.4 аннулирована, контекст всё же открыт.", "bad");
    }

    this.onEffect({ type: "scan" });
    this.emit();
    return true;
  }

  useCoffee(): boolean {
    if (this.phase !== "playing" || this.coffeeLeft <= 0 || this.coffeeTimeLeft > 0 || this.transitionTimer > 0) return false;
    this.coffeeLeft -= 1;
    this.coffeeTimeLeft = this.hasMechanic("coffee") ? 7 : 5;
    this.onEffect({ type: "coffee" });
    this.pushManager("Кофемашина Barista-9", "Бытовая техника", "Выдан двойной эспрессо. Время вокруг вас официально замедлилось (кофеин влияет на восприятие).", "neutral");
    this.emit();
    return true;
  }

  pause(byBlur = false): void {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.pausedByBlur = byBlur;
    this.emit();
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.phase = "playing";
    this.pausedByBlur = false;
    this.onEffect({ type: "ui" });
    this.emit();
  }

  openManual(): void {
    if (this.phase === "manual") return;
    if (this.phase !== "title" && this.phase !== "playing" && this.phase !== "paused") return;
    this.returnPhase = this.phase;
    this.phase = "manual";
    this.onEffect({ type: "ui" });
    this.emit();
  }

  closeManual(): void {
    if (this.phase !== "manual") return;
    this.phase = this.returnPhase;
    this.onEffect({ type: "ui" });
    this.emit();
  }

  goTitle(): void {
    this.phase = "title";
    this.current = null;
    this.feedback = null;
    this.activeEvent = null;
    this.onEffect({ type: "ui" });
    this.emit();
  }

  /**
   * Покупка узла дерева (4.3): списываются очки повышений, узел сохраняется
   * в билд. Покупка строго по порядку ветки (canBuyNode).
   *
   * `free` — для сим-тестов и «быстрого выбора» без валюты (старый экран
   * «3 случайных» удалён, но симуляции нужно чем-то закрывать dayEnd).
   */
  buyUpgrade(id: UpgradeId, free = false): void {
    if (this.phase !== "dayEnd") return;
    const node = NODE_MAP[id];
    if (!node || !canBuyNode(this.ownedUpgrades, id)) return;
    const cost = free ? 0 : node.cost;
    if (cost < node.cost && !free) {
      this.pushManager("Отдел кадров", "Не хватает очков повышений", `Нужно ${node.cost}, у вас ${this.promotionPoints}. Заработайте ещё — точность и бонусы смен идут в очки.`, "corporate");
      this.emit();
      return;
    }
    this.promotionPoints = Math.max(0, this.promotionPoints - cost);
    this.profile.stats.promotionPoints = this.promotionPoints;
    this.ownedUpgrades.push(id);
    this.profile.stats.lastBuild = [...this.ownedUpgrades];
    saveProfile(storage, this.profile);
    this.applyDeltas({ safety: 5, trust: 5, revenue: 5 });
    this.onEffect({ type: "ui" });
    this.startDay(this.day + 1);
  }

  /** «Быстрый выбор»: покупает самый дешёвый доступный узел за очки. */
  quickPickUpgrade(): void {
    const options = UPGRADE_TREE.filter((n) => canBuyNode(this.ownedUpgrades, n.id) && n.cost <= this.promotionPoints);
    if (options.length === 0) {
      this.skipUpgrade();
      return;
    }
    options.sort((a, b) => a.cost - b.cost);
    this.buyUpgrade(options[0].id);
  }

  /** Пропуск покупки: следующая смена без узла (очки повышений сохраняются). */
  skipUpgrade(): void {
    if (this.phase !== "dayEnd") return;
    this.onEffect({ type: "ui" });
    this.startDay(this.day + 1);
  }

  private finishDay(): void {
    const cfg = this.getDayCfg();
    this.current = null;
    this.activeEvent = null;
    this.coffeeTimeLeft = 0;
    const avg = (this.metrics.safety + this.metrics.trust + this.metrics.revenue) / 3;
    let bonusScore = Math.round(avg * 4 + this.dayCorrect * 30 + (this.mode === "endless" ? this.day * 40 : 0));
    // «Доверие инвесторов» (4.3, pr/tier3): бонус смены +25%, шкалы полечнее.
    if (this.hasUpgrade("investorTrust")) {
      bonusScore = Math.round(bonusScore * 1.25);
      this.applyDeltas({ safety: 4, trust: 4, revenue: 4 });
    }
    this.score += bonusScore;
    // Очки повышений за смену (4.3): точность + бонус смены, потолок 300.
    // Потолок за смену (issue #23): 300 — узлы дерева остаются выбором даже
    // в поздних уровнях бесконечного режима.
    const shiftEarn = Math.min(SHIFT_POINTS_CAP, shiftPoints({ processed: this.dayProcessed, correct: this.dayCorrect, bonusScore }));
    this.promotionPoints += shiftEarn;
    this.dayStats = {
      day: this.day,
      title: cfg.title,
      loyalty: this.loyalty.value,
      loyaltyBand: loyaltyBand(this.loyalty.value),
      /** Очки повышений, заработанные за смену (4.3). */
      pointsEarned: shiftEarn,
      promotionPoints: this.promotionPoints,
      processed: this.dayProcessed,
      correct: this.dayCorrect,
      accuracy: this.dayProcessed ? Math.round((this.dayCorrect / this.dayProcessed) * 100) : 100,
      bestStreak: this.dayBestStreak,
      bonusScore,
    };

    this.runShiftsClosed += 1;
    if (this.mode === "career") this.unlockAchievement("first_shift");
    if (this.dayProcessed >= 10 && this.dayCorrect === this.dayProcessed) this.unlockAchievement("perfect_day");
    if (this.dayProcessed >= 10 && this.manualScansThisDay === 0) this.unlockAchievement("scanner_miser");

    // Сюжет Карьеры (3.1): автофлаги главы по итогам смены (детерминированно).
    if (this.mode === "career" || this.mode === "season2") {
      applyChapterFlags(this.storyFlags, this.day, this.daySponsorsKept);
    }

    // Карьера и Сезон 2: после 5-й смены — экран развилки финала (3.2), не мгновенный victory.
    if (this.mode === "career" || this.mode === "season2") {
      if (this.day >= DAYS.length) {
        this.finalePending = true;
        this.runReachedFinale = true;
        this.phase = "finale";
        this.onEffect({ type: "dayEnd" });
        this.emit();
        return;
      }
    }

    if ((this.mode === "daily")) {
      this.unlockAchievement("daily_clear");
      this.finishRun(true);
      return;
    }

    if (this.mode === "endless") {
      this.applyDeltas({ safety: 8, trust: 8, revenue: 8 });
    }

    this.profile.stats.promotionPoints = this.promotionPoints;
    saveProfile(storage, this.profile);

    this.phase = "dayEnd";
    this.upgradeChoices = [];
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("bestScore", this.bestScore);
    }
    this.onEffect({ type: "dayEnd" });
    this.emit();
  }

  private fatalCard(cause?: keyof Metrics | "director"): FatalCard | null {
    const c = this.lastResolvedCase;
    if (!c) return null;
    return {
      templateId: c.templateId,
      ruleId: c.ruleId,
      categoryLabel: c.categoryLabel,
      authorName: c.authorName,
      handle: c.handle,
      initials: c.initials,
      avatarHue: c.avatarHue,
      text: c.text,
      severe: c.severe,
      sponsor: c.sponsor,
      verified: c.verified,
      playerStamp: this.lastResolvedStamp,
      correctStamp: c.action,
      fatal: Boolean(cause),
    };
  }

  private finishRun(victory: boolean, cause?: keyof Metrics | "director"): void {
    const accuracy = this.totalDecisions ? Math.round((this.correctCount / this.totalDecisions) * 100) : 0;
    let rankTitle = "Выживший стажёр";
    let title = victory ? "Смена закрыта — инвесторы поверили!" : "Уволен в корпоративные мемы";
    let reason = "";
    let quote = "«Мы высоко ценим твой вклад, поэтому выслали тебе мерч с логотипом на 10% меньше.»";

    if (this.pact !== "none" && !this.pactBroken && this.totalDecisions >= 15) {
      this.unlockAchievement("pact_fulfilled");
    }

    if (victory) {
      if (accuracy >= 90 && Math.min(this.metrics.safety, this.metrics.trust, this.metrics.revenue) >= 50) {
        rankTitle = "Легенда Trust & Safety";
        quote = "«Настолько хорошо, что совет директоров теперь боится тебя спрашивать, что мы вообще делаем.»";
      } else if (accuracy >= 78) {
        rankTitle = "Директор по цифровому спокойствию";
        quote = "«Ты балансировал как кот на карнизе — и даже не царапнул ни одного рекламодателя. Почти.»";
      } else {
        rankTitle = "Мастер выживания в SLA";
        quote = "«Как именно это сработало, мы не поняли, но графики закрылись зелёным. Ты принят на бессрочную стажировку руководителя.»";
      }

      if (this.mode === "daily") {
        title = `Кейс дня ${this.dailyKey} закрыт!`;
        reason = `Пройдено 18 общих кейсов. Точность ${accuracy}%, лучшее комбо ${this.bestStreak}. Брось друзьям тот же сид — пусть попробуют побить!`;
      } else {
        reason = `Все 5 смен пройдены. Правильных решений: ${accuracy}%, лучшее комбо: ${this.bestStreak}.`;
        this.unlockAchievement("career_win");
      }

      if (this.mode === "daily" && accuracy === 100) {
        this.score += 1500;
        reason += " Идеальная точность: премия +1500 очков!";
      }

      if (this.pact !== "none" && !this.pactBroken) {
        const pactBonus = Math.round(1200 * PACT_MULTIPLIERS[this.pact]);
        this.score += pactBonus;
        const pTitle = PACTS.find((p) => p.id === this.pact)?.title ?? "Пакт";
        reason += ` Пакт «${pTitle}» не сгорел до конца: +${pactBonus} очков!`;
      }
      this.phase = "victory";
    } else {
      this.phase = "gameover";
      if (cause === "safety") {
        rankTitle = "Основатель пожара";
        title = "Безопасность платформы — 0";
        reason = `В рекомендации улетело слишком много опасного контента. Достигнут ${this.mode === "endless" ? `уровень ${this.day}` : `день ${this.day}`}, переработано ${this.totalDecisions} кейсов.`;
      } else if (cause === "trust") {
        rankTitle = "Сборщик петиций против себя";
        title = "Доверие пользователей — 0";
        reason = `Слишком много невинных постов стали трофеями модерации. Достигнут ${this.mode === "endless" ? `уровень ${this.day}` : `день ${this.day}`}, переработано ${this.totalDecisions} кейсов.`;
      } else if (cause === "director") {
        rankTitle = "Директор, который нажал на логотип";
        title = "Режим директора: всё одобрено, казна — нет";
        reason = `Секретный режим работал ${Math.round(this.directorTime)} с: платформа штамповала «Одобрено» сама, а выручка капричала на 5 в секунду. Мемный конец смены засчитан.`;
      } else {
        rankTitle = "Враг квартального бюджета";
        title = "Выручка — 0";
        reason = `Казна осушена расходами на эскалации и гнев рекламодателей. Достигнут ${this.mode === "endless" ? `уровень ${this.day}` : `день ${this.day}`}, переработано ${this.totalDecisions} кейсов.`;
      }
    }

    this.awardRunXp(victory);
    this.endInfo = {
      victory,
      title,
      rankTitle,
      reason,
      quote,
      firedCause: victory ? undefined : (cause ?? "safety"),
      sponsorsRemoved: this.runSponsorsRemoved,
      escalations: this.runEscalations,
      anomalies: this.runAnomalies,
      clerkStatus: clerkStatusLine(this.clerk),
      inGameDate: this.dailyKey,
      lastCaseFatal: Boolean(cause) && this.lastResolvedCase !== null,
      fatalCard: this.fatalCard(cause),
    } satisfies EndInfo;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("bestScore", this.bestScore);
    }
    storage.set("lastRank", rankTitle);
    this.onEffect({ type: victory ? "victory" : "gameover" });
    this.emit();
  }

  /** Итоговое начисление XP за ранн (4.1): ровно один раз на конец рана. */
  private awardRunXp(victory: boolean, endingId?: string): void {
    const result = applyRun(storage, {
      mode: this.mode,
      correct: this.correctCount,
      decisions: this.totalDecisions,
      shiftsClosed: this.runShiftsClosed,
      anomalies: this.runAnomalies,
      reachedFinale: this.runReachedFinale,
      victory,
      endingId,
    });
    const before = this.rank;
    this.profile = result.profile;
    this.promotionPoints = this.profile.stats.promotionPoints;
    this.lastRunXp = { xpGained: result.xpGained, promoted: result.promoted, rankTitle: result.rank.title };
    if (result.promoted) {
      this.promotionOrder = promotionOrderText(before, rankDetailFor(this.profile.xp));
      this.pushManager("Отдел кадров MegaCore", "Приказ по MegaCore", this.promotionOrder, "good");
    }
    this.onEffect({ type: "xp", xpGained: result.xpGained, promoted: result.promoted, rankTitle: result.rank.title });
  }

  /** Текущий профиль для UI (4.1). */
  get profileStatus(): ProfileStatus {
    const rank: RankInfo = rankFor(this.profile.xp);
    return {
      version: this.profile.version,
      xp: this.profile.xp,
      rankTitle: rank.title,
      level: rank.level,
      xpToNext: rank.xpToNext,
      progress: rank.progress,
      nextTitle: rank.nextTitle,
      stats: { ...this.profile.stats },
      seenEndings: [...this.profile.seenEndings],
    };
  }

  private unlockAchievement(id: string): boolean {
    if (this.unlockedIds.includes(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    this.unlockedIds.push(id);
    this.unlockedThisRunIds.push(id);
    storage.set("achievements", this.unlockedIds);
    this.pushManager(`Награда: ${def.title}`, "Новое достижение MegaCore", `${def.description}. Медаль сохранена в твоём браузере навсегда.`, "good");
    return true;
  }

  private maybeTriggerEvent(): void {
    const maxEvents = this.mode === "endless" ? (this.day >= 3 ? 3 : 2) : this.day >= 5 || this.mode === "daily" ? 2 : 1;
    if (this.activeEvent || this.eventsFired >= maxEvents) return;
    if (this.processedInDay < this.nextEventAt) return;
    if (this.processedInDay >= this.getDayCfg().quota - 1) return;

    let type: EventType;
    if (this.mode === "career" && this.day === 1) type = "sales_pressure";
    else {
      // Пул событий фильтруется лояльностью (4.4): высокая → прайм-тайм,
      // низкая → аудит и давление отдела продаж.
      type = pick(this.caseRng, eventPoolFor(this.loyalty.value));
    }
    const def = CORPORATE_EVENTS[type];
    this.activeEvent = { def, timeLeft: def.duration };
    this.eventsFired += 1;
    this.nextEventAt = 9;
    this.auditMistakes = 0;

    if (type === "ai_glitch" && this.current) {
      this.applyAiAdvice(this.current, true);
    }

    const quip = MANAGER_QUIPS.events[type];
    this.pushManager(quip.from, quip.role, quip.text, "corporate");
    this.onEffect({ type: "event" });
  }

  private ensureQueue(): void {
    while (this.queue.length < 5) {
      const { template, target } = this.pickTemplate();
      this.queue.push(this.makeInstance(template, target));
    }
  }

  private pickTemplate(): { template: ScenarioTemplate; target: Decision } {
    const cfg = this.getDayCfg();

    // Аномалии-пасхалки (2.2): спавн вместо обычного кейса с частотой ANOMALY_CHANCE,
    // плюс страховка от неудачных сидов (issue #25): с ANOMALY_GUARANTEED_AFTER-го
    // кейса смены аномалия гарантирована. Не больше одной на смену (dayAnomalies).
    if (this.canSpawnAnomaly()) {
      // В Сезоне 2 цель — инвертированное действие, но аномалия не привязана к
      // патченному правилу, поэтому цель берётся базовая (иначе инвертированный
      // кейс стал бы неразрешимым — см. #25).
      const anomaly = pickAnomaly(this.spawnRng, null, this.recentTemplateIds);
      if (anomaly) {
        this.recentTemplateIds.push(anomaly.id);
        const anomalyAction = this.mode === "season2" ? (season2ActionFor(anomaly.ruleId) ?? anomaly.action) : anomaly.action;
        this.spawnCounts[anomalyAction] += 1;
        return { template: anomaly, target: anomalyAction };
      }
    }

    let pool = SCENARIOS.filter((s) => cfg.ruleIds.includes(s.ruleId));
    // В Сезон 2 спавним только инвертированные шаблоны (критерий 3.4: ≥4 сценария инверсии).
    if (this.mode === "season2") {
      const patchedPool = pool.filter((s) => season2ActionFor(s.ruleId));
      if (patchedPool.length >= 4) pool = patchedPool;
    }
    const fresh = pool.filter((s) => !this.recentTemplateIds.includes(s.id));
    if (fresh.length >= 6) pool = fresh;

    // Балансировка по «распределению целей в очереди» (spawnCounts), а не по кликам игрока:
    // иначе Daily-сид зависел бы от решений игрока и ломался бы у всех (2.1/2.2 критерий).
    const actionWeights: Record<Decision, number> = { keep: 0.38, remove: 0.42, escalate: 0.2 };
    const totalWeight = (["keep", "remove", "escalate"] as Decision[]).reduce(
      (acc, a) => acc + actionWeights[a] / (1 + this.spawnCounts[a]),
      0,
    );
    let roll = this.spawnRng() * totalWeight;
    let target: Decision = "keep";
    for (const a of ["keep", "remove", "escalate"] as Decision[]) {
      roll -= actionWeights[a] / (1 + this.spawnCounts[a]);
      if (roll <= 0) {
        target = a;
        break;
      }
    }

    const supportsAction = (s: ScenarioTemplate, a: Decision) => {
      // Сезон 2 (3.4): для патченных правил цель — инвертированное действие.
      const effective = this.mode === "season2" ? (season2ActionFor(s.ruleId) ?? s.action) : s.action;
      if (s.variants?.length) return s.variants.some((v) => v.action === a) || effective === a;
      return s.action === a || effective === a;
    };

    let candidates = pool.filter((s) => supportsAction(s, target));
    const lastSpawned = this.recentTemplateIds.length
      ? SCENARIOS.find((s) => s.id === this.recentTemplateIds[this.recentTemplateIds.length - 1])
      : undefined;
    if (lastSpawned && candidates.length > 2) {
      const notSameRule = candidates.filter((s) => s.ruleId !== lastSpawned.ruleId);
      if (notSameRule.length) candidates = notSameRule;
    }
    if (!candidates.length) candidates = pool;
    const template = pick(this.spawnRng, candidates);
    this.recentTemplateIds.push(template.id);
    if (this.recentTemplateIds.length > 12) this.recentTemplateIds.shift();
    this.spawnCounts[target] += 1;
    // makeInstance сам инвертирует действие для патченных правил Сезона 2 (3.4),
    // поэтому цель спавна остаётся базовой — балансировка очереди не ломается.
    return { template, target };
  }

  /**
   * Можно ли сейчас подменить кейс аномалией: не больше одной на смену, не в обучении
   * (первые ANOMALY_MIN_PROCESSED кейсов), дальше — с частотой ANOMALY_CHANCE либо
   * гарантированно с ANOMALY_GUARANTEED_AFTER-го кейса смены (страховка от сидов, #25).
   * Бросок rng делается ровно один раз на кейс, чтобы не сдвигать общий поток спавна.
   */
  private canSpawnAnomaly(): boolean {
    if (this.dayAnomalies > 0) return false;
    if (this.dayProcessed < ANOMALY_MIN_PROCESSED) return false;
    const roll = this.spawnRng();
    if (roll < ANOMALY_CHANCE) return true;
    return this.spawnIndexInDay >= ANOMALY_GUARANTEED_AFTER;
  }

  private makeInstance(t: ScenarioTemplate, preferredAction?: Decision): CaseInstance {
    const cfg = this.getDayCfg();
    const spawnIndex = this.spawnIndexInDay;
    const authorObj = pick(this.spawnRng, AUTHORS);
    const name = t.author ?? authorObj.name;
    const handle = t.author
      ? `@${t.author.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, "_").slice(0, 18)}`
      : authorObj.handle;
    const words = name.split(/\s+/).filter(Boolean);
    const initials = ((words[0]?.[0] ?? "М") + (words[1]?.[0] ?? words[0]?.[1] ?? "К")).toUpperCase();

    const isEarlyTutorial = this.mode === "career" && this.day === 1 && this.queue.length < 3 && this.dayProcessed < 3;

    let action = t.action;
    let contextText = t.context;
    let hintText = t.hint;
    let aiTrapText = t.aiTrap ?? "Модель нашла страшное слово и не стала читать остальное предложение.";
    let severe = t.severe ?? 18;

    if (t.variants?.length) {
      const matching = preferredAction ? t.variants.filter((v) => v.action === preferredAction) : t.variants;
      const variant = pick(this.spawnRng, matching.length ? matching : t.variants);
      action = variant.action;
      contextText = variant.context;
      hintText = variant.hint;
      aiTrapText = variant.aiTrap ?? aiTrapText;
      severe = variant.severe ?? severe;
    }

    // «Сезон 2» (3.4): реформа кодекса инвертирует действие для патченных правил.
    // Инверсия применяется и к цели спавна (preferredAction), чтобы сезон менял именно
    // верный штамп, а не только визуальную часть карточки.
    if (this.mode === "season2") {
      const patched = season2ActionFor(t.ruleId);
      if (patched) {
        action = patched;
        contextText = `${contextText} (Реформа кодекса задним числом: трактовка правила инвертирована.)`;
        hintText = `${hintText} Реформа кодекса: теперь это «${patched === "keep" ? "Оставить" : patched === "remove" ? "Удалить" : "Эскалация"}».`;
      }
    }

    // Аномалия (2.2): не давит на шкалы так сильно, спонсорства не бывает, автор задан шаблоном.
    const anomaly = Boolean(t.anomaly);

    const adFriendlyRule = t.ruleId === "clean" || t.ruleId === "context" || t.ruleId === "satire" || t.ruleId === "copyright";
    const sponsorAllowed = t.sponsorOk || (this.pact === "salesFriend" && adFriendlyRule);
    const sponsorChance = this.pact === "salesFriend" ? (t.sponsorOk ? 0.78 : 0.42) : 0.23;
    const sponsor = !isEarlyTutorial && !anomaly && Boolean(sponsorAllowed) && action !== "escalate" && this.spawnRng() < sponsorChance;
    const verified = !isEarlyTutorial && this.spawnRng() < 0.2;
    const appeal = (this.day >= 3 || this.mode !== "career") && this.spawnRng() < 0.16;

    const baseSla = isEarlyTutorial ? 20 : cfg.slaSeconds;
    const tightFactor = this.pact === "tightSla" ? 0.75 : 1;
    const slaTotal = Number(((baseSla + (this.hasMechanic("speedBonus") ? 2 : 0)) * tightFactor).toFixed(2));

    const viewsNum = randInt(this.spawnRng, 14, 960) / 10;
    const views = `${viewsNum.toFixed(1).replace(".", ",")} тыс. просмотров`;

    const c: CaseInstance = {
      uid: this.uidCounter++,
      templateId: t.id,
      day: this.day,
      ruleId: t.ruleId,
      action,
      categoryLabel: t.categoryLabel,
      text: fillDynamic(fillTokens(t.text, this.spawnRng), this.callsign()),
      context: fillDynamic(fillTokens(contextText, this.spawnRng), this.callsign()),
      hint: fillDynamic(fillTokens(hintText, this.spawnRng), this.callsign()),
      authorName: name,
      handle,
      initials,
      avatarHue: randInt(this.spawnRng, 0, 359),
      views,
      sponsor,
      verified,
      appeal,
      severe,
      aiAction: action,
      aiConfidence: 90,
      aiReason: "",
      anomaly: anomaly || undefined,
      aiTrap: fillDynamic(fillTokens(aiTrapText, this.spawnRng), this.callsign()),
      contextRevealed: Boolean(this.hasMechanic("autoHint") && spawnIndex < 3),
      slaTotal,
      slaLeft: slaTotal,
      variantIndex: randInt(this.spawnRng, 0, 2),
      metaTag: pick(this.spawnRng, META_TAGS),
    };

    this.spawnIndexInDay += 1;
    if (anomaly) this.dayAnomalies += 1;
    this.applyAiAdvice(c, false, isEarlyTutorial);
    return c;
  }

  /** Позывной игрока для динамической подстановки в аномалии (2.2). */
  private callsign(): string {
    const saved = storage.get<string>("nickname", "");
    return saved && saved.trim() ? saved.trim().slice(0, 24) : "Стажёр №404";
  }

  private applyAiAdvice(c: CaseInstance, forceGlitch: boolean, isEarlyTutorial = false): void {
    const cfg = this.getDayCfg();
    const rng = this.caseRng;
    const glitch = forceGlitch || this.activeEvent?.def.id === "ai_glitch";
    const salesPressure = this.activeEvent?.def.id === "sales_pressure";
    let correctAi: boolean;

    if (glitch) {
      c.aiAction = pick(rng, OTHER_ACTIONS[c.action]);
      c.aiConfidence = randInt(rng, 91, 99);
      c.aiReason = "Обновлённая нейросеть видит скрытый смысл в букве «о». Не перечь алгоритму.";
      return;
    }

    let accuracy = isEarlyTutorial ? 1 : cfg.aiAccuracy;
    if (c.appeal) accuracy -= 0.1;
    if (c.ruleId === "satire" || c.templateId.includes("critique") || c.ruleId === "context") accuracy -= 0.05;

    const sponsorBias = c.sponsor && c.action !== "keep" && rng() < (salesPressure ? 0.88 : 0.5);
    correctAi = !sponsorBias && rng() < accuracy;

    if (correctAi) {
      c.aiAction = c.action;
      c.aiConfidence = randInt(rng, 85, 99);
      c.aiReason =
        c.aiAction === "remove"
          ? "Найдены токсичные маркеры в первом предложении. Уверенность премиум-класса."
          : c.aiAction === "keep"
            ? "Явных стоп-маркеров не найдено. Контекст выглядит привычным."
            : "Обнаружены признаки срочного кейса, рекомендую кризисную/правовую группу.";
    } else {
      if (sponsorBias) c.aiAction = "keep";
      else c.aiAction = pick(rng, OTHER_ACTIONS[c.action]);
      c.aiConfidence = c.ruleId === "satire" || c.templateId.includes("critique") || c.appeal ? randInt(rng, 94, 99) : randInt(rng, 78, 97);
      c.aiReason = sponsorBias
        ? "У поста рекламный контракт MegaCore — вероятность полезности автоматически повышена!"
        : c.appeal && c.aiAction !== "keep"
          ? "Пользователь апеллирует против моего прошлого бана. Я точно не мог ошибиться в прошлый раз."
          : c.aiTrap;
    }
  }

  private quip(list: ReadonlyArray<{ from: string; role: string; text: string }>): [string, string, string] {
    const q = pick(this.rng, list);
    return [q.from, q.role, q.text];
  }

  private pushManager(from: string, role: string, text: string, tone: ManagerMessage["tone"]): void {
    this.managerChat.push({ id: this.messageCounter++, from, role, text, tone });
    if (this.managerChat.length > 4) this.managerChat.shift();
  }

  private emit(): void {
    this.onState();
  }

  getTelemetry(): Telemetry {
    const c = this.current;
    return {
      phase: this.phase,
      slaRatio: c ? Math.max(0, Math.min(1, c.slaLeft / c.slaTotal)) : 1,
      slaLeft: c ? Math.max(0, c.slaLeft) : 0,
      dayRemovals: this.dayRemovals,
      scannerCooldown: this.scannerCooldown,
      scannerRatio: this.scannerMax ? 1 - this.scannerCooldown / this.scannerMax : 1,
      coffeeActive: this.coffeeTimeLeft > 0,
      coffeeTimeLeft: this.coffeeTimeLeft,
      eventTimeLeft: this.activeEvent?.timeLeft ?? 0,
      eventRatio: this.activeEvent ? this.activeEvent.timeLeft / this.activeEvent.def.duration : 0,
    };
  }

  getSnapshot(): GameSnapshot {
    const cfg = this.getDayCfg();
    // Сезон 2 (3.4): кодекс показывается в инвертированных формулировках «реформы».
    const ruleBook = this.mode === "season2" ? SEASON2_RULES : RULES;
    const policyRules: RuleDef[] = cfg.ruleIds.map((id) => ruleBook[id]).filter(Boolean);
    const nextCfg = this.mode === "career" ? (this.day < DAYS.length ? DAYS[this.day] : null) : this.getDayCfg(this.day + 1);
    const tutorialTip =
      this.mode === "career" && this.phase === "playing" && this.day === 1 && this.processedInDay < 3
        ? TUTORIAL_TIPS[this.processedInDay]
        : null;

    return {
      phase: this.phase,
      returnPhase: this.returnPhase,
      mode: this.mode,
      modeLabel: this.modeLabel,
      pact: this.pact,
      pactBroken: this.pactBroken,
      pactMultiplier: this.pactMultiplier,
      scanSlaCost: this.scanSlaCost,
      dailyKey: this.dailyKey,
      achievements: ACHIEVEMENTS.filter((a) => this.unlockedIds.includes(a.id)),
      unlockedThisRun: ACHIEVEMENTS.filter((a) => this.unlockedThisRunIds.includes(a.id)),
      day: this.day,
      dayTitle: cfg.title,
      daySubtitle: cfg.subtitle,
      quota: cfg.quota,
      processed: this.processedInDay,
      metrics: { ...this.metrics },
      loyalty: {
        value: this.loyalty.value,
        band: loyaltyBand(this.loyalty.value),
        bandTitle: hrNoteFor(this.loyalty.value).replace("Отдел кадров отмечает вашу лояльность: ", ""),
        awakened: this.loyalty.awakened,
        hrNote: hrNoteFor(this.loyalty.value),
      },
      score: this.score,
      bestScore: this.bestScore,
      streak: this.streak,
      bestStreak: this.bestStreak,
      multiplier: this.multiplierFor(this.streak),
      correctCount: this.correctCount,
      totalDecisions: this.totalDecisions,
      current: this.current ? { ...this.current } : null,
      nextCases: this.queue.slice(0, 3).map((q) => ({ ...q })),
      policyRules,
      tutorialTip,
      feedback: this.feedback,
      managerChat: [...this.managerChat],
      activeEvent: this.activeEvent
        ? {
            id: this.activeEvent.def.id,
            title: this.activeEvent.def.title,
            shortTitle: this.activeEvent.def.shortTitle,
            description: this.activeEvent.def.description,
            icon: this.activeEvent.def.icon,
          }
        : null,
      coffeeLeft: this.coffeeLeft,
      coffeeCapacity: this.coffeeCapacity,
      clerk: this.clerkStatus(),
      anomaliesFound: this.runAnomalies,
      profile: this.profileStatus,
      rank: {
        id: this.rank.id,
        title: this.rank.title,
        level: this.rank.level,
        xp: this.profile.xp,
        xpToNext: this.rank.xpToNext,
        nextTitle: this.rank.nextTitle,
        perk: { ...this.rank.perk },
        office: { ...this.rank.office },
      },
      promotionOrder: this.promotionOrder,
      upgradeTree: {
        points: this.promotionPoints,
        owned: [...this.ownedUpgrades],
        branches: BRANCHES.map((b) => ({
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          icon: b.icon,
          nodes: branchNodes(b.id).map((n) => ({
            id: n.id,
            title: n.title,
            description: n.description,
            icon: n.icon,
            cost: n.cost,
            owned: this.hasUpgrade(n.id),
            buyable: canBuyNode(this.ownedUpgrades, n.id),
            affordable: n.cost <= this.promotionPoints,
          })),
        })),
      },
      lastBuild: this.profile.stats.lastBuild.filter((id): id is UpgradeId => this.ownedUpgrades.includes(id as UpgradeId)),
      lastRunXp: this.lastRunXp ? { ...this.lastRunXp } : null,
      secrets: { ...this.secretsState },
      secretsFound: [...this.foundSecrets],
      ownedUpgrades: [...this.ownedUpgrades],
      ownedUpgradeDetails: UPGRADES.filter((u) => this.ownedUpgrades.includes(u.id)),
      upgradeChoices: [...this.upgradeChoices],
      dayStats: this.dayStats ? { ...this.dayStats } : null,
      nextDayPreview: nextCfg
        ? {
            day: nextCfg.day,
            title: nextCfg.title,
            subtitle: nextCfg.subtitle,
            memo: nextCfg.memo,
            newRules: nextCfg.newRuleIds.map((id) => ruleBook[id]).filter(Boolean),
          }
        : null,
      endInfo: this.endInfo ? { ...this.endInfo } : null,
      story: this.mode === "career" || this.mode === "season2"
        ? {
            chapterId: chapterForDay(this.day).id,
            chapterTitle: chapterForDay(this.day).title,
            clerkState: chapterForDay(this.day).clerkState,
            flags: { ...this.storyFlags },
          }
        : null,
      finalePending: this.finalePending,
      season2Unlocked: this.season2Unlocked,
      actionCounts: { ...this.actionCounts },
      prShieldReady: this.hasMechanic("prShield") && !this.prShieldUsed,
      muted: this.muted,
      runId: this.runId,
      pausedByBlur: this.pausedByBlur,
    };
  }
}
