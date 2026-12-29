import { useCallback, useMemo, useRef, useState } from "react";
import { buildRunReport, type RunReportInput } from "@/game/performanceReport";
import type { GameSnapshot } from "@/game/types";
import { GameIcon } from "./GameIcons";

function reportInputFrom(snap: GameSnapshot, nickname: string, victoryOverride?: boolean): RunReportInput {
  const end = snap.endInfo;
  const victory = victoryOverride ?? Boolean(end?.victory);
  const accuracy = snap.totalDecisions ? Math.round((snap.correctCount / snap.totalDecisions) * 100) : 0;
  const progress =
    snap.mode === "career" || snap.mode === "season2"
      ? `день ${snap.day}/5`
      : snap.mode === "endless"
        ? `перегрузка ${snap.day}`
        : `Кейс дня ${snap.dailyKey}`;
  return {
    mode: snap.mode,
    modeLabel: snap.modeLabel,
    victory,
    score: snap.score,
    accuracy,
    decisions: snap.totalDecisions,
    bestStreak: snap.bestStreak,
    progress,
    finalMetrics: snap.metrics,
    dayStats: snap.dayStats,
    firedCause: end?.firedCause,
    nickname,
    dailyKey: snap.dailyKey,
    rankTitle: end?.rankTitle,
    sponsorsRemoved: end?.sponsorsRemoved ?? 0,
    escalations: end?.escalations ?? 0,
    anomalies: snap.anomaliesFound,
    clerkStatus: end?.clerkStatus,
    epilogue: end?.epilogue,
    endingId: end?.endingId,
    endingMode: end?.mode,
    loyalty: snap.loyalty.awakened ? snap.loyalty.value : undefined,
    loyaltyNote: snap.loyalty.awakened ? snap.loyalty.bandTitle : undefined,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function downloadPng(reportText: string, nickname: string): void {
  const canvas = document.createElement("canvas");
  const scale = 2;
  const width = 640;
  canvas.width = width * scale;
  canvas.height = 100 * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, 0, width, 100);
  ctx.strokeStyle = "#3ddc84";
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, width - 12, 88);

  ctx.fillStyle = "#e8ecf1";
  ctx.font = "bold 15px 'JetBrains Mono', monospace";
  const lines = reportText.split("\n");
  let y = 28;
  for (const line of lines) {
    if (y > 84) break;
    ctx.fillText(line.slice(0, 62), 18, y);
    y += 13;
  }
  ctx.fillStyle = "#8b93a1";
  ctx.font = "10px 'JetBrains Mono', monospace";
  ctx.fillText(`Отчёт для: ${nickname || "Стажёр №404"} · T&S PANIC`, 18, 92);

  const link = document.createElement("a");
  link.download = "mega-core-hr-report.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/**
 * «Кадровый отчёт MegaCore»: блок с вердиктом HR-бота и кнопками
 * «Скопировать отчёт» / «Скачать PNG». Используется на экранах конца смены и забега.
 */
export function PerformanceReport({
  snap,
  nickname,
  variant = "end",
}: {
  snap: GameSnapshot;
  nickname: string;
  variant?: "end" | "day";
}) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  const report = useMemo(() => {
    const input =
      variant === "day" && !snap.endInfo
        ? { ...reportInputFrom(snap, nickname), victory: true, firedCause: undefined }
        : reportInputFrom(snap, nickname);
    return buildRunReport(input);
  }, [snap, nickname, variant]);

  const handleCopy = useCallback(async () => {
    const ok = await copyText(report.fullText);
    if (ok) {
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2400);
    }
  }, [report.fullText]);

  return (
    <div className={`hr-report ${variant === "day" ? "hr-report-day" : ""}`}>
      <div className="hr-report-head">
        <GameIcon name="Users" size={17} />
        <strong>{report.header}</strong>
      </div>
      <div className="hr-report-employee">{report.employeeLine}</div>
      <ul className="hr-report-lines">
        {report.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {report.epilogueLines?.length ? (
        <div className="hr-report-epilogue">
          <strong>Эпилог MegaCore:</strong>
          <ul>
            {report.epilogueLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="hr-report-verdict">
        <GameIcon name="Info" size={14} /> <b>Вердикт HR:</b> {report.verdict}
      </p>
      <div className="hr-report-stamp">{report.stamp}</div>
      <div className="hr-report-actions">
        <button type="button" className="btn btn-secondary btn-small" onClick={() => void handleCopy()}>
          <GameIcon name="Copy" size={15} />
          {copied ? "Отчёт скопирован!" : "Скопировать отчёт"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => downloadPng(report.fullText, nickname)}
        >
          <GameIcon name="Send" size={15} />
          Скачать PNG
        </button>
      </div>
    </div>
  );
}