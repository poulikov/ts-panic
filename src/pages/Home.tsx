import { useCallback, useEffect, useRef, useState } from "react";
import { gameActions, startGame, stopGame } from "@/game/boot";
import { PACTS } from "@/game/rules";
import { storage } from "@/game/storage";
import type { Decision, GameMode, GameSnapshot, PactId, Telemetry } from "@/game/types";
import { useSubmitLeaderboard } from "@/hooks/useLeaderboard";
import { CaseCard } from "@/components/game/CaseCard";
import { CLERK_MOOD_ICONS } from "@/game/clerkArc";
import { GameIcon } from "@/components/game/GameIcons";
import { DayEndModal, EndScreen, LeaderboardModal, ManualModal, PauseModal, TitleScreen } from "@/components/game/Screens";
import { FinaleScreen } from "@/components/game/FinaleScreen";
import { ClerkCaseModal } from "@/components/game/ClerkCaseModal";
import type { EndingId } from "@/game/types";

const ACTION_META: Record<Decision, { icon: string; keyHint: string; swipe: string; cls: string }> = {
  remove: { icon: "Ban", keyHint: "A / ←", swipe: "свайп влево", cls: "decision-remove" },
  escalate: { icon: "ArrowUp", keyHint: "W / ↑", swipe: "свайп вверх", cls: "decision-escalate" },
  keep: { icon: "Check", keyHint: "D / →", swipe: "свайп вправо", cls: "decision-keep" },
};

function deltaLabel(key: string): string {
  return key === "safety" ? "Безоп." : key === "trust" ? "Довер." : "Выруч.";
}

function scanCostLabel(cost: number): string {
  return cost < 2 ? "−1,5 с SLA" : "−3,5 с SLA";
}

function readInitialMode(): GameMode {
  const m = storage.get<string>("lastMode", "career");
  return m === "endless" || m === "daily" || m === "season2" ? m : "career";
}

function readInitialPact(): PactId {
  const p = storage.get<string>("lastPact", "none");
  return PACTS.some((def) => def.id === p) ? (p as PactId) : "none";
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [nickname, setNickname] = useState(() => storage.get<string>("nickname", "Стажёр №404"));
  const [mode, setMode] = useState<GameMode>(readInitialMode);
  const [pact, setPact] = useState<PactId>(readInitialPact);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [submitErrorFlag, setSubmitErrorFlag] = useState(false);
  const [copied, setCopied] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);

  const slaFillRef = useRef<HTMLDivElement>(null);
  const slaTextRef = useRef<HTMLSpanElement>(null);
  const scanBtnRef = useRef<HTMLButtonElement>(null);
  const scanLabelRef = useRef<HTMLSpanElement>(null);
  const coffeeBtnRef = useRef<HTMLButtonElement>(null);
  const coffeeLabelRef = useRef<HTMLSpanElement>(null);
  const eventBarRef = useRef<HTMLDivElement>(null);
  const coffeeProgressRef = useRef<HTMLDivElement>(null);
  const leaderboardSubmit = useSubmitLeaderboard();

  useEffect(() => {
    setSubmittedId(null);
    setSubmitErrorFlag(false);
  }, [snap?.runId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onTelemetry = (t: Telemetry) => {
      if (slaFillRef.current) {
        slaFillRef.current.style.transform = `scaleX(${t.slaRatio.toFixed(4)})`;
        slaFillRef.current.dataset.low = t.slaRatio < 0.28 ? "1" : "0";
      }
      if (slaTextRef.current) {
        slaTextRef.current.textContent = t.phase === "playing" ? `${Math.ceil(t.slaLeft)}с` : "—";
      }
      if (scanBtnRef.current) {
        const cooling = t.scannerCooldown > 0.05;
        const currentRevealed = Boolean(window.__tsDebug?.snapshot().current?.contextRevealed);
        scanBtnRef.current.disabled = cooling || currentRevealed || t.phase !== "playing";
        scanBtnRef.current.dataset.cooldown = cooling ? "1" : "0";
      }
      if (scanLabelRef.current) {
        const cost = window.__tsDebug?.snapshot().scanSlaCost ?? 3.5;
        scanLabelRef.current.textContent =
          t.scannerCooldown > 0.05 ? `Перезарядка ${t.scannerCooldown.toFixed(1)}с` : scanCostLabel(cost);
      }
      if (coffeeBtnRef.current) {
        const left = Number(coffeeBtnRef.current.dataset.cups ?? "2");
        coffeeBtnRef.current.disabled = t.coffeeActive || left <= 0 || t.phase !== "playing";
        coffeeBtnRef.current.dataset.active = t.coffeeActive ? "1" : "0";
      }
      if (coffeeLabelRef.current) {
        coffeeLabelRef.current.textContent = t.coffeeActive ? `Замедление ${t.coffeeTimeLeft.toFixed(1)}с` : "Замедление SLA";
      }
      if (eventBarRef.current) {
        eventBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, t.eventRatio)).toFixed(4)})`;
      }
      if (coffeeProgressRef.current) {
        coffeeProgressRef.current.style.transform = `scaleX(${t.coffeeActive ? Math.min(1, t.coffeeTimeLeft / 7) : 0})`;
      }
    };

    try {
      startGame(canvas, { onState: setSnap, onTelemetry });
    } catch (error) {
      console.error(error);
    }
    return () => stopGame();
  }, []);

  useEffect(() => {
    setSubmittedId(null);
    setSubmitErrorFlag(false);
    setCopied(false);
  }, [snap?.runId]);

  useEffect(() => {
    if (!leaderboardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setLeaderboardOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leaderboardOpen]);

  const updateNickname = useCallback((value: string) => {
    setNickname(value);
    storage.set("nickname", value);
  }, []);

  useEffect(() => {
    gameActions.setSelection(mode, pact);
    storage.set("lastMode", mode);
    storage.set("lastPact", pact);
  }, [mode, pact]);

  const handleStart = useCallback(() => {
    const clean = nickname.trim() || "Стажёр №404";
    updateNickname(clean);
    setSubmittedId(null);
    gameActions.start(clean, undefined, mode, pact);
  }, [nickname, mode, pact, updateNickname]);

  const handleSubmitScore = async () => {
    if (!snap || !snap.endInfo || submittedId !== null) return;
    const clean = nickname.trim() || "Стажёр №404";
    updateNickname(clean);
    const accuracy = snap.totalDecisions ? Math.round((snap.correctCount / snap.totalDecisions) * 100) : 0;
    setSubmitErrorFlag(false);
    try {
      const id = await leaderboardSubmit.submit({
        nickname: clean,
        score: snap.score,
        day: snap.day,
        accuracy,
        rankTitle: snap.endInfo.rankTitle,
      });
      setSubmittedId(id);
    } catch {
      setSubmitErrorFlag(true);
    }
  };

  const handleCopy = async () => {
    if (!snap?.endInfo) return;
    const accuracy = snap.totalDecisions ? Math.round((snap.correctCount / snap.totalDecisions) * 100) : 0;
    const progress =
      snap.mode === "career"
        ? `день ${snap.day}/5`
        : snap.mode === "endless"
          ? `перегрузка ${snap.day}`
          : `Кейс дня ${snap.dailyKey}`;
    const text = `T&S PANIC (${snap.modeLabel}): «${snap.endInfo.rankTitle}» — счёт ${snap.score.toLocaleString("ru-RU")}, точность ${accuracy}%, ${progress}. Модерация в MegaCore — экстремальный спорт!`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const playingOverlay =
    snap?.phase === "playing" ||
    snap?.phase === "paused" ||
    snap?.phase === "manual";

  const retroActive = Boolean(snap?.secrets?.retro1999);

  return (
    <div
      id="game-root"
      className={`app-shell phase-${snap?.phase ?? "loading"} ${snap?.feedback && snap.feedback.kind === "bad" ? "has-danger-pulse" : ""} ${retroActive ? "retro-1999" : ""}`}
    >
      <canvas id="game-canvas" ref={canvasRef} aria-hidden="true" />
      <div className="vignette-overlay" aria-hidden="true" />

      {!snap && (
        <div className="boot-splash" role="status">
          <div className="boot-logo">T&amp;S PANIC</div>
          <span>Подключаем Клерка-9000 к кофемашине…</span>
        </div>
      )}

      {snap && playingOverlay && (
        <div id="ui-overlay" className="hud-shell">
          {/* Top HUD bar */}
          <header className="top-hud">
            <div className="top-brand-block">
              <div className="mini-logo"><span>T&amp;S</span> PANIC</div>
              <div className="day-pill">
                <span>{snap.mode === "career" ? `День ${snap.day}/5` : snap.mode === "endless" ? `Перегрузка ${snap.day}` : "Кейс дня"}</span>
                <strong>{snap.processed}/{snap.quota}</strong>
              </div>
            </div>

            <div className="metrics-bar" aria-label="Показатели платформы">
              <MetricBar label="Безопасность" shortLabel="Безоп." value={snap.metrics.safety} tone="safety" />
              <MetricBar label="Доверие" shortLabel="Довер." value={snap.metrics.trust} tone="trust" />
              <MetricBar label="Выручка" shortLabel="Выручка" value={snap.metrics.revenue} tone="revenue" />
              {/* Лояльность (4.4): скрыта до «пробуждения» — показываем заглушку. */}
              {snap.loyalty.awakened ? (
                <MetricBar label="Лояльность" shortLabel="Лояльн." value={snap.loyalty.value} tone="loyalty" />
              ) : (
                <div className="metric-block metric-loyalty" title="Отдел кадров ещё не раскрыл эту шкалу.">
                  <div className="metric-label">
                    <span className="metric-full-label">Лояльность</span>
                    <span className="metric-short-label">???</span>
                    <strong>—</strong>
                  </div>
                  <div className="metric-track">
                    <div className="metric-fill metric-fill-hidden" />
                  </div>
                </div>
              )}
            </div>

            <div className="top-actions">
              <div className="score-pill" title={`Лучший результат: ${snap.bestScore}. Общий множитель: серия ×${snap.multiplier}, пакт ×${snap.pactMultiplier}`}>
                <span>{snap.score.toLocaleString("ru-RU")}</span>
                <small className={snap.multiplier * snap.pactMultiplier > 1 ? "mult-hot" : ""}>×{Number((snap.multiplier * snap.pactMultiplier).toFixed(2))}</small>
              </div>
              <button type="button" className="btn btn-hud desktop-label-btn" onClick={gameActions.openManual} title="Кодекс правил (R)" aria-label="Открыть кодекс правил">
                <GameIcon name="BookOpen" size={19} />
                <span className="hide-compact">Кодекс</span>
              </button>
              <button type="button" className="btn btn-hud btn-icon-only desktop-sound-btn" onClick={gameActions.toggleMute} aria-label={snap.muted ? "Включить звук" : "Выключить звук"} title="Звук (M)">
                <GameIcon name={snap.muted ? "VolumeX" : "Volume2"} size={20} />
              </button>
              <button type="button" className="btn btn-hud btn-icon-only" onClick={snap.phase === "playing" ? gameActions.pause : gameActions.resume} aria-label={snap.phase === "playing" ? "Пауза" : "Продолжить"} title="Пауза (Esc)">
                <GameIcon name={snap.phase === "playing" ? "Pause" : "Play"} size={20} />
              </button>
            </div>
          </header>

          {/* Main 3-column work area */}
          <main className="game-workspace">
            <aside className="left-panel side-panel" aria-label="Правила текущей смены">
              <div className="panel-heading">
                <div>
                  <div className="eyebrow">Кодекс смены</div>
                  <h2>{snap.dayTitle}</h2>
                </div>
                <span className="panel-count">{snap.policyRules.length}</span>
              </div>
              <div className="policy-list">
                {snap.policyRules.map((rule) => (
                  <div key={rule.id} className={`policy-item policy-tone-${rule.tone}`}>
                    <span className="policy-icon"><GameIcon name={rule.icon} size={18} /></span>
                    <div>
                      <strong>{rule.title}</strong>
                      <p>{rule.shortRule}</p>
                    </div>
                  </div>
                ))}
              </div>
            </aside>

            <section className="center-stage" aria-label="Рабочий стол модератора">
              <div className="stage-status-stack">
                {snap.pact !== "none" && (
                  <div className={`pact-hud-banner ${snap.pactBroken ? "is-broken" : "is-active"}`} role="status">
                    <GameIcon name={snap.pactBroken ? "AlertTriangle" : (PACTS.find((p) => p.id === snap.pact)?.icon ?? "Scale")} size={16} />
                    <span>
                      <strong>Пакт «{PACTS.find((p) => p.id === snap.pact)?.title}»</strong>
                      {snap.pactBroken ? " — сгорел, играем без надбавки" : ` · ×${snap.pactMultiplier.toFixed(2).replace(/0$/, "")} к очкам`}
                    </span>
                  </div>
                )}
                {snap.tutorialTip && (
                  <div className="tutorial-banner" role="status">
                    <GameIcon name="Info" size={18} />
                    <span>{snap.tutorialTip}</span>
                  </div>
                )}
                {snap.activeEvent && (
                  <div className={`event-banner event-${snap.activeEvent.id}`} role="status">
                    <GameIcon name={snap.activeEvent.icon} size={20} />
                    <div className="event-copy">
                      <strong>{snap.activeEvent.shortTitle}</strong>
                      <span>{snap.activeEvent.description}</span>
                    </div>
                    <div className="event-progress-track" aria-hidden="true">
                      <div ref={eventBarRef} className="event-progress-fill" />
                    </div>
                  </div>
                )}
              </div>

              <div className="sla-row">
                <div className="sla-main">
                  <div className="sla-label">
                    <span>SLA: время до авто-решения ленты</span>
                    <span ref={slaTextRef} className="sla-time-text">—</span>
                  </div>
                  <div className="sla-track">
                    <div ref={slaFillRef} className="sla-fill" />
                  </div>
                </div>
                <div className="queue-preview" title="Следующие посты в конвейере">
                  <span className="queue-label">Очередь</span>
                  <div className="queue-avatars">
                    {snap.nextCases.map((next) => (
                      <span
                        key={next.uid}
                        className={`queue-avatar ${next.sponsor ? "queue-sponsor" : ""}`}
                        style={{ background: `hsl(${next.avatarHue} 58% 45%)` }}
                        title={`${next.authorName}: ${next.categoryLabel}`}
                      >
                        {next.initials}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact AI strip on mobile/tablet */}
              {snap.current && (
                <div className={`mobile-ai-strip ai-tone-${snap.current.aiAction} ${snap.activeEvent?.id === "ai_glitch" ? "ai-glitching" : ""} ${snap.clerk.striking ? "ai-clerk-striking" : ""}`}>
                  <span className="mobile-ai-badge"><GameIcon name={CLERK_MOOD_ICONS[snap.clerk.moodState]} size={17} /> Клерк-9000</span>
                  <strong>{snap.clerk.striking ? `ЗАБАСТОВКА (${snap.clerk.strikeLeft})` : snap.current.aiAction === "remove" ? "УДАЛИТЬ" : snap.current.aiAction === "keep" ? "ОСТАВИТЬ" : "ЭСКАЛИРОВАТЬ"}</strong>
                  <span className="ai-confidence-pill">{snap.current.aiConfidence}%</span>
                  {snap.activeEvent?.id === "ai_glitch" && <span className="ai-bad-tag">СБОЙ</span>}
                </div>
              )}

              <div className="case-card-slot">
                {snap.current ? (
                  <CaseCard
                    item={snap.current}
                    disabled={snap.phase !== "playing"}
                    stamp={snap.feedback && snap.feedback.id ? snap.feedback.stamp : null}
                    feedbackId={snap.feedback?.id}
                    onDecide={gameActions.decide}
                  />
                ) : (
                  <div className="empty-desk-card">Готовим следующую пачку отчётов…</div>
                )}
              </div>

              <div className={`feedback-slot feedback-${snap.feedback?.kind ?? "idle"}`} aria-live="polite">
                {snap.feedback ? (
                  <div className="feedback-content">
                    <div className="feedback-line">
                      <GameIcon name={snap.feedback.kind === "good" ? "Check" : snap.feedback.kind === "neutral" ? "ShieldPlus" : "AlertTriangle"} size={17} />
                      <strong>{snap.feedback.title}</strong>
                      <span className="delta-badges">
                        {(Object.entries(snap.feedback.deltas) as Array<[string, number]>).map(([key, val]) => (
                          <span key={key} className={`delta-badge ${val >= 0 ? "delta-pos" : "delta-neg"}`}>
                            {deltaLabel(key)} {val > 0 ? `+${val}` : val}
                          </span>
                        ))}
                      </span>
                    </div>
                    <p>{snap.feedback.detail}</p>
                  </div>
                ) : (
                  <div className="feedback-idle">
                    <GameIcon name="Hand" size={16} />
                    <span>Кликай по цветным станкам в 3D, свайпай карточку или жми кнопки · Кофе замедляет время</span>
                  </div>
                )}
              </div>

              <div className="tool-row">
                <button
                  ref={scanBtnRef}
                  type="button"
                  className="btn tool-btn tool-scan"
                  onClick={gameActions.scan}
                  disabled={Boolean(snap.current?.contextRevealed) || !snap.current || snap.phase !== "playing"}
                >
                  <GameIcon name="ScanSearch" size={19} />
                  <span className="tool-text">
                    <strong>{snap.current?.contextRevealed ? "Контекст открыт" : "Скан контекста"}</strong>
                    <small><kbd>E</kbd> · <span ref={scanLabelRef}>{scanCostLabel(snap.scanSlaCost)}</span></small>
                  </span>
                  <i className="tool-cooldown-line" aria-hidden="true" />
                </button>

                <button
                  ref={coffeeBtnRef}
                  type="button"
                  className="btn tool-btn tool-coffee"
                  data-cups={snap.coffeeLeft}
                  onClick={gameActions.coffee}
                  disabled={snap.coffeeLeft <= 0 || snap.phase !== "playing"}
                >
                  <GameIcon name="Coffee" size={19} />
                  <span className="tool-text">
                    <strong>Кофе ×{snap.coffeeLeft} <kbd>C</kbd></strong>
                    <small ref={coffeeLabelRef}>Замедление SLA</small>
                  </span>
                  <i className="coffee-active-line" ref={coffeeProgressRef} aria-hidden="true" />
                </button>
              </div>

              <div className="decision-row" aria-label="Решения модерации">
                {(["remove", "escalate", "keep"] as Decision[]).map((action) => {
                  const meta = ACTION_META[action];
                  return (
                    <button
                      key={action}
                      type="button"
                      className={`btn decision-btn ${meta.cls}`}
                      onClick={() => gameActions.decide(action)}
                      disabled={!snap.current || snap.phase !== "playing"}
                      aria-label={`${action === "remove" ? "Удалить" : action === "keep" ? "Оставить" : "Эскалировать"} пост`}
                    >
                      <span className="decision-icon"><GameIcon name={meta.icon} size={24} /></span>
                      <span className="decision-copy">
                        <strong>{action === "remove" ? "Удалить" : action === "keep" ? "Оставить" : "Эскалация"}</strong>
                        <small>{meta.keyHint} · {meta.swipe}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <aside className="right-panel side-panel" aria-label="Советчик ИИ и корпоративный чат">
              {snap.current && (
                <div className={`ai-card ai-tone-${snap.current.aiAction} ${snap.activeEvent?.id === "ai_glitch" ? "ai-glitching" : ""} ${snap.clerk.striking ? "ai-clerk-striking" : ""}`}>
                  <div className="ai-card-head">
                    <span className="ai-avatar"><GameIcon name={CLERK_MOOD_ICONS[snap.clerk.moodState]} size={22} /></span>
                    <div>
                      <strong>Клерк-9000</strong>
                      <span>{snap.activeEvent?.id === "ai_glitch" ? "Режим: бета-философия" : "ИИ-советчик Trust & Safety"}</span>
                    </div>
                    <span className="ai-confidence-pill">{snap.current.aiConfidence}%</span>
                  </div>
                  {snap.clerk.striking ? (
                    <div className="ai-verdict ai-verdict-strike">
                      <span>Совет отключён</span>
                      <strong>ЗАБАСТОВКА · ещё {snap.clerk.strikeLeft}</strong>
                    </div>
                  ) : (
                    <div className="ai-verdict">
                      <span>Рекомендация</span>
                      <strong>{snap.current.aiAction === "remove" ? "УДАЛИТЬ" : snap.current.aiAction === "keep" ? "ОСТАВИТЬ" : "ЭСКАЛИРОВАТЬ"}</strong>
                    </div>
                  )}
                  <p className="ai-reason">«{snap.current.aiReason}»</p>
                  {/* Дуга Клерка (2.1): настроение видно в бою без паузы. */}
                  <div className="clerk-mood-bar" title={`Настроение Клерка: ${snap.clerk.moodLabel}`}>
                    <div className="clerk-mood-head">
                      <span>Настроение Клерка</span>
                      <span className={`clerk-mood-state clerk-mood-${snap.clerk.moodState}`}>{snap.clerk.moodLabel} · {snap.clerk.mood}/100</span>
                    </div>
                    <div className="clerk-mood-track">
                      <i
                        className={`clerk-mood-fill clerk-mood-fill-${snap.clerk.moodState}`}
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, snap.clerk.mood / 100))})` }}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="chat-card">
                <div className="panel-heading compact-heading">
                  <div>
                    <div className="eyebrow">Live-лента офиса</div>
                    <h2>Корпоративный чат</h2>
                  </div>
                  <span className="online-dot" title="Канал активен" />
                </div>
                <div className="chat-list">
                  {[...snap.managerChat].reverse().slice(0, 3).map((msg) => (
                    <div key={msg.id} className={`chat-message chat-${msg.tone}`}>
                      <div className="chat-from">
                        <strong>{msg.from}</strong>
                        <span>{msg.role}</span>
                      </div>
                      <p>{msg.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              {snap.ownedUpgradeDetails.length > 0 && (
                <div className="perks-mini">
                  <div className="eyebrow">Твои апгрейды</div>
                  <div className="perks-mini-list">
                    {snap.ownedUpgradeDetails.map((u) => (
                      <span key={u.id} title={u.description}>
                        <GameIcon name={u.icon} size={14} /> {u.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </main>
        </div>
      )}

      {snap?.phase === "title" && (
        <TitleScreen
          snap={snap}
          nickname={nickname}
          mode={mode}
          pact={pact}
          onModeChange={(m) => {
            if (m === "season2" && !snap.season2Unlocked) return;
            setMode(m);
          }}
          onPactChange={setPact}
          onNicknameChange={updateNickname}
          onStart={handleStart}
          onManual={gameActions.openManual}
          onLeaderboard={() => setLeaderboardOpen(true)}
          onLogoClick={() => gameActions.clickLogo()}
          onOpenCase={() => setCaseOpen(true)}
        />
      )}

      {snap?.phase === "paused" && (
        <PauseModal
          snap={snap}
          onResume={gameActions.resume}
          onManual={gameActions.openManual}
          onRestart={gameActions.restart}
          onToggleMute={gameActions.toggleMute}
          onGoTitle={gameActions.goTitle}
          onOpenCase={() => setCaseOpen(true)}
        />
      )}

      {caseOpen && <ClerkCaseModal onClose={() => setCaseOpen(false)} onBurn={gameActions.burnCase} />}

      {snap?.phase === "finale" && <FinaleScreen snap={snap} onChoose={gameActions.chooseEnding} />}

      {snap?.phase === "manual" && <ManualModal snap={snap} onClose={gameActions.closeManual} />}

      {snap?.phase === "dayEnd" && (
        <DayEndModal snap={snap} onBuyUpgrade={gameActions.buyUpgrade} onQuickPick={gameActions.quickPickUpgrade} onSkipUpgrade={gameActions.skipUpgrade} />
      )}

      {snap && (snap.phase === "victory" || snap.phase === "gameover") && (
        <EndScreen
          snap={snap}
          nickname={nickname}
          onNicknameChange={updateNickname}
          onRestart={gameActions.restart}
          onGoTitle={gameActions.goTitle}
          onSubmitScore={() => void handleSubmitScore()}
          submitting={leaderboardSubmit.isPending}
          submitError={submitErrorFlag}
          submittedId={submittedId}
          onCopy={() => void handleCopy()}
          copied={copied}
        />
      )}

      {leaderboardOpen && <LeaderboardModal onClose={() => setLeaderboardOpen(false)} />}
    </div>
  );
}

function MetricBar({
  label,
  shortLabel,
  value,
  tone,
}: {
  label: string;
  shortLabel: string;
  value: number;
  tone: "safety" | "trust" | "revenue" | "loyalty";
}) {
  return (
    <div className={`metric-block metric-${tone} ${value <= 30 ? "metric-critical" : ""}`}>
      <div className="metric-label">
        <span className="metric-full-label">{label}</span>
        <span className="metric-short-label">{shortLabel}</span>
        <strong>{value}</strong>
      </div>
      <div className="metric-track">
        <div className="metric-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, value / 100))})` }} />
      </div>
    </div>
  );
}
