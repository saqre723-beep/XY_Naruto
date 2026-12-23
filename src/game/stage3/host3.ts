/* ============================================================================
   STAGE 3 — host3.ts
   Structural contract between the Engine and Stage3. The Engine satisfies S3Host
   structurally (same fields Stage 2's S2Host already needs). Nothing in this file
   imports Engine / PixBuf / sprites.ts.

   ISOLATED ASSUMPTIONS (all in this file — change here only):
     A1  camX/camY = TOP-LEFT of the view in world units, viewW/viewH = view size in world units
     A2  enemy.kx/ky = knockback velocity (units/sec) that decays; we integrate + decay it for s3 enemies
     A3  status timers (slow/freeze/stun/root/flash) are seconds; we tick them only if nobody else does
     A4  p.invuln is seconds; Engine.hurtPlayer applies armor/dodge itself
     A5  drawScreen(ctx,vw,vh) receives CANVAS device pixels (we reset the transform to identity)
   ========================================================================== */

export type Diff3 = "genin" | "jonin" | "kage";
export type ArchId = "swarmer" | "shield" | "charger" | "beetle" | "caster" | "healer";
export type VillainId = "alchemist" | "cleaver" | "bomber" | "sovereign" | "phantom" | "warlord";
export type StageId3 = "cedar" | "mist_bridge" | "red_canyon" | "rain_village" | "end_valley" | "war_moon";
export type TeleCol = "red" | "cyan" | "purple";

export interface Rect { x0: number; y0: number; x1: number; y1: number }
export interface Pt { x: number; y: number }

/** Base kind used when asking the Engine to allocate an enemy record (Engine never AIs/draws it). */
export const BASE_KIND = "snake";

/* ------------------------------ per-enemy brain ------------------------------ */
export interface E3 {
  arch: ArchId | "villain";
  mode: number;              // healer: 0 heal / 1 summon
  t: number; ang: number; face: number;
  st: number; stT: number; cd: number; hitCd: number; recoil: number;
  wob: number; vx: number; vy: number; dir: number; mv: number;
  glow: number; blockFlash: number; blockTag: number; fuse: number;
  gb: number; blockedAcc: number;          // shield guard-break
  tx: number; ty: number;                  // locked target / aux
  phantom: boolean; life: number;          // life<0 = infinite
  march: { vx: number; vy: number; t: number } | null;
  popped: boolean; noGuard: boolean; gone: boolean;
  tokenHeld: boolean;
  bubble: { text: string; t: number; dur: number } | null;
  sf: number; ss: number; sst: number; sr: number; sfl: number;   // last-seen status values (tick guard)
  v: unknown;                              // VState (villains.ts)
}

export interface S3Enemy {
  id: number; kind: string; x: number; y: number; r: number; hp: number; maxHp: number;
  speed: number; dmg: number; elite: boolean; boss: boolean; dead: boolean;
  kx: number; ky: number; flash: number; slow: number; freeze: number; stun: number; root: number;
  xp: number; score: number;
  s3?: E3;
}
export interface S3Player {
  x: number; y: number; vx: number; vy: number; r: number; hp: number; maxHp: number; invuln: number;
}

export interface S3Host {
  p: S3Player;
  enemies: S3Enemy[];
  mode: string; time: number; wave: number; kills: number; score: number;
  viewW: number; viewH: number; camX: number; camY: number; bounds: Rect;
  burst(x: number, y: number, n: number, colors: string[], speed: number, life: number, size: number, grav?: number): void;
  addText(x: number, y: number, str: string, color: string, scale?: number): void;
  shake(n: number): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  damageEnemy(e: S3Enemy, base: number, o?: any): void;
  hurtPlayer(dmg: number): void;
  healPlayer(amount: number, raw?: boolean): void;
  gainXp(v: number): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  spawnEnemy(kind: any, elite?: boolean, x?: number, y?: number): void;
  dmgMultNow(): number;
  clampPlayer(): void;
}

/* ------------------------------ shared world objects ------------------------------ */
export interface Zone {
  kind: "circle" | "line";
  x: number; y: number; a: number; len: number; w: number; r: number;
  t: number; delay: number; dmg: number; col: TeleCol;
  fx: "none" | "pull" | "boom"; warn: boolean; fired: boolean; dead: boolean;
  onFire?: (z: Zone) => void;
}
export interface Bullet {
  x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; t: number;
  col: string; kind: "orb" | "star" | "crescent"; warm: number; homing: number; dead: boolean;
}
export interface Shock {
  x: number; y: number; R: number; speed: number; maxR: number; thick: number; dmg: number;
  col: string; hit: boolean; gapA: number; gapW: number; push: number; dead: boolean;
}
export interface Blast {
  x: number; y: number; r: number; dmg: number; edmg: number; t: number; fired: boolean; col: string; dead: boolean; vis: number;
}
export interface Pull { x: number; y: number; r: number; t: number; k: number }

export interface SpawnOpts {
  elite?: boolean; phantom?: boolean; life?: number; hpMul?: number; xpMul?: number;
  march?: { vx: number; vy: number; t: number }; mode?: number; noFade?: boolean;
}

export interface DiffCfg { label: string; hp: number; dmg: number; spd: number; spawn: number; score: number; xp: number }
export const DIFF: Record<Diff3, DiffCfg> = {
  genin: { label: "GENIN", hp: 0.85, dmg: 0.8, spd: 0.95, spawn: 0.85, score: 1, xp: 1 },
  jonin: { label: "JONIN", hp: 1, dmg: 1, spd: 1, spawn: 1, score: 1.25, xp: 1 },
  kage: { label: "KAGE", hp: 1.35, dmg: 1.25, spd: 1.07, spawn: 1.2, score: 1.6, xp: 1.15 },
};

/** The world façade handed to enemies3 / villains / waveDirector (implemented by Stage3). */
export interface World3 {
  g: S3Host;
  dt: number; time: number; wave: number; stageId: StageId3; endless: boolean; diff: DiffCfg; diffId: Diff3;
  eclipse: number;
  bullets: Bullet[]; zones: Zone[]; shocks: Shock[]; blasts: Blast[]; pulls: Pull[];
  dashTokens: number;
  hurt(dmg: number, sx: number, sy: number, push?: number): boolean;
  say(e: S3Enemy, text: string, dur?: number): void;
  tag(x: number, y: number, text: string, col: string): void;
  spawn(arch: ArchId, x: number, y: number, o?: SpawnOpts): S3Enemy | null;
  /** allocate a raw Engine enemy record at (x,y) (used by villains) */
  alloc(x: number, y: number): S3Enemy | null;
  forceEclipse(sec: number): void;
  vanish(e: S3Enemy): void;
  killSilently(e: S3Enemy): void;
  later(sec: number, fn: () => void): void;
  dmgScale(): number;
  alive(): S3Enemy[];
  addsAlive(): number;
  safeSpawn(avoid?: Pt[], minD?: number): Pt;
  circle(x: number, y: number, r: number, delay: number, dmg: number, col: TeleCol, o?: Partial<Zone>): Zone;
  line(x: number, y: number, a: number, len: number, w: number, delay: number, dmg: number, col: TeleCol, o?: Partial<Zone>): Zone;
  orb(x: number, y: number, a: number, speed: number, r: number, dmg: number, col: string, o?: Partial<Bullet>): Bullet;
  shock(x: number, y: number, o: Partial<Shock>): Shock;
  blast(x: number, y: number, r: number, dmg: number, edmg: number, delay: number, col?: string): Blast;
  banner(text: string, sub?: string, col?: string): void;
  fountain(x: number, y: number, xp: number): void;
}

/* ------------------------------ HUD state (HudState.s3) ------------------------------ */
export interface Stage3HudState {
  on: boolean; endless: boolean; diff: Diff3; stageId: string; stageName: string;
  wave: number; waveMax: number;          // waveMax = 0 in endless
  waveP: number;                          // 0..1 progress to next wave
  bestWave: number; bestTime: number; bestScore: number; time: number;
  boss: { name: string; hp: number; max: number; phase: number; intro: boolean } | null;
  banner: { id: number; text: string; sub: string; col: string } | null;
  eclipse: boolean;
}

/* ------------------------------ limits / tuning knobs ------------------------------ */
export const S3_LIMITS = { texts: 18, parts: 280, enemiesMin: 65, enemiesMax: 110 };
export const TUNING = {
  spawnMinDist: 150,        // never spawn closer than this to the player
  contactCd: 0.9,           // per-enemy contact cooldown (s)
  globalContactCd: 0.22,    // between ANY two contact hits
  sepGap: 2.5,              // extra spacing between enemies
  hpGrow: 0.12, hpGrow2: 0.0035,
  spdGrow: 0.011, spdCap: 0.4,
  dmgGrow: 0.06, dmgCap: 2.2,
  textMerge: 0.15,          // merge window per target (s)
  bossHeal: 0.6,            // fraction of max HP healed on milestone clear
  bossScore: 1500,
  bossXp: 36,
  milestoneEvery: 5,
  challengeWaves: 10,
};

/* ------------------------------ tiny math ------------------------------ */
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T,>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];
export function angDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function rotToward(a: number, b: number, maxStep: number): number {
  const d = angDiff(a, b);
  return Math.abs(d) <= maxStep ? b : a + Math.sign(d) * maxStep;
}

/** A1 — view rectangle in world units. */
export function viewRect(g: S3Host): Rect {
  return { x0: g.camX, y0: g.camY, x1: g.camX + g.viewW, y1: g.camY + g.viewH };
}

/** Dynamic enemy cap: softer on mobile-sized views, grows with the wave (65 → 110). */
export function enemyCap(wave: number): number {
  return Math.round(clamp(S3_LIMITS.enemiesMin + (wave - 1) * 2.6, S3_LIMITS.enemiesMin, S3_LIMITS.enemiesMax));
}

/**
 * SAFE SPAWN RING — enemies appear just outside the camera view, inside the arena,
 * always >= minD from the player. There is NO random-in-bounds fallback: the fallback
 * samples a ring around the player and keeps the farthest/outside-view candidate.
 */
export function safeSpawnPoint(g: S3Host, avoid: Pt[] = [], minD: number = TUNING.spawnMinDist): Pt {
  const b = g.bounds, p = g.p, vr = viewRect(g), inset = 14;
  const x0 = b.x0 + inset, y0 = b.y0 + inset, x1 = b.x1 - inset, y1 = b.y1 - inset;
  const m = 18 + Math.random() * 28;
  const ox0 = vr.x0 - m, oy0 = vr.y0 - m, ox1 = vr.x1 + m, oy1 = vr.y1 + m;
  const insideView = (x: number, y: number) => x > vr.x0 - 6 && x < vr.x1 + 6 && y > vr.y0 - 6 && y < vr.y1 + 6;
  const crowded = (x: number, y: number) => avoid.some((a) => (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) < 14 * 14);
  for (let i = 0; i < 30; i++) {
    const side = (Math.random() * 4) | 0;
    let x: number, y: number;
    if (side === 0) { x = rnd(ox0, ox1); y = oy0; }
    else if (side === 1) { x = rnd(ox0, ox1); y = oy1; }
    else if (side === 2) { x = ox0; y = rnd(oy0, oy1); }
    else { x = ox1; y = rnd(oy0, oy1); }
    x = clamp(x, x0, x1); y = clamp(y, y0, y1);
    if (insideView(x, y)) continue;
    if (Math.hypot(x - p.x, y - p.y) < minD) continue;
    if (crowded(x, y)) continue;
    return { x, y };
  }
  let best: Pt = { x: clamp(p.x + minD, x0, x1), y: clamp(p.y, y0, y1) }, bs = -1e9;
  for (let i = 0; i < 28; i++) {
    const a = Math.random() * TAU, d = minD + 10 + Math.random() * 110;
    const x = clamp(p.x + Math.cos(a) * d, x0, x1), y = clamp(p.y + Math.sin(a) * d, y0, y1);
    const dist = Math.hypot(x - p.x, y - p.y);
    let s = Math.min(dist, minD + 60) + (insideView(x, y) ? 0 : 90) - (crowded(x, y) ? 50 : 0);
    if (dist < minD) s -= 400;
    if (s > bs) { bs = s; best = { x, y }; }
  }
  if (Math.hypot(best.x - p.x, best.y - p.y) < minD) {
    // cornered in a tiny arena: take the farthest arena corner
    const cs: Pt[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }];
    cs.sort((a, c) => Math.hypot(c.x - p.x, c.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y));
    best = cs[0];
  }
  return best;
}
