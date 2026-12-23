/* STAGE 3 — waveDirector.ts · endless pacing, safe-ring spawning, milestone bosses, choreographed setpieces. */
import { World3, S3Enemy, ArchId, SpawnOpts, Pt, TAU, TUNING, clamp, rnd, enemyCap, viewRect } from "./host3";
import { ARCH, ARCH_IDS } from "./enemies3";
import { spawnVillain, VILLAINS, VILLAIN_BY_STAGE } from "./villains";

type Setpiece = "" | "ambush" | "clone" | "squad" | "phantom";

export class Director {
  wave = 1; waveT = 0; waveLen = 28; since = 0;
  baseLen = 28;
  bias: Partial<Record<ArchId, number>> = {};
  spawnT = 1.4; budget = 2;
  milestone = false; bossSpawned = false; boss: S3Enemy | null = null; bossT = 0; introDone = false; intro: S3Enemy | null = null;
  setpiece: Setpiece = ""; spT = 7; spStage = 0; spBusy = 0; eclipseDone = false;
  bossKills = 0; finalBossDown = false;

  reset(baseLen: number, bias: Partial<Record<ArchId, number>>): void {
    this.baseLen = baseLen; this.bias = bias;
    this.wave = 1; this.waveT = 0; this.since = 0; this.waveLen = baseLen;
    this.spawnT = 1.4; this.budget = 2; this.boss = null; this.intro = null; this.introDone = false;
    this.bossKills = 0; this.finalBossDown = false;
    this.startWave();
  }

  private startWave(): void {
    const n = this.wave;
    this.since = 0; this.waveT = 0;
    this.waveLen = Math.max(22, this.baseLen - Math.min(5, Math.floor(n / 5)));
    this.milestone = n % TUNING.milestoneEvery === 0;
    this.bossSpawned = false; this.bossT = 0; this.eclipseDone = false; this.spStage = 0; this.spBusy = 0;
    this.setpiece = "";
    if (!this.milestone) {
      const m = n % 5;
      if (m === 1 && n > 1) this.setpiece = "phantom";
      else if (m === 2) this.setpiece = "ambush";
      else if (m === 3) this.setpiece = "clone";
      else if (m === 4) this.setpiece = "squad";
    }
    this.spT = 5 + Math.random() * 3;
  }

  get bossAlive(): boolean { return !!this.boss && !this.boss.dead && !this.boss.s3?.gone; }
  get waveP(): number { return clamp(this.waveT / this.waveLen, 0, 1); }

  private nextWave(w: World3): void {
    this.wave++;
    this.startWave();
    w.wave = this.wave;
    if (this.milestone) w.banner("MILESTONE BOSS", VILLAINS[VILLAIN_BY_STAGE[w.stageId]].name, "#ff4d5a");
    else if (this.setpiece === "phantom") w.banner("PHANTOM SWARM", "WAVE " + this.wave, "#b46bff");
  }

  update(w: World3, dt: number): void {
    this.since += dt;
    const vid = VILLAIN_BY_STAGE[w.stageId];
    // Wave 1: brief intro challenger
    if (this.wave === 1 && !this.introDone && this.since >= 15) {
      this.introDone = true;
      this.intro = spawnVillain(w, vid, true, 0);
      w.banner("CHALLENGER", VILLAINS[vid].name, VILLAINS[vid].glow);
    }
    // Milestone boss
    if (this.milestone && !this.bossSpawned && this.since >= 1.8) {
      this.bossSpawned = true;
      this.boss = spawnVillain(w, vid, false, Math.round(this.wave / TUNING.milestoneEvery));
    }
    const bossAlive = this.bossAlive;
    if (bossAlive) this.bossT += dt;
    // wave timer: paused (up to 75s) while a milestone boss lives
    if (!(bossAlive && this.bossT < 75)) this.waveT += dt;
    if (!w.endless && this.wave >= TUNING.challengeWaves) this.waveT = Math.min(this.waveT, this.waveLen - 0.05);
    if (this.waveT >= this.waveLen && !(this.milestone && !this.bossSpawned)) this.nextWave(w);

    // eclipse wave (every 10th wave starting at 7)
    if (this.wave % 10 === 7 && !this.eclipseDone && this.since >= 2) {
      this.eclipseDone = true;
      w.forceEclipse(this.waveLen - 2);
      w.banner("BLOOD MOON ECLIPSE", "ENEMIES FASTER · BONUS XP", "#ff4d5a");
    }
    // setpieces
    this.spBusy = Math.max(0, this.spBusy - dt);
    if (this.setpiece && this.spStage === 0 && this.since >= this.spT) { this.spStage = 1; this.runSetpiece(w); }
    if (this.setpiece === "phantom" && this.spStage >= 1 && this.spStage < 3 && this.since >= this.spT + this.spStage * 5) { this.spStage++; this.phantomGroup(w); }

    // trickle spawner
    this.budget = Math.min(6, this.budget + dt * (3 + this.wave * 0.35));
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      const alive = w.alive();
      const n = alive.filter((e) => !e.boss).length;
      const cap = enemyCap(this.wave);
      let target = Math.min(cap * 0.85, 7 + this.wave * 4.2) * w.diff.spawn;
      if (bossAlive) target *= 0.5;
      if (this.spBusy > 0) target *= 0.8;
      if (n < target && n < cap) this.spawnGroup(w, alive);
      this.spawnT = rnd(0.35, 0.7) / (1 + this.wave * 0.03);
    }
  }

  /** boss defeated → fast-forward into the next (phantom-swarm) wave */
  bossDown(w: World3, e: S3Enemy): void {
    if (e === this.boss) { this.boss = null; this.bossKills++; this.waveT = Math.max(this.waveT, this.waveLen - 3); if (!w.endless && this.wave >= TUNING.challengeWaves) this.finalBossDown = true; }
  }

  /* ---------- groups ---------- */
  private pickArch(w: World3, alive: S3Enemy[]): ArchId {
    const cnt: Record<string, number> = {};
    for (const e of alive) if (e.s3 && e.s3.arch !== "villain") cnt[e.s3.arch] = (cnt[e.s3.arch] || 0) + 1;
    let tot = 0;
    const ws = ARCH_IDS.map((a) => {
      const d = ARCH[a];
      if (this.wave < d.from || (cnt[a] || 0) >= Math.ceil(d.max(this.wave) * w.diff.spawn)) return 0;
      const v = d.w(this.wave) * (this.bias[a] ?? 1);
      tot += v; return v;
    });
    let r = Math.random() * tot;
    for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return ARCH_IDS[i]; }
    return "swarmer";
  }

  private spawnGroup(w: World3, alive: S3Enemy[]): void {
    const arch = this.pickArch(w, alive);
    let n = arch === "swarmer" ? 2 + Math.floor(this.wave / 6) + (Math.random() < 0.4 ? 1 : 0) : arch === "beetle" ? 2 : arch === "shield" && this.wave > 8 && Math.random() < 0.4 ? 2 : 1;
    n = Math.min(n, 5, Math.max(1, Math.floor(this.budget)));
    if (this.budget < 1) return;
    this.budget -= n;
    const taken: Pt[] = alive.slice(-12).map((e) => ({ x: e.x, y: e.y }));
    const anchor = w.safeSpawn(taken);
    const p = w.g.p, vr = viewRect(w.g), b = w.g.bounds;
    const dx = anchor.x - p.x, dy = anchor.y - p.y, dl = Math.hypot(dx, dy) || 1;
    const tx = -dy / dl, ty = dx / dl;
    const eliteP = Math.min(0.2, 0.025 + this.wave * 0.006);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 17;
      let x = clamp(anchor.x + tx * off, b.x0 + 14, b.x1 - 14), y = clamp(anchor.y + ty * off, b.y0 + 14, b.y1 - 14);
      const bad = (x > vr.x0 - 6 && x < vr.x1 + 6 && y > vr.y0 - 6 && y < vr.y1 + 6) || Math.hypot(x - p.x, y - p.y) < TUNING.spawnMinDist;
      if (bad) { const q = w.safeSpawn(taken); x = q.x; y = q.y; }
      taken.push({ x, y });
      const o: SpawnOpts = { elite: arch !== "swarmer" ? Math.random() < eliteP : Math.random() < eliteP * 0.3 };
      if (arch === "healer") o.mode = this.wave >= 9 && Math.random() < 0.5 ? 1 : 0;
      w.spawn(arch, x, y, o);
    }
  }

  /** delayed spawns: re-validate against the CURRENT camera/player (outside view, >= min distance) */
  private fixPos(w: World3, x: number, y: number): Pt {
    const v = viewRect(w.g), p = w.g.p;
    const inView = x > v.x0 - 6 && x < v.x1 + 6 && y > v.y0 - 6 && y < v.y1 + 6;
    return inView || Math.hypot(x - p.x, y - p.y) < TUNING.spawnMinDist ? w.safeSpawn() : { x, y };
  }

  /* ---------- setpieces ---------- */
  private runSetpiece(w: World3): void {
    switch (this.setpiece) {
      case "ambush": this.ambush(w); break;
      case "clone": this.cloneRing(w); break;
      case "squad": this.squad(w); break;
      case "phantom": this.phantomGroup(w); this.spStage = 1; break;
      default: break;
    }
  }

  /** AMBUSH LINE — a marching line with an escape gap, warned by a red edge line */
  private ambush(w: World3): void {
    const p = w.g.p, b = w.g.bounds, vr = viewRect(w.g), vw = vr.x1 - vr.x0, vh = vr.y1 - vr.y0;
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    const ok = dirs.filter((d) => {
      const lx = d.x === 0 ? p.x : d.x > 0 ? vr.x0 - 24 : vr.x1 + 24, ly = d.y === 0 ? p.y : d.y > 0 ? vr.y0 - 24 : vr.y1 + 24;
      const inside = lx > b.x0 + 12 && lx < b.x1 - 12 && ly > b.y0 + 12 && ly < b.y1 - 12;
      return inside && (d.x !== 0 ? Math.abs(p.x - lx) : Math.abs(p.y - ly)) >= TUNING.spawnMinDist;
    });
    if (!ok.length) { for (let i = 0; i < 6; i++) { const q = w.safeSpawn(); w.spawn("swarmer", q.x, q.y); } return; }
    const d = ok[(Math.random() * ok.length) | 0];
    const horizontal = d.x !== 0;
    const span = (horizontal ? vh : vw) + 70, slots = clamp(6 + Math.floor(this.wave / 2), 6, 12), step = span / slots;
    const gap = (Math.random() * (slots - 2)) | 0;
    w.banner("AMBUSH LINE", "FIND THE GAP", "#ff4d5a");
    this.spBusy = 9;
    // red warning line on the inner view edge, ~1s
    if (horizontal) w.line(d.x > 0 ? vr.x0 + 3 : vr.x1 - 3, vr.y0 - 40, Math.PI / 2, span, 3, 0.95, 0, "red", { warn: true });
    else w.line(vr.x0 - 40, d.y > 0 ? vr.y0 + 3 : vr.y1 - 3, 0, span, 3, 0.95, 0, "red", { warn: true });
    const travel = (horizontal ? vw : vh) + 80, speed = 70;
    w.later(0.95, () => {
      // positions are recomputed from the CURRENT view so the line always appears just outside the camera
      const v2 = viewRect(w.g), p2 = w.g.p;
      let made = 0;
      for (let i = 0; i < slots; i++) {
        if (i === gap || i === gap + 1) continue;
        const along = (horizontal ? v2.y0 : v2.x0) - 35 + step * (i + 0.5);
        const x = horizontal ? (d.x > 0 ? v2.x0 - 24 : v2.x1 + 24) : along, y = horizontal ? along : d.y > 0 ? v2.y0 - 24 : v2.y1 + 24;
        if (x < b.x0 + 8 || x > b.x1 - 8 || y < b.y0 + 8 || y > b.y1 - 8) continue;
        if (Math.hypot(x - p2.x, y - p2.y) < TUNING.spawnMinDist) continue;
        const arch: ArchId = this.wave >= 9 && i % 4 === 1 ? "shield" : "swarmer";
        if (w.spawn(arch, x, y, { march: { vx: d.x * speed, vy: d.y * speed, t: travel / speed }, noFade: true })) made++;
      }
      if (!made) for (let i = 0; i < 4; i++) { const q = w.safeSpawn(); w.spawn("swarmer", q.x, q.y); }
    });
  }

  /** CLONE RING TRAP — telegraphed ring, one escape gap (or Kawarimi dash out) */
  private cloneRing(w: World3): void {
    const p = w.g.p, b = w.g.bounds, R = 150, cx = p.x, cy = p.y, N = clamp(10 + Math.floor(this.wave / 4), 10, 16);
    const gapA = Math.random() * TAU;
    w.banner("CLONE RING TRAP", "ESCAPE THE GAP · OR DASH OUT", "#b46bff");
    this.spBusy = 10;
    w.circle(cx, cy, R, 1.0, 0, "purple", { warn: true });
    w.tag(cx + Math.cos(gapA) * R, cy + Math.sin(gapA) * R - 6, "GAP", "#5be3c9");
    w.later(1.0, () => {
      for (let i = 0; i < N; i++) {
        const a = (i * TAU) / N + 0.13;
        if (Math.abs(((a - gapA + Math.PI * 3) % TAU) - Math.PI) < 0.5) continue;     // escape gap
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        if (x < b.x0 + 8 || x > b.x1 - 8 || y < b.y0 + 8 || y > b.y1 - 8) continue;
        if (Math.hypot(x - w.g.p.x, y - w.g.p.y) < 110) continue;
        w.spawn("swarmer", x, y, { phantom: true, life: 9, march: { vx: -Math.cos(a) * 58, vy: -Math.sin(a) * 58, t: 2.4 }, hpMul: 1.3, noFade: true });
      }
    });
  }

  /** CRIMSON ELITE SQUAD — shield wedge + elites, staggered, from one side */
  private squad(w: World3): void {
    const n = clamp(3 + Math.floor(this.wave / 8), 3, 6);
    const kinds: ArchId[] = ["shield", "charger", "swarmer", "caster", "shield", "charger"];
    w.banner("CRIMSON ELITE SQUAD", "ELITES INCOMING", "#ff4d5a");
    this.spBusy = 10;
    const p = w.g.p, taken: Pt[] = [];
    const anchor = w.safeSpawn(taken);
    const dx = anchor.x - p.x, dy = anchor.y - p.y, dl = Math.hypot(dx, dy) || 1, tx = -dy / dl, ty = dx / dl, b = w.g.bounds;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 30, back = Math.abs(i - (n - 1) / 2) * 10;
      const x = clamp(anchor.x + tx * off + (dx / dl) * back, b.x0 + 14, b.x1 - 14), y = clamp(anchor.y + ty * off + (dy / dl) * back, b.y0 + 14, b.y1 - 14);
      w.later(i * 0.35, () => {
        const q = this.fixPos(w, x, y);
        w.spawn(kinds[i % kinds.length], q.x, q.y, { elite: true, xpMul: 1.2 });
      });
    }
  }

  /** PHANTOM SWARM — fragile fast ghosts in staggered loose lines (post-milestone) */
  private phantomGroup(w: World3): void {
    const n = clamp(6 + Math.floor(this.wave / 5) * 2, 6, 14);
    this.spBusy = 6;
    const anchor = w.safeSpawn(), p = w.g.p, b = w.g.bounds;
    const dx = anchor.x - p.x, dy = anchor.y - p.y, dl = Math.hypot(dx, dy) || 1, tx = -dy / dl, ty = dx / dl;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 13;
      const x = clamp(anchor.x + tx * off, b.x0 + 12, b.x1 - 12), y = clamp(anchor.y + ty * off, b.y0 + 12, b.y1 - 12);
      w.later(i * 0.08, () => { const q = this.fixPos(w, x, y); w.spawn("swarmer", q.x, q.y, { phantom: true, life: 16 }); });
    }
  }
}
