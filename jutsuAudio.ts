/**
 * STAGE 2 — Web Audio SFX for the 20 jutsu + Stage 2 events.
 * Standalone (own AudioContext, no dependency on audio.ts). Offline, zero assets.
 *
 * Wire-up: call `jsfx.configure(volume, muted)` wherever Engine.setSettings() runs.
 */
type Wave = OscillatorType;

class JutsuAudio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private nb: AudioBuffer | null = null;
  private vol = 0.7;
  private muted = false;
  private last = new Map<string, number>();

  configure(volume: number, muted: boolean) {
    this.vol = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : this.vol * 0.55;
  }

  private ensure(): boolean {
    if (this.muted || this.vol <= 0) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch {
        return false;
      }
      this.out = this.ctx.createGain();
      this.out.gain.value = this.vol * 0.55;
      this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.nb = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return true;
  }

  private gate(key: string, gap: number): boolean {
    const now = performance.now();
    if (now - (this.last.get(key) ?? -1e9) < gap) return false;
    this.last.set(key, now);
    return true;
  }

  private tone(f0: number, f1: number, dur: number, type: Wave, vol: number, delay = 0) {
    const c = this.ctx!;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.out!);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = "lowpass", delay = 0) {
    const c = this.ctx!;
    const t0 = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.nb!;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(Math.max(40, f0), t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.out!);
    s.start(t0, Math.random() * 0.45);
    s.stop(t0 + dur + 0.03);
  }

  /** Weapon cast SFX. `punch` = Lv7+ layered, punchier version. */
  play(b: string, punch = false) {
    if (!this.gate(`w:${b}`, 55) || !this.ensure()) return;
    const v = punch ? 1.35 : 1;
    const t = (a: number, z: number, d: number, ty: Wave, vol: number, dl = 0) => this.tone(a, z, d, ty, vol * v, dl);
    const n = (d: number, vol: number, a: number, z: number, ty: BiquadFilterType = "lowpass", dl = 0) => this.noise(d, vol * v, a, z, ty, dl);
    switch (b) {
      case "kunai": t(1100, 500, 0.08, "triangle", 0.14); n(0.05, 0.07, 5000, 2000, "highpass"); break;
      case "shuriken": t(1500, 900, 0.06, "square", 0.07); t(1800, 1000, 0.06, "square", 0.06, 0.05); n(0.08, 0.05, 6000, 3000, "highpass"); break;
      case "tag": t(300, 200, 0.07, "square", 0.09); n(0.05, 0.05, 3000, 1500, "bandpass"); break;
      case "senbon": t(2400, 1800, 0.04, "sine", 0.07); t(2600, 2000, 0.04, "sine", 0.06, 0.04); t(2200, 1700, 0.04, "sine", 0.05, 0.08); break;
      case "smoke": n(0.35, 0.14, 1400, 300); t(180, 90, 0.25, "sine", 0.08); break;
      case "fuma": t(260, 520, 0.18, "sawtooth", 0.07); n(0.25, 0.07, 2500, 700, "bandpass"); break;
      case "katon": n(0.4, 0.16, 900, 260); t(140, 70, 0.3, "sawtooth", 0.09); break;
      case "suiton": n(0.45, 0.12, 600, 1800, "bandpass"); t(220, 440, 0.35, "sine", 0.08); t(330, 660, 0.3, "sine", 0.05, 0.05); break;
      case "futon": n(0.2, 0.12, 4000, 1200, "bandpass"); t(900, 300, 0.15, "sawtooth", 0.05); break;
      case "doton": t(90, 45, 0.2, "square", 0.12); n(0.2, 0.13, 500, 140); break;
      case "clones": t(700, 1400, 0.1, "sine", 0.08); n(0.12, 0.08, 3000, 800, "highpass"); break;
      case "rasengan": t(200, 420, 0.4, "sawtooth", 0.06); t(205, 430, 0.4, "sawtooth", 0.05); n(0.35, 0.06, 3000, 1500, "bandpass"); break;
      case "chidori": n(0.22, 0.16, 6000, 2500, "highpass"); t(1800, 300, 0.16, "square", 0.06); t(2600, 500, 0.1, "square", 0.04, 0.03); break;
      case "spear": t(520, 180, 0.14, "sawtooth", 0.08); n(0.2, 0.1, 1200, 500, "bandpass"); break;
      case "amaterasu": t(70, 55, 0.5, "sawtooth", 0.09); n(0.5, 0.1, 500, 200); t(1200, 800, 0.2, "sine", 0.025, 0.1); break;
      case "birds": t(1400, 900, 0.08, "triangle", 0.07); t(1700, 1100, 0.08, "triangle", 0.06, 0.06); break;
      case "samehada": n(0.18, 0.17, 2600, 500, "bandpass"); t(160, 70, 0.16, "sawtooth", 0.1); break;
      case "rasenshuriken": t(180, 900, 0.5, "sawtooth", 0.07); n(0.5, 0.12, 1500, 5000, "bandpass"); break;
      case "kirin": n(0.7, 0.22, 7000, 400); t(60, 30, 0.7, "sawtooth", 0.18); t(2200, 100, 0.35, "square", 0.07); break;
      case "susanoo": t(110, 60, 0.5, "sawtooth", 0.12); t(330, 990, 0.4, "sine", 0.06); n(0.4, 0.12, 1800, 500, "bandpass"); break;
      default: t(600, 300, 0.08, "triangle", 0.08);
    }
    if (punch) { this.tone(110, 45, 0.16, "sine", 0.2); this.tone(220, 90, 0.1, "triangle", 0.06); }
  }

  /** Stage 2 events: dash, overdrive, evolve, card, crate, barrel, ramen, onigiri, scroll, ryo, bomb, freeze, orb, reroll, boom, hit */
  event(kind: string) {
    const gap = kind === "orb" ? 35 : kind === "ryo" ? 40 : kind === "hit" ? 45 : 70;
    if (!this.gate(`e:${kind}`, gap) || !this.ensure()) return;
    const arp = (notes: number[], type: Wave, vol: number, step = 0.07, dur = 0.22) => notes.forEach((f, i) => this.tone(f, f * 1.01, dur, type, vol, i * step));
    switch (kind) {
      case "dash": this.noise(0.14, 0.14, 3500, 800, "bandpass"); this.tone(600, 300, 0.1, "sine", 0.06); break;
      case "overdrive": arp([330, 440, 554, 660, 880, 1109], "sawtooth", 0.06, 0.06, 0.35); this.noise(0.6, 0.1, 400, 4000, "bandpass"); break;
      case "overdriveEnd": this.tone(660, 220, 0.4, "sine", 0.09); break;
      case "evolve": arp([392, 494, 587, 784, 988, 1175], "square", 0.05, 0.09, 0.4); this.tone(98, 196, 0.8, "sawtooth", 0.1); this.noise(0.9, 0.12, 300, 6000, "bandpass"); break;
      case "card": this.tone(660, 990, 0.1, "triangle", 0.07); break;
      case "reroll": this.tone(500, 800, 0.08, "square", 0.05); this.tone(700, 1100, 0.08, "square", 0.05, 0.07); break;
      case "crate": this.noise(0.12, 0.15, 1800, 300); this.tone(160, 90, 0.1, "square", 0.08); break;
      case "barrel": case "boom": this.noise(0.45, 0.24, 1600, 120); this.tone(110, 40, 0.35, "sine", 0.2); break;
      case "hit": this.noise(0.05, 0.06, 2400, 900, "bandpass"); break;
      case "ramen": arp([440, 554, 659, 880], "triangle", 0.07, 0.08); break;
      case "onigiri": arp([523, 659], "triangle", 0.07, 0.07); break;
      case "scroll": arp([880, 1109, 1319, 1760], "sine", 0.06, 0.05, 0.3); break;
      case "ryo": this.tone(1320, 1760, 0.07, "square", 0.045); this.tone(1760, 2200, 0.09, "square", 0.04, 0.05); break;
      case "bomb": this.noise(0.9, 0.3, 2400, 60); this.tone(70, 28, 0.7, "sine", 0.3); this.tone(200, 50, 0.4, "sawtooth", 0.1); break;
      case "freeze": this.tone(2400, 1200, 0.5, "sine", 0.07); this.tone(1800, 900, 0.6, "sine", 0.05, 0.05); this.noise(0.4, 0.06, 7000, 3000, "highpass"); break;
      case "orb": this.tone(1000 + Math.random() * 200, 1500, 0.05, "sine", 0.04); break;
      case "full": arp([784, 988, 1175], "triangle", 0.07, 0.06); break;
      default: this.tone(500, 400, 0.05, "triangle", 0.05);
    }
  }
}

export const jsfx = new JutsuAudio();
