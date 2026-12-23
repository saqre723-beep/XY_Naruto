/**
 * STAGE 2 — HOST ADAPTER.
 * Stage 2 never imports Engine. It talks to the engine through the *structural* interface
 * below (every member comes from the Stage 1 HANDOFF CONTRACT), so `new Stage2(this)` type-checks
 * with your real Engine, and also with the sandbox MiniHost.
 *
 * EVERY assumption about Stage 1 semantics is isolated in this file (the helpers at the bottom).
 * If something feels off in your build, tune it HERE only.
 */
import type { WeaponDef } from "../types";
import { S2_SLOTS } from "../content/weapons20";

export interface S2Enemy {
  id: number;
  kind: string;
  x: number; y: number; r: number;
  hp: number; maxHp: number; speed: number; dmg: number;
  elite: boolean; boss: boolean; dead: boolean;
  kx: number; ky: number; flash: number;
  /** status timers in SECONDS remaining (>0 = active) */
  slow: number; freeze: number; stun: number; root: number;
  xp: number; score: number;
}

export interface S2WeaponInst { def: WeaponDef; level: number; cd: number; alt: number }

export interface S2Player {
  x: number; y: number; vx: number; vy: number; r: number;
  hp: number; maxHp: number; invuln: number; flash: number;
  level: number; weapons: S2WeaponInst[]; wIdx: number;
  speedMult: number; dmgMult: number; armor: number; dodge: number; cdr: number;
  area: number; magnet: number; xpMult: number;
}

/** Optional: lets Stage 1 projectiles smash crates/barrels (Engine.projs already has these fields). */
export interface S2Proj { x: number; y: number; r: number; dmg: number }

export interface S2Host {
  p: S2Player;
  enemies: S2Enemy[];
  projs?: S2Proj[];
  mode: string;
  time: number; wave: number; kills: number; score: number;
  viewW: number; viewH: number; camX: number; camY: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
  burst(x: number, y: number, n: number, colors: string[], speed: number, life: number, size: number, grav?: number): void;
  addText(x: number, y: number, str: string, color: string, scale?: number): void;
  shake(n: number): void;
  damageEnemy(e: never, base: number, o?: never): void;
  hurtPlayer(dmg: number): void;
  healPlayer(amount: number, raw?: boolean): void;
  nearest(x: number, y: number, maxD: number): S2Enemy | null | undefined;
  gainXp(v: number): void;
  spawnEnemy(kind: never, elite?: boolean, x?: number, y?: number): unknown;
  dmgMultNow(): number;
  clampPlayer(): void;
}

// ───────────────────────────────────────────────────── adapter helpers (all Stage 1 assumptions live here)

/** Impulse scale for e.kx/e.ky (assumed px/s, decaying in Engine.updateEnemies). */
export const KNOCK_K = 3.2;

/** Deal Stage 2 damage. ASSUMPTION: damageEnemy() does NOT apply p.dmgMult — drop `* g.dmgMultNow()` if it does. */
export function dealDamage(g: S2Host, e: S2Enemy, dmg: number) {
  if (e.dead || dmg <= 0) return;
  (g.damageEnemy as (e: S2Enemy, b: number) => void).call(g, e, dmg * g.dmgMultNow());
}

export function knockEnemy(e: S2Enemy, ang: number, force: number) {
  if (e.dead || force <= 0) return;
  const f = (e.boss ? 0.12 : e.elite ? 0.55 : 1) * force * KNOCK_K;
  e.kx += Math.cos(ang) * f;
  e.ky += Math.sin(ang) * f;
}

export const setSlow = (e: S2Enemy, t: number) => { if (!e.boss || t < 2) e.slow = Math.max(e.slow, t); };
export const setFreeze = (e: S2Enemy, t: number) => { e.freeze = Math.max(e.freeze, e.boss ? t * 0.4 : t); };
export const setStun = (e: S2Enemy, t: number) => { e.stun = Math.max(e.stun, e.boss ? t * 0.3 : t); };
export const setRoot = (e: S2Enemy, t: number) => { e.root = Math.max(e.root, e.boss ? t * 0.3 : t); };

/** Pickup radius in art px. ASSUMPTION: p.magnet is either a radius (≥5) or a multiplier (<5). */
export function magnetRadius(g: S2Host): number {
  const m = g.p.magnet;
  return Math.max(32, m < 5 ? 36 * (m <= 0 ? 1 : m) : m);
}

/** Jutsu area multiplier from hero p.area (accepts 1.0-based or 0-based). */
export function areaMult(g: S2Host): number {
  const a = g.p.area;
  return a >= 0.5 ? a : 1 + a;
}

/** Slots the player has free for new Stage 2 jutsu. */
export const freeSlots = (g: S2Host) => Math.max(0, S2_SLOTS - g.p.weapons.length);

export const inView = (g: S2Host, x: number, y: number, m = 12) =>
  x > g.camX - m && x < g.camX + g.viewW + m && y > g.camY - m && y < g.camY + g.viewH + m;
