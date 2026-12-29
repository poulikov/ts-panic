import { useState } from "react";
import type { GameMode, GameSnapshot, PactId, SecretId, UpgradeId } from "@/game/types";
import { ACTION_LABELS } from "@/game/types";
import { ACHIEVEMENTS, MODE_DEFS, PACTS, RULE_LIST } from "@/game/rules";
import { storage } from "@/game/storage";
import { IS_STATIC_PAGES } from "@/lib/runtimeMode";
import { GameIcon } from "./GameIcons";
import { LeaderboardPanel } from "./LeaderboardPanel";
import { FiringLetterCard } from "./FiringLetterCard";
import { PerformanceReport } from "./PerformanceReport";
import { PostVisual } from "./PostVisual";
import { SECRET_DEFS, secretHint } from "@/game/secrets";

const DEFAULT_NICKNAME = storage.get<string>("nickname", "Стажёр №404");

export function NicknameInput({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <label className={`nickname-field ${compact ? "nickname-compact" : ""}`}>
      <span>Позывной в таблице MegaCore</span>
      <input
        type="text"
        value={value}
        maxLength={20}
        onChange={(e) => onChange(e.target.value)}
        placeholder={DEFAULT_NICKNAME}
        autoComplete="off"
        aria-label="Позывной для таблицы рекордов"
      />
    </label>
  );
}

export function TitleScreen({
  snap,
  nickname,
  mode,
  pact,
  onModeChange,
  onPactChange,
  onNicknameChange,
  onStart,
  onManual,
  onLeaderboard,
  onLogoClick,
  onOpenCase,
}: {
  snap: GameSnapshot;
  nickname: string;
  mode: GameMode;
  pact: PactId;
  onModeChange: (m: GameMode) => void;
  onPactChange: (p: PactId) => void;
  onNicknameChange: (v: string) => void;
  onStart: () => void;
  onManual: () => void;
  onLeaderboard: () => void;
  onLogoClick: () => void;
  onOpenCase?: () => void;
}) {
  const selectedPact = PACTS.find((p) => p.id === pact) ?? PACTS[0];
  const leadText =
    mode === "career"
      ? "Пять смен на фабрике контента. Штампуй посты, лови ИИ на вранье и удержи Безопасность, Доверие и Выручку до отчёта инвесторам."
      : mode === "endless"
        ? "Сразу 7 правил, без обучения. Каждая перегрузка короче по SLA и хитрее Клерком-9000. Сколько уровней выживешь?"
        : mode === "season2"
          ? "Кодекс переписан задним числом: часть правил инвертирована «реформой». То же кодирование, но все с ногами тапком вверх дном."
          : "18 одинаковых для всех игроков кейсов на сегодня. Скан стоит времени — докажи друзьям, что твоя интуиция лучше ихней.";
  return (
    <section className="screen-overlay title-screen" aria-label="Главное меню">
      <div className="title-panel">
        <div className="corporate-ribbon">MEGACORE · ДЕПАРТАМЕНТ ДОВЕРИЯ И БЕЗОПАСНОСТИ</div>
        <button type="button" className="brand-lockup" aria-label="Логотип компании (тихо, но помнит клики)" onClick={onLogoClick}>
          <span className="brand-ts">T&amp;S</span>
          <span className="brand-panic">PANIC</span>
          <span className="brand-bang">!</span>
        </button>
        <h1 className="title-subhead">Бан за баном</h1>
        <p className="title-lead">{leadText}</p>

        <div className="mode-grid" role="group" aria-label="Режим игры">
          {(Object.keys(MODE_DEFS) as GameMode[]).map((m) => {
            const def = MODE_DEFS[m];
            return (
              <button
                key={m}
                type="button"
                className={`mode-card ${mode === m ? "is-selected" : ""}`}
                aria-pressed={mode === m}
                onClick={() => onModeChange(m)}
              >
                <GameIcon name={def.icon} size={18} />
                <strong>{def.shortTitle}</strong>
                <span>
                  {m === "career"
                    ? "5 смен + обучение"
                    : m === "endless"
                      ? "Хардкор без дна"
                      : m === "season2"
                        ? "Правила наизнанку"
                        : "Общий сид на дату"}
                </span>
                {m === "season2" && !snap.season2Unlocked && (
                  <span className="mode-card-lock" aria-label="Заблокировано: пройди Карьеру до конца">
                    <GameIcon name="Lock" size={12} /> после Карьеры
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pact-box">
          <div className="pact-box-head">
            <span>Пакт с отделом <small>· необязательно, множитель очков</small></span>
            <strong>×{selectedPact.multiplier === 1 ? "1.0" : selectedPact.multiplier.toFixed(1)}</strong>
          </div>
          <div className="pact-grid" role="group" aria-label="Пакт отдела">
            {PACTS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pact-chip ${pact === p.id ? "is-selected" : ""}`}
                aria-pressed={pact === p.id}
                onClick={() => onPactChange(p.id)}
              >
                <GameIcon name={p.icon} size={15} />
                <span>{p.shortTitle}</span>
              </button>
            ))}
          </div>
          <p className="pact-desc">{selectedPact.description}</p>
        </div>

        <div className="title-controls-grid">
          <div className="control-preview preview-red">
            <GameIcon name="Ban" size={20} />
            <div>
              <strong>Удалить</strong>
              <span>A / ← · свайп влево</span>
            </div>
          </div>
          <div className="control-preview preview-amber">
            <GameIcon name="ArrowUp" size={20} />
            <div>
              <strong>Эскалация</strong>
              <span>W / ↑ · свайп вверх</span>
            </div>
          </div>
          <div className="control-preview preview-green">
            <GameIcon name="Check" size={20} />
            <div>
              <strong>Оставить</strong>
              <span>D / → · свайп вправо</span>
            </div>
          </div>
        </div>

        <NicknameInput value={nickname} onChange={onNicknameChange} />

        <button type="button" className="btn btn-primary btn-hero" onClick={onStart} autoFocus>
          <GameIcon name="Play" size={22} />
          Заступить на смену
          <kbd>Space</kbd>
        </button>

        <div className="title-secondary-row">
          <button type="button" className="btn btn-secondary" onClick={onManual}>
            <GameIcon name="BookOpen" size={18} />
            Кодекс правил
          </button>
          {onOpenCase && (
            <button type="button" className="btn btn-secondary" onClick={onOpenCase}>
              <GameIcon name="Search" size={18} />
              Дело Клерка
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onLeaderboard}>
            <GameIcon name="Trophy" size={18} />
            Таблица рекордов
          </button>
        </div>

        <SecretBadges found={snap.secretsFound} />

        {/* Профиль сотрудника (4.1): должность + прогресс до следующей. */}
        <div className="profile-panel" aria-label="Профиль сотрудника">
          <div className="profile-head">
            <strong>{snap.profile.rankTitle}</strong>
            <span>
              {snap.profile.nextTitle
                ? `${snap.profile.xp} XP · до «${snap.profile.nextTitle}» ${snap.profile.xpToNext} XP`
                : `${snap.profile.xp} XP · максимальная должность`}
            </span>
          </div>
          <div className="profile-track" role="progressbar" aria-valuenow={Math.round(snap.profile.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <i className="profile-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, snap.profile.progress))})` }} />
          </div>
          <div className="profile-stats">
            <span title={snap.lastBuild.length ? snap.lastBuild.join(", ") : "Узлы покупаются за очки повышений на экране между сменами."}>
              Прошлый билд: <b>{snap.lastBuild.length || 0} узлов</b>
            </span>
            <span>Ранов: <b>{snap.profile.stats.runsCompleted}</b></span>
            <span>Точность: <b>{snap.profile.stats.decisions ? Math.round((snap.profile.stats.correctDecisions / snap.profile.stats.decisions) * 100) : 0}%</b></span>
            <span>Аномалий: <b>{snap.profile.stats.anomaliesFound}</b></span>
            <span>Финалов видено: <b>{snap.profile.seenEndings.length}/3</b></span>
          </div>
        </div>

        <div className="title-footer-meta">
          <span>Лучший счёт: <strong>{snap.bestScore.toLocaleString("ru-RU")}</strong></span>
          <span title="Сохраняются в этом браузере. Список — в Кодексе правил.">Награды: <strong>{snap.achievements.length}/{ACHIEVEMENTS.length}</strong></span>
        </div>
      </div>

      <aside className="title-side-art" aria-hidden="true">
        <div className="floating-case-preview">
          <div className="preview-paper-head">
            <span>ВХОДЯЩИЙ КЕЙС №0001</span>
            <span className="live-dot">LIVE</span>
          </div>
          <PostVisual ruleId="clean" hue={155} sponsor={false} />
          <p>«Мой кот лёг на клавиатуру и назначил сам себя вице-президентом ленты. Повышать?»</p>
          <div className="preview-fake-stamp">НЕ БАНИТЬ КОТА</div>
        </div>
        <div className="sticky-note yellow-note">
          <strong>Памятка от Клерка-9000</strong>
          <span>«Если сомневаюсь — нажимай „Оставить“. Или „Удалить“. Нажми наверх!»</span>
        </div>
        <div className="sticky-note green-note">
          <strong>Мы против цензуры*</strong>
          <span>*Кроме цензуры рекламодателя. Продажи благодарят.</span>
        </div>
      </aside>
    </section>
  );
}

/**
 * Индикатор «секрет открыт» (задача 2.3): до разблокировки показываем только
 * нейтральную подсказку, после находки — раскрывающую.
 */
export function SecretBadges({ found }: { found: SecretId[] }) {
  const anyFound = found.length > 0;
  return (
    <div className={`secret-badges ${anyFound ? "is-open" : ""}`} aria-label="Секреты">
      {SECRET_DEFS.map((def) => {
        const open = found.includes(def.id);
        return (
          <span
            key={def.id}
            className={`secret-badge ${open ? "is-open" : ""}`}
            title={secretHint(def, open)}
          >
            <GameIcon name={open ? "Sparkles" : "Lock"} size={13} />
            {open ? def.title : "???"}
          </span>
        );
      })}
      {anyFound && <span className="secret-badge-hint">Секреты сохраняются в этом браузере</span>}
    </div>
  );
}

/** Какие секреты активны прямо сейчас (пауза, задача 2.3). */
export function ActiveSecrets({ secrets }: { secrets: GameSnapshot["secrets"] }) {
  const active = SECRET_DEFS.filter((def) => secrets[def.id]);
  if (!active.length) return null;
  return (
    <div className="pause-secrets" aria-label="Активные секреты">
      {active.map((def) => (
        <span key={def.id} className="pause-secret-chip">
          <GameIcon name="Sparkles" size={13} /> {def.title}
        </span>
      ))}
    </div>
  );
}

export function PauseModal({
  snap,
  onResume,
  onManual,
  onRestart,
  onToggleMute,
  onGoTitle,
  onOpenCase,
}: {
  snap: GameSnapshot;
  onResume: () => void;
  onManual: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onGoTitle: () => void;
  onOpenCase?: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-card modal-small" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <div className="modal-header">
          <div>
            <div className="eyebrow">Корпоративный тайм-аут</div>
            <h2 id="pause-title">Смена на паузе</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon-only" onClick={onResume} aria-label="Закрыть паузу">
            <GameIcon name="X" size={22} />
          </button>
        </div>
        <p className="modal-copy">
          {snap.pausedByBlur
            ? "Окно потеряло фокус, поэтому таймеры остановлены — никто не проиграет из-за уведомления от жены или начальника."
            : "Конвейер подождёт. SLA и события не двигаются, пока ты пьёшь чай."}
        </p>
        <div className="pause-summary">
          <span>{snap.mode === "career" ? `День ${snap.day}` : snap.mode === "endless" ? `Перегрузка ${snap.day}` : "Кейс дня"} · {snap.processed}/{snap.quota} кейсов</span>
          <span>{snap.score.toLocaleString("ru-RU")} очков</span>
        </div>
        <ActiveSecrets secrets={snap.secrets} />
        <div className="modal-actions-stack">
          <button type="button" className="btn btn-primary" onClick={onResume} autoFocus>
            <GameIcon name="Play" size={19} />
            Продолжить смену <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onManual}>
            <GameIcon name="BookOpen" size={18} />
            Открыть кодекс правил
          </button>
          {onOpenCase && (
            <button type="button" className="btn btn-secondary" onClick={onOpenCase}>
              <GameIcon name="Search" size={18} />
              Дело Клерка-9000
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onToggleMute}>
            <GameIcon name={snap.muted ? "VolumeX" : "Volume2"} size={18} />
            Звук: {snap.muted ? "выключен" : "включён"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRestart}>
            <GameIcon name="RotateCcw" size={18} />
            {snap.mode === "career" ? "Начать карьеру заново" : snap.mode === "endless" ? "Начать бесконечную заново" : "Начать Кейс дня заново"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onGoTitle}>
            <GameIcon name="Home" size={18} />
            Выйти в главное меню
          </button>
        </div>
      </section>
    </div>
  );
}

export function ManualModal({
  snap,
  onClose,
}: {
  snap: GameSnapshot;
  onClose: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const rules = showAll ? RULE_LIST : snap.policyRules;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal-card manual-modal" role="dialog" aria-modal="true" aria-labelledby="manual-title">
        <div className="modal-header">
          <div>
            <div className="eyebrow">Официальный документ MGC-1337 (редакция завтра)</div>
            <h2 id="manual-title">Кодекс Trust &amp; Safety</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon-only" onClick={onClose} aria-label="Закрыть кодекс">
            <GameIcon name="X" size={22} />
          </button>
        </div>

        <div className="manual-decisions">
          <div className="manual-decision md-remove">
            <GameIcon name="Ban" size={24} />
            <strong>Удалить</strong>
            <p>Убирай скам, доксинг, опасные призывы и полное пиратство. Свайп влево · A · ←</p>
          </div>
          <div className="manual-decision md-keep">
            <GameIcon name="Check" size={24} />
            <strong>Оставить</strong>
            <p>Оставляй мемы, честную критику, новости и пародию. Свайп вправо · D · →</p>
          </div>
          <div className="manual-decision md-escalate">
            <GameIcon name="ArrowUp" size={24} />
            <strong>Эскалировать</strong>
            <p>Только для реальных угроз и юридических запросов. Стоит Выручки! Свайп вверх · W · ↑</p>
          </div>
        </div>

        <div className="manual-systems-grid">
          <div className="system-note">
            <strong><GameIcon name="Bot" size={17} /> Клерк-9000 — советчик, не бог</strong>
            <p>ИИ часто прав на простых постах, но путает сатиру, кино и критику MegaCore. На сбое или под давлением продаж советы могут вредить.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="ScanSearch" size={17} /> Сканер контекста [E] — теперь не бесплатный</strong>
            <p>Открывает скрытую строку улик, но сразу сжигает <b>−3,5 секунды SLA</b> текущей карточки (перезарядка 4 с). Апгрейд «Сканер» снижает цену до −1,5 с и перезарядку до 2 с. Скан никогда не сжигает карточку мгновенно.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Coffee" size={17} /> Кофе [C] — slow-motion</strong>
            <p>Замедляет таймер SLA примерно втрое. Две чашки на смену — сохраняй на перегрузы и сложные смешанные кейсы.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Gauge" size={17} /> Три шкалы жизни</strong>
            <p>Если <b>Безопасность</b>, <b>Доверие</b> или <b>Выручка</b> падают до 0 — тебя увольняют. Удаление рекламы по правилам бьёт по Выручке, но не ломает комбо!</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Shuffle" size={17} /> Развилки и режимы</strong>
            <p>Один и тот же текст поста может означать разные вещи — смотри улики сканера, метки аккаунта и не доверяй памяти. В <b>Бесконечной смене</b> нет обучения и последнего дня, в <b>Кейсе дня</b> — 18 общих для всех карточек.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Scale" size={17} /> Пакты и события</strong>
            <p>Пакты дают ×1.35–1.5 к очкам, но сгорают при нарушении условия (разбитый пакт можно продолжать играть). Новые события: <b>Внеплановый аудит</b> (штрафы ×1.5, за чистую работу +500 очков) и <b>Вирусный всплеск</b> (очки ×2, риск ×2).</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="BotOff" size={17} /> Дуга Клерка-9000</strong>
            <p>У советчика есть настроение: 3 промаха против его совета — извинения и дневник, 5 подряд — <b>забастовка</b> (подсказки отключаются на 3 кейса, профсоюз ИИ доливает кофе), 3 спора с твоей правотой — «Вы неправы. Но я записываю это в дневник». Настроение видно в HUD и на паузе, статус — в отчёте смены.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Sparkles" size={17} /> Аномалии-пасхалки</strong>
            <p>Иногда в ленту прорывается редкий кейс вне кодекса: кот-вице-президент, код Клерка, тест-бот 404, твой позывной. Такие карточки не спонсируются, дают уникальную награду и достижение. Счётчик «Аномалии» — в отчёте смены.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Lock" size={17} /> Секреты MegaCore</strong>
            <p>На титульном экране спрятаны комбо-ввода: имя советчика, старая arcade-инструкция и слишком старательный клик по логотипу. До находки показывается только нейтральная подсказка; открытые секреты видны бейджем и сохраняются в этом браузере.</p>
          </div>
        </div>

        <div className="manual-achievements">
          <h3>Награды MegaCore — открыто {snap.achievements.length} из {ACHIEVEMENTS.length}</h3>
          <div className="achievements-grid">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = snap.achievements.some((u) => u.id === a.id);
              return (
                <div key={a.id} className={`achievement-item ${unlocked ? "is-unlocked" : "is-locked"}`} title={a.description}>
                  <GameIcon name={unlocked ? a.icon : "ShieldAlert"} size={17} />
                  <div>
                    <strong>{a.title}</strong>
                    <span>{a.description}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="manual-rules-head">
          <h3>{showAll || snap.policyRules.length === RULE_LIST.length ? "Все 10 правил корпорации" : `Активные правила смены (день ${snap.day})`}</h3>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Только текущую смену" : "Показать все правила"}
          </button>
        </div>

        <div className="manual-rules-grid">
          {rules.map((rule) => (
            <article key={rule.id} className={`manual-rule rule-tone-${rule.tone}`}>
              <div className="manual-rule-title">
                <GameIcon name={rule.icon} size={19} />
                <strong>{rule.title}</strong>
                <span className={`action-pill action-${rule.action}`}>
                  {rule.action === "mixed" ? "ЗАВИСИТ" : ACTION_LABELS[rule.action].toUpperCase()}
                </span>
              </div>
              <p>{rule.fullRule}</p>
              <small>Пример: {rule.example}</small>
            </article>
          ))}
        </div>

        <div className="manual-footer">
          <span>Открытие кодекса во время игры останавливает таймеры.</span>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Понятно, за работу <kbd>R / Esc</kbd>
          </button>
        </div>
      </section>
    </div>
  );
}

export function DayEndModal({
  snap,
  onBuyUpgrade,
  onQuickPick,
  onSkipUpgrade,
}: {
  snap: GameSnapshot;
  onBuyUpgrade: (id: UpgradeId) => void;
  onQuickPick: () => void;
  onSkipUpgrade: () => void;
}) {
  const stats = snap.dayStats;
  const preview = snap.nextDayPreview;
  const isEndless = snap.mode === "endless";
  return (
    <div className="modal-backdrop">
      <section className="modal-card day-end-modal" role="dialog" aria-modal="true" aria-labelledby="dayend-title">
        <div className="day-end-banner">
          <div>
            <div className="eyebrow">{isEndless ? `Перегрузка ${stats?.day ?? snap.day} отбита` : `Смена ${stats?.day ?? snap.day} из 5 закрыта`}</div>
            <h2 id="dayend-title">{isEndless ? "Перерыв на кофе — выживаем дальше!" : "Ты выжил до конца рабочего дня!"}</h2>
            <p>
              {isEndless
                ? "Корпорация подкинула +8 к каждой шкале и полный термос кофе. Выбери апгрейд перед следующей перегрузкой."
                : "Корпоративный бонус начислен. Теперь выбери инструмент, который поможет пережить следующий цирк."}
            </p>
          </div>
          <div className="day-bonus-seal">+{stats?.bonusScore ?? 0}<small>БОНУС</small></div>
        </div>

        {snap.unlockedThisRun.length > 0 && (
          <div className="run-achievements-strip" aria-label="Полученные награды">
            <GameIcon name="Trophy" size={16} />
            <span>Награды забега:</span>
            {snap.unlockedThisRun.map((a) => (
              <strong key={a.id} className="achievement-pill"><GameIcon name={a.icon} size={13} /> {a.title}</strong>
            ))}
          </div>
        )}

        {/* Должность и приказ о повышении (4.2). */}
        <div className="rank-strip" aria-label="Должность и пассив">
          <GameIcon name={snap.rank.perk.icon} size={18} />
          <div>
            <strong>{snap.rank.title}</strong>
            <span>
              {snap.rank.nextTitle
                ? `${snap.rank.xp} XP · до «${snap.rank.nextTitle}» ${snap.rank.xpToNext} XP`
                : `${snap.rank.xp} XP · максимальная должность`}
            </span>
            <small>Пассив: {snap.rank.perk.title} — {snap.rank.perk.description}</small>
          </div>
        </div>
        {snap.promotionOrder && (
          <div className="promotion-order" role="status">
            <GameIcon name="Award" size={16} />
            <p>{snap.promotionOrder}</p>
          </div>
        )}

        <div className="stats-grid-4">
          <div className="stat-tile">
            <span>Точность за смену</span>
            <strong>{stats?.accuracy ?? 0}%</strong>
            <small>{stats?.correct ?? 0} из {stats?.processed ?? 0} решений</small>
          </div>
          <div className="stat-tile">
            <span>Лучшая серия</span>
            <strong>{stats?.bestStreak ?? 0}</strong>
            <small>штампов без ошибок</small>
          </div>
          <div className="stat-tile">
            <span>Общий счёт</span>
            <strong>{snap.score.toLocaleString("ru-RU")}</strong>
            <small>рекорд {snap.bestScore.toLocaleString("ru-RU")}</small>
          </div>
          <div className="stat-tile">
            <span>Шкалы сейчас</span>
            <strong>{snap.metrics.safety} / {snap.metrics.trust} / {snap.metrics.revenue}</strong>
            <small>безопасность / доверие / выручка</small>
          </div>
        </div>

        {preview && (
          <>
            <div className="next-day-memo">
              <div className="memo-head">
                <GameIcon name="Megaphone" size={20} />
                <strong>{isEndless ? `Следующая перегрузка ${preview.day}` : `Приказ на День ${preview.day}`}: «{preview.title}»</strong>
              </div>
              <p>{preview.memo}</p>
            </div>

            {preview.newRules.length > 0 && (
              <div className="new-rules-preview">
                <h3>Новое в кодексе со следующей смены:</h3>
                <div className="new-rules-row">
                  {preview.newRules.map((rule) => (
                    <div key={rule.id} className={`new-rule-chip rule-tone-${rule.tone}`}>
                      <GameIcon name={rule.icon} size={19} />
                      <div>
                        <strong>{rule.title}</strong>
                        <span>{rule.shortRule}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Дерево апгрейдов (4.3): 3 ветки по 4 узла, покупка за очки повышений. */}
        <h3 className="upgrade-heading">Дерево модернизации — {snap.upgradeTree.points} очков повышений:</h3>
        <div className="upgrade-tree">
          {snap.upgradeTree.branches.map((branch) => (
            <div key={branch.id} className="tree-branch">
              <div className="tree-branch-head">
                <GameIcon name={branch.icon} size={16} />
                <div>
                  <strong>{branch.title}</strong>
                  <small>{branch.subtitle}</small>
                </div>
              </div>
              <div className="tree-nodes">
                {branch.nodes.map((node) => {
                  const locked = !node.owned && !node.buyable;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className={`tree-node${node.owned ? " is-owned" : ""}${locked ? " is-locked" : ""}`}
                      disabled={node.owned || locked || !node.affordable}
                      onClick={() => onBuyUpgrade(node.id)}
                      title={node.owned ? "Уже куплено" : locked ? "Сначала предыдущий узел ветки" : node.affordable ? node.description : `Нужно ${node.cost} очков`}
                    >
                      <span className="tree-node-icon"><GameIcon name={node.icon} size={18} /></span>
                      <span className="tree-node-body">
                        <strong>{node.title}</strong>
                        <small>{node.description}</small>
                      </span>
                      <span className="tree-node-cost">{node.owned ? "куплено" : `${node.cost}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="upgrade-actions">
          <button type="button" className="btn btn-primary btn-hero" onClick={onQuickPick}>
            Быстрый выбор <kbd>1–3</kbd>
          </button>
          <button type="button" className="btn" onClick={onSkipUpgrade}>
            Пропустить: уровень {snap.day + 1} <kbd>Space</kbd>
          </button>
        </div>
        <PerformanceReport snap={snap} nickname={storage.get<string>("nickname", "Стажёр №404")} variant="day" />

        {snap.ownedUpgradeDetails.length > 0 && (
          <div className="owned-upgrades-line">
            Уже в арсенале: {snap.ownedUpgradeDetails.map((u) => <span key={u.id} className="owned-chip">{u.title}</span>)}
          </div>
        )}
      </section>
    </div>
  );
}

export function EndScreen({
  snap,
  nickname,
  onNicknameChange,
  onRestart,
  onGoTitle,
  onSubmitScore,
  submitting,
  submitError,
  submittedId,
  onCopy,
  copied,
}: {
  snap: GameSnapshot;
  nickname: string;
  onNicknameChange: (v: string) => void;
  onRestart: () => void;
  onGoTitle: () => void;
  onSubmitScore: () => void;
  submitting: boolean;
  submitError: boolean;
  submittedId: number | null;
  onCopy: () => void;
  copied: boolean;
}) {
  const end = snap.endInfo!;
  const accuracy = snap.totalDecisions ? Math.round((snap.correctCount / snap.totalDecisions) * 100) : 0;
  return (
    <div className="screen-overlay end-screen-overlay">
      <section className="end-layout" role="dialog" aria-modal="true" aria-labelledby="end-title">
        <div className={`end-hero ${end.victory ? "end-victory" : "end-defeat"}`}>
          <div className="end-badge">
            <GameIcon name={end.victory ? "Trophy" : "AlertTriangle"} size={22} />
            {end.victory ? "Карьерное продвижение подтверждено" : "Служебная проверка завершена"}
          </div>
          <h2 id="end-title">{end.title}</h2>
          <div className="rank-title-banner">{end.rankTitle}</div>
          <p className="end-reason">{end.reason}</p>
          <blockquote>{end.quote}</blockquote>

          {!end.victory && <FiringLetterCard snap={snap} nickname={nickname} />}

          <PerformanceReport snap={snap} nickname={nickname} variant="end" />

          <div className="end-stats-grid">
            <div><span>Счёт</span><strong>{snap.score.toLocaleString("ru-RU")}</strong></div>
            <div><span>Точность</span><strong>{accuracy}%</strong></div>
            <div>
              <span>{snap.mode === "career" ? "День" : snap.mode === "endless" ? "Уровень" : "Дата сида"}</span>
              <strong>
                {snap.mode === "career" ? `${snap.day} / 5` : snap.mode === "endless" ? snap.day : snap.dailyKey.slice(5).split("-").reverse().join(".")}
              </strong>
            </div>
            <div><span>Макс. комбо</span><strong>{snap.bestStreak}</strong></div>
          </div>

          {snap.unlockedThisRun.length > 0 && (
            <div className="run-achievements-strip end-achievements" aria-label="Новые награды">
              <GameIcon name="Trophy" size={16} />
              <span>Открыто наград за забег: {snap.unlockedThisRun.length}</span>
              {snap.unlockedThisRun.slice(0, 4).map((a) => (
                <strong key={a.id} className="achievement-pill" title={a.description}><GameIcon name={a.icon} size={13} /> {a.title}</strong>
              ))}
            </div>
          )}

          <div className="end-actions">
            <button type="button" className="btn btn-primary btn-hero" onClick={onRestart} autoFocus>
              <GameIcon name="RotateCcw" size={20} />
              {snap.mode === "daily" ? "Повторить Кейс дня" : snap.mode === "endless" ? "Новая бесконечная смена" : "Пройти карьеру ещё раз"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onCopy}>
              <GameIcon name="Copy" size={18} />
              {copied ? "Скопировано!" : "Поделиться результатом"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onGoTitle}>
              <GameIcon name="Home" size={18} />
              В меню
            </button>
          </div>
        </div>

        <div className="end-leaderboard-column">
          <div className="score-submit-card">
            <h3>{submittedId ? "Результат в таблице!" : "Оставить позывной в рейтинге"}</h3>
            {submittedId ? (
              <p className="submit-success">
                <GameIcon name="Check" size={18} />{" "}
                {IS_STATIC_PAGES
                  ? "Сохранено в таблицу этого браузера. На GitHub Pages общего сервера нет, поэтому результат виден только тебе здесь."
                  : "Отправлено! Твой результат уже участвует в общем рейтинге MegaCore."}
              </p>
            ) : (
              <>
                <NicknameInput value={nickname} onChange={onNicknameChange} compact />
                <button type="button" className="btn btn-primary btn-full" onClick={onSubmitScore} disabled={submitting}>
                  <GameIcon name="Send" size={18} />
                  {submitting
                    ? "Отправляем…"
                    : IS_STATIC_PAGES
                      ? "Записать в таблицу браузера"
                      : "Записать в общую таблицу"}
                </button>
                {submitError && (
                  <p className="submit-error" role="alert">Сервер таблицы сейчас недоступен. Можешь повторить — сама игра не пострадала.</p>
                )}
              </>
            )}
          </div>
          <LeaderboardPanel highlightId={submittedId} compact />
        </div>
      </section>
    </div>
  );
}

export function LeaderboardModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="modal-backdrop leaderboard-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal-card modal-medium" role="dialog" aria-modal="true" aria-labelledby="lb-title">
        <div className="modal-header">
          <div>
            <div className="eyebrow">Общий рейтинг сотрудников</div>
            <h2 id="lb-title">Таблица рекордов</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon-only" onClick={onClose} aria-label="Закрыть таблицу рекордов">
            <GameIcon name="X" size={22} />
          </button>
        </div>
        <LeaderboardPanel />
        <div className="modal-footer-row">
          <span>{IS_STATIC_PAGES ? "Статическая версия: рекорды хранятся только в этом браузере." : "Результаты хранятся на сервере и общие для игроков."}</span>
          <button type="button" className="btn btn-primary" onClick={onClose}>Готово</button>
        </div>
      </section>
    </div>
  );
}
