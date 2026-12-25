import { useEffect, useRef, useState } from "react";
import { ACTION_LABELS, ACTION_STAMPS } from "@/game/types";
import type { CaseInstance, Decision } from "@/game/types";
import { GameIcon } from "./GameIcons";
import { PostVisual } from "./PostVisual";

export function CaseCard({
  item,
  disabled,
  stamp,
  feedbackId,
  onDecide,
}: {
  item: CaseInstance;
  disabled: boolean;
  stamp: Decision | "timeout" | null;
  feedbackId: number | undefined;
  onDecide: (action: Decision) => void;
}) {
  const [drag, setDrag] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const [stampVisible, setStampVisible] = useState(false);
  const startRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);

  useEffect(() => {
    setDrag({ x: 0, y: 0, active: false });
    startRef.current = null;
  }, [item.uid]);

  useEffect(() => {
    if (!feedbackId || !stamp) {
      setStampVisible(false);
      return;
    }
    setStampVisible(true);
    const timer = setTimeout(() => setStampVisible(false), 540);
    return () => clearTimeout(timer);
  }, [feedbackId, stamp]);

  const dx = drag.active ? drag.x : 0;
  const dy = drag.active ? drag.y : 0;
  const intent: Decision | null =
    Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy)
      ? dx < 0
        ? "remove"
        : "keep"
      : dy < -50 && Math.abs(dy) > Math.abs(dx)
        ? "escalate"
        : null;

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (disabled) return;
    if ((e.target as HTMLElement).closest("button")) return;
    startRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ x: 0, y: 0, active: true });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!startRef.current || startRef.current.pointerId !== e.pointerId) return;
    const x = e.clientX - startRef.current.x;
    const y = e.clientY - startRef.current.y;
    setDrag({ x, y, active: true });
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>, cancelled = false) => {
    if (!startRef.current || startRef.current.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer may already be released by the browser.
    }
    const start = startRef.current;
    startRef.current = null;
    const moveX = e.clientX - start.x;
    const moveY = e.clientY - start.y;
    setDrag({ x: 0, y: 0, active: false });
    if (cancelled || disabled) return;

    if (Math.abs(moveX) > 78 && Math.abs(moveX) > Math.abs(moveY) * 1.1) {
      onDecide(moveX < 0 ? "remove" : "keep");
    } else if (moveY < -78 && Math.abs(moveY) > Math.abs(moveX) * 1.05) {
      onDecide("escalate");
    }
  };

  const labelColor = intent === "keep" ? "var(--c-mint)" : intent === "remove" ? "var(--c-coral)" : "var(--c-amber)";

  return (
    <article
      className={`case-card ${drag.active ? "is-dragging" : ""}`}
      style={
        drag.active
          ? {
              transform: `translate(${drag.x * 0.45}px, ${drag.y * 0.45}px) rotate(${drag.x * 0.022}deg)`,
              borderColor: intent ? labelColor : undefined,
            }
          : undefined
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => finishDrag(e)}
      onPointerCancel={(e) => finishDrag(e, true)}
      aria-label={`Карточка поста: ${item.categoryLabel}`}
    >
      <div className="case-card-tape" aria-hidden="true" />
      <header className="case-header">
        <div className="case-author-avatar" style={{ background: `hsl(${item.avatarHue} 62% 48%)` }}>
          {item.initials}
        </div>
        <div className="case-author-text">
          <div className="case-author-name">
            <strong>{item.authorName}</strong>
            {item.verified && (
              <span className="verified-badge" title="Верифицированный аккаунт" aria-label="Верифицированный аккаунт">
                <GameIcon name="BadgeCheck" size={16} />
              </span>
            )}
          </div>
          <div className="case-author-handle">
            {item.handle} · {item.views}
          </div>
        </div>
        <span className="case-id-chip">#{String(item.uid).padStart(4, "0")}</span>
      </header>

      <div className="case-tags">
        <span className="tag tag-category">{item.categoryLabel}</span>
        {item.sponsor && <span className="tag tag-sponsor">Рекламный контракт</span>}
        {item.appeal && <span className="tag tag-appeal">Апелляция</span>}
        {item.metaTag && <span className="tag tag-meta">{item.metaTag}</span>}
      </div>

      <PostVisual ruleId={item.ruleId} hue={item.avatarHue} sponsor={item.sponsor} variant={item.variantIndex} />

      <p className="case-post-text">«{item.text}»</p>

      {item.contextRevealed && (
        <div className="context-box">
          <div className="context-box-head">
            <GameIcon name="ScanSearch" size={16} />
            <strong>Данные проверки контекста</strong>
          </div>
          <p>{item.context}</p>
        </div>
      )}

      <footer className="case-card-footer">
        <span>Свайп влево — бан · вправо — ок · вверх — эскалация</span>
      </footer>

      {drag.active && (
        <div className="swipe-indicator" style={{ opacity: intent ? 1 : 0.35, color: labelColor, borderColor: labelColor }}>
          {intent ? ACTION_LABELS[intent].toUpperCase() : "Тяни к одному из решений"}
          {intent && <GameIcon name={intent === "keep" ? "ArrowRight" : intent === "remove" ? "ArrowLeft" : "ArrowUp"} size={22} />}
        </div>
      )}

      {stampVisible && stamp && (
        <div key={feedbackId} className={`stamp-overlay stamp-${stamp}`} aria-hidden="true">
          {stamp === "timeout" ? "SLA СГОРЕЛ" : ACTION_STAMPS[stamp]}
        </div>
      )}
    </article>
  );
}
