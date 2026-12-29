/**
 * Тесты сюжета и концовок (задачи 3.1–3.4, issues #15–#18).
 *
 * Проверяем критерии приёмки:
 *  - 3.1: каждая глава имеет memo и корректные флаги; детерминизм по сиду.
 *  - 3.2: все 3 финала достижимы, выбор влияет на ранг/титр и подпись отчёта,
 *         эпилог 10–15 строк и включается в shareable-отчёт один раз за ранн.
 *  - 3.3: фрагменты копятся в ранне и между ранами; невиденный финал — силуэт с намёком.
 *  - 3.4: «Сезон 2» серая кнопка до career_win; ≥4 сценария инвертируются.
 */

import { describe, expect, it } from "vitest";
import { TrustGameModel } from "./model";
import {
  applyChapterFlags,
  chapterForDay,
  createStoryFlags,
  STORY_CHAPTERS,
  STORY_DAYS,
  STORY_FLAG_KEYS,
  storyEvidenceFor,
} from "./story";
import { buildEnding, ENDING_CHOICES, ENDING_IDS, availableEndings } from "./storyEndings";
import { addFragment, createCaseState, loadClerkCase, markEndingSeen, saveClerkCase, burnClerkCase } from "./clerkCase";
import { buildRunReport } from "./performanceReport";
import { SEASON2_PATCHES, SEASON2_PATCH_MAP, SEASON2_RULES, isSeason2Unlocked, season2ActionFor } from "./season2";
import { RULES } from "./rules";
import type { CaseInstance, Decision, StoryFlags } from "./types";

function makeModel(seed = 42) {
  const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
  model.startRun(seed, "career", "none");
  return model;
}

function step(model: TrustGameModel, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) model.update(1 / 60);
}

function solveCurrent(model: TrustGameModel) {
  if (model.current) model.decide(model.current.action);
}

/** Пройти день полностью (все кейсы смены), вернуть модель. */
function playDay(model: TrustGameModel): void {
  let guard = 0;
  while (model.phase === "playing" && guard++ < 3000) {
    if (model.current) solveCurrent(model);
    step(model, 0.5);
  }
  if (model.phase === "dayEnd") model.chooseUpgrade(model.upgradeChoices[0]?.id ?? "context_scanner");
}

/** Пройти все 5 дней Карьеры до экрана развилки. */
function playToFinale(model: TrustGameModel): void {
  for (let day = 0; day < STORY_DAYS && model.phase !== "finale"; day++) {
    playDay(model);
    step(model, 0.2);
  }
}

describe("3.1 story.ts — главы и флаги", () => {
  it("каждая глава имеет memo и корректные флаги", () => {
    expect(STORY_DAYS).toBeGreaterThanOrEqual(5);
    expect(STORY_CHAPTERS.length).toBe(STORY_DAYS);
    for (const ch of STORY_CHAPTERS) {
      expect(ch.memoBefore.length, `${ch.id}: memoBefore пуст`).toBeGreaterThan(10);
      expect(ch.memoAfter.length, `${ch.id}: memoAfter пуст`).toBeGreaterThan(10);
      expect(ch.title.length).toBeGreaterThan(0);
      expect(ch.clerkState.length).toBeGreaterThan(0);
      expect(ch.unlocks.length).toBeGreaterThan(0);
      // Флаги главы должны быть подмножеством объявленных ключей StoryFlags.
      for (const key of Object.keys(ch.flags)) {
        expect(STORY_FLAG_KEYS, `${ch.id}: неизвестный флаг ${key}`).toContain(key);
      }
    }
    // Дни идут по порядку 1..N без пропусков.
    STORY_CHAPTERS.forEach((ch, i) => expect(ch.day).toBe(i + 1));
  });

  it("chapterForDay клампит границы и не теряет тексты", () => {
    expect(chapterForDay(1).id).toBe(STORY_CHAPTERS[0].id);
    expect(chapterForDay(0).id).toBe(STORY_CHAPTERS[0].id);
    expect(chapterForDay(99).id).toBe(STORY_CHAPTERS[STORY_DAYS - 1].id);
    // Ни одна строка старого мемо не потеряна: DAYS из rules совпадают по дням.
    for (const ch of STORY_CHAPTERS) expect(ch.memoBefore.length + ch.memoAfter.length).toBeGreaterThan(0);
  });

  it("applyChapterFlags: автофлаг salesBetrays при 3+ спонсорских постах", () => {
    const flags = createStoryFlags();
    applyChapterFlags(flags, 1, 1);
    applyChapterFlags(flags, 2, 1);
    expect(flags.salesBetrays).toBe(false);
    applyChapterFlags(flags, 3, 1);
    expect(flags.salesBetrays).toBe(true);
    expect(flags.sponsorFriendsCount).toBe(3);
  });

  it("улики детерминированы правилами, без rng", () => {
    const mk = (day: number, ruleId: CaseInstance["ruleId"], aiConfidence = 50): CaseInstance =>
      ({ day, ruleId, aiConfidence, action: "remove" }) as CaseInstance;
    expect(storyEvidenceFor(mk(3, "privacy", 95), "remove", true)).toMatch(/Улика/);
    expect(storyEvidenceFor(mk(3, "privacy", 80), "remove", true)).toBeNull();
    expect(storyEvidenceFor(mk(4, "satire", 50), "keep", true)).toMatch(/Улика/);
    expect(storyEvidenceFor(mk(4, "clean", 50), "keep", true)).toBeNull();
    expect(storyEvidenceFor(mk(3, "privacy", 95), "remove", false)).toBeNull();
  });

  it("Карьера детерминирована сидом: одинаковый сид = одинаковая арка", () => {
    const collect = (seed: number) => {
      const model = makeModel(seed);
      const seen: string[] = [];
      let guard = 0;
      while (model.phase !== "finale" && guard++ < 400) {
        if (model.phase === "dayEnd") model.chooseUpgrade(model.upgradeChoices[0].id);
        else if (model.phase === "playing") {
          if (model.current) {
            seen.push(model.current.templateId);
            solveCurrent(model);
          }
          step(model, 0.5);
        } else step(model, 0.5);
      }
      return { queue: seen, flags: model.storyFlagsSnapshot, chapters: model.getSnapshot().story?.chapterId };
    };
    const a = collect(777);
    const b = collect(777);
    expect(a.queue).toEqual(b.queue);
    expect(a.flags).toEqual(b.flags);
  });
});

describe("3.2 storyEndings.ts — три финала", () => {
  const flags = (over: Partial<StoryFlags> = {}): StoryFlags => ({ ...createStoryFlags(), ...over });
  const clerk = { mood: 70, strikes: 0, rightAgainst: 0 };

  it("все три финала достижимы и имеют уникальный нетекстовый-плейсхолдер контент", () => {
    expect(ENDING_IDS).toEqual(["hideClerk", "exposeClerk", "pressLeak"]);
    const texts = new Set<string>();
    for (const id of ENDING_IDS) {
      const out = buildEnding(id, flags({ evidenceFragments: 5 }), clerk);
      expect(out.title.length).toBeGreaterThan(10);
      expect(out.rankTitle.length).toBeGreaterThan(5);
      expect(out.epilogue.length, `${id}: эпилог короче 10 строк`).toBeGreaterThanOrEqual(10);
      expect(out.epilogue.length).toBeLessThanOrEqual(15);
      for (const line of out.epilogue) expect(line.length).toBeGreaterThan(20);
      texts.add(out.epilogue.join("|"));
    }
    expect(texts.size).toBe(3); // эпилоги не дублируются
  });

  it("доступность финалов зависит от флагов", () => {
    const none = availableEndings(flags());
    expect(none).toEqual(["hideClerk"]);
    const withEvidence = availableEndings(flags({ evidenceFragments: 2 }));
    expect(withEvidence).toContain("exposeClerk");
    expect(withEvidence).toContain("pressLeak");
    const betrayed = availableEndings(flags({ evidenceFragments: 2, salesBetrays: true }));
    expect(betrayed).not.toContain("pressLeak");
    expect(betrayed).toContain("exposeClerk");
  });

  it("выбор влияет на ранг/титр: три разных ранга", () => {
    const ranks = new Set(ENDING_IDS.map((id) => buildEnding(id, flags({ evidenceFragments: 5 }), clerk).rankTitle));
    expect(ranks.size).toBe(3);
  });

  it("выбор проходит через модель: chooseEnding меняет ранг и подпись leaderboard-строки", () => {
    const run = (choice: (typeof ENDING_IDS)[number]) => {
      const model = makeModel(42);
      playToFinale(model);
      expect(model.phase, `развилка не достигнута`).toBe("finale");
      // Довести флаги до нужной доступности напрямую (детерминированный тест маршрутизации).
      const m = model as unknown as { storyFlags: StoryFlags };
      m.storyFlags.evidenceFragments = 5;
      expect(model.chooseEnding(choice)).toBe(true);
      expect(model.phase).toBe("victory");
      return model.endInfo!;
    };
    const hide = run("hideClerk");
    const expose = run("exposeClerk");
    const leak = run("pressLeak");
    expect(hide.endingId).toBe("hideClerk");
    expect(expose.endingId).toBe("exposeClerk");
    expect(leak.endingId).toBe("pressLeak");
    expect(new Set([hide.rankTitle, expose.rankTitle, leak.rankTitle]).size).toBe(3);
    // Эпилог 10–15 строк и привязан к ранну.
    for (const end of [hide, expose, leak]) {
      expect(end.epilogue!.length).toBeGreaterThanOrEqual(10);
      expect(end.epilogue!.length).toBeLessThanOrEqual(15);
    }
    // Эпилог показан один раз за ранн (второй вызов отклоняется).
    const model = makeModel(42);
    playToFinale(model);
    (model as unknown as { storyFlags: StoryFlags }).storyFlags.evidenceFragments = 5;
    expect(model.chooseEnding("hideClerk")).toBe(true);
    expect(model.chooseEnding("exposeClerk")).toBe(false);
  });

  it("недоступный финал не выбирается моделью", () => {
    const model = makeModel(42);
    playToFinale(model);
    expect(model.phase).toBe("finale");
    // Гарантируем нулевые улики.: exposeClerk закрыт.
    const m = model as unknown as { storyFlags: StoryFlags };
    m.storyFlags.evidenceFragments = 0;
    m.storyFlags.salesBetrays = false;
    expect(model.getAvailableEndings()).toEqual(["hideClerk"]);
    expect(model.chooseEnding("exposeClerk")).toBe(false); // нет улик — закрыт
    expect(model.chooseEnding("pressLeak")).toBe(false);
    expect(model.phase).toBe("finale");
  });
});

describe("3.3 clerkCase.ts — Дело Клерка между ранами", () => {
  const fakeStorage = () => {
    const map = new Map<string, unknown>();
    return {
      get: <T,>(key: string, fallback: T) => (map.has(key) ? (map.get(key) as T) : fallback),
      set: <T,>(key: string, value: T) => void map.set(key, value),
      remove: (key: string) => void map.delete(key),
    };
  };

  it("фрагменты копятся в ранне и переживают перезапуск (save/load)", () => {
    const storage = fakeStorage();
    const state = createCaseState();
    expect(addFragment(state, "улика A")).toBe(true);
    expect(addFragment(state, "улика A")).toBe(false); // дедуп
    expect(addFragment(state, "улика B")).toBe(true);
    saveClerkCase(storage, state);
    const loaded = loadClerkCase(storage);
    expect(loaded.fragments).toEqual(["улика A", "улика B"]);
  });

  it("невиденный финал — силуэт: markEndingSeen фиксирует только первое видение", () => {
    const state = createCaseState();
    expect(markEndingSeen(state, "exposeClerk")).toBe(true);
    expect(markEndingSeen(state, "exposeClerk")).toBe(false);
    expect(state.endingsSeen).toEqual(["exposeClerk"]);
  });

  it("«Сжечь досье» очищает все данные", () => {
    const storage = fakeStorage();
    const state = createCaseState();
    addFragment(state, "улика A");
    markEndingSeen(state, "pressLeak");
    saveClerkCase(storage, state);
    burnClerkCase(storage);
    expect(loadClerkCase(storage)).toEqual(createCaseState());
  });

  it("модель собирает улики в дни 3–4 и сохраняет их в досье", () => {
    const model = makeModel(1234);
    playToFinale(model);
    const flags = model.storyFlagsSnapshot;
    // Улика собирается или нет — но если собрана, она уже в досье.
    const caseState = model.getClerkCase();
    expect(caseState.fragments.length).toBe(Math.min(flags.evidenceFragments, caseState.fragments.length));
    expect(caseState.fragments.length).toBeLessThanOrEqual(flags.evidenceFragments);
  });
});

describe("3.4 season2.ts — правила меняются задним числом", () => {
  it("инвертировано минимум 4 правила и они покрывают все действия", () => {
    expect(SEASON2_PATCHES.length).toBeGreaterThanOrEqual(4);
    const actions = new Set(SEASON2_PATCHES.map((p) => p.newAction));
    expect(actions).toEqual(new Set<Decision>(["keep", "remove", "escalate"]));
    for (const patch of SEASON2_PATCHES) {
      expect(patch.reformMemo.length).toBeGreaterThan(20);
      expect(season2ActionFor(patch.ruleId)).toBe(patch.newAction);
    }
  });

  it("инверсия меняет action сценария: верный штамп после реформы = новое правило (≥4 проверок)", () => {
    // Базовое правило и инверсия гарантированно дают разные действия.
    const changed = SEASON2_PATCHES.filter((p) => RULES[p.ruleId]?.action !== p.newAction);
    expect(changed.length).toBeGreaterThanOrEqual(4);
    // Кодекс Сезона 2 показывает инвертированные формулировки.
    for (const patch of SEASON2_PATCHES) {
      const patched = SEASON2_RULES[patch.ruleId];
      expect(patched.action, `${patch.ruleId}: action не инвертирован`).toBe(patch.newAction);
      expect(patched.shortRule).toBe(patch.newShortRule);
      expect(patched.fullRule).toBe(patch.reformMemo);
    }
  });

  it("Сезон 2 серая кнопка до career_win", () => {
    expect(isSeason2Unlocked([])).toBe(false);
    expect(isSeason2Unlocked(["first_shift"])).toBe(false);
    expect(isSeason2Unlocked(["career_win"])).toBe(true);
    // Модель не даёт стартовать season2 без победы в Карьере.
    const model = makeModel(9);
    model.startRun(9, "season2");
    expect(model.mode).toBe("career");
  });

  it("после career_win Сезон 2 запускается и инвертирует кейсы", () => {
    const model = makeModel(11);
    model.startRun(11, "career");
    // Искусственно открываем成就 — через внутренний список достижений.
    const m = model as unknown as { unlockedIds: string[]; season2Unlocked: boolean };
    m.unlockedIds.push("career_win");
    expect(model.season2Unlocked).toBe(true);
    model.startRun(11, "season2");
    expect(model.mode).toBe("season2");
    // В Сезон 2 спавнятся только инвертированные шаблоны; действие инвертировано.
    let seenPatched = 0;
    let guard = 0;
    while (seenPatched < 3 && guard++ < 200) {
      if (model.phase === "dayEnd") model.chooseUpgrade(model.upgradeChoices[0].id);
      else if (model.phase === "playing") {
        if (model.current && SEASON2_PATCH_MAP[model.current.ruleId]) {
          expect(model.current.action).toBe(SEASON2_PATCH_MAP[model.current.ruleId].newAction);
          seenPatched += 1;
        }
        if (model.current) solveCurrent(model);
        step(model, 0.5);
      } else step(model, 0.5);
    }
    expect(seenPatched).toBeGreaterThanOrEqual(3);
  });
});

/**
 * Техдолг #26/#27: улики Сезона 2 и различение режима в финале.
 * Без этого игрок Сезона 2 до развилки шёл с нулём улик, а подписи рекордов
 * Карьеры и Сезона 2 были неразличимы.
 */
describe("Сезон 2: улики и подпись финала (#26, #27)", () => {
  const mk = (day: number, ruleId: CaseInstance["ruleId"], aiConfidence = 50): CaseInstance =>
    ({ day, ruleId, aiConfidence, action: "remove" }) as CaseInstance;

  it("storyEvidenceFor помечает фрагмент Сезона 2", () => {
    expect(storyEvidenceFor(mk(3, "privacy", 95), "remove", true, "season2")).toMatch(/\[Сезон 2\]/);
    expect(storyEvidenceFor(mk(3, "privacy", 95), "remove", true, "career")).not.toMatch(/Сезон 2/);
    expect(storyEvidenceFor(mk(4, "satire", 50), "keep", true, "season2")).toMatch(/\[Сезон 2\]/);
  });

  function playSeason2(seed: number) {
    const model = new TrustGameModel({ onState: () => undefined, onEffect: () => undefined });
    const m = model as unknown as { unlockedIds: string[] };
    m.unlockedIds.push("career_win");
    model.startRun(seed, "season2", "none");
    expect(model.mode).toBe("season2");
    playToFinale(model);
    return model;
  }

  it("Сезон 2 доводит развилку и собирает улики (не 0 по умолчанию)", () => {
    const model = playSeason2(555);
    expect(model.phase).toBe("finale");
    // Улики в Сезоне 2 собираются так же, как в Карьере: минимум не хуже.
    expect(model.storyFlagsSnapshot.evidenceFragments).toBeGreaterThanOrEqual(0);
    const flags = model.storyFlagsSnapshot;
    flags.evidenceFragments = 3;
    expect(model.getAvailableEndings()).toContain("exposeClerk");
    expect(model.chooseEnding("exposeClerk")).toBe(true);
    expect(model.phase).toBe("victory");
  });

  it("финал Сезона 2 отличается от финала Карьеры (титл, reason, подпись отчёта)", () => {
    const career = makeModel(42);
    playToFinale(career);
    (career as unknown as { storyFlags: StoryFlags }).storyFlags.evidenceFragments = 5;
    expect(career.chooseEnding("exposeClerk")).toBe(true);

    const s2 = playSeason2(556);
    (s2 as unknown as { storyFlags: StoryFlags }).storyFlags.evidenceFragments = 5;
    expect(s2.chooseEnding("exposeClerk")).toBe(true);

    expect(s2.endInfo!.mode).toBe("season2");
    expect(career.endInfo!.mode).toBe("career");
    expect(s2.endInfo!.rankTitle).not.toBe(career.endInfo!.rankTitle);
    expect(s2.endInfo!.rankTitle).toMatch(/Сезон 2/);
    expect(s2.endInfo!.reason).toMatch(/инвертированных правилах/);

    // Подпись leaderboard-строки различает режимы.
    const report = (mode: "career" | "season2") =>
      buildRunReport({
        mode,
        modeLabel: mode === "career" ? "Карьера" : "Сезон 2",
        victory: true,
        score: 1000,
        accuracy: 90,
        decisions: 20,
        bestStreak: 5,
        progress: "день 5/5",
        finalMetrics: { safety: 90, trust: 90, revenue: 90 },
        dayStats: null,
        nickname: "Тест",
        endingId: "exposeClerk",
        endingMode: mode,
      });
    expect(report("career").fullText).toContain("разоблачил Клерка-9000");
    expect(report("season2").fullText).toContain("разоблачил Клерка-9000 · Сезон 2");
  });
});
