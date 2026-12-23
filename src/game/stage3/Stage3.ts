/* ============================================================================
   STAGE 3 — Stage3.ts · the controller (engine.s3).
   Endless survival director + 6 stages + 6 archetypes + 6 villains + declutter + records.
   See STAGE3_PATCHES.md for the (tiny) Engine anchors that call these hooks.
   ========================================================================== */
import {
  S3Host, S3Enemy, World3, Zone, Bullet, Shock, Blast, Pull, SpawnOpts, ArchId, Diff3, StageId3, Pt, Stage3HudState, DIFF, BASE_KIND,
  S3_LIMITS, TUNING, TAU, clamp, clamp01, angDiff, enemyCap, safeSpawnPoint, TeleCol,
} from "./host3";
import { stepArch, initArch, guardArch, onKillArch, drawArch, drawArchGround, dmgScaleW } from "./enemies3";
import { stepVillain, drawVillain, drawVillainGround, guardVillain, villainCanContact, vstate, bossInfo, VILLAINS } from "./villains";
import { Director } from "./waveDirector";
import { Ambient, buildFloor, stageOf, STAGE_IDS } from "./stages6";
import { getPrefs3, setPrefs3, getRec3, recordRun3, addBossKill3, Rec3, LastRun3 } from "./storage3";
import { TELE, drawText, drawBubble, glowDisc, ringStroke, pxDisc } from "./draw3";

interface Tag { x: number; y: number; text: string; col: string; t: number }
interface BannerItem { id: number; text: string; sub: string; col: string; t: number }
interface TBuf { x: number; y: number; sum: number; until: number; color: string; scale?: number }

function compact<T extends { dead: boolean }>(a: T[]): void {
  let j = 0;
  for (let i = 0; i < a.length; i++) if (!a[i].dead) a[j++] = a[i];
  a.length = j;
}

export class Stage3 {
  /** true → Stage 3 owns spawning/AI/drawing of enemies (always true unless you call setActive(false)) */
  active = true;
  endless = true;
  diffId: Diff3 = "jonin";
  stageId: StageId3 = "cedar";

  readonly dir = new Director();
  private amb: Ambient | null = null;
  private floor: HTMLCanvasElement | null = null;
  readonly w: World3;
  private timers: { t: number; fn: () => void }[] = [];
  private tags: Tag[] = [];
  private queue: BannerItem[] = [];
  private cur: BannerItem | null = null;
  private bannerId = 0;
  private bullets: Bullet[] = []; private zones: Zone[] = []; private shocks: Shock[] = [];
  private blasts: Blast[] = []; private pulls: Pull[] = [];
  private eclipseT = 0; private eclipse = 0;
  private hurtCd = 0; private contactCd = 0;
  private time = 0; private ended = false; private cpT = 0; private cpWave = 0;
  private rec: Rec3 = getRec3("cedar");
  private lastRun: LastRun3 | null = null;
  private victoryPending = false;
  // text gating
  private tbuf = new Map<string, TBuf>(); private live: number[] = []; private flushing = false; private suppress = 0; private spread = 0;
  private tokens = { n: 0 };
  private aliveList: S3Enemy[] = [];

  constructor(private g: S3Host) {
    const self = this;
    this.w = {
      g, dt: 1 / 60, time: 0, wave: 1, stageId: "cedar", endless: true, diff: DIFF.jonin, diffId: "jonin", eclipse: 0,
      bullets: this.bullets, zones: this.zones, shocks: this.shocks, blasts: this.blasts, pulls: this.pulls,
      get dashTokens() { return self.tokens.n; }, set dashTokens(v: number) { self.tokens.n = v; },
      hurt: (d, sx, sy, push) => this.hurt(d, sx, sy, push),
      say: (e, text, dur = 1.6) => { if (e.s3) e.s3.bubble = { text, t: 0, dur }; },
      tag: (x, y, text, col) => { this.tags.push({ x, y, text, col, t: 0 }); if (this.tags.length > 6) this.tags.shift(); },
      spawn: (a, x, y, o) => this.spawn(a, x, y, o),
      alloc: (x, y) => this.alloc(x, y),
      forceEclipse: (sec) => { this.eclipseT = Math.max(this.eclipseT, sec); },
      vanish: (e) => this.vanish(e),
      killSilently: (e) => this.killSilently(e),
      later: (sec, fn) => { this.timers.push({ t: sec, fn }); },
      dmgScale: () => dmgScaleW(this.dir.wave) * this.w.diff.dmg,
      alive: () => this.alive(),
      addsAlive: () => this.alive().filter((e) => !e.boss && e.s3!.arch !== "villain").length,
      safeSpawn: (avoid, minD) => safeSpawnPoint(this.g, avoid, minD),
      circle: (x, y, r, delay, dmg, col, o) => this.addZone({ kind: "circle", x, y, r, delay, dmg, col, ...o }),
      line: (x, y, a, len, wd, delay, dmg, col, o) => this.addZone({ kind: "line", x, y, a, len, w: wd, delay, dmg, col, ...o }),
      orb: (x, y, a, speed, r, dmg, col, o) => {
        const b: Bullet = { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, dmg, life: 5, t: 0, col, kind: "orb", warm: 0, homing: 0, dead: false, ...o };
        this.bullets.push(b); return b;
      },
      shock: (x, y, o) => {
        const s: Shock = { x, y, R: 10, speed: 150, maxR: 180, thick: 5, dmg: 10, col: "#ffffff", hit: false, gapA: 0, gapW: 0, push: 20, dead: false, ...o };
        this.shocks.push(s); return s;
      },
      blast: (x, y, r, dmg, edmg, delay, col = "#ffb347") => {
        const b: Blast = { x, y, r, dmg, edmg, t: delay, fired: false, col, dead: false, vis: 0 };
        this.blasts.push(b); return b;
      },
      banner: (text, sub = "", col = "#ffb13b") => this.banner(text, sub, col),
      fountain: (x, y, xp) => this.fountain(x, y, xp),
    };
    this.applyPrefs();
  }

  /* ------------------------------------------------------------------ lifecycle */
  private applyPrefs(): void {
    const pr = getPrefs3();
    this.diffId = pr.diff; this.endless = pr.endless;
    this.w.diffId = pr.diff; this.w.diff = DIFF[pr.diff]; this.w.endless = pr.endless;
  }
  /** Stage3Select calls this through prefs; you may also call it from App before startRun(). */
  setMode(diff: Diff3, endless: boolean): void { setPrefs3({ diff, endless }); this.applyPrefs(); }
  setActive(v: boolean): void { this.active = v; }

  reset(stageId?: string): void {
    this.applyPrefs();
    const pr = getPrefs3();
    const id = (STAGE_IDS as string[]).includes(stageId || "") ? (stageId as StageId3) : (STAGE_IDS as string[]).includes(pr.lastStage) ? (pr.lastStage as StageId3) : "cedar";
    this.stageId = id; this.w.stageId = id;
    setPrefs3({ lastStage: id });
    const st = stageOf(id);
    this.floor = buildFloor(id);
    this.amb = new Ambient(id);
    this.dir.reset(st.waveSeconds, st.bias);
    this.timers.length = 0; this.tags.length = 0; this.queue.length = 0; this.cur = null;
    this.bullets.length = 0; this.zones.length = 0; this.shocks.length = 0; this.blasts.length = 0; this.pulls.length = 0;
    this.eclipse = 0; this.eclipseT = 0; this.hurtCd = 0; this.contactCd = 0; this.time = 0; this.ended = false; this.cpT = 0; this.cpWave = 1;
    this.victoryPending = false; this.tokens.n = 0;
    this.tbuf.clear(); this.live.length = 0; this.suppress = 0; this.flushing = false;
    this.rec = getRec3(id); this.lastRun = null;
    this.g.wave = 1;
    this.active = true;
  }
  destroy(): void {
    if (!this.ended && this.time > 3) this.checkpoint(false);
    this.timers.length = 0;
  }

  /* ------------------------------------------------------------------ records */
  private checkpoint(final: boolean, victory = false): void {
    this.lastRun = recordRun3({ stageId: this.stageId, wave: this.dir.wave, time: this.time, score: this.g.score, diff: this.diffId, endless: this.endless, victory, final });
    this.rec = getRec3(this.stageId);
  }
  /** Optional: call from the Engine's game-over / victory path. Idempotent. */
  onEnd(victory = false): void {
    if (this.ended) return;
    this.ended = true;
    this.checkpoint(true, victory);
  }
  getLastRun(): LastRun3 | null { return this.lastRun; }

  /* ------------------------------------------------------------------ small helpers */
  alive(): S3Enemy[] {
    const out: S3Enemy[] = [];
    for (const e of this.g.enemies) if (e.s3 && !e.dead && !e.s3.gone) out.push(e);
    return out;
  }
  owns(e: object): boolean { return this.active && !!(e as S3Enemy).s3; }
  private onScreen(x: number, y: number, m: number): boolean {
    const g = this.g;
    return x > g.camX - m && x < g.camX + g.viewW + m && y > g.camY - m && y < g.camY + g.viewH + m;
  }
  safeSpawn(): Pt { return safeSpawnPoint(this.g); }
  enemyCap(wave = this.dir.wave): number { return enemyCap(wave); }
  get wave(): number { return this.dir.wave; }
  /** read-only view of live telegraph zones (debug / bots / tests) */
  zonesRef(): readonly Zone[] { return this.zones; }

  private addZone(o: Partial<Zone> & Pick<Zone, "kind" | "x" | "y" | "delay" | "dmg" | "col">): Zone {
    const z: Zone = { a: 0, len: 0, w: 0, r: 0, t: 0, fx: "none", warn: false, fired: false, dead: false, ...o } as Zone;
    this.zones.push(z);
    if (this.zones.length > 90) this.zones.shift();
    return z;
  }
  private banner(text: string, sub: string, col: string): void {
    if (this.cur && this.cur.text === text) return;
    if (this.queue.some((q) => q.text === text)) return;
    this.queue.push({ id: ++this.bannerId, text, sub, col, t: 0 });
    if (this.queue.length > 3) this.queue.shift();
  }
  private hurt(dmg: number, sx: number, sy: number, push = 0): boolean {
    const p = this.g.p;
    if (p.hp <= 0 || p.invuln > 0 || this.hurtCd > 0 || dmg <= 0) return false;
    this.g.hurtPlayer(Math.max(1, Math.round(dmg)));
    this.hurtCd = 0.1;
    if (push) {
      const a = Math.atan2(p.y - sy, p.x - sx);
      p.x += Math.cos(a) * push * 0.25; p.y += Math.sin(a) * push * 0.25;
      this.g.clampPlayer();
    }
    return true;
  }
  private fountain(x: number, y: number, xp: number): void {
    for (let i = 0; i < 10; i++) {
      this.timers.push({ t: i * 0.07, fn: () => { this.g.burst(x, y, 4, ["#ffd24a", "#fff3a0"], 90, 0.55, 1.5, 40); this.g.gainXp(xp / 10); } });
    }
  }

  /* ------------------------------------------------------------------ spawning */
  alloc(x: number, y: number): S3Enemy | null {
    const g = this.g, n0 = g.enemies.length;
    g.spawnEnemy(BASE_KIND, false, x, y);
    if (g.enemies.length <= n0) return null;
    for (let i = g.enemies.length - 1; i >= Math.max(0, g.enemies.length - 4); i--) {
      const e = g.enemies[i];
      if (!e.s3 && !e.dead) { e.x = x; e.y = y; return e; }
    }
    return null;
  }
  spawn(arch: ArchId, x: number, y: number, o: SpawnOpts = {}): S3Enemy | null {
    const e = this.alloc(x, y);
    if (!e) return null;
    initArch(e, arch, this.w, o);
    return e;
  }
  vanish(e: S3Enemy): void {
    if (!e.s3) return;
    e.s3.gone = true; e.dead = true; e.hp = 0;
    if (e.s3.tokenHeld) { e.s3.tokenHeld = false; this.tokens.n = Math.max(0, this.tokens.n - 1); }
  }
  /** kill through the Engine (score/XP/orbs) without a floating damage number */
  killSilently(e: S3Enemy): void {
    if (e.dead || !e.s3) return;
    e.s3.noGuard = true;
    this.suppress++;
    try {
      e.hp = 0.01; this.g.damageEnemy(e, 1);
      if (!e.dead) { e.hp = 0.01; this.g.damageEnemy(e, 99999); }
    } finally { this.suppress--; }
    if (!e.dead) this.vanish(e);
  }

  /* ------------------------------------------------------------------ engine hooks */
  /** Engine.damageEnemy: `base = this.s3.guard(e, base); if (base <= 0) return;` */
  guard(e: object, base: number, _o?: unknown): number {
    void _o;
    const en = e as S3Enemy;
    if (!this.active || !en.s3) return base;
    if (en.s3.arch === "villain") return guardVillain(en, base);
    return guardArch(en, base, this.w, this.g.p.x, this.g.p.y);
  }
  /** Engine.killEnemy: first line `this.s3.onKill(e)` */
  onKill(e: object): void {
    const en = e as S3Enemy;
    if (!this.active || !en.s3) return;
    if (en.s3.arch === "villain") this.villainDown(en);
    else onKillArch(en, this.w);
  }
  /** Engine.killEnemy: `if (e.boss && this.s3.onBossWin()) this.winT = 1.6;` — true ONLY for the final boss of Challenge mode */
  onBossWin(): boolean {
    if (!this.active) return true;
    if (this.victoryPending) { this.victoryPending = false; this.onEnd(true); return true; }
    return false;
  }
  burstCount(n: number, cur: number): number {
    const cap = S3_LIMITS.parts, free = cap - cur;
    if (free <= 0) return 0;
    if (cur > cap * 0.6) n = Math.ceil(n * (free / (cap * 0.4)));
    return Math.max(0, Math.min(n, free));
  }
  /** Engine.addText gate → null = swallow, else x-offset to add (slight horizontal spread). */
  textGate(x: number, y: number, str: string, color?: string, scale?: number): number | null {
    if (!this.active || this.flushing) return 0;
    if (this.suppress > 0) return null;
    const s = String(str).trim();
    if (!/^[+-]?\d+$/.test(s)) { this.live.push(this.time + 0.9); return 0; }
    if (this.live.length >= S3_LIMITS.texts) return null;
    const n = parseInt(s.replace("+", ""), 10), key = ((x / 22) | 0) + ":" + ((y / 22) | 0), f = this.tbuf.get(key);
    if (f && this.time < f.until) { f.sum += n; f.x = x; f.y = y; if (color) f.color = color; return null; }
    this.tbuf.set(key, { x, y, sum: 0, until: this.time + TUNING.textMerge, color: color || "#ffffff", scale });
    this.live.push(this.time + 0.8);
    this.spread = (this.spread + 1) % 5;
    return (this.spread - 2) * 2.5;
  }
  private flushText(): void {
    const now = this.time;
    if (this.live.length) this.live = this.live.filter((t) => t > now);
    if (!this.tbuf.size) return;
    for (const [k, f] of this.tbuf) {
      if (now < f.until) continue;
      this.tbuf.delete(k);
      if (f.sum > 0 && this.live.length < S3_LIMITS.texts) {
        this.flushing = true;
        this.g.addText(f.x, f.y - 4, String(f.sum), f.color, f.scale);
        this.flushing = false;
        this.live.push(now + 0.8);
      }
    }
  }

  /* ------------------------------------------------------------------ update */
  update(dt0: number): void {
    if (!this.active) return;
    const g = this.g, w = this.w;
    const dt = Math.min(dt0, 0.05);
    if (g.p.hp <= 0) { this.onEnd(false); return; }
    this.time += dt;
    w.dt = dt; w.time = this.time; w.wave = this.dir.wave;
    if (this.eclipseT > 0) { this.eclipseT -= dt; this.eclipse = Math.min(1, this.eclipse + dt * 0.7); }
    else this.eclipse = Math.max(0, this.eclipse - dt * 0.7);
    w.eclipse = this.eclipse;
    this.hurtCd = Math.max(0, this.hurtCd - dt); this.contactCd = Math.max(0, this.contactCd - dt);

    this.dir.update(w, dt);
    g.wave = this.dir.wave;
    this.runTimers(dt);

    const list = this.alive();
    for (const e of list) {
      if (e.dead) continue;
      if (e.s3!.arch === "villain") stepVillain(e, w); else stepArch(e, w);
    }
    this.separate(list, dt);
    const b = g.bounds;
    for (const e of list) {
      if (e.dead) continue;
      e.x = clamp(e.x, b.x0 + e.r, b.x1 - e.r); e.y = clamp(e.y, b.y0 + e.r, b.y1 - e.r);
    }
    this.contacts(list);
    this.updateZones(dt); this.updateBullets(dt); this.updateShocks(dt); this.updateBlasts(dt); this.updatePulls(dt);
    for (const t of this.tags) { t.t += dt; t.y -= 9 * dt; }
    this.tags = this.tags.filter((t) => t.t < 0.85);
    this.updateBanner(dt);
    this.flushText();
    this.amb?.update(dt, g.viewW, g.viewH);

    // drop vanished records from the Engine array (we flagged them gone)
    let any = false;
    for (const e of g.enemies) if (e.s3 && e.s3.gone) { any = true; break; }
    if (any) { for (let i = g.enemies.length - 1; i >= 0; i--) if (g.enemies[i].s3?.gone) g.enemies.splice(i, 1); }
    this.aliveList = this.alive();

    // checkpoints: every wave change + every 5s
    this.cpT += dt;
    if (this.dir.wave !== this.cpWave || this.cpT > 5) { this.cpWave = this.dir.wave; this.cpT = 0; this.checkpoint(false); }
  }

  private runTimers(dt: number): void {
    const T = this.timers;
    for (let i = 0; i < T.length; i++) {
      T[i].t -= dt;
      if (T[i].t <= 0) { const f = T[i].fn; T.splice(i, 1); i--; f(); }
    }
  }
  private updateBanner(dt: number): void {
    if (this.cur) { this.cur.t += dt; if (this.cur.t > 2.6) this.cur = null; }
    if (!this.cur && this.queue.length) this.cur = this.queue.shift()!;
  }

  private separate(list: S3Enemy[], dt: number): void {
    const k = Math.min(1, 16 * dt), n = list.length;
    const mass = (e: S3Enemy) => (e.boss ? 40 : e.r * e.r);
    for (let i = 0; i < n; i++) {
      const a = list[i];
      for (let j = i + 1; j < n; j++) {
        const b = list[j], min = a.r + b.r + TUNING.sepGap;
        let dx = b.x - a.x; if (dx > min || dx < -min) continue;
        let dy = b.y - a.y; if (dy > min || dy < -min) continue;
        const d2 = dx * dx + dy * dy; if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 0.01) { const an = Math.random() * TAU; dx = Math.cos(an); dy = Math.sin(an); d = 0; } else { dx /= d; dy /= d; }
        const ov = (min - d) * k, ma = mass(a), mb = mass(b), wa = mb / (ma + mb), wb = ma / (ma + mb);
        const pa = Math.min(1.8, ov * wa), pb = Math.min(1.8, ov * wb);
        a.x -= dx * pa; a.y -= dy * pa; b.x += dx * pb; b.y += dy * pb;
      }
    }
  }

  private contacts(list: S3Enemy[]): void {
    const p = this.g.p, w = this.w;
    if (this.contactCd > 0) return;
    for (const e of list) {
      const s = e.s3!;
      if (e.dead || e.freeze > 0 || e.stun > 0 || s.t < 0.4 || s.hitCd > 0 || s.arch === "beetle") continue;
      if (s.arch === "villain" && !villainCanContact(e)) continue;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      if (d > e.r + p.r * 0.85 + 1) continue;
      const dash = s.arch === "charger" && s.st === 2;
      if (!this.hurt(e.dmg * (dash ? 1.4 : 1), e.x, e.y, 20)) continue;
      const nx = dx / (d || 1), ny = dy / (d || 1);
      s.hitCd = TUNING.contactCd; s.recoil = s.arch === "villain" ? 0 : 0.35;
      e.kx -= nx * (s.arch === "villain" ? 40 : 150); e.ky -= ny * (s.arch === "villain" ? 40 : 150);
      if (dash) { s.st = 3; s.stT = 0.9; if (s.tokenHeld) { s.tokenHeld = false; w.dashTokens = Math.max(0, w.dashTokens - 1); } }
      this.contactCd = TUNING.globalContactCd;
      break;
    }
  }

  private updateZones(dt: number): void {
    const p = this.g.p;
    for (const z of this.zones) {
      z.t += dt;
      if (!z.fired && z.t >= z.delay) {
        z.fired = true;
        if (!z.warn && z.dmg > 0) {
          let hit = false;
          if (z.kind === "circle") hit = Math.hypot(p.x - z.x, p.y - z.y) <= z.r + p.r * 0.4;
          else {
            const c = Math.cos(z.a), s = Math.sin(z.a), px = p.x - z.x, py = p.y - z.y;
            const lx = px * c + py * s, ly = -px * s + py * c;
            hit = lx > -p.r * 0.5 && lx < z.len + p.r * 0.5 && Math.abs(ly) <= z.w / 2 + p.r * 0.45;
          }
          if (hit) this.hurt(z.dmg, z.x, z.y, 6);
        }
        if (z.fx === "boom" || (!z.warn && z.dmg > 0)) {
          const big = z.kind === "circle" ? z.r : 24;
          this.g.burst(z.kind === "circle" ? z.x : z.x + Math.cos(z.a) * z.len * 0.5, z.kind === "circle" ? z.y : z.y + Math.sin(z.a) * z.len * 0.5, Math.min(10, 3 + (big / 8) | 0), [TELE[z.col], "#ffffff"], 70, 0.35, 1.5);
          if (z.fx === "boom" && big > 40) this.g.shake(3);
        }
        z.onFire?.(z);
      }
      if (z.fired && z.t > z.delay + 0.2) z.dead = true;
    }
    compact(this.zones);
  }

  private updateBullets(dt: number): void {
    const p = this.g.p, b0 = this.g.bounds;
    for (const b of this.bullets) {
      b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.t > b.life || b.x < b0.x0 - 60 || b.x > b0.x1 + 60 || b.y < b0.y0 - 60 || b.y > b0.y1 + 60) { b.dead = true; continue; }
      if (b.warm > 0) { b.warm -= dt; continue; }
      if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r * 0.6) {
        if (this.hurt(b.dmg, b.x, b.y, 5)) { b.dead = true; this.g.burst(b.x, b.y, 4, [b.col, "#ffffff"], 50, 0.25, 1); }
      }
    }
    compact(this.bullets);
  }
  private updateShocks(dt: number): void {
    const p = this.g.p;
    for (const s of this.shocks) {
      s.R += s.speed * dt;
      if (s.R > s.maxR) { s.dead = true; continue; }
      if (s.hit || s.dmg <= 0) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (Math.abs(d - s.R) > s.thick / 2 + p.r * 0.5) continue;
      if (s.gapW > 0 && Math.abs(angDiff(s.gapA, Math.atan2(p.y - s.y, p.x - s.x))) < s.gapW / 2) continue;
      if (this.hurt(s.dmg, s.x, s.y, s.push)) s.hit = true;
    }
    compact(this.shocks);
  }
  private updateBlasts(dt: number): void {
    const p = this.g.p;
    for (const b of this.blasts) {
      if (!b.fired) {
        b.t -= dt;
        if (b.t > 0) continue;
        b.fired = true; b.vis = 0.28;
        this.g.burst(b.x, b.y, 8, [b.col, "#fff3a0", "#ff7b3a"], 90, 0.4, 2);
        this.g.shake(2);
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + p.r * 0.5) this.hurt(b.dmg, b.x, b.y, 14);
        for (const e of this.g.enemies) {
          if (e.dead || (e.s3 && e.s3.popped)) continue;
          if (Math.hypot(e.x - b.x, e.y - b.y) <= b.r + e.r) this.g.damageEnemy(e, e.boss ? b.edmg * 0.08 : b.edmg);
        }
      } else { b.vis -= dt; if (b.vis <= 0) b.dead = true; }
    }
    compact(this.blasts);
  }
  private updatePulls(dt: number): void {
    const p = this.g.p;
    for (let i = this.pulls.length - 1; i >= 0; i--) {
      const q = this.pulls[i];
      q.t -= dt;
      if (q.t <= 0) { this.pulls.splice(i, 1); continue; }
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d < q.r && d > 4) {
        const f = q.k * dt * (1 - 0.4 * (d / q.r));
        p.x += (dx / d) * f; p.y += (dy / d) * f;
        this.g.clampPlayer();
      }
    }
  }

  /* ------------------------------------------------------------------ villain rewards */
  private villainDown(e: S3Enemy): void {
    const v = vstate(e)!, def = VILLAINS[v.id], w = this.w, g = this.g;
    for (const b of this.bullets) b.dead = true;
    for (const z of this.zones) if (z.dmg > 0) z.dead = true;
    g.burst(e.x, e.y, 24, [def.glow, "#ffffff", "#ffd24a"], 120, 0.7, 2);
    if (v.intro) {
      this.fountain(e.x, e.y, 10);
      this.banner("CHALLENGER DOWN", "+BONUS XP", def.glow);
      return;
    }
    const bonus = Math.round(TUNING.bossScore * v.ms * w.diff.score);
    g.score += bonus;
    g.healPlayer(g.p.maxHp * TUNING.bossHeal, true);
    this.fountain(e.x, e.y, TUNING.bossXp * (1 + v.ms * 0.25));
    this.shocks.push({ x: e.x, y: e.y, R: 8, speed: 430, maxR: 560, thick: 4, dmg: 0, col: "#ffd24a", hit: true, gapA: 0, gapW: 0, push: 0, dead: false });
    for (const o of this.alive()) {                                   // clean trash purge, rippling outward
      if (o === e || o.boss) continue;
      const d = Math.hypot(o.x - e.x, o.y - e.y);
      this.timers.push({ t: d / 430, fn: () => { if (!o.dead && o.s3 && !o.s3.gone) this.killSilently(o); } });
    }
    g.shake(10);
    this.banner("MILESTONE CLEARED", `+${bonus.toLocaleString("en-US")} · HP RESTORED`, "#5be3c9");
    this.dir.bossDown(w, e);
    addBossKill3(this.stageId);
    if (!this.endless && this.dir.finalBossDown) this.victoryPending = true;
  }

  /* ------------------------------------------------------------------ drawing */
  /** Engine floor blit: `if (!this.s3.drawFloor(ctx)) { …existing… }` */
  drawFloor(ctx: CanvasRenderingContext2D): boolean {
    if (!this.active || !this.floor) return false;
    const g = this.g, f = this.floor, b = g.bounds;
    const sx = clamp(Math.floor(g.camX - b.x0) - 2, 0, f.width), sy = clamp(Math.floor(g.camY - b.y0) - 2, 0, f.height);
    const sw = clamp(Math.ceil(g.viewW) + 4, 1, f.width - sx), sh = clamp(Math.ceil(g.viewH) + 4, 1, f.height - sy);
    if (sw <= 0 || sh <= 0) return true;
    ctx.drawImage(f, sx, sy, sw, sh, b.x0 + sx, b.y0 + sy, sw, sh);
    return true;
  }
  drawEnemy(ctx: CanvasRenderingContext2D, e: object): boolean {
    const en = e as S3Enemy;
    if (!this.active || !en.s3) return false;
    if (!this.onScreen(en.x, en.y, 44)) return true;
    if (en.s3.arch === "villain") drawVillain(ctx, en, this.w); else drawArch(ctx, en, this.w);
    return true;
  }
  drawGround(ctx: CanvasRenderingContext2D): void {
    if (!this.active) return;
    const t = this.time;
    for (const e of this.aliveList) {
      if (e.dead || !this.onScreen(e.x, e.y, 70)) continue;
      if (e.s3!.arch === "villain") drawVillainGround(ctx, e); else drawArchGround(ctx, e, this.w);
    }
    for (const q of this.pulls) {
      const ph = 1 - q.t / 0.9, col = q.k > 0 ? "#5bd8ff" : "#ffffff";
      ringStroke(ctx, q.x, q.y, q.k > 0 ? q.r * (1 - 0.5 * ph) : q.r * (0.4 + 0.6 * ph), col, 0.5, 1, [2, 3]);
      ringStroke(ctx, q.x, q.y, q.k > 0 ? q.r * (0.7 - 0.4 * ph) : q.r * (0.2 + 0.5 * ph), col, 0.35, 1, [2, 3]);
    }
    for (const z of this.zones) {
      if (z.kind === "circle" ? !this.onScreen(z.x, z.y, z.r + 12) : !this.onScreen(z.x + Math.cos(z.a) * z.len * 0.5, z.y + Math.sin(z.a) * z.len * 0.5, z.len * 0.5 + 40)) continue;
      this.drawZone(ctx, z, t);
    }
    for (const s of this.shocks) {
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - (s.R / s.maxR) * 0.55);
      ctx.strokeStyle = s.col; ctx.lineWidth = s.thick;
      ctx.beginPath();
      if (s.gapW > 0) ctx.arc(s.x, s.y, s.R, s.gapA + s.gapW / 2, s.gapA + TAU - s.gapW / 2); else ctx.arc(s.x, s.y, s.R, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha *= 0.5; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1;
      ctx.beginPath();
      if (s.gapW > 0) ctx.arc(s.x, s.y, s.R, s.gapA + s.gapW / 2, s.gapA + TAU - s.gapW / 2); else ctx.arc(s.x, s.y, s.R, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (const b of this.blasts) {
      if (!b.fired) { ringStroke(ctx, b.x, b.y, b.r, b.col, 0.6, 1, [2, 2]); continue; }
      const a = clamp01(b.vis / 0.28);
      glowDisc(ctx, b.x, b.y, b.r * (1.1 - 0.3 * a), b.col, 0.5 * a);
      ringStroke(ctx, b.x, b.y, b.r * (1.3 - 0.3 * a), "#ffffff", 0.8 * a, 1);
    }
  }
  private drawZone(ctx: CanvasRenderingContext2D, z: Zone, t: number): void {
    const col = TELE[z.col as TeleCol], pr = clamp01(z.t / Math.max(0.01, z.delay));
    ctx.save();
    if (!z.fired) {
      const blink = z.delay - z.t < 0.14 && ((t * 30) | 0) % 2 ? 1.5 : 1;
      if (z.kind === "circle") {
        ctx.fillStyle = col;
        ctx.globalAlpha = (z.warn ? 0.04 : 0.09 + 0.15 * pr) * blink;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
        if (!z.warn) { ctx.globalAlpha = 0.26; ctx.beginPath(); ctx.arc(z.x, z.y, Math.max(1, z.r * pr), 0, TAU); ctx.fill(); }
        ctx.globalAlpha = z.warn ? 0.6 : 0.95; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.stroke();
      } else {
        ctx.translate(z.x, z.y); ctx.rotate(z.a); ctx.fillStyle = col;
        ctx.globalAlpha = z.warn ? 0.5 : (0.09 + 0.15 * pr) * blink;
        ctx.fillRect(0, -z.w / 2, z.len, z.w);
        if (!z.warn) { ctx.globalAlpha = 0.28; const hw = Math.max(1, z.w * pr); ctx.fillRect(0, -hw / 2, z.len, hw); ctx.globalAlpha = 0.95; ctx.fillRect(0, -z.w / 2, z.len, 1); ctx.fillRect(0, z.w / 2 - 1, z.len, 1); }
      }
    } else if (!z.warn && z.dmg > 0) {
      const a = 1 - (z.t - z.delay) / 0.2;
      ctx.globalAlpha = Math.max(0, 0.85 * a); ctx.fillStyle = "#ffffff";
      if (z.kind === "circle") { ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill(); ctx.globalAlpha *= 0.6; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * 1.15, 0, TAU); ctx.fill(); }
      else { ctx.translate(z.x, z.y); ctx.rotate(z.a); ctx.fillRect(0, -z.w / 2, z.len, z.w); }
    }
    ctx.restore();
  }

  drawTop(ctx: CanvasRenderingContext2D): void {
    if (!this.active) return;
    const g = this.g;
    for (const b of this.bullets) {
      if (!this.onScreen(b.x, b.y, 20)) continue;
      const warm = b.warm > 0;
      ctx.save();
      if (b.kind === "crescent") {
        const a = Math.atan2(b.vy, b.vx);
        ctx.strokeStyle = "#ff6b7a"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(b.x - Math.cos(a) * 4, b.y - Math.sin(a) * 4, b.r * 1.15, a - 1.15, a + 1.15); ctx.stroke();
        ctx.strokeStyle = "#ffe0e4"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x - Math.cos(a) * 4, b.y - Math.sin(a) * 4, b.r * 1.15, a - 1.0, a + 1.0); ctx.stroke();
      } else {
        ctx.globalAlpha = warm ? 0.4 : 1;
        if (!warm) glowDisc(ctx, b.x, b.y, b.r + 3, b.col, 0.25);
        pxDisc(ctx, b.x, b.y, b.r, b.col);
        pxDisc(ctx, b.x, b.y, Math.max(1, b.r - 2), "#ffffff");
      }
      ctx.restore();
    }
    for (const e of this.aliveList) {
      const bb = e.s3!.bubble;
      if (!bb || e.dead || !this.onScreen(e.x, e.y, 60)) continue;
      const a = bb.t < 0.15 ? bb.t / 0.15 : bb.t > bb.dur - 0.25 ? (bb.dur - bb.t) / 0.25 : 1;
      drawBubble(ctx, bb.text, e.x, e.y - (e.boss ? 30 : 22), a);
    }
    for (const t of this.tags) {
      const a = t.t > 0.6 ? 1 - (t.t - 0.6) / 0.25 : 1;
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      drawText(ctx, t.text, t.x, t.y, t.col, 1, "#0b0d14", "c");
      ctx.restore();
    }
    this.amb?.drawWorld(ctx, g.camX, g.camY);
  }
  /** screen space (device px) */
  drawScreen(ctx: CanvasRenderingContext2D, vw: number, vh: number): void {
    if (!this.active) return;
    this.amb?.drawScreen(ctx, vw, vh, this.eclipse);
  }

  /* ------------------------------------------------------------------ HUD */
  hud(): Stage3HudState {
    const st = stageOf(this.stageId);
    let boss: Stage3HudState["boss"] = null;
    for (const e of this.aliveList) if (e.s3 && e.s3.arch === "villain" && !e.dead) { boss = bossInfo(e); if (e.boss) break; }
    const c = this.cur;
    return {
      on: this.active, endless: this.endless, diff: this.diffId, stageId: this.stageId, stageName: st.name,
      wave: this.dir.wave, waveMax: this.endless ? 0 : TUNING.challengeWaves, waveP: this.dir.waveP,
      bestWave: Math.max(this.rec.bestWave, this.endless ? this.dir.wave : 0), bestTime: this.rec.bestTime, bestScore: this.rec.bestScore,
      time: this.time, boss, eclipse: this.eclipse > 0.2,
      banner: c ? { id: c.id, text: c.text, sub: c.sub, col: c.col } : null,
    };
  }
}

export type { Stage3HudState };
