// Basic procedural Web Audio SFX (zero audio files). Stage 4 expands this with music layers.
type OscType = OscillatorType;

class AudioSys {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private volume = 0.7;
  private muted = false;
  private last: Record<string, number> = {};

  /** Must be called from a user gesture at least once. */
  init(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume * 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  configure(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : volume * 0.5;
  }

  private gate(name: string, gap: number): boolean {
    const now = performance.now();
    if (now - (this.last[name] ?? 0) < gap) return false;
    this.last[name] = now;
    return true;
  }

  private tone(freq: number, dur: number, type: OscType = "square", vol = 0.2, slide = 0, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.master || this.muted) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol = 0.2, freq = 1800, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.master || !this.noiseBuf || this.muted) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.25), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  click(): void {
    this.tone(660, 0.05, "square", 0.12);
  }
  shoot(kind = 0): void {
    if (!this.gate("shoot", 45)) return;
    this.tone(kind === 1 ? 900 : 520, 0.06, "square", 0.05, -240);
  }
  melee(): void {
    if (!this.gate("melee", 60)) return;
    this.noise(0.09, 0.12, 2600);
  }
  hit(): void {
    if (!this.gate("hit", 35)) return;
    this.tone(180, 0.05, "square", 0.06, -60);
  }
  kill(): void {
    if (!this.gate("kill", 40)) return;
    this.tone(260, 0.1, "triangle", 0.09, -150);
    this.noise(0.06, 0.05, 1500);
  }
  gem(): void {
    if (!this.gate("gem", 50)) return;
    this.tone(880 + Math.random() * 200, 0.06, "square", 0.05, 300);
  }
  hurt(): void {
    if (!this.gate("hurt", 120)) return;
    this.tone(150, 0.2, "sawtooth", 0.16, -90);
    this.noise(0.12, 0.12, 900);
  }
  dodge(): void {
    this.tone(1200, 0.08, "triangle", 0.07, 400);
  }
  heal(): void {
    this.tone(520, 0.1, "triangle", 0.1, 0);
    this.tone(780, 0.14, "triangle", 0.1, 0, 0.08);
  }
  levelUp(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, "square", 0.1, 0, i * 0.08));
  }
  special(): void {
    this.noise(0.45, 0.22, 3200);
    this.tone(220, 0.4, "sawtooth", 0.12, 440);
  }
  boom(): void {
    this.noise(0.4, 0.25, 900);
    this.tone(90, 0.3, "sawtooth", 0.18, -50);
  }
  zap(): void {
    if (!this.gate("zap", 50)) return;
    this.tone(1400, 0.07, "sawtooth", 0.06, -900);
  }
  wave(): void {
    this.tone(330, 0.25, "square", 0.1, 0);
    this.tone(495, 0.35, "square", 0.1, 0, 0.12);
  }
  boss(): void {
    this.tone(70, 0.7, "sawtooth", 0.2, 30);
    this.tone(75, 0.7, "square", 0.12, 20, 0.05);
  }
  victory(): void {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, "square", 0.11, 0, i * 0.12));
  }
  gameover(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.28, "triangle", 0.13, 0, i * 0.16));
  }
}

export const sfx = new AudioSys();
