export type Decision = "keep" | "remove" | "escalate";

export type Phase = "title" | "playing" | "paused" | "manual" | "dayEnd" | "victory" | "gameover";

export type MetricKey = "safety" | "trust" | "revenue";

export interface Metrics {
  safety: number;
  trust: number;
  revenue: number;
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

export type GameMode = "career" | "endless" | "daily";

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
  | "speedBonus";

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
  firedCause?: "safety" | "trust" | "revenue";
  sponsorsRemoved: number;
  escalations: number;
  /** Игровая дата смены — её HR-бот печатает в увольнительном письме. */
  inGameDate: string;
  lastCaseFatal: boolean;
  fatalCard: FatalCard | null;
}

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
  ownedUpgrades: UpgradeId[];
  ownedUpgradeDetails: UpgradeDef[];
  upgradeChoices: UpgradeDef[];
  dayStats: DayStats | null;
  nextDayPreview: { day: number; title: string; subtitle: string; memo: string; newRules: RuleDef[] } | null;
  endInfo: EndInfo | null;
  /** Удалений/эскалаций за текущую смену — вход для комедийных эффектов сцены (1.3). */
  actionCounts: Record<Decision, number>;
  prShieldReady: boolean;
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
  | "ui";

export interface GameEffect {
  type: GameEffectType;
  decision?: Decision;
  correct?: boolean;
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
