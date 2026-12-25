import { mulberry32, pick, randInt, shuffle } from "./rng";
import { CORPORATE_EVENTS, DAYS, MANAGER_QUIPS, RULES, UPGRADES } from "./rules";
import { AUTHORS, SCENARIOS } from "./scenarios";
import { storage } from "./storage";
import type {
  CaseInstance,
  CorporateEventDef,
  DayStats,
  Decision,
  EndInfo,
  EventType,
  Feedback,
  GameEffect,
  GameSnapshot,
  ManagerMessage,
  Metrics,
  Phase,
  RuleDef,
  ScenarioTemplate,
  Telemetry,
  UpgradeDef,
  UpgradeId,
} from "./types";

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

function clampMetric(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeBestScore(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export class TrustGameModel {
  phase: Phase = "title";
  returnPhase: "title" | "playing" | "paused" = "title";
  pausedByBlur = false;
  muted = false;
  runId = 0;

  day = 1;
  metrics: Metrics = { safety: 82, trust: 82, revenue: 76 };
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

  coffeeLeft = 2;
  coffeeCapacity = 2;
  coffeeTimeLeft = 0;
  scannerCooldown = 0;
  scannerMax = 8;
  prShieldUsed = false;

  private rng: () => number = mulberry32(1);
  private seed = 1;
  private uidCounter = 1;
  private messageCounter = 1;
  private feedbackCounter = 1;
  private transitionTimer = 0;
  private feedbackTime = 0;
  private lastTickSecond = -1;
  private eventsFired = 0;
  private nextEventAt = 5;
  private actionCounts: Record<Decision, number> = { keep: 0, remove: 0, escalate: 0 };
  private recentTemplateIds: string[] = [];
  private spawnIndexInDay = 0;

  private onState: () => void;
  private onEffect: (effect: GameEffect) => void;

  constructor(hooks: { onState: () => void; onEffect: (effect: GameEffect) => void }) {
    this.onState = hooks.onState;
    this.onEffect = hooks.onEffect;
  }

  hasUpgrade(id: UpgradeId): boolean {
    return this.ownedUpgrades.includes(id);
  }

  startRun(seed?: number): void {
    this.seed = seed ?? ((Date.now() ^ 0x9e3779b9) >>> 0);
    this.rng = mulberry32(this.seed);
    this.runId += 1;
    this.metrics = { safety: 82, trust: 82, revenue: 76 };
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.correctCount = 0;
    this.totalDecisions = 0;
    this.ownedUpgrades = [];
    this.endInfo = null;
    this.dayStats = null;
    this.managerChat = [];
    this.feedback = null;
    this.pushManager("Ева · Trust & Safety", "Начальница смены", "Смена началась! Скам удаляем, кризисы эскалируем, мемы оставляем. Клерк-9000 иногда говорит странное, но уверенно.", "corporate");
    this.startDay(1);
    this.onEffect({ type: "start" });
  }

  private startDay(day: number): void {
    const cfg = DAYS[day - 1];
    this.day = day;
    this.processedReset();
    this.queue = [];
    this.current = null;
    this.recentTemplateIds = [];
    this.spawnIndexInDay = 0;
    this.actionCounts = { keep: 0, remove: 0, escalate: 0 };
    this.coffeeCapacity = this.hasUpgrade("coffee") ? 4 : 2;
    this.coffeeLeft = this.coffeeCapacity;
    this.coffeeTimeLeft = 0;
    this.scannerCooldown = 0;
    this.scannerMax = this.hasUpgrade("scanner") ? 3.5 : 8;
    this.prShieldUsed = false;
    this.activeEvent = null;
    this.eventsFired = 0;
    this.nextEventAt = day === 1 ? 5 : day === 5 ? 3 : 4;
    this.transitionTimer = 0;
    this.feedback = null;
    this.feedbackTime = 0;
    this.pausedByBlur = false;
    this.phase = "playing";

    if (day === 1) {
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
        const ended = this.activeEvent.def.shortTitle;
        this.activeEvent = null;
        this.pushManager("Система", "Уведомление смены", `Событие «${ended}» закончилось. Вы можете снова дышать обычным корпоративным воздухом.`, "neutral");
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

    if (this.processedInDay >= DAYS[this.day - 1].quota) {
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

    // First three tickets are a forgiving playable tutorial: wrong stamp keeps the case and reveals context.
    if (this.day === 1 && this.processedInDay < 3 && action !== c.action) {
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
    const prevStreak = this.streak;
    let title = "";
    let detail = c.hint;
    let kind: Feedback["kind"] = "good";
    let correct = !timedOut && action === c.action;

    const salesPressure = this.activeEvent?.def.id === "sales_pressure";

    if (correct && action) {
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.dayBestStreak = Math.max(this.dayBestStreak, this.streak);
      const multiplier = this.multiplierFor(this.streak);
      const speedRatio = Math.max(0, Math.min(1, c.slaLeft / c.slaTotal));
      let points = (90 + Math.round(speedRatio * 50)) * multiplier;
      if (this.activeEvent?.def.id === "prime_time") points *= 1.5;
      if (this.hasUpgrade("speedBonus")) points *= 1.25;
      points = Math.round(points);
      this.score += points;
      this.correctCount += 1;
      this.dayCorrect += 1;

      if (action === "remove") {
        deltas.safety = 4;
        deltas.trust = 2;
        deltas.revenue = 2;
      } else if (action === "keep") {
        deltas.trust = 4;
        deltas.safety = 1;
        deltas.revenue = 4;
      } else {
        if (this.hasUpgrade("legalBuff")) {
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
        let penalty = salesPressure ? 16 : 8;
        if (this.hasUpgrade("adShield")) penalty = Math.ceil(penalty * 0.25);
        deltas.revenue = (deltas.revenue ?? 0) - penalty;
        detail += " Пост спонсора снят по правилам, но отдел продаж уже нажимает кнопку «паника».";
        this.pushManager(...this.quip(MANAGER_QUIPS.sponsorRemove), "bad");
      } else if (c.sponsor && action === "keep") {
        deltas.revenue += 5;
      }

      title = pick(this.rng, GOOD_TITLES);
      detail = `+${points} очков. ${detail}`;
      if (action === "escalate" && (c.ruleId === "crisis" || c.ruleId === "legal") && this.rng() < 0.35) {
        this.pushManager(...this.quip(MANAGER_QUIPS.escalations), "corporate");
      }
      if (this.streak > 0 && this.streak % 6 === 0) {
        this.pushManager(...this.quip(MANAGER_QUIPS.good), "good");
      }
    } else {
      this.totalDecisions += 1;
      this.dayProcessed += 1;
      this.streak = 0;
      kind = "bad";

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

      if (this.hasUpgrade("prShield") && !this.prShieldUsed) {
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
    if (action) {
      this.actionCounts[action] += 1;
    }

    this.applyDeltas(deltas);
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

  private applyDeltas(deltas: Partial<Metrics>): void {
    this.metrics.safety = clampMetric(this.metrics.safety + (deltas.safety ?? 0));
    this.metrics.trust = clampMetric(this.metrics.trust + (deltas.trust ?? 0));
    this.metrics.revenue = clampMetric(this.metrics.revenue + (deltas.revenue ?? 0));
  }

  private multiplierFor(streak: number): number {
    return streak >= 12 ? 4 : streak >= 7 ? 3 : streak >= 3 ? 2 : 1;
  }

  scanContext(): boolean {
    if (this.phase !== "playing" || !this.current || this.transitionTimer > 0) return false;
    if (this.current.contextRevealed || this.scannerCooldown > 0) return false;
    this.current.contextRevealed = true;
    this.scannerCooldown = this.hasUpgrade("scanner") ? 3.5 : 8;
    this.scannerMax = this.scannerCooldown;
    this.onEffect({ type: "scan" });
    this.emit();
    return true;
  }

  useCoffee(): boolean {
    if (this.phase !== "playing" || this.coffeeLeft <= 0 || this.coffeeTimeLeft > 0 || this.transitionTimer > 0) return false;
    this.coffeeLeft -= 1;
    this.coffeeTimeLeft = this.hasUpgrade("coffee") ? 7 : 5;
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

  chooseUpgrade(id: UpgradeId): void {
    if (this.phase !== "dayEnd") return;
    if (!this.upgradeChoices.some((u) => u.id === id) || this.hasUpgrade(id)) return;
    this.ownedUpgrades.push(id);
    this.applyDeltas({ safety: 5, trust: 5, revenue: 5 });
    this.onEffect({ type: "ui" });
    this.startDay(this.day + 1);
  }

  private finishDay(): void {
    this.current = null;
    this.activeEvent = null;
    this.coffeeTimeLeft = 0;
    const avg = (this.metrics.safety + this.metrics.trust + this.metrics.revenue) / 3;
    const bonusScore = Math.round(avg * 4 + (this.dayCorrect * 30));
    this.score += bonusScore;
    this.dayStats = {
      day: this.day,
      title: DAYS[this.day - 1].title,
      processed: this.dayProcessed,
      correct: this.dayCorrect,
      accuracy: this.dayProcessed ? Math.round((this.dayCorrect / this.dayProcessed) * 100) : 100,
      bestStreak: this.dayBestStreak,
      bonusScore,
    };

    if (this.day >= DAYS.length) {
      this.finishRun(true);
      return;
    }

    this.phase = "dayEnd";
    this.upgradeChoices = shuffle(this.rng, UPGRADES.filter((u) => !this.hasUpgrade(u.id))).slice(0, 3);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("bestScore", this.bestScore);
    }
    this.onEffect({ type: "dayEnd" });
    this.emit();
  }

  private finishRun(victory: boolean, cause?: keyof Metrics): void {
    const accuracy = this.totalDecisions ? Math.round((this.correctCount / this.totalDecisions) * 100) : 0;
    let rankTitle = "Выживший стажёр";
    let title = victory ? "Смена закрыта — инвесторы поверили!" : "Уволен в корпоративные мемы";
    let reason = "";
    let quote = "«Мы высоко ценим твой вклад, поэтому выслали тебе мерч с логотипом на 10% меньше.»";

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
      reason = `Все 5 смен пройдены. Правильных решений: ${accuracy}%, лучшее комбо: ${this.bestStreak}.`;
      this.phase = "victory";
    } else {
      this.phase = "gameover";
      if (cause === "safety") {
        rankTitle = "Основатель пожара";
        title = "Безопасность платформы — 0";
        reason = "В рекомендации улетело слишком много опасного контента. Отдел кризисного PR уехал на учения в другой часовой пояс.";
      } else if (cause === "trust") {
        rankTitle = "Сборщик петиций против себя";
        title = "Доверие пользователей — 0";
        reason = "Слишком много невинных постов и мемов с котами стали трофеями модерации. Пользователи ушли на платформу с крошечным кабачком в логотипе.";
      } else {
        rankTitle = "Враг квартального бюджета";
        title = "Выручка — 0";
        reason = "Казна осушена расходами на бесконечные эскалации и гнев рекламодателей. Финансовый директор вычеркнул ваш отдел маркером.";
      }
    }

    this.endInfo = { victory, title, rankTitle, reason, quote } satisfies EndInfo;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      storage.set("bestScore", this.bestScore);
    }
    storage.set("lastRank", rankTitle);
    this.onEffect({ type: victory ? "victory" : "gameover" });
    this.emit();
  }

  private maybeTriggerEvent(): void {
    if (this.activeEvent || this.eventsFired >= (this.day === 5 ? 2 : 1)) return;
    if (this.processedInDay < this.nextEventAt) return;
    if (this.processedInDay >= DAYS[this.day - 1].quota - 1) return;

    let type: EventType;
    if (this.day === 1) type = "sales_pressure";
    else {
      const pool: EventType[] = ["ai_glitch", "sales_pressure", "prime_time"];
      type = pick(this.rng, pool);
    }
    const def = CORPORATE_EVENTS[type];
    this.activeEvent = { def, timeLeft: def.duration };
    this.eventsFired += 1;
    this.nextEventAt = 8;

    // Refresh the AI recommendation on the currently open case if a glitch starts mid-ticket.
    if (type === "ai_glitch" && this.current) {
      this.applyAiAdvice(this.current, true);
    }

    const quip = MANAGER_QUIPS.events[type];
    this.pushManager(quip.from, quip.role, quip.text, "corporate");
    this.onEffect({ type: "event" });
  }

  private ensureQueue(): void {
    while (this.queue.length < 5) {
      const template = this.pickTemplate();
      this.queue.push(this.makeInstance(template));
    }
  }

  private pickTemplate(): ScenarioTemplate {
    const cfg = DAYS[this.day - 1];
    let pool = SCENARIOS.filter((s) => cfg.ruleIds.includes(s.ruleId));
    const fresh = pool.filter((s) => !this.recentTemplateIds.includes(s.id));
    if (fresh.length >= 6) pool = fresh;

    const actionWeights: Record<Decision, number> = { keep: 0.38, remove: 0.42, escalate: 0.2 };
    const totalWeight = (["keep", "remove", "escalate"] as Decision[]).reduce(
      (acc, a) => acc + actionWeights[a] / (1 + this.actionCounts[a]),
      0,
    );
    let roll = this.rng() * totalWeight;
    let target: Decision = "keep";
    for (const a of ["keep", "remove", "escalate"] as Decision[]) {
      roll -= actionWeights[a] / (1 + this.actionCounts[a]);
      if (roll <= 0) {
        target = a;
        break;
      }
    }

    let candidates = pool.filter((s) => s.action === target);
    if (this.current && candidates.length > 2) {
      const notSameRule = candidates.filter((s) => s.ruleId !== this.current!.ruleId);
      if (notSameRule.length) candidates = notSameRule;
    }
    if (!candidates.length) candidates = pool;
    const chosen = pick(this.rng, candidates);
    this.recentTemplateIds.push(chosen.id);
    if (this.recentTemplateIds.length > 10) this.recentTemplateIds.shift();
    return chosen;
  }

  private makeInstance(t: ScenarioTemplate): CaseInstance {
    const cfg = DAYS[this.day - 1];
    const spawnIndex = this.spawnIndexInDay;
    const authorObj = pick(this.rng, AUTHORS);
    const name = t.author ?? authorObj.name;
    const handle = t.author
      ? `@${t.author.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, "_").slice(0, 18)}`
      : authorObj.handle;
    const words = name.split(/\s+/).filter(Boolean);
    const initials = ((words[0]?.[0] ?? "М") + (words[1]?.[0] ?? words[0]?.[1] ?? "К")).toUpperCase();

    const isEarlyTutorial = this.day === 1 && this.queue.length < 3 && this.dayProcessed < 3;
    const sponsor = !isEarlyTutorial && Boolean(t.sponsorOk) && t.action !== "escalate" && this.rng() < 0.23;
    const verified = !isEarlyTutorial && this.rng() < 0.2;
    const appeal = this.day >= 3 && this.rng() < 0.16;
    const slaTotal = (isEarlyTutorial ? 20 : cfg.slaSeconds) + (this.hasUpgrade("speedBonus") ? 2 : 0);

    const viewsNum = randInt(this.rng, 14, 960) / 10;
    const views = `${viewsNum.toFixed(1).replace(".", ",")} тыс. просмотров`;

    const c: CaseInstance = {
      uid: this.uidCounter++,
      templateId: t.id,
      day: this.day,
      ruleId: t.ruleId,
      action: t.action,
      categoryLabel: t.categoryLabel,
      text: t.text,
      context: t.context,
      hint: t.hint,
      authorName: name,
      handle,
      initials,
      avatarHue: randInt(this.rng, 0, 359),
      views,
      sponsor,
      verified,
      appeal,
      severe: t.severe ?? 18,
      aiAction: t.action,
      aiConfidence: 90,
      aiReason: "",
      aiTrap: t.aiTrap ?? "Модель нашла страшное слово и не стала читать остальное предложение.",
      contextRevealed: Boolean(this.hasUpgrade("autoHint") && spawnIndex < 3),
      slaTotal,
      slaLeft: slaTotal,
    };

    this.spawnIndexInDay += 1;
    this.applyAiAdvice(c, false, isEarlyTutorial);
    return c;
  }

  private applyAiAdvice(c: CaseInstance, forceGlitch: boolean, isEarlyTutorial = false): void {
    const cfg = DAYS[this.day - 1];
    const glitch = forceGlitch || this.activeEvent?.def.id === "ai_glitch";
    const salesPressure = this.activeEvent?.def.id === "sales_pressure";
    let correctAi: boolean;

    if (glitch) {
      c.aiAction = pick(this.rng, OTHER_ACTIONS[c.action]);
      c.aiConfidence = randInt(this.rng, 91, 99);
      c.aiReason = "Обновлённая нейросеть видит скрытый смысл в букве «о». Не перечь алгоритму.";
      return;
    }

    let accuracy = isEarlyTutorial ? 1 : cfg.aiAccuracy;
    if (c.appeal) accuracy -= 0.1;
    if (c.ruleId === "satire" || c.templateId.includes("critique") || c.ruleId === "context") accuracy -= 0.05;

    const sponsorBias = c.sponsor && c.action !== "keep" && this.rng() < (salesPressure ? 0.88 : 0.5);
    correctAi = !sponsorBias && this.rng() < accuracy;

    if (correctAi) {
      c.aiAction = c.action;
      c.aiConfidence = randInt(this.rng, 85, 99);
      c.aiReason =
        c.aiAction === "remove"
          ? "Найдены токсичные маркеры в первом предложении. Уверенность премиум-класса."
          : c.aiAction === "keep"
            ? "Явных стоп-маркеров не найдено. Контекст выглядит привычным."
            : "Обнаружены признаки срочного кейса, рекомендую кризисную/правовую группу.";
    } else {
      if (sponsorBias) c.aiAction = "keep";
      else c.aiAction = pick(this.rng, OTHER_ACTIONS[c.action]);
      c.aiConfidence = c.ruleId === "satire" || c.templateId.includes("critique") || c.appeal ? randInt(this.rng, 94, 99) : randInt(this.rng, 78, 97);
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
      scannerCooldown: this.scannerCooldown,
      scannerRatio: this.scannerMax ? 1 - this.scannerCooldown / this.scannerMax : 1,
      coffeeActive: this.coffeeTimeLeft > 0,
      coffeeTimeLeft: this.coffeeTimeLeft,
      eventTimeLeft: this.activeEvent?.timeLeft ?? 0,
      eventRatio: this.activeEvent ? this.activeEvent.timeLeft / this.activeEvent.def.duration : 0,
    };
  }

  getSnapshot(): GameSnapshot {
    const cfg = DAYS[this.day - 1];
    const policyRules: RuleDef[] = cfg.ruleIds.map((id) => RULES[id]).filter(Boolean);
    const nextCfg = this.day < DAYS.length ? DAYS[this.day] : null;
    const tutorialTip =
      this.phase === "playing" && this.day === 1 && this.processedInDay < 3 ? TUTORIAL_TIPS[this.processedInDay] : null;

    return {
      phase: this.phase,
      returnPhase: this.returnPhase,
      day: this.day,
      dayTitle: cfg.title,
      daySubtitle: cfg.subtitle,
      quota: cfg.quota,
      processed: this.processedInDay,
      metrics: { ...this.metrics },
      score: this.score,
      bestScore: this.bestScore,
      streak: this.streak,
      bestStreak: this.bestStreak,
      multiplier: this.multiplierFor(this.streak),
      correctCount: this.correctCount,
      totalDecisions: this.totalDecisions,
      current: this.current,
      nextCases: this.queue.slice(0, 3),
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
            newRules: nextCfg.newRuleIds.map((id) => RULES[id]).filter(Boolean),
          }
        : null,
      endInfo: this.endInfo ? { ...this.endInfo } : null,
      prShieldReady: this.hasUpgrade("prShield") && !this.prShieldUsed,
      muted: this.muted,
      runId: this.runId,
      pausedByBlur: this.pausedByBlur,
    };
  }
}
