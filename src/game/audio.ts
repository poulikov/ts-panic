import type { Decision } from "./types";

const MUTE_KEY = "game.muted";

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(value: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    // Storage can be blocked in private iframes; session mute still works.
  }
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private disposed = false;
  private musicMode: "off" | "menu" | "game" = "off";
  private intensity = 0;

  muted = readMuted();

  private readonly unlock = () => {
    if (this.ensureCtx()) this.startMusicTimer();
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
  };

  private startMusicTimer(): void {
    if (this.timer || this.musicMode === "off" || !this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.scheduleMusic(), 90);
  }

  constructor() {
    window.addEventListener("pointerdown", this.unlock);
    window.addEventListener("keydown", this.unlock);
  }

  private ensureCtx(): AudioContext | null {
    if (this.disposed || typeof window === "undefined" || !window.AudioContext) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.58;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.master);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic pseudo-noise so we never rely on Math.random in the project.
    let seed = 1234567;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
  }

  private tone(
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.15,
    endFreq?: number,
    destination?: AudioNode,
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.master || this.muted) return;
    const start = ctx.currentTime + Math.max(0, delay);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(destination ?? this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(delay: number, duration: number, volume: number, frequency: number, q = 1.2): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = this.noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = q;
    env.gain.setValueAtTime(volume, start);
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);
    src.connect(filter).connect(env).connect(this.master);
    src.start(start, 0, duration);
  }

  stamp(decision: Decision): void {
    if (this.muted) return;
    // Mechanical press common to all stamps.
    this.tone(150, 0, 0.11, "sine", 0.32, 48);
    this.noise(0, 0.08, 0.18, decision === "remove" ? 900 : 1500);

    if (decision === "remove") {
      this.noise(0.04, 0.22, 0.2, 1900, 0.8);
      this.tone(190, 0.02, 0.2, "sawtooth", 0.09, 70);
      this.tone(92, 0.09, 0.16, "square", 0.07, 55);
    } else if (decision === "keep") {
      this.tone(523.25, 0.04, 0.18, "triangle", 0.13);
      this.tone(659.25, 0.09, 0.2, "triangle", 0.12);
      this.tone(783.99, 0.14, 0.25, "sine", 0.13);
    } else {
      this.noise(0.03, 0.24, 0.12, 3200, 2);
      this.tone(440, 0.03, 0.12, "square", 0.06, 660);
      this.tone(660, 0.11, 0.12, "triangle", 0.12, 880);
      this.tone(880, 0.19, 0.2, "sine", 0.13);
    }
  }

  wrong(soft = false): void {
    if (soft) {
      this.tone(220, 0, 0.12, "triangle", 0.12, 170);
      this.tone(180, 0.1, 0.16, "triangle", 0.11, 130);
      return;
    }
    this.tone(165, 0, 0.26, "sawtooth", 0.14, 110);
    this.tone(155, 0.03, 0.28, "square", 0.08, 95);
    this.noise(0, 0.18, 0.14, 420, 1.5);
  }

  scan(): void {
    if (this.muted) return;
    this.tone(320, 0, 0.26, "sine", 0.13, 1320);
    this.tone(640, 0.12, 0.18, "triangle", 0.09, 1760);
  }

  coffee(): void {
    if (this.muted) return;
    for (let i = 0; i < 6; i++) {
      this.tone(340 + i * 90, i * 0.045, 0.1, "sine", 0.11, 540 + i * 110);
    }
    this.noise(0, 0.25, 0.08, 2400, 3);
  }

  event(): void {
    if (this.muted) return;
    this.tone(587, 0, 0.12, "square", 0.07);
    this.tone(784, 0.13, 0.12, "square", 0.07);
    this.tone(587, 0.26, 0.12, "square", 0.07);
  }

  tick(): void {
    if (this.muted) return;
    this.tone(980, 0, 0.045, "sine", 0.07);
  }

  ui(): void {
    if (this.muted) return;
    this.tone(520, 0, 0.055, "sine", 0.09, 680);
  }

  dayEnd(): void {
    if (this.muted) return;
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.09, 0.32, "triangle", 0.13));
  }

  victory(): void {
    if (this.muted) return;
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, i * 0.1, 0.38, "triangle", 0.14));
  }

  gameOver(): void {
    if (this.muted) return;
    [330, 294, 261, 196].forEach((f, i) => this.tone(f, i * 0.15, 0.32, "sawtooth", 0.09, f * 0.9));
    this.noise(0.45, 0.4, 0.14, 300, 1);
  }

  setMusicMode(mode: "off" | "menu" | "game"): void {
    this.musicMode = mode;
    if (mode === "off") {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return;
    }
    if (!this.ctx) return;
    this.startMusicTimer();
  }

  setIntensity(value: number): void {
    this.intensity = Math.max(0, Math.min(1, value));
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.musicMode === "off") return;
    if (this.muted) {
      this.nextNoteTime = Math.max(this.nextNoteTime, ctx.currentTime + 0.05);
      return;
    }
    const tempo = this.musicMode === "menu" ? 0.24 : 0.2 - this.intensity * 0.045;
    const bass = [110, 110, 130.81, 98, 110, 146.83, 130.81, 98];
    const lead = [440, 0, 523.25, 659.25, 0, 587.33, 523.25, 0, 392, 0, 493.88, 587.33, 0, 523.25, 493.88, 0];
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      const delay = Math.max(0, this.nextNoteTime - ctx.currentTime);
      const s = this.step;
      if (s % 2 === 0) {
        const bassFreq = bass[(s >> 1) % bass.length];
        this.tone(bassFreq, delay, tempo * 1.7, "triangle", this.musicMode === "menu" ? 0.05 : 0.075, bassFreq * 0.92, this.musicGain);
      }
      const note = lead[s % lead.length];
      if (note && (this.musicMode === "game" || s % 4 === 0)) {
        this.tone(note, delay, 0.11, "sine", 0.035 + this.intensity * 0.02, undefined, this.musicGain);
      }
      if (this.musicMode === "game" && s % 2 === 1) {
        // Soft percussive tick via oscillator, routed to music gain.
        this.tone(2200, delay, 0.025, "square", 0.012, 1200, this.musicGain);
      }
      this.nextNoteTime += tempo;
      this.step = (s + 1) % 64;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    writeMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.58, this.ctx.currentTime, 0.03);
    }
    if (!this.muted) this.ui();
    return this.muted;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.musicGain?.disconnect();
    this.master?.disconnect();
    this.master = null;
    this.musicGain = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
  }
}
