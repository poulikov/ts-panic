import * as THREE from "three";
import type { CaseInstance, Decision } from "./types";
import { ACTION_STAMPS } from "./types";

export const SCENE_COLORS = {
  ink: "#111923",
  inkSoft: "#1b2a36",
  paper: "#f5ecd8",
  paperEdge: "#d7cbb2",
  mint: "#53e6a5",
  coral: "#ff5f64",
  amber: "#ffc857",
  cyan: "#4dd6e5",
  purple: "#c58cff",
  white: "#f7f3e8",
};

export function actionHex(action: Decision): string {
  return action === "keep" ? SCENE_COLORS.mint : action === "remove" ? SCENE_COLORS.coral : SCENE_COLORS.amber;
}

export function actionNumber(action: Decision): number {
  return action === "keep" ? 0x53e6a5 : action === "remove" ? 0xff5f64 : 0xffc857;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number): number {
  const words = text.split(/\s+/);
  let line = "";
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines += 1;
      line = words[i];
      if (lines >= maxLines - 1) {
        const rest = words.slice(i + 1).join(" ");
        let lastLine = `${line} ${rest}`.trim();
        while (ctx.measureText(`${lastLine}…`).width > maxWidth && lastLine.length > 3) {
          lastLine = lastLine.slice(0, -1);
        }
        ctx.fillText(lines === maxLines - 1 ? `${lastLine}…` : lastLine, x, y);
        return y;
      }
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y);
  return y + lineHeight;
}

export function makeSignTexture(
  title: string,
  subtitle: string,
  background: string,
  accent: string,
): { texture: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 24, canvas.height);
  ctx.fillRect(24, 0, canvas.width - 24, 12);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  roundRect(ctx, 34, 30, canvas.width - 68, canvas.height - 60, 22);
  ctx.stroke();
  ctx.fillStyle = SCENE_COLORS.white;
  ctx.font = "800 58px Manrope, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, canvas.width / 2 + 8, 106, 650);
  ctx.fillStyle = accent;
  ctx.font = "700 30px monospace";
  ctx.fillText(subtitle, canvas.width / 2 + 8, 176, 650);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, canvas };
}

export function makeGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#14212b";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(77, 214, 229, 0.12)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(83, 230, 165, 0.25)";
  for (let x = 0; x <= 256; x += 64) {
    for (let y = 0; y <= 256; y += 64) {
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function makeBeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1f2d38";
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = "#2d3e4d";
  for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 5, 128);
  ctx.strokeStyle = "#53e6a5";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const x of [48, 176]) {
    ctx.beginPath();
    ctx.moveTo(x - 16, 42);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x - 16, 86);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(9, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function makeWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#162532";
  ctx.fillRect(0, 0, 128, 256);
  let seed = 77;
  for (let y = 10; y < 246; y += 22) {
    for (let x = 10; x < 120; x += 24) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const lit = seed % 5 !== 0;
      ctx.fillStyle = lit ? (seed % 3 === 0 ? "#ffc857" : "#4dd6e5") : "#1e3544";
      ctx.globalAlpha = lit ? 0.72 : 0.5;
      ctx.fillRect(x, y, 12, 10);
    }
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class FolderCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 768;
    this.canvas.height = 520;
    this.ctx = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.drawIdle();
  }

  drawIdle(): void {
    const ctx = this.ctx;
    ctx.fillStyle = SCENE_COLORS.paper;
    ctx.fillRect(0, 0, 768, 520);
    ctx.fillStyle = SCENE_COLORS.cyan;
    ctx.fillRect(0, 0, 768, 38);
    ctx.fillStyle = SCENE_COLORS.ink;
    ctx.font = "800 44px Manrope, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MEGACORE · ОЧЕРЕДЬ МОДЕРАЦИИ", 384, 145);
    ctx.font = "700 28px monospace";
    ctx.fillStyle = "#53616b";
    ctx.fillText("ОЖИДАНИЕ СМЕНЫ / T&S PANIC", 384, 220);
    this.drawSeal(0);
    this.texture.needsUpdate = true;
  }

  drawCase(item: CaseInstance, stamp: Decision | "timeout" | null = null): void {
    const ctx = this.ctx;
    const accent = stamp === "timeout" ? SCENE_COLORS.coral : stamp ? actionHex(stamp) : SCENE_COLORS.cyan;
    ctx.fillStyle = SCENE_COLORS.paper;
    ctx.fillRect(0, 0, 768, 520);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 768, 42);
    ctx.fillStyle = "#182530";
    ctx.font = "700 25px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`ДЕЛО #${String(item.uid).padStart(4, "0")}  ·  ${item.handle}`.slice(0, 48), 42, 96);

    // Avatar badge
    ctx.fillStyle = `hsl(${item.avatarHue} 65% 52%)`;
    roundRect(ctx, 42, 120, 86, 86, 22);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 38px Manrope, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.initials, 85, 176);

    ctx.textAlign = "left";
    ctx.fillStyle = SCENE_COLORS.ink;
    ctx.font = "800 30px Manrope, sans-serif";
    ctx.fillText(item.categoryLabel.toUpperCase(), 152, 156, 560);
    ctx.fillStyle = "#5b6670";
    ctx.font = "600 24px Manrope, sans-serif";
    ctx.fillText(item.views, 152, 194);

    ctx.fillStyle = "#22313c";
    ctx.font = "600 32px Manrope, sans-serif";
    wrapText(ctx, item.text, 44, 262, 676, 44, 4);

    ctx.fillStyle = "rgba(77, 214, 229, 0.16)";
    roundRect(ctx, 40, 436, 688, 58, 12);
    ctx.fill();
    ctx.fillStyle = "#1d4c56";
    ctx.font = "700 23px monospace";
    ctx.fillText(item.sponsor ? "РЕКЛАМНЫЙ КОНТРАКТ · ВНИМАНИЕ ПРОДАЖ" : "ОЧЕРЕДЬ TRUST & SAFETY", 62, 474, 650);

    if (stamp) {
      ctx.save();
      ctx.translate(520, 350);
      ctx.rotate(-0.2);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = accent === SCENE_COLORS.cyan ? SCENE_COLORS.coral : accent;
      ctx.fillStyle = accent === SCENE_COLORS.cyan ? SCENE_COLORS.coral : accent;
      ctx.lineWidth = 10;
      roundRect(ctx, -190, -48, 380, 96, 12);
      ctx.stroke();
      ctx.font = "900 36px Manrope, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(stamp === "timeout" ? "SLA ПРОСРОЧЕН" : ACTION_STAMPS[stamp], 0, 4, 350);
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  private drawSeal(radius: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(77, 214, 229, 0.45)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(384, 345, 70 + radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  dispose(): void {
    this.texture.dispose();
  }
}
