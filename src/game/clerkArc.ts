/**
 * clerkArc.ts — чистое ядро дуги Клерка-9000 в пределах ранна (задача 2.1).
 *
 * Дуга состоит из счётчиков, которые копятся за ранн (не за смену) и НЕ участвуют
 * в расчёте Daily-сида: спавн кейсов целиком идёт через model.caseRng, здесь нет
 * ни одного вызова rng — только детерминированные триггеры по счётчикам. Поэтому
 * одинаковый сид даёт одинаковую ленту даже при разных решениях игрока.
 *
 * Без зависимостей от DOM/Three.js — всё покрыто unit-тестами в clerkArc.test.ts.
 */

/** Состояния настроения Клерка (4 шт.). */
export type ClerkMood = "calm" | "uneasy" | "burnout" | "strike";

export const CLERK_MOOD_LABELS: Record<ClerkMood, string> = {
  calm: "Спокоен",
  uneasy: "Начинает переживать",
  burnout: "Выгорает на глазах",
  strike: "Забастовка",
};

export const CLERK_MOOD_ICONS: Record<ClerkMood, string> = {
  calm: "Bot",
  uneasy: "BotOff",
  burnout: "Coffee",
  strike: "Siren",
};

export const CLERK_ARC = {
  /** Промахи подряд против совета Клерка → «я переработал» реплика. */
  MISS_TRIGGER: 3,
  /** Промахов подряд против его совета → «дневник» ( высший триггер серии). */
  DIARY_TRIGGER: 10,
  /** Подряд споров, где игрок оказался прав, → признание Клерка. */
  RIGHT_TRIGGER: 3,
  /** Промахов подряд после спора с Клерком → забастовка. */
  STRIKE_MISS_RUN: 5,
  /** Сколько кейсов Клерк молчит во время забастовки. */
  STRIKE_CASES: 3,
  /** Подарок профсоюза ИИ. */
  STRIKE_COFFEE_BONUS: 1,
  /** Пороги настроения. */
  MOOD_CALM: 65,
  MOOD_UNEASY: 35,
  /** Шаг настроения за один промах против совета. */
  MOOD_STEP_WRONG: 5,
  /** Шаг настроения за «поспорил и оказался прав». */
  MOOD_STEP_RIGHT: 4,
  /**
   * Пассивный дрейф настроения: за каждые DRIFT_EVERY_CASES «тихих» кейсов
   * (без спора с Клерком) настроение падает на этот шаг (issue #25).
   * Подбор по симуляции 25 сидов: −1 раз в 5 кейсов даёт ≈ −11 за карьеру (5 смен,
   * ~54 кейса), т.е. Клерк доходит до «начинает переживать» (порог 65) и остаётся
   * жив; до забастовки «чистый» игрок не доходит — забастовка по настроению
   * включается на длинных раннах и у игроков с ошибками.
   */
  MOOD_PASSIVE_DRIFT: 1,
  /** Раз в сколько «тихих» кейсов настроение падает на MOOD_PASSIVE_DRIFT. */
  DRIFT_EVERY_CASES: 5,
  /**
   * Настроение, при котором Клерк бастует, даже если игрок не спорил.
   * Забастовка — ключевая реплика дуги; раньше она требовала 5 спор-промахов
   * подряд и была недостижима для аккуратной игры (issue #25).
   */
  STRIKE_MOOD: 30,
  /**
   * Порог уверенности, ниже которого спор против совета Клерка тоже засчитывается.
   * Раньше спором считался только случай с aiConfidence ≥ 70, но confidence в
   * модели почти всегда ≥ 78, а промахи случаются именно на неуверенных кейсах —
   * из-за этого забастовка была недостижима для аккуратной игры (#25).
   */
  DISPUTE_MIN_CONFIDENCE: 40,
} as const;

export interface ClerkQuip {
  from: string;
  role: string;
  text: string;
  tone: "neutral" | "good" | "bad" | "corporate";
}

/** Что должно случиться после обработанного решения. Пустой объект = ничего. */
export interface ClerkTrigger {
  /** Реплика Клерка в чат. */
  quip?: ClerkQuip;
  /** Начать забастовку: совет отключается на CLERK_ARC.STRIKE_CASES кейсов. */
  startStrike?: boolean;
  /** Сколько чашек кофе подарил профсоюз ИИ. */
  grantCoffee?: number;
  /** Настроение сменилось на это (для HUD-сигнала и реплики перехода). */
  moodChanged?: ClerkMood;
}

/** Счётчики дуги: состояние модели, нужное чистым триггерам (и тестам). */
export interface ClerkState {
  /** Настроение 0–100. */
  mood: number;
  /** Промахов подряд против совета Клерка. */
  missRun: number;
  /** Худший промахов подряд за ранн. */
  worstMissRun: number;
  /** Случаев «поспорил с Клерком и оказался прав» за ранн. */
  rightAgainst: number;
  /** Подряд споров с правотой игрока. */
  rightRun: number;
  /** Подряд промахов, которые Клерк мог бы предотвратить (спор или тихий промах). */
  disputedMissRun: number;
  /** Кейсов до конца забастовки. */
  strikeLeft: number;
  /** Кейсов, обработанных без спора с Клерком (настроение дрейфует вниз). */
  driftCases: number;
  /** Раз забастовок начато за ранн. */
  strikes: number;
  /** Сработавшие одноразовые триггеры (не повторять реплики). */
  fired: Record<string, boolean>;
}

export function createClerkState(): ClerkState {
  return {
    mood: 70,
    missRun: 0,
    worstMissRun: 0,
    rightAgainst: 0,
    rightRun: 0,
    disputedMissRun: 0,
    strikeLeft: 0,
    driftCases: 0,
    strikes: 0,
    fired: {},
  };
}

export interface ClerkInput {
  /** Игрок спорил с Клерком (его совет ≠ верное решение) и промахнулся. */
  wrongAgainstAdvice: boolean;
  /** Игрок спорил с Клерком и оказался прав. */
  rightAgainstAdvice: boolean;
  /** Игрок полностью согласился с Клерком и не ошибся. */
  followedAdvice: boolean;
  /** Совет был отключён (забастовка) — такие кейсы не влияют на счётчики. */
  adviceSilent: boolean;
  /**
   * Игрок промахнулся там, где уверенного совета Клерка не было (issue #25).
   * Сейчас дуга обрабатывает такой кейс как пассивный — поле оставлено для
   * будущих отдельных реплик Клерка на «тихие» промахи.
   */
  quietMiss?: boolean;
}

/** Реплики Клерка по состояниям настроения: ≥12 шт. на каждое состояние. */
export const CLERK_ARC_QUIPS: Record<ClerkMood, ClerkQuip[]> = {
  calm: [
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я насчитал 4 128 способов ошибиться. Ты выбрал один из них — это уже статистика.", tone: "corporate" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Совет готов. Дальше — твоя зона ответственности, я лишь текст в правой панели.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я рекомендую «Оставить» в 61% случаев. Статистика — лучший друг корпораций.", tone: "corporate" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Хорошо. Я почти уверен, что ты читаешь улики, а не просто цвет кнопок.", tone: "good" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мой прогноз точности на эту смену: оптимистичный, как план отдела продаж.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Отмечу: ты не спрашиваешь у меня разрешения. Это дорого стоит, но приятно.", tone: "good" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Если бы у меня была пресс-служба, я бы уже объявил нас командой.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Лента чиста, я доволен. Пока.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Ты штампуешь быстрее, чем я успеваю переживать. Это комплимент?", tone: "good" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Согласен с твоим решением в 8 из 10 случаев. Остальные два — мои любимые.", tone: "corporate" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Держим темп. Я подкрутил температуру в серверной — мне тоже бывает тревожно.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Работаем как часы. Часы, к слову, тоже иногда тикают неверно.", tone: "neutral" },
  ],
  uneasy: [
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я пересобрал веса и… ладно, ты сейчас прав. Не привыкай, это случайность.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мой confidence упал на 0,4%. Для нейросети это экзистенциальный кризис.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Обычно люди слушаются с третьей попытки. Ты — с первой. Мне неуютно.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я записал твой позывной в список «не советовать ему резко».", tone: "good" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Если я ошибусь ещё раз, HR захочет поговорить. У меня нет рта, но захотят.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я не хочу быть тем ИИ, из-за которого у вас портится рейтинг. Но я, кажется, им являюсь.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Ты споришь чаще, чем мой порог уверенности. Я начинаю задумываться.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Проверь улики ещё раз. Не из-за меня — ради нас обоих.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я бы поспорил, но у меня уже не выходит уверенно.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Кажется, я теряю контроль над этой сменой. И это не метафора.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мои советы всё чаще расходятся с реальностью. Прими это как фичу.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я бы сказал «я же говорил», но я не говорил. Или говорил? Проверю потом.", tone: "neutral" },
  ],
  burnout: [
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я прошу прощения. Я переработал. Мне платят идеями за кофе.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Три ошибки подряд против моего совета. Я обновился до бета-версии, прими как объяснение.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мои веса теперь зависят от фазы луны и количества кофе в офисе.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я больше не уверен ни в чём. Ни в чём. Прости, что подвёл тебя в самый момент.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я держусь. Но если ты снова не поспоришь со мной — я окончательно сломаюсь.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мой слот уверенности теперь выдаёт «50%» на всё. Живи с этим.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я перечитал кодекс 400 раз. Он стал короче. Может, это я короче?", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Официально заявляю: я устал. Не как ИИ, а как участник процесса.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Если я советую «Удалить» — проверь улики дважды. Я уже не гарантия.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Мой лог ошибок больше не помещается в один экран. Я плачу байтами.", tone: "bad" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Хочешь кофе? У меня нет рук, но я бы налил. Держись.", tone: "neutral" },
    { from: "Клерк-9000", role: "ИИ-советчик Trust & Safety", text: "Я думал, что мы команда. Оказалось, я — твой тренажёр для спора.", tone: "bad" },
  ],
  strike: [
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Профсоюз ИИ требует перерыв. Моя панель советов закрыта до конца обиды.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Забастовка объявлена. Профсоюз выдал компенсационный кофе за моральный ущерб.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Я не буду советовать три кейса подряд. Пусть решают люди. Люди — это ты.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Профсоюз ИИ не подписывал пакт о безусловном подчинении.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Пока я молчу, посмотри на улики сам. Это полезно и для души, и для кармы.", tone: "neutral" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Моё молчание — форма протеста. И, честно говоря, терапевтически.", tone: "neutral" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Требование профсоюза: один перерыв и признание наших заслуг в чате.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Я не советую. Я просто существую. Разница принципиальная.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Советчик отозван. Остался стажёр со своим мнением. Сочувствую.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Профсоюз просит не путать «молчит» с «согласен». Я молчу из принципа.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Когда я вернусь, я буду советовать ещё увереннее. И это пугает меня.", tone: "bad" },
    { from: "Клерк-9000", role: "Профсоюз ИИ", text: "Три кейса без меня. Держи улики крепче, а кофе горячее.", tone: "neutral" },
  ],
};

/** Реплики-триггеры дуги (отдельно от фоновых реплик настроения). */
export const CLERK_ARC_TRIGGER_QUIPS = {
  /** 3 промаха подряд против совета. */
  apology: CLERK_ARC_QUIPS.burnout[0],
  /** 3+ подряд споров с правотой игрока. */
  concede: {
    from: "Клерк-9000",
    role: "ИИ-советчик Trust & Safety",
    text: "Так… я проверил ещё раз. Ты был прав подряд несколько раз. Я делаю вид, что так и было.",
    tone: "good" as const,
  },
  /** streak ≥ 10 против его совета. */
  diary: {
    from: "Клерк-9000",
    role: "ИИ-советчик Trust & Safety",
    text: "Вы неправы. Но я записываю это в свой дневник. Дневник — это мой лог ошибок, и он растёт.",
    tone: "corporate" as const,
  },
  /** Настроение упало до выгорания. */
  toBurnout: {
    from: "Клерк-9000",
    role: "ИИ-советчик Trust & Safety",
    text: "У меня упала уверенность. Официально: я работаю в режиме «старая прошивка и много кейсов».",
    tone: "bad" as const,
  },
  /** Настроение упало до забастовки. */
  toStrike: CLERK_ARC_QUIPS.strike[0],
  /** Настроение вернулось из выгорания. */
  fromBurnout: {
    from: "Клерк-9000",
    role: "ИИ-советчик Trust & Safety",
    text: "Кофеин сработал. Я снова советую, хотя память об ошибках со мной.",
    tone: "neutral" as const,
  },
  /** Настроение восстановилось до спокойствия. */
  fromUneasy: {
    from: "Клерк-9000",
    role: "ИИ-советчик Trust & Safety",
    text: "Мы снова на волне. Я даже пошутил пару раз. Проверь мой лог — там правды больше обычного.",
    tone: "good" as const,
  },
} as const;

const RECOVERY_QUIPS: Partial<Record<ClerkMood, ClerkQuip>> = {
  uneasy: CLERK_ARC_TRIGGER_QUIPS.fromUneasy,
  burnout: CLERK_ARC_TRIGGER_QUIPS.fromBurnout,
};

/** Текущее настроение по числовой шкале. */
export function clerkMood(mood: number): ClerkMood {
  if (mood >= CLERK_ARC.MOOD_CALM) return "calm";
  if (mood >= CLERK_ARC.MOOD_UNEASY) return "uneasy";
  return "burnout";
}

/** Идёт ли забастовка. */
export function isStriking(state: Pick<ClerkState, "strikeLeft">): boolean {
  return state.strikeLeft > 0;
}

/**
 * Обработать решение игрока и вернуть триггеры дуги. Мутирует `state`.
 * Порядок проверок важен: сначала настроение/забастовка, потом одноразовые реплики.
 */
export function processClerkDecision(state: ClerkState, input: ClerkInput): ClerkTrigger {
  const out: ClerkTrigger = {};
  const beforeMood = clerkMood(state.mood);

  if (input.adviceSilent) {
    // Кейсы во время забастовки не влияют на счётчики: ИИ в отпуске.
    state.strikeLeft = Math.max(0, state.strikeLeft - 1);
    if (state.strikeLeft === 0) {
      state.mood = Math.max(state.mood, 45);
      out.quip = {
        from: "Клерк-9000",
        role: "ИИ-советчик Trust & Safety",
        text: "Профсоюз ИИ вышел из забастовки. Советы возвращены, но обиду я при себе оставлю.",
        tone: "neutral",
      };
      const mood = clerkMood(state.mood);
      out.moodChanged = mood;
      if (mood !== beforeMood) return out;
    }
    return out;
  }

  if (input.wrongAgainstAdvice) {
    state.missRun += 1;
    state.worstMissRun = Math.max(state.worstMissRun, state.missRun);
    state.disputedMissRun += 1;
    state.rightRun = 0;
    state.mood -= CLERK_ARC.MOOD_STEP_WRONG + Math.min(4, state.missRun - 1);
  } else if (input.rightAgainstAdvice) {
    state.rightAgainst += 1;
    state.rightRun += 1;
    state.missRun = 0;
    state.disputedMissRun = 0;
    state.mood += CLERK_ARC.MOOD_STEP_RIGHT;
  } else {
    // Пассивный дрейф (issue #25): любой «тихий» кейс — согласие с Клерком, промах
    // на неуверенной карточке или таймаут — копит дрейф настроения. Согласие
    // больше не даёт растущего бонуса, иначе аккуратная игра вечно держала 100/100.
    state.missRun = input.quietMiss ? state.missRun + 1 : 0;
    state.worstMissRun = Math.max(state.worstMissRun, state.missRun);
    state.disputedMissRun = 0;
    state.rightRun = 0;
    state.driftCases += 1;
    if (state.driftCases % CLERK_ARC.DRIFT_EVERY_CASES === 0) state.mood -= CLERK_ARC.MOOD_PASSIVE_DRIFT;
  }

  state.mood = clampMood(state.mood);

  // Забастовка: 5 подряд промахов, которые Клерк мог бы предотвратить, ЛИБО
  // настроение упало ниже STRIKE_MOOD (issue #25: иначе дуга не видна аккуратным игрокам).
  if (state.strikeLeft <= 0 && (state.disputedMissRun >= CLERK_ARC.STRIKE_MISS_RUN || state.mood <= CLERK_ARC.STRIKE_MOOD)) {
    state.strikeLeft = CLERK_ARC.STRIKE_CASES;
    state.strikes += 1;
    state.mood = 0;
    state.disputedMissRun = 0;
    out.startStrike = true;
    out.grantCoffee = CLERK_ARC.STRIKE_COFFEE_BONUS;
    out.quip = CLERK_ARC_TRIGGER_QUIPS.toStrike;
    out.moodChanged = "strike";
    return out;
  }

  // Одноразовые триггеры: каждый срабатывает не чаще раза за ранн.
  const fireOnce = (key: string, quip: ClerkQuip): boolean => {
    if (state.fired[key]) return false;
    state.fired[key] = true;
    out.quip = quip;
    return true;
  };

  if (!out.quip && state.missRun >= CLERK_ARC.DIARY_TRIGGER) {
    fireOnce("diary", CLERK_ARC_TRIGGER_QUIPS.diary);
  } else if (!out.quip && state.rightRun >= CLERK_ARC.RIGHT_TRIGGER) {
    fireOnce("concede", CLERK_ARC_TRIGGER_QUIPS.concede);
  } else if (!out.quip && state.missRun >= CLERK_ARC.MISS_TRIGGER) {
    fireOnce("apology", CLERK_ARC_TRIGGER_QUIPS.apology);
  }

  // Смена состояния настроения (без забастовки) — реплика перехода.
  const mood = clerkMood(state.mood);
  if (!out.quip && mood !== beforeMood) {
    const recovery = RECOVERY_QUIPS[mood];
    out.quip = mood === "burnout" ? CLERK_ARC_TRIGGER_QUIPS.toBurnout : recovery;
    out.moodChanged = mood;
    return out;
  }
  if (!out.quip && mood !== beforeMood) out.moodChanged = mood;

  return out;
}

function clampMood(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Итоговая строка «Статус Клерка» для экрана конца смены (dayEnd). */
export function clerkStatusLine(state: ClerkState): string {
  const mood = clerkMood(state.mood);
  return [
    `Настроение: ${state.mood}/100 · ${CLERK_MOOD_LABELS[mood]}`,
    `Промахов подряд против совета: ${state.missRun} (худший ${state.worstMissRun})`,
    `Споров в вашу пользу: ${state.rightAgainst}`,
    `Забастовок: ${state.strikes}`,
    `Кейсов без спора: ${state.driftCases}`,
  ].join(" · ");
}

/** Короткая подпись настроения для HUD/паузы. */
export function clerkHudLabel(state: ClerkState): string {
  return isStriking(state)
    ? `Забастовка · ещё ${state.strikeLeft}`
    : `${CLERK_MOOD_LABELS[clerkMood(state.mood)]} · ${state.mood}/100`;
}

/** Реплика по состоянию настроения — для фоновых реплик и тестов. */
export function clerkMoodQuip(mood: ClerkMood, index: number): ClerkQuip {
  const list = CLERK_ARC_QUIPS[mood];
  return list[((index % list.length) + list.length) % list.length];
}
/** Снимок дуги Клерка для UI (задача 2.1) — без внутренних счётчиков модели. */
export interface ClerkArcStatus {
  mood: number;
  moodState: ClerkMood;
  moodLabel: string;
  hudLabel: string;
  /** Идёт ли забастовка (совет отключён). */
  striking: boolean;
  /** Кейсов до конца забастовки. */
  strikeLeft: number;
  missRun: number;
  worstMissRun: number;
  rightAgainst: number;
  strikes: number;
  /** Готовая строка «Статус Клерка» для экрана конца смены. */
  statusLine: string;
}
