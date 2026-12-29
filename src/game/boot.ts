import { QUALITY } from "./config";
import type { AudioSystem } from "./audio";
import { AudioSystem as SynthAudioSystem } from "./audio";
import { GameLoop } from "./engine";
import { TrustGameModel } from "./model";
import { OfficeScene } from "./scene";
import { storage } from "./storage";
import type { Decision, EndingId, GameEffect, GameMode, GameSnapshot, PactId, Phase, Telemetry, UpgradeId } from "./types";

let lastSelection: { mode: GameMode; pact: PactId } = { mode: "career", pact: "none" };

declare global {
  interface Window {
    __gameProbe?: () => { x: number; y: number; z: number };
    __GAME_READY__?: boolean;
    __tsPerf?: () => { fps: number; calls: number; triangles: number; gpuRenderer: string };
    __tsDebug?: {
      snapshot: () => GameSnapshot;
      telemetry: () => Telemetry;
      start: (seed?: number, mode?: GameMode, pact?: PactId) => void;
      advance: (seconds: number) => void;
      decide: (action: Decision) => void;
      solveCurrent: (correct?: boolean) => void;
      completeDay: () => void;
      chooseFirstUpgrade: () => void;
      scan: () => void;
      coffee: () => void;
      pause: () => void;
      resume: () => void;
      openManual: () => void;
      closeManual: () => void;
      render: () => void;
      chutes: () => Record<Decision, { x: number; y: number }>;
      /** Секретные комбо-вводы (задача 2.3): feed клавиши / клик по логотипу. */
      secret: (code: string) => string | null;
      logoClick: () => string | null;
    };
  }
}

export interface GameShellHooks {
  onState: (snapshot: GameSnapshot) => void;
  onTelemetry?: (telemetry: Telemetry) => void;
}

interface ActiveSession {
  model: TrustGameModel;
  scene: OfficeScene;
  audio: AudioSystem;
  dispose: () => void;
}

let session: ActiveSession | null = null;

function requireModel(): TrustGameModel | null {
  return session?.model ?? null;
}

export const gameActions = {
  start(nickname?: string, seed?: number, mode?: GameMode, pact?: PactId): void {
    if (nickname !== undefined) storage.set("nickname", nickname.slice(0, 24));
    if (mode) lastSelection.mode = mode;
    if (pact) lastSelection.pact = pact;
    session?.model.startRun(seed, lastSelection.mode, lastSelection.pact);
  },
  setSelection(mode: GameMode, pact: PactId): void {
    lastSelection = { mode, pact };
  },
  saveNickname(nickname: string): void {
    storage.set("nickname", nickname.slice(0, 24));
  },
  decide(action: Decision): void {
    session?.model.decide(action);
  },
  scan(): void {
    session?.model.scanContext();
  },
  coffee(): void {
    session?.model.useCoffee();
  },
  pause(): void {
    session?.model.pause(false);
  },
  resume(): void {
    session?.model.resume();
  },
  openManual(): void {
    session?.model.openManual();
  },
  closeManual(): void {
    session?.model.closeManual();
  },
  restart(): void {
    session?.model.startRun(undefined, lastSelection.mode, lastSelection.pact);
  },
  goTitle(): void {
    session?.model.goTitle();
  },
  chooseUpgrade(id: UpgradeId): void {
    session?.model.chooseUpgrade(id);
  },
  skipUpgrade(): void {
    session?.model.skipUpgrade();
  },
  /** Секретные комбо-вводы титульного экрана (задача 2.3). */
  feedSecret(code: string): string | null {
    return session?.model.feedSecret(code) ?? null;
  },
  /** Выбор финала на экране развилки (задача 3.2). */
  chooseEnding(choice: EndingId): void {
    session?.model.chooseEnding(choice);
  },
  /** Сжечь досье «Дела Клерка» (задача 3.3). */
  burnCase(): void {
    session?.model.burnCaseFile();
  },
  clickLogo(): string | null {
    return session?.model.clickLogo() ?? null;
  },
  toggleMute(): void {
    if (!session) return;
    const muted = session.audio.toggleMute();
    session.model.muted = muted;
    emitCurrentSnapshot();
  },
};

let emitCurrentSnapshot: () => void = () => undefined;

export function startGame(canvas: HTMLCanvasElement, hooks: GameShellHooks): void {
  stopGame();
  window.__GAME_READY__ = false;

  let scene: OfficeScene;
  try {
    scene = new OfficeScene(canvas, (action) => model.decide(action));
  } catch (error) {
    console.error("3D renderer initialization failed", error);
    throw error;
  }

  const audio = new SynthAudioSystem();
  const heldKeys = new Set<string>();
  let model: TrustGameModel;
  let lastPhase: Phase = "title";
  let telemetryAcc = 0;
  let musicAcc = 0;
  let degradeTimer = 0;
  const dtRef = { value: 0 };

  const syncPresentation = (snapshot: GameSnapshot) => {
    scene.syncState(snapshot.phase, snapshot.current, snapshot.day, snapshot.metrics, snapshot.activeEvent?.id ?? null);
    // Физическая комедия (1.3): счётчики решений за смену + телеметрия SLA/выручки.
    scene.syncComedy(snapshot.actionCounts.remove, snapshot.actionCounts.escalate);
    // Косметика офиса по должности (4.2): стены/кресло/кружка.
    scene.applyOfficeCosmetics(snapshot.rank.office);
    model.muted = audio.muted;
    if (snapshot.phase !== lastPhase) {
      if (snapshot.phase === "title" || snapshot.phase === "dayEnd" || snapshot.phase === "paused" || snapshot.phase === "manual") {
        audio.setMusicMode("menu");
      } else if (snapshot.phase === "playing") {
        audio.setMusicMode("game");
      } else {
        audio.setMusicMode("menu");
      }
      lastPhase = snapshot.phase;
    }
  };

  const handleEffect = (effect: GameEffect) => {
    const c = model.current;
    switch (effect.type) {
      case "start":
        scene.triggerEffectBurst("#53e6a5", 32);
        audio.dayEnd();
        break;
      case "decision":
        audio.stamp(effect.decision ?? "keep");
        scene.triggerDecision(effect.decision ?? "keep", true, c);
        break;
      case "wrong":
        audio.wrong(false);
        scene.triggerDecision(effect.decision ?? "keep", false, c, true);
        break;
      case "tutorialRetry":
        audio.wrong(true);
        scene.triggerDecision(effect.decision ?? "keep", false, c, false);
        break;
      case "scan":
        audio.scan();
        scene.triggerEffectBurst("#4dd6e5", 24);
        break;
      case "coffee":
        audio.coffee();
        scene.triggerEffectBurst("#ffc857", 38);
        break;
      case "event":
        audio.event();
        scene.triggerEffectBurst("#c58cff", 34);
        break;
      case "dayEnd":
        audio.dayEnd();
        scene.celebrate();
        break;
      case "victory":
        audio.victory();
        scene.celebrate();
        break;
      case "gameover":
        audio.gameOver();
        scene.triggerEffectBurst("#ff5f64", 55);
        break;
      case "tick":
        audio.tick();
        break;
      case "ui":
        audio.ui();
        break;
    }
  };

  model = new TrustGameModel({
    onState: () => {
      const snap = model.getSnapshot();
      syncPresentation(snap);
      hooks.onState(snap);
    },
    onEffect: handleEffect,
  });
  model.muted = audio.muted;

  emitCurrentSnapshot = () => {
    const snap = model.getSnapshot();
    syncPresentation(snap);
    hooks.onState(snap);
  };

  scene.syncState("title", null, 1, model.metrics, null);
  audio.setMusicMode("menu");

  const loop = new GameLoop({
    update: (dt) => {
      dtRef.value = dt;
      model.update(dt);
      const left = heldKeys.has("KeyA") || heldKeys.has("ArrowLeft");
      const right = heldKeys.has("KeyD") || heldKeys.has("ArrowRight");
      const forward = heldKeys.has("KeyW") || heldKeys.has("ArrowUp");
      const back = heldKeys.has("KeyS") || heldKeys.has("ArrowDown");
      const moveX = (right ? 1 : 0) - (left ? 1 : 0);
      const moveZ = (back ? 1 : 0) - (forward ? 1 : 0);
      scene.update(dt, model.phase === "playing" ? moveX : 0, model.phase === "playing" ? moveZ : 0);

      telemetryAcc += dt;
      if (telemetryAcc >= 0.08) {
        telemetryAcc = 0;
        hooks.onTelemetry?.(model.getTelemetry());
      }
      musicAcc += dt;
      if (musicAcc >= 0.25) {
        musicAcc = 0;
        const t = model.getTelemetry();
        audio.setIntensity(Math.max(0, Math.min(1, 1 - t.slaRatio * 1.3)));
      }
    },
    render: () => {
      scene.render();
      // Авто-деградация качества (QUALITY.DEGRADE_FPS): при долгом просадке fps комедийные
      // эффекты и плотность частиц отключаются, чтобы не ронять бюджет кадра.
      const stats = scene.getStats();
      if (stats.fps > 0 && stats.fps < QUALITY.DEGRADE_FPS) {
        degradeTimer += dtRef.value;
      } else {
        degradeTimer = 0;
      }
      scene.setLowQuality(degradeTimer >= 2);
      window.__GAME_READY__ = true;
    },
  });
  loop.start();

  const isTypingTarget = (target: EventTarget | null) =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "Escape" && isTypingTarget(e.target) && e.target instanceof HTMLElement) e.target.blur();
    if (isTypingTarget(e.target)) return;

    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter"].includes(e.code)) e.preventDefault();

    if (e.code === "KeyM" && !e.repeat) {
      gameActions.toggleMute();
      return;
    }

    if (model.phase === "manual") {
      if ((e.code === "Escape" || e.code === "KeyR") && !e.repeat) model.closeManual();
      return;
    }

    if (model.phase === "title") {
      // Секретные комбо-вводы (2.3) работают на титульном экране и не мешают
      // обычным хоткеям: Space/Enter по-прежнему стартуют смену.
      if (!e.repeat) {
        const secret = model.feedSecret(e.code);
        if (secret) return;
      }
      if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
        model.startRun(undefined, lastSelection.mode, lastSelection.pact);
      } else if (e.code === "KeyR" && !e.repeat) {
        model.openManual();
      }
      return;
    }

    if (model.phase === "paused") {
      if ((e.code === "Escape" || e.code === "KeyP" || e.code === "Space") && !e.repeat) model.resume();
      return;
    }

    if (model.phase === "dayEnd") {
      if (!e.repeat && (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3")) {
        const index = Number(e.code.slice(-1)) - 1;
        const choice = model.upgradeChoices[index];
        if (choice) model.chooseUpgrade(choice.id);
      } else if (!e.repeat && (e.code === "Space" || e.code === "Enter") && model.upgradeChoices.length === 0) {
        model.skipUpgrade();
      }
      return;
    }

    if (model.phase !== "playing") return;

    heldKeys.add(e.code);
    if (e.repeat) return;

    if (e.code === "Escape" || e.code === "KeyP") model.pause(false);
    else if (e.code === "KeyR") model.openManual();
    else if (e.code === "KeyA" || e.code === "ArrowLeft") model.decide("remove");
    else if (e.code === "KeyD" || e.code === "ArrowRight") model.decide("keep");
    else if (e.code === "KeyW" || e.code === "ArrowUp" || e.code === "Space") model.decide("escalate");
    else if (e.code === "KeyE") model.scanContext();
    else if (e.code === "KeyC") model.useCoffee();
  };

  const onKeyUp = (e: KeyboardEvent) => {
    heldKeys.delete(e.code);
  };

  const onWindowBlur = () => {
    heldKeys.clear();
    if (model.phase === "playing") model.pause(true);
  };

  const onVisibility = () => {
    if (document.visibilityState === "hidden") onWindowBlur();
  };

  const onResize = () => scene.resize();
  const onWindowPointerMove = (e: PointerEvent) => scene.setPointerFromWindow(e.clientX, e.clientY);

  window.addEventListener("keydown", onKeyDown, { capture: true });
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onWindowBlur);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onWindowPointerMove);

  window.__gameProbe = () => scene.getProbe();
  window.__tsPerf = () => scene.getStats();
  window.__tsDebug = {
    snapshot: () => model.getSnapshot(),
    telemetry: () => model.getTelemetry(),
    start: (seed?: number, mode?: GameMode, pact?: PactId) => model.startRun(seed ?? 4242, mode, pact),
    advance: (seconds: number) => {
      const steps = Math.ceil(seconds * 60);
      for (let i = 0; i < steps; i++) {
        model.update(1 / 60);
        scene.update(1 / 60, 0, 0);
      }
      scene.render();
      emitCurrentSnapshot();
    },
    decide: (action: Decision) => model.decide(action),
    solveCurrent: (correct = true) => {
      if (!model.current) return;
      const target = model.current.action;
      const chosen: Decision = correct ? target : target === "remove" ? "keep" : "remove";
      model.decide(chosen);
    },
    completeDay: () => {
      for (let guard = 0; guard < 120 && model.phase === "playing"; guard++) {
        if (model.current) {
          // Use scanner for hidden context to also exercise cooldown mechanics periodically.
          if (guard % 4 === 1) model.scanContext();
          model.decide(model.current.action);
        }
        for (let step = 0; step < 45 && model.phase === "playing"; step++) model.update(1 / 60);
        scene.update(0.5, 0, 0);
      }
      emitCurrentSnapshot();
    },
    chooseFirstUpgrade: () => {
      const choice = model.upgradeChoices[0];
      if (choice) model.chooseUpgrade(choice.id);
    },
    scan: () => model.scanContext(),
    coffee: () => model.useCoffee(),
    pause: () => model.pause(false),
    resume: () => model.resume(),
    openManual: () => model.openManual(),
    closeManual: () => model.closeManual(),
    render: () => scene.render(),
    chutes: () => scene.getChuteScreenPositions(),
    secret: (code: string) => model.feedSecret(code),
    logoClick: () => model.clickLogo(),
  };

  session = {
    model,
    scene,
    audio,
    dispose: () => {
      loop.stop();
      heldKeys.clear();
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onWindowPointerMove);
      audio.dispose();
      scene.dispose();
      emitCurrentSnapshot = () => undefined;
      delete window.__gameProbe;
      delete window.__tsDebug;
      delete window.__tsPerf;
      window.__GAME_READY__ = false;
    },
  };

  // Initial snapshot to hydrate React shell immediately.
  hooks.onState(model.getSnapshot());
}

export function stopGame(): void {
  session?.dispose();
  session = null;
}
