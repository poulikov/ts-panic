/**
 * secrets.ts — ядро секретных комбо-вводов титульного экрана (задача 2.3).
 *
 * Машина состояний над последовательностью нажатий: каждая секция — это обычный
 * префиксный автомат, поэтому ввод надёжен (не зависит от порядка лишних нажатий
 * между символами) и легко тестируется без DOM.
 *
 * Секреты:
 *   K L E R K                          → «Клерк на грани»: советы врут чаще, очки ×1.2
 *   ↑ ↑ ↓ ↓ ← → ← → B A                → «Стажировка 1999»: ретро-палитра сцены
 *   10 кликов по логотипу               → «Режим директора»: автовсе «Одобрено»,
 *                                        выручка −5/сек, мемный gameover ≤30 с
 */

import type { SecretId, SecretState } from "./types";

/** Символы клавиш, которые участвуют в комбо (KeyboardEvent.code → короткий токен). */
export type SecretToken = string;

export interface SecretDef {
  id: SecretId;
  title: string;
  /** Нейтральная подсказка до разблокировки (секреты скрыты по критарию приёмки). */
  neutralHint: string;
  /** Подсказка после находки. */
  solvedHint: string;
  /** Последовательность для набора на клавиатуре (пустая = только клики по логотипу). */
  sequence: SecretToken[];
  /** Сколько кликов по логотипу нужно (0 = не требуется). */
  logoClicks: number;
}

export const SECRET_DEFS: SecretDef[] = [
  {
    id: "clerkUnstable",
    title: "Клерк на грани",
    neutralHint: "Введите имя нашего советчика. Полностью. Без опечаток.",
    solvedHint: "Клерк на грани: советы врут чаще, но очки ×1.2",
    sequence: ["KeyK", "KeyL", "KeyE", "KeyR", "KeyK"],
    logoClicks: 0,
  },
  {
    id: "retro1999",
    title: "Стажировка 1999",
    neutralHint: "Концовка старой arcade-инструкции. Начните сверху.",
    solvedHint: "Стажировка 1999: ретро-палитра сцены включена",
    sequence: ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"],
    logoClicks: 0,
  },
  {
    id: "directorMode",
    title: "Режим директора",
    neutralHint: "Логотип компании любит внимание.",
    solvedHint: "Режим директора: автовсе «Одобрено», выручка −5/сек",
    sequence: [],
    logoClicks: 10,
  },
];

/** Сколько кликов по логотипу даёт «Режим директора». */
export const LOGO_CLICKS_FOR_DIRECTOR = 10;

export function createSecretState(): SecretState {
  return { clerkUnstable: false, directorMode: false, retro1999: false };
}

/**
 * Префиксный автомат одной секции: `progress` — сколько символов уже совпало.
 * Промах по символу сбрасывает прогресс, но не «портит» ввод дальше.
 */
export class SecretCombo {
  private progress = 0;
  private done = false;
  logoClicks = 0;

  constructor(private readonly def: SecretDef) {}

  get isComplete(): boolean {
    return this.done;
  }

  /** Обработать нажатие клавиши; true — секция только что замкнулась. */
  /** Обработать нажатие; true — секция только что замкнулась. */
  press(code: SecretToken): boolean {
    const seq = this.def.sequence;
    if (!seq.length || this.done) return false;
    if (code === seq[this.progress]) {
      this.progress += 1;
      if (this.progress === seq.length) this.done = true;
      return this.done;
    }
    // Попадание в первый символ — начинаем заново, иначе полный сброс.
    this.progress = code === seq[0] ? 1 : 0;
    return false;
  }

  /** Клик по логотипу; true — порог кликов достигнут. */
  clickLogo(): boolean {
    if (!this.def.logoClicks || this.done) return false;
    this.logoClicks += 1;
    if (this.logoClicks === this.def.logoClicks) this.done = true;
    return this.done;
  }

  reset(): void {
    this.progress = 0;
    this.done = false;
    this.logoClicks = 0;
  }
}

export interface SecretEngine {
  feed(code: SecretToken): SecretId | null;
  clickLogo(): SecretId | null;
  isActive(id: SecretId): boolean;
  toggle(id: SecretId): SecretState;
  state(): SecretState;
  reset(): void;
}

/**
 * Движок секретов: держит по автомату на секцию и общий SecretState.
 * Секреты можно переключать выключателем — это нужно для тестов и «честного» ранна.
 */
export function createSecretEngine(onChange?: (state: SecretState) => void): SecretEngine {
  const state = createSecretState();
  const machines = new Map<SecretId, SecretCombo>(SECRET_DEFS.map((def) => [def.id, new SecretCombo(def)]));

  const notify = () => onChange?.({ ...state });

  return {
    feed(code) {
      for (const def of SECRET_DEFS) {
        const machine = machines.get(def.id)!;
        if (machine.isComplete) continue;
        if (machine.press(code)) {
          state[def.id] = true;
          notify();
          return def.id;
        }
      }
      return null;
    },
    clickLogo() {
      // Секции без логотипа (клавишные комбо) просто пропускаем.
      const def = SECRET_DEFS.find((d) => d.logoClicks > 0);
      if (!def) return null;
      const machine = machines.get(def.id)!;
      if (machine.isComplete) return null;
      if (machine.clickLogo()) {
        state[def.id] = true;
        notify();
        return def.id;
      }
      return null;
    },
    isActive(id) {
      return state[id];
    },
    toggle(id) {
      state[id] = !state[id];
      notify();
      return { ...state };
    },
    state() {
      return { ...state };
    },
    reset() {
      for (const machine of machines.values()) machine.reset();
      state.clerkUnstable = false;
      state.directorMode = false;
      state.retro1999 = false;
      notify();
    },
  };
}

/** Нейтральная подсказка (секрет ещё не найден) либо раскрывающая. */
export function secretHint(def: SecretDef, found: boolean): string {
  return found ? def.solvedHint : def.neutralHint;
}

/** Сколько кликов по логотипу осталось до «Режима директора» (для прогресс-подсказки). */
export function logoClicksRemaining(state: SecretState): number {
  return state.directorMode ? 0 : LOGO_CLICKS_FOR_DIRECTOR;
}

/** Сохранённые найденные секреты (индикатор «секрет открыт»). */
export function loadFoundSecrets(storage: { get: <T>(key: string, fallback: T) => T }): SecretId[] {
  const raw = storage.get<unknown>("foundSecrets", []);
  if (!Array.isArray(raw)) return [];
  const valid = new Set(SECRET_DEFS.map((d) => d.id));
  return raw.filter((id): id is SecretId => typeof id === "string" && valid.has(id as SecretId));
}

export function saveFoundSecrets(storage: { set: (key: string, value: unknown) => void }, found: SecretId[]): void {
  storage.set("foundSecrets", Array.from(new Set(found)));
}