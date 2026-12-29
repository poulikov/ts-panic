/**
 * letterShare.ts — общий PNG/clipboard-пайплайн для увольнительного письма.
 * Рендер в offscreen-canvas без внешних библиотек (тот же подход, что в PerformanceReport).
 */
import type { RuleId } from "@/game/types";

export interface LetterCardSource {
  ruleId: RuleId;
  hue: number;
  sponsor: boolean;
  categoryLabel: string;
  authorName: string;
  handle: string;
  initials: string;
  text: string;
  stampLabel: string;
  correctStamp: string;
}

function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Рисует письмо на canvas и отдаёт PNG-файл. Возвращает false, если canvas недоступен. */
export function downloadLetterPng(
  letterText: string,
  nickname: string,
  date: string,
  cardLine?: string
): boolean {
  const canvas = document.createElement("canvas");
  const scale = 2;
  const width = 680;
  const height = 1080;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.scale(scale, scale);

  // Бланк MegaCore.
  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#3ddc84";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, width - 16, height - 16);
  ctx.strokeStyle = "#2b3440";
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  let y = 48;
  ctx.fillStyle = "#3ddc84";
  ctx.font = "bold 13px 'JetBrains Mono', monospace";
  for (const line of wrap(
    ctx,
    "MEGACORE · ДЕПАРТАМЕНТ ДОВЕРИЯ И БЕЗОПАСНОСТИ",
    width - 60
  )) {
    ctx.fillText(line, 34, y);
    y += 18;
  }
  y += 6;

  ctx.fillStyle = "#e8ecf1";
  ctx.font = "bold 18px 'JetBrains Mono', monospace";
  ctx.fillText(`УВОЛЬНИТЕЛЬНОЕ ПИСЬМО · ${date}`, 34, y);
  y += 26;

  ctx.fillStyle = "#8b93a1";
  ctx.font = "12px 'JetBrains Mono', monospace";
  ctx.fillText(nickname, 34, y);
  y += 24;

  ctx.fillStyle = "#e8ecf1";
  ctx.font = "13px 'JetBrains Mono', monospace";
  for (const line of wrap(
    ctx,
    letterText.split("\n").slice(3).join("\n").replace(/\n/g, " "),
    width - 68
  )) {
    ctx.fillText(line, 34, y);
    y += 18;
    if (y > height - 200) break;
  }

  if (cardLine) {
    y += 10;
    ctx.fillStyle = "#ffc857";
    ctx.font = "bold 12px 'JetBrains Mono', monospace";
    for (const line of wrap(ctx, cardLine, width - 68)) {
      ctx.fillText(line, 34, y);
      y += 17;
      if (y > height - 150) break;
    }
  }

  // Печать.
  ctx.save();
  ctx.translate(width - 170, height - 120);
  ctx.rotate(-0.14);
  ctx.strokeStyle = "#ff5f64";
  ctx.lineWidth = 3;
  ctx.strokeRect(-130, -34, 260, 68);
  ctx.fillStyle = "#ff5f64";
  ctx.font = "bold 13px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText("MEGACORE · HR", 0, -8);
  ctx.fillText("ШТАМП СНЯТ", 0, 14);
  ctx.restore();

  ctx.textAlign = "left";
  ctx.fillStyle = "#8b93a1";
  ctx.font = "11px 'JetBrains Mono', monospace";
  ctx.fillText(
    "T&S PANIC — модерация в MegaCore как экстремальный спорт",
    34,
    height - 34
  );

  const link = document.createElement("a");
  link.download = "mega-core-firing-letter.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
  return true;
}
