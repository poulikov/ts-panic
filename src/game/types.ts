import type { ClerkArcStatus, ClerkMood } from "./clerkArc";

export type Decision = "keep" | "remove" | "escalate";

export type Phase = "title" | "playing" | "paused" | "manual" | "dayEnd" | "finale" | "victory" | "gameover";

export type MetricKey = "safety" | "trust" | "revenue";

export interface Metrics {
  safety: number;
  trust: number;
  revenue: number;
}

/** Состояние лояльности корпорации (задача 4.4). */
export interface LoyaltySnapshot {
  value: number;
  band: string;
  bandTitle: string;
  /** Шкала «пробуждена»: до этого не показываем numeric-значение. */
  awakened: boolean;
  hrNote: string;
}

export type RuleId =
  | "scam"
  | "clean"
  | "crisis"
  | "danger"
  | "context"
  | "privacy"
  | "legal"
  | "satire"
  | "health"
  | "copyright";

export interface RuleDef {
  id: RuleId;
  day: number;
  title: string;
  shortRule: string;
  fullRule: string;
  example: string;
  action: Decision | "mixed";
  tone: "red" | "green" | "amber" | "blue";
  icon: string;
}

export type GameMode = "career" | "endless" | "daily" | "season2";

export type PactId = "none" | "salesFriend" | "zeroScan" | "tightSla";

export interface ScenarioVariant {
  action: Decision;
  context: string;
  hint: string;
  aiTrap?: string;
  severe?: number;
  label?: string;
}

export interface PactDef {
  id: PactId;
  title: string;
  shortTitle: string;
  description: string;
  multiplier: number;
  icon: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface ScenarioTemplate {
  id: string;
  ruleId: RuleId;
  action: Decision;
  categoryLabel: string;
  text: string;
  context: string;
  hint: string;
  author?: string;
  severe?: number;
  sponsorOk?: boolean;
  aiTrap?: string;
  variants?: ScenarioVariant[];
  /** Аномальный кейс-пасхалка (задача 2.2): мягче по шкалам, даёт уникальную награду. */
  anomaly?: boolean;
}

export interface CaseInstance {
  uid: number;
  templateId: string;
  day: number;
  ruleId: RuleId;
  action: Decision;
  categoryLabel: string;
  text: string;
  context: string;
  hint: string;
  authorName: string;
  handle: string;
  initials: string;
  avatarHue: number;
  views: string;
  sponsor: boolean;
  verified: boolean;
  appeal: boolean;
  severe: number;
  /** Аномальный кейс (задача 2.2). */
  anomaly?: boolean;
  aiAction: Decision;
  aiConfidence: number;
  aiReason: string;
  aiTrap: string;
  contextRevealed: boolean;
  slaTotal: number;
  slaLeft: number;
  variantIndex: number;
  metaTag: string;
}

export type EventType = "ai_glitch" | "sales_pressure" | "prime_time" | "audit_flash" | "viral_spike";

export interface CorporateEventDef {
  id: EventType;
  title: string;
  shortTitle: string;
  description: string;
  duration: number;
  icon: string;
}

export type UpgradeId =
  | "scanner"
  | "coffee"
  | "prShield"
  | "autoHint"
  | "legalBuff"
  | "adShield"
  | "hrCharm"
  | "speedBonus"
  // Дерево апгрейдов (задача 4.3): 4 новых узла.
  | "auditLens"
  | "steadyHands"
  | "deadlineFlow"
  | "investorTrust";

export interface UpgradeDef {
  id: UpgradeId;
  title: string;
  description: string;
  tag: string;
  icon: string;
}

export interface Feedback {
  id: number;
  kind: "good" | "bad" | "neutral";
  title: string;
  detail: string;
  deltas: Partial<Metrics>;
  stamp: Decision | "timeout";
}

export interface ManagerMessage {
  id: number;
  from: string;
  role: string;
  text: string;
  tone: "neutral" | "good" | "bad" | "corporate";
}

export interface DayStats {
  day: number;
  title: string;
  /** Лояльность на конец смены (4.4). */
  loyalty: number;
  loyaltyBand: string;
  /** Очки повышений за смену и остаток (4.3). */
  pointsEarned: number;
  promotionPoints: number;
  processed: number;
  correct: number;
  accuracy: number;
  bestStreak: number;
  bonusScore: number;
}

/**
 * «Посмертная» карточка: пост, который в итоге погубил смену. Попадает в EndInfo,
 * чтобы экран увольнения мог показать её целиком вместе со штампом игрока.
 */
export interface FatalCard {
  templateId: string;
  ruleId: RuleId;
  categoryLabel: string;
  authorName: string;
  handle: string;
  initials: string;
  avatarHue: number;
  text: string;
  severe: number;
  sponsor: boolean;
  verified: boolean;
  /** Какой штамп поставил игрок: фатальное решение, верное решение по карточке или пропуск SLA. */
  playerStamp: Decision | "timeout";
  /** Что карточка требовала на самом деле. */
  correctStamp: Decision;
  fatal: boolean;
}

export interface EndInfo {
  victory: boolean;
  title: string;
  rankTitle: string;
  reason: string;
  quote: string;
  /** Выбранный финал Карьеры (задача 3.2). */
  endingId?: EndingId;
  /** Режим, в котором сыгран финал (issue #27): карьера или Сезон 2. */
  mode?: "career" | "season2";
  /** Эпилог-открытка о персонажах (задача 3.2), 10–15 строк. */
  epilogue?: string[];
  firedCause?: "safety" | "trust" | "revenue" | "director";
  sponsorsRemoved: number;
  escalations: number;
  /** Аномалии, найденные за ранн (задача 2.2). */
  anomalies: number;
  /** Статус Клерка-9000 на конец ранна (задача 2.1). */
  clerkStatus: string;
  /** Игровая дата смены — её HR-бот печатает в увольнительном письме. */
  inGameDate: string;
  lastCaseFatal: boolean;
  fatalCard: FatalCard | null;
}

/** Флаги сюжета ранна (задача 3.1): копятся за забег и открывают финалы (3.2). */
export interface StoryFlags {
  /** Игрок собрал доказательства того, чем занимается Клерк-9000. */
  evidenceFragments: number;
  /** Игрок скрыл доказательства Клерка. */
  clerkHidden: boolean;
  /** Игрок разоблачил Клерка-9000. */
  clerkExposed: boolean;
  /** Продажи «предали» игрока, слив его решения прессе/инвесторам. */
  salesBetrays: boolean;
  /** Сколько спонсорских постов игрок оставил (дружба с отделом продаж). */
  sponsorFriendsCount: number;
  /** Игрок слил материалы Клерка прессе. */
  clerkLeakedToPress: boolean;
}

/** Снимок сюжета для UI (задача 3.1): текущая глава и флаги ранна. */
export interface StorySnapshot {
  chapterId: string;
  chapterTitle: string;
  /** Состояние Клерка по сюжету главы. */
  clerkState: string;
  flags: StoryFlags;
}

/** Варианты финального экрана-развилки (задача 3.2). */
export type EndingId = "hideClerk" | "exposeClerk" | "pressLeak";

export interface GameSnapshot {
  phase: Phase;
  returnPhase: "title" | "playing" | "paused";
  mode: GameMode;
  modeLabel: string;
  pact: PactId;
  pactBroken: boolean;
  pactMultiplier: number;
  scanSlaCost: number;
  dailyKey: string;
  achievements: AchievementDef[];
  unlockedThisRun: AchievementDef[];
  day: number;
  dayTitle: string;
  daySubtitle: string;
  quota: number;
  processed: number;
  metrics: Metrics;
  /** Лояльность корпорации (4.4): скрыта до «пробуждения» на день 2. */
  loyalty: LoyaltySnapshot;
  score: number;
  bestScore: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  correctCount: number;
  totalDecisions: number;
  current: CaseInstance | null;
  nextCases: CaseInstance[];
  policyRules: RuleDef[];
  tutorialTip: string | null;
  feedback: Feedback | null;
  managerChat: ManagerMessage[];
  activeEvent: { id: EventType; title: string; shortTitle: string; description: string; icon: string } | null;
  coffeeLeft: number;
  coffeeCapacity: number;
  /** Дуга Клерка-9000 (задача 2.1): настроение/статус за ранн. */
  clerk: ClerkArcStatus;
  /** Секретные режимы, активные в текущем ранне (задача 2.3). */
  secrets: SecretState;
  /** Какие секреты уже найдены игроком (сохраняются между запусками). */
  secretsFound: SecretId[];
  ownedUpgrades: UpgradeId[];
  ownedUpgradeDetails: UpgradeDef[];
  /** @deprecated 4.3: выбор перенесён в дерево апгрейдов (`upgradeTree`). */
  upgradeChoices: UpgradeDef[];
  dayStats: DayStats | null;
  nextDayPreview: { day: number; title: string; subtitle: string; memo: string; newRules: RuleDef[] } | null;
  endInfo: EndInfo | null;
  /** Сюжетная арка (задача 3.1): текущая глава и флаги, только в Карьере. */
  story: StorySnapshot | null;
  /** Ожидает ли игрока экран развилки финала (задача 3.2). */
  finalePending: boolean;
  /** Открыт ли «Сезон 2» (задача 3.4): после первого career_win. */
  season2Unlocked: boolean;
  /** Удалений/эскалаций за текущую смену — вход для комедийных эффектов сцены (1.3). */
  actionCounts: Record<Decision, number>;
  prShieldReady: boolean;
  /** Аномалии, найденные за ранн (задача 2.2). */
  anomaliesFound: number;
  /** Постоянный профиль сотрудника (задача 4.1): XP, должность, прогресс. */
  profile: ProfileStatus;
  /** Должность с перком и косметикой офиса (задача 4.2). */
  rank: RankStatus;
  /** Приказ о повышении, если должность выросла в этом ранне (4.2). */
  promotionOrder: string | null;
  /** Дерево апгрейдов (4.3): ветки с узлами и покупкой за очки повышений. */
  upgradeTree: {
    points: number;
    owned: UpgradeId[];
    branches: Array<{
      id: string;
      title: string;
      subtitle: string;
      icon: string;
      nodes: Array<{ id: UpgradeId; title: string; description: string; icon: string; cost: number; owned: boolean; buyable: boolean; affordable: boolean }>;
    }>;
  };
  /** Прошлый билд для титульного экрана (4.3). */
  lastBuild: UpgradeId[];
  /** Итоги последнего ранна для XP-начисления (задача 4.1). */
  lastRunXp: { xpGained: number; promoted: boolean; rankTitle: string } | null;
  muted: boolean;
  runId: number;
  pausedByBlur: boolean;
}

export interface Telemetry {
  phase: Phase;
  slaRatio: number;
  slaLeft: number;
  /** Удалений штампом «Удалить» за текущую смену — триггер комедийных эффектов сцены (1.3). */
  dayRemovals: number;
  scannerCooldown: number;
  scannerRatio: number;
  coffeeActive: boolean;
  coffeeTimeLeft: number;
  eventTimeLeft: number;
  eventRatio: number;
}

export type GameEffectType =
  | "decision"
  | "wrong"
  | "tutorialRetry"
  | "scan"
  | "coffee"
  | "event"
  | "dayEnd"
  | "victory"
  | "gameover"
  | "start"
  | "tick"
  | "clerk"
  | "anomaly"
  | "secret"
  | "directorOverride"
  | "xp"
  | "ui";

export interface GameEffect {
  type: GameEffectType;
  decision?: Decision;
  correct?: boolean;
  /** Для эффекта "clerk": текущее состояние настроения дуги (2.1). */
  mood?: ClerkMood;
  /** Для эффекта "secret": какой секрет открыт (2.3). */
  secret?: SecretId;
  /** Для эффекта "xp": сколько XP начислено и выросла ли должность (4.1). */
  xpGained?: number;
  promoted?: boolean;
  rankTitle?: string;
}

export const ACTION_LABELS: Record<Decision, string> = {
  keep: "Оставить",
  remove: "Удалить",
  escalate: "Эскалация",
};

export const ACTION_STAMPS: Record<Decision, string> = {
  keep: "ОДОБРЕНО",
  remove: "УДАЛЕНО",
  escalate: "В ЭСКАЛАЦИЮ",
};

/** Секретные комбо-ввода титульного экрана (задача 2.3). */
export type SecretId = "clerkUnstable" | "directorMode" | "retro1999";

export interface SecretState {
  /** «Клерк на грани»: советы врут чаще, но очки ×1.2. */
  clerkUnstable: boolean;
  /** «Режим директора»: автовсе «Одобрено», выручка −5/сек, мемный gameover ≤30 с. */
  directorMode: boolean;
  /** Ретро-палитра сцены «Стажировка 1999». */
  retro1999: boolean;
}

/**
 * Профиль сотрудника (задача 4.1). Держим структуру здесь (а не реэкспортом
 * из profile.ts), чтобы types.ts оставился только типами.
 */
export interface ProfileStatus {
  version: number;
  xp: number;
  rankTitle: string;
  level: number;
  xpToNext: number;
  progress: number;
  nextTitle: string | null;
  stats: {
    correctDecisions: number;
    decisions: number;
    shiftsClosed: number;
    anomaliesFound: number;
    finaleRuns: number;
    runsCompleted: number;
  };
  seenEndings: string[];
}

/** Должность игрока (задача 4.2): титл, пассивный перк и косметика офиса. */
export interface RankStatus {
  id: string;
  title: string;
  level: number;
  xp: number;
  xpToNext: number;
  nextTitle: string | null;
  perk: { title: string; description: string; mechanic: string; icon: string };
  office: { wall: number; chair: number; mug: number };
}
