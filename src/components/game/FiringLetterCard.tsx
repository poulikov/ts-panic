import { useCallback, useMemo, useRef, useState } from "react";
import { buildFiringLetter, type FiringLetterInput } from "@/game/firingLetter";
import type { GameSnapshot, RuleId } from "@/game/types";
import { ACTION_LABELS } from "@/game/types";
import { GameIcon } from "./GameIcons";
import { PostVisual } from "./PostVisual";
import { downloadLetterPng, type LetterCardSource } from "./letterShare";

/** Собирает вход для письма из снапшота (gameover). */
export function letterInputFrom(
  snap: GameSnapshot,
  nickname: string
): FiringLetterInput | null {
  const end = snap.endInfo;
  if (!end || end.victory) return null;
  const accuracy = snap.totalDecisions
    ? Math.round((snap.correctCount / snap.totalDecisions) * 100)
    : 0;
  const progress =
    snap.mode === "career"
      ? `день ${snap.day}/5`
      : snap.mode === "endless"
        ? `перегрузка ${snap.day}`
        : `Кейс дня ${snap.dailyKey}`;
  return {
    firedCause: end.firedCause ?? "safety",
    inGameDate: end.inGameDate || snap.dailyKey,
    nickname,
    modeLabel: snap.modeLabel,
    progress,
    score: snap.score,
    accuracy,
    decisions: snap.totalDecisions,
    bestStreak: snap.bestStreak,
    sponsorsRemoved: end.sponsorsRemoved,
    escalations: end.escalations,
    finalMetrics: snap.metrics,
    fatalCard: end.fatalCard,
    rankTitle: end.rankTitle,
  };
}

/**
 * «Увольнительное письмо MegaCore» на фирменном бланке: причина, игровая дата,
 * подпись HR-бота, печать и кнопка «Поделиться» (clipboard + PNG, пайплайн из 1.1).
 */
export function FiringLetterCard({
  snap,
  nickname,
}: {
  snap: GameSnapshot;
  nickname: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  const input = useMemo(
    () => letterInputFrom(snap, nickname),
    [snap, nickname]
  );
  const letter = useMemo(
    () => (input ? buildFiringLetter(input) : null),
    [input]
  );

  const handleShare = useCallback(async () => {
    if (!letter) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(letter.fullText);
      } else {
        const area = document.createElement("textarea");
        area.value = letter.fullText;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }, [letter]);

  if (!input || !letter) return null;

  const card: LetterCardSource | null = snap.endInfo?.fatalCard
    ? {
        ruleId: snap.endInfo.fatalCard.ruleId,
        hue: snap.endInfo.fatalCard.avatarHue,
        sponsor: snap.endInfo.fatalCard.sponsor,
        categoryLabel: snap.endInfo.fatalCard.categoryLabel,
        authorName: snap.endInfo.fatalCard.authorName,
        handle: snap.endInfo.fatalCard.handle,
        initials: snap.endInfo.fatalCard.initials,
        text: snap.endInfo.fatalCard.text,
        stampLabel: letter.cardStamp ?? "—",
        correctStamp: ACTION_LABELS[snap.endInfo.fatalCard.correctStamp],
      }
    : null;

  return (
    <section
      className="firing-letter"
      aria-label="Увольнительное письмо MegaCore"
    >
      <div className="firing-letter-blank" aria-hidden="true" />
      <header className="firing-letter-head">
        <span className="firing-letter-org">{letter.org}</span>
        <strong className="firing-letter-title">
          Увольнительное письмо №{letter.docNo}
        </strong>
        <span className="firing-letter-date">
          <GameIcon name="CalendarDays" size={13} /> игровая дата: {letter.date}
        </span>
      </header>

      <div className="firing-letter-employee">{letter.employee}</div>

      <p className="firing-letter-reason">
        <b>Причина увольнения:</b> {letter.reason}
      </p>
      <p className="firing-letter-detail">{letter.detail}</p>

      {card && (
        <div className="firing-letter-card">
          <div className="firing-letter-card-head">
            <GameIcon name="Eye" size={14} />
            <strong>Посмертная карточка смены</strong>
          </div>
          <PostVisual
            ruleId={card.ruleId}
            hue={card.hue}
            sponsor={card.sponsor}
            variant={0}
          />
          <div className="firing-letter-card-meta">
            <span
              className="firing-letter-avatar"
              style={{ background: `hsl(${card.hue} 62% 48%)` }}
              aria-hidden="true"
            >
              {card.initials}
            </span>
            <div>
              <strong>{card.authorName}</strong>
              <span>
                {card.handle} · {card.categoryLabel}
              </span>
            </div>
          </div>
          <p className="firing-letter-card-text">«{card.text}»</p>
          <div className="firing-letter-stamps">
            <span className="firing-stamp is-player">{card.stampLabel}</span>
            <span className="firing-stamp-arrow" aria-hidden="true">
              →
            </span>
            <span className="firing-stamp is-correct">
              требовалось: {card.correctStamp}
            </span>
          </div>
          {letter.cardVerdict && (
            <p className="firing-letter-card-verdict">{letter.cardVerdict}</p>
          )}
        </div>
      )}

      <footer className="firing-letter-foot">
        <div className="firing-letter-sign">
          <span className="firing-sign-label">Подпись</span>
          <span className="firing-sign-name">{letter.signature}</span>
          <span className="firing-sign-role">{letter.signatureRole}</span>
        </div>
        <div className="firing-letter-seal" data-tone={letter.stampTone}>
          <GameIcon name="BadgeCheck" size={18} />
          <span>{letter.stamp}</span>
        </div>
      </footer>

      <div className="hr-report-actions">
        <button
          type="button"
          className="btn btn-secondary btn-small"
          onClick={() => void handleShare()}
        >
          <GameIcon name="Send" size={15} />
          {copied ? "Письмо скопировано!" : "Поделиться письмом"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() =>
            downloadLetterPng(
              letter.fullText,
              nickname || "Стажёр №404",
              letter.date,
              card ? fatalCaseText(card) : undefined
            )
          }
        >
          <GameIcon name="Copy" size={15} />
          Скачать PNG
        </button>
      </div>
    </section>
  );
}

function fatalCaseText(card: LetterCardSource): string {
  return `${card.categoryLabel} · ${card.authorName} — ваш штамп: ${card.stampLabel}, требовалось: ${card.correctStamp}`;
}
