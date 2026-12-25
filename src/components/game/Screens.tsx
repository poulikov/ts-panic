import { useState } from "react";
import type { GameSnapshot, UpgradeId } from "@/game/types";
import { ACTION_LABELS } from "@/game/types";
import { RULE_LIST } from "@/game/rules";
import { storage } from "@/game/storage";
import { IS_STATIC_PAGES } from "@/lib/runtimeMode";
import { GameIcon } from "./GameIcons";
import { LeaderboardPanel } from "./LeaderboardPanel";
import { PostVisual } from "./PostVisual";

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
  onNicknameChange,
  onStart,
  onManual,
  onLeaderboard,
}: {
  snap: GameSnapshot;
  nickname: string;
  onNicknameChange: (v: string) => void;
  onStart: () => void;
  onManual: () => void;
  onLeaderboard: () => void;
}) {
  return (
    <section className="screen-overlay title-screen" aria-label="Главное меню">
      <div className="title-panel">
        <div className="corporate-ribbon">MEGACORE · ДЕПАРТАМЕНТ ДОВЕРИЯ И БЕЗОПАСНОСТИ</div>
        <div className="brand-lockup" aria-label="T and S PANIC">
          <span className="brand-ts">T&amp;S</span>
          <span className="brand-panic">PANIC</span>
          <span className="brand-bang">!</span>
        </div>
        <h1 className="title-subhead">Бан за баном</h1>
        <p className="title-lead">
          Пять смен на фабрике контента. Штампуй посты, лови ИИ на вранье и удержи <strong>Безопасность</strong>,{" "}
          <strong>Доверие</strong> и <strong>Выручку</strong> до отчёта инвесторам.
        </p>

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
          <button type="button" className="btn btn-secondary" onClick={onLeaderboard}>
            <GameIcon name="Trophy" size={18} />
            Таблица рекордов
          </button>
        </div>

        <div className="title-footer-meta">
          <span>Твой лучший счёт: <strong>{snap.bestScore.toLocaleString("ru-RU")}</strong></span>
          <span>3–5 минут на карьеру</span>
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

export function PauseModal({
  snap,
  onResume,
  onManual,
  onRestart,
  onToggleMute,
  onGoTitle,
}: {
  snap: GameSnapshot;
  onResume: () => void;
  onManual: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onGoTitle: () => void;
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
          <span>День {snap.day} · {snap.processed}/{snap.quota} кейсов</span>
          <span>{snap.score.toLocaleString("ru-RU")} очков</span>
        </div>
        <div className="modal-actions-stack">
          <button type="button" className="btn btn-primary" onClick={onResume} autoFocus>
            <GameIcon name="Play" size={19} />
            Продолжить смену <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onManual}>
            <GameIcon name="BookOpen" size={18} />
            Открыть кодекс правил
          </button>
          <button type="button" className="btn btn-secondary" onClick={onToggleMute}>
            <GameIcon name={snap.muted ? "VolumeX" : "Volume2"} size={18} />
            Звук: {snap.muted ? "выключен" : "включён"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRestart}>
            <GameIcon name="RotateCcw" size={18} />
            Начать карьеру заново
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
            <strong><GameIcon name="ScanSearch" size={17} /> Сканер контекста [E]</strong>
            <p>Открывает скрытую строку улик по карточке. Перезарядка 8 секунд. Сканирование бесплатно, но время SLA продолжает идти.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Coffee" size={17} /> Кофе [C] — slow-motion</strong>
            <p>Замедляет таймер SLA примерно втрое. Две чашки на смену — сохраняй на перегрузы и сложные смешанные кейсы.</p>
          </div>
          <div className="system-note">
            <strong><GameIcon name="Gauge" size={17} /> Три шкалы жизни</strong>
            <p>Если <b>Безопасность</b>, <b>Доверие</b> или <b>Выручка</b> падают до 0 — тебя увольняют. Удаление рекламы по правилам бьёт по Выручке, но не ломает комбо!</p>
          </div>
        </div>

        <div className="manual-rules-head">
          <h3>{showAll ? "Все 10 правил корпорации" : `Активные правила смены (день ${snap.day})`}</h3>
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

const UPGRADE_ICONS_SHORTCUT = ["1", "2", "3"];

export function DayEndModal({
  snap,
  onChooseUpgrade,
}: {
  snap: GameSnapshot;
  onChooseUpgrade: (id: UpgradeId) => void;
}) {
  const stats = snap.dayStats;
  const preview = snap.nextDayPreview;
  return (
    <div className="modal-backdrop">
      <section className="modal-card day-end-modal" role="dialog" aria-modal="true" aria-labelledby="dayend-title">
        <div className="day-end-banner">
          <div>
            <div className="eyebrow">Смена {stats?.day ?? snap.day} из 5 закрыта</div>
            <h2 id="dayend-title">Ты выжил до конца рабочего дня!</h2>
            <p>Корпоративный бонус начислен. Теперь выбери инструмент, который поможет пережить следующий цирк.</p>
          </div>
          <div className="day-bonus-seal">+{stats?.bonusScore ?? 0}<small>БОНУС</small></div>
        </div>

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
                <strong>Приказ на День {preview.day}: «{preview.title}»</strong>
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

        <h3 className="upgrade-heading">Выбери 1 апгрейд бесплатно (или клавиши 1–3):</h3>
        <div className="upgrade-grid">
          {snap.upgradeChoices.map((upgrade, index) => (
            <button key={upgrade.id} type="button" className="upgrade-card" onClick={() => onChooseUpgrade(upgrade.id)}>
              <span className="upgrade-number">{UPGRADE_ICONS_SHORTCUT[index]}</span>
              <span className="upgrade-icon-wrap"><GameIcon name={upgrade.icon} size={28} /></span>
              <span className="upgrade-tag">{upgrade.tag}</span>
              <strong>{upgrade.title}</strong>
              <p>{upgrade.description}</p>
              <span className="upgrade-cta">Взять в смену <GameIcon name="ChevronRight" size={17} /></span>
            </button>
          ))}
        </div>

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

          <div className="end-stats-grid">
            <div><span>Счёт</span><strong>{snap.score.toLocaleString("ru-RU")}</strong></div>
            <div><span>Точность</span><strong>{accuracy}%</strong></div>
            <div><span>День</span><strong>{snap.day} / 5</strong></div>
            <div><span>Макс. комбо</span><strong>{snap.bestStreak}</strong></div>
          </div>

          <div className="end-actions">
            <button type="button" className="btn btn-primary btn-hero" onClick={onRestart} autoFocus>
              <GameIcon name="RotateCcw" size={20} />
              Пройти карьеру ещё раз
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
