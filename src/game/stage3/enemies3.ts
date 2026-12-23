/* STAGE 3 — enemies3.ts · 6 archetypes: stats, readable AI, drawing. (no PixBuf) */
import {
  E3, S3Enemy, World3, ArchId, SpawnOpts, TUNING, TAU, rnd, rotToward, angDiff,
} from "./host3";
import { Spr, makeSpr, blit, vWhite, vIce, vGhost, vSil, shadow, glowDisc, ringStroke, pxDisc } from "./draw3";

export interface ArchDef {
  id: ArchId; name: string; r: number; hp: number; speed: number; dmg: number; xp: number; score: number;
  from: number; w: (wave: number) => number; max: (wave: number) => number;
}
export const ARCH: Record<ArchId, ArchDef> = {
  swarmer: { id: "swarmer", name: "Ash Scout", r: 5, hp: 15, speed: 54, dmg: 7, xp: 1, score: 10, from: 1, w: () => 10, max: () => 999 },
  shield: { id: "shield", name: "Shield-Bearer", r: 7, hp: 58, speed: 33, dmg: 11, xp: 3, score: 35, from: 2, w: (v) => Math.min(6, 2.2 + v * 0.35), max: (v) => 2 + Math.floor(v / 2.5) },
  charger: { id: "charger", name: "Horn Rusher", r: 6.5, hp: 40, speed: 44, dmg: 12, xp: 3, score: 30, from: 3, w: (v) => Math.min(5, 1.8 + v * 0.3), max: (v) => 2 + Math.floor(v / 4) },
  beetle: { id: "beetle", name: "Clay Beetle", r: 5.5, hp: 22, speed: 56, dmg: 0, xp: 2, score: 20, from: 4, w: (v) => Math.min(5, 1.4 + v * 0.3), max: (v) => 3 + Math.floor(v / 2) },
  caster: { id: "caster", name: "Orb Caster", r: 6, hp: 30, speed: 38, dmg: 6, xp: 3, score: 30, from: 3, w: (v) => Math.min(4, 1.1 + v * 0.2), max: (v) => Math.min(7, 1 + Math.floor(v / 3)) },
  healer: { id: "healer", name: "Mender", r: 6, hp: 36, speed: 34, dmg: 5, xp: 4, score: 40, from: 6, w: (v) => Math.min(2.5, 1 + v * 0.08), max: (v) => Math.min(4, 1 + Math.floor((v - 3) / 4)) },
};
export const ARCH_IDS = Object.keys(ARCH) as ArchId[];

/** Smooth endless scaling (HP / speed / damage) */
export const hpScale = (wave: number) => 1 + TUNING.hpGrow * (wave - 1) + TUNING.hpGrow2 * (wave - 1) * (wave - 1);
export const spdScale = (wave: number) => 1 + Math.min(TUNING.spdCap, TUNING.spdGrow * (wave - 1));
export const dmgScaleW = (wave: number) => 1 + Math.min(TUNING.dmgCap, TUNING.dmgGrow * (wave - 1));

export function newE3(arch: E3["arch"]): E3 {
  return {
    arch, mode: 0, t: 0, ang: 0, face: 0, st: 0, stT: 0, cd: rnd(0.6, 2), hitCd: 0.4, recoil: 0,
    wob: Math.random() * TAU, vx: 0, vy: 0, dir: Math.random() < 0.5 ? -1 : 1, mv: 0,
    glow: 0, blockFlash: 0, blockTag: 0, fuse: 0, gb: 0, blockedAcc: 0, tx: 0, ty: 0,
    phantom: false, life: -1, march: null, popped: false, noGuard: false, gone: false, tokenHeld: false,
    bubble: null, sf: 0, ss: 0, sst: 0, sr: 0, sfl: 0, v: null,
  };
}

export function initArch(e: S3Enemy, arch: ArchId, w: World3, o: SpawnOpts): void {
  const d = ARCH[arch], df = w.diff, wv = w.wave;
  const elite = !!o.elite, ph = !!o.phantom;
  const hpMul = (elite ? 2.4 : 1) * (o.hpMul ?? 1) * (ph ? 0.4 : 1) * df.hp * hpScale(wv);
  e.r = d.r + (elite ? 1 : 0);
  e.maxHp = e.hp = Math.max(1, Math.round(d.hp * hpMul));
  e.speed = d.speed * spdScale(wv) * df.spd * (ph ? 1.22 : 1);
  e.dmg = Math.round(d.dmg * w.dmgScale() * (elite ? 1.2 : 1) * 10) / 10;
  e.xp = Math.max(1, Math.round(d.xp * (elite ? 3 : 1) * (o.xpMul ?? 1) * df.xp * (1 + 0.5 * w.eclipse) * (ph ? 0.5 : 1)));
  e.score = Math.round(d.score * (elite ? 3 : 1) * df.score * (ph ? 0.4 : 1));
  e.elite = elite; e.boss = false; e.dead = false;
  e.kx = e.ky = 0; e.flash = 0; e.slow = e.freeze = e.stun = e.root = 0;
  const s = newE3(arch);
  s.phantom = ph; s.life = o.life ?? -1; s.march = o.march ?? null; s.mode = o.mode ?? 0;
  s.face = s.ang = Math.atan2(w.g.p.y - e.y, w.g.p.x - e.x);
  if (arch === "healer") s.cd = rnd(3, 5);
  if (arch === "caster") s.cd = rnd(1.4, 2.8);
  if (arch === "charger") s.cd = rnd(1.2, 2.6);
  e.s3 = s;
}

/* ---------- status ticking: only tick if nobody else is decrementing (A3) ---------- */
function tk(v: number, last: number, dt: number): number {
  if (v <= 0) return 0;
  return v >= last - 1e-6 ? Math.max(0, v - dt) : v;
}
export function tickStatus(e: S3Enemy, dt: number): void {
  const s = e.s3!;
  e.freeze = tk(e.freeze, s.sf, dt); e.slow = tk(e.slow, s.ss, dt); e.stun = tk(e.stun, s.sst, dt);
  e.root = tk(e.root, s.sr, dt); e.flash = tk(e.flash, s.sfl, dt);
  s.sf = e.freeze; s.ss = e.slow; s.sst = e.stun; s.sr = e.root; s.sfl = e.flash;
  if (e.boss) { e.freeze = 0; e.stun = 0; }
}
export function steer(s: E3, tx: number, ty: number, dt: number, k = 6): void {
  const f = Math.min(1, k * dt);
  s.vx += (tx - s.vx) * f; s.vy += (ty - s.vy) * f;
}
function release(s: E3, w: World3): void {
  if (s.tokenHeld) { s.tokenHeld = false; w.dashTokens = Math.max(0, w.dashTokens - 1); }
}

/* ---------- AI ---------- */
export function stepArch(e: S3Enemy, w: World3): void {
  const s = e.s3!, dt = w.dt, p = w.g.p;
  s.t += dt;
  tickStatus(e, dt);
  e.x += e.kx * dt; e.y += e.ky * dt;
  const kd = Math.exp(-9 * dt); e.kx *= kd; e.ky *= kd;
  s.hitCd = Math.max(0, s.hitCd - dt); s.blockFlash = Math.max(0, s.blockFlash - dt); s.blockTag = Math.max(0, s.blockTag - dt);
  s.glow = Math.max(0, s.glow - dt * 2.5);
  if (s.life >= 0) { s.life -= dt; if (s.life <= 0) { release(s, w); w.vanish(e); return; } }

  if (e.freeze > 0 || e.stun > 0) {
    s.vx *= 0.8; s.vy *= 0.8;
    if (s.arch === "charger" && (s.st === 1 || s.st === 2)) { release(s, w); s.st = 3; s.stT = 0.8; }
    return;
  }
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
  const sp = e.speed * (e.slow > 0 ? 0.55 : 1) * (1 + 0.12 * w.eclipse) * (e.root > 0 ? 0 : 1);
  const move = () => { e.x += s.vx * dt; e.y += s.vy * dt; };

  if (s.march) {                                   // Ambush Line: straight, readable march
    s.march.t -= dt;
    steer(s, s.march.vx, s.march.vy, dt, 8); move();
    if (s.march.t <= 0) s.march = null;
    return;
  }
  if (s.recoil > 0 && s.arch !== "beetle") {      // short retreat after hitting the player
    s.recoil -= dt;
    steer(s, -nx * sp * 0.55, -ny * sp * 0.55, dt, 8); move();
    return;
  }

  switch (s.arch) {
    case "swarmer": {
      const weave = d > 70 ? Math.sin(s.t * 2.4 + s.wob) * 0.26 : 0;
      const a = Math.atan2(ny, nx) + weave;
      steer(s, Math.cos(a) * sp, Math.sin(a) * sp, dt, 6); move();
      s.ang = a;
      break;
    }
    case "shield": {
      if (s.gb > 0) {                                  // guard broken → dazed
        s.gb -= dt; s.vx *= 0.85; s.vy *= 0.85; s.glow = 0.5; move();
        break;
      }
      s.face = rotToward(s.face, Math.atan2(ny, nx), 1.15 * dt);   // slow turn → flankable
      steer(s, Math.cos(s.face) * sp, Math.sin(s.face) * sp, dt, 4); move();
      break;
    }
    case "charger": {
      if (s.st === 0) {                                // approach / circle
        s.cd -= dt;
        const want = d > 130 ? 1 : d < 80 ? -0.5 : 0;
        const side = want === 0 ? s.dir * 0.4 : 0;
        steer(s, (nx * want - ny * side) * sp, (ny * want + nx * side) * sp, dt, 5); move();
        if (s.cd <= 0 && d > 60 && d < 190 && w.dashTokens < 2) {
          s.st = 1; s.stT = 0.5; s.ang = Math.atan2(ny, nx); s.glow = 1; s.tokenHeld = true; w.dashTokens++;
        }
      } else if (s.st === 1) {                         // 0.5s thin red telegraph line (drawn in ground pass)
        s.vx *= 0.7; s.vy *= 0.7; s.glow = 1; s.stT -= dt;
        if (s.stT <= 0) { s.st = 2; s.stT = 0.4; }
      } else if (s.st === 2) {                         // dash
        const v = 250 * (e.slow > 0 ? 0.7 : 1);
        s.vx = Math.cos(s.ang) * v; s.vy = Math.sin(s.ang) * v; move();
        s.stT -= dt;
        const b = w.g.bounds;
        if (s.stT <= 0 || e.x < b.x0 + 8 || e.x > b.x1 - 8 || e.y < b.y0 + 8 || e.y > b.y1 - 8) { s.st = 3; s.stT = 0.9; release(s, w); }
      } else {                                         // dizzy rest
        s.vx *= 0.88; s.vy *= 0.88; move();
        s.stT -= dt;
        if (s.stT <= 0) { s.st = 0; s.cd = rnd(2.4, 3.8); s.dir = -s.dir; }
      }
      break;
    }
    case "beetle": {
      if (s.st === 0) {
        steer(s, nx * sp, ny * sp, dt, 6); move();
        if (d < 30) { s.st = 1; s.fuse = 0.55; }
      } else {
        s.fuse -= dt; s.vx *= 0.8; s.vy *= 0.8; move();
        if (s.fuse <= 0) popBeetle(e, w);
      }
      break;
    }
    case "caster": {
      // hysteresis band: no more approach/retreat flip-flopping
      if (s.mv === 0) { if (d < 80) s.mv = -1; else if (d > 170) s.mv = 1; }
      else if (s.mv === -1 && d > 112) s.mv = 0;
      else if (s.mv === 1 && d < 140) s.mv = 0;
      if (s.st === 0) {
        s.cd -= dt;
        s.stT -= dt; if (s.stT <= 0) { s.dir = -s.dir; s.stT = rnd(2.5, 4); }
        let tx = 0, ty = 0;
        if (s.mv === 1) { tx = nx * sp; ty = ny * sp; }
        else if (s.mv === -1) { tx = -nx * sp * 0.9; ty = -ny * sp * 0.9; }
        else { tx = -ny * s.dir * sp * 0.35; ty = nx * s.dir * sp * 0.35; }
        steer(s, tx, ty, dt, 3); move();
        if (s.cd <= 0 && d < 230 && s.mv !== -1) { s.st = 1; s.stT = 0.55; s.ang = Math.atan2(ny, nx); }
      } else {                                         // 0.55s wind-up glow, then bright slow orb(s)
        s.vx *= 0.85; s.vy *= 0.85; move();
        s.glow = 1; s.stT -= dt;
        if (s.stT <= 0) {
          const a = Math.atan2(p.y - e.y, p.x - e.x);
          const n = w.wave >= 16 ? 5 : w.wave >= 8 ? 3 : 1, spread = 0.24;
          for (let i = 0; i < n; i++) {
            const aa = a + (i - (n - 1) / 2) * spread;
            w.orb(e.x + Math.cos(aa) * 7, e.y + Math.sin(aa) * 7 - 3, aa, 62 + Math.min(20, w.wave), 4, Math.round(7 * w.dmgScale()), "#7ff3ff");
          }
          s.st = 0; s.stT = rnd(2.5, 4); s.cd = Math.max(1.8, 3.4 - w.wave * 0.04) + rnd(0, 0.9);
        }
      }
      break;
    }
    case "healer": {
      if (s.mv === 0) { if (d < 90) s.mv = -1; else if (d > 160) s.mv = 1; }
      else if (s.mv === -1 && d > 115) s.mv = 0;
      else if (s.mv === 1 && d < 128) s.mv = 0;
      let tx = 0, ty = 0;
      if (s.mv === 1) { tx = nx * sp; ty = ny * sp; }
      else if (s.mv === -1) { tx = -nx * sp; ty = -ny * sp; }
      else { tx = -ny * s.dir * sp * 0.3; ty = nx * s.dir * sp * 0.3; }
      if (s.st === 0) steer(s, tx, ty, dt, 3); else { s.vx *= 0.85; s.vy *= 0.85; }
      move();
      // heal pulse (green) / summon (purple)
      s.cd -= dt;
      if (s.mode === 0) {
        if (s.cd <= 0) {
          s.cd = 0.6; s.glow = Math.max(s.glow, 0.5);
          for (const o of w.alive()) {
            if (o === e || o.boss || o.hp >= o.maxHp || o.dead) continue;
            const q = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
            if (q < 46 * 46) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.035);
          }
        }
      } else if (s.st === 0 && s.cd <= 0 && w.addsAlive() < 14) {
        s.st = 1; s.stT = 0.7; s.tx = e.x; s.ty = e.y;   // purple summoning circle
      } else if (s.st === 1) {
        s.stT -= dt; s.glow = 1;
        if (s.stT <= 0) {
          for (let i = 0; i < 2; i++) w.spawn("swarmer", e.x + (i ? 9 : -9), e.y + 4, { hpMul: 0.8 });
          s.st = 0; s.cd = 8 + rnd(0, 2);
        }
      }
      break;
    }
  }
}

export function popBeetle(e: S3Enemy, w: World3, dying = false): void {
  const s = e.s3!;
  if (s.popped) return;
  s.popped = true;
  w.blast(e.x, e.y, 34, Math.round(16 * w.dmgScale()), 36 + w.wave * 3, 0.06, "#ffb347");
  if (!dying && !e.dead) w.killSilently(e);      // self-detonation; if the Engine is already killing it, don't re-kill
}

/** Shield "BLOCK!" — frontal deflection. Returns the (reduced) damage. */
export function guardArch(e: S3Enemy, base: number, w: World3, sx: number, sy: number): number {
  const s = e.s3!;
  if (s.arch !== "shield" || s.noGuard || s.gb > 0 || e.dead) return base;
  const a = Math.atan2(sy - e.y, sx - e.x);
  if (Math.abs(angDiff(s.face, a)) > 0.95) return base;       // ±54° frontal arc only
  s.blockFlash = 0.16;
  s.blockedAcc += base * 0.72 * w.g.dmgMultNow();
  if (s.blockTag <= 0) {
    s.blockTag = 0.45;
    w.tag(e.x + Math.cos(s.face) * 8, e.y - e.r - 5, "BLOCK!", "#ffe27a");
    w.g.burst(e.x + Math.cos(s.face) * (e.r + 3), e.y + Math.sin(s.face) * (e.r + 3), 3, ["#e8f2fb", "#9fb3c4"], 45, 0.22, 1);
  }
  if (s.blockedAcc > e.maxHp * 0.9) {
    s.blockedAcc = 0; s.gb = 2.4;
    w.tag(e.x, e.y - e.r - 12, "GUARD BREAK", "#5be3c9");
    w.g.burst(e.x, e.y, 8, ["#9fb3c4", "#fff", "#5be3c9"], 70, 0.4, 1);
  }
  return base * 0.28;
}

export function onKillArch(e: S3Enemy, w: World3): void {
  const s = e.s3!;
  release(s, w);
  if (s.arch === "beetle" && !s.popped) popBeetle(e, w, true);
}

/* ============================== SPRITES ============================== */
const CACHE: Record<string, Spr> = {};
const get = (k: string, b: () => Spr) => (CACHE[k] ??= b());

function swarmerSpr(f: number): Spr {
  return get("sw" + f, () => makeSpr(12, 13, (p) => {
    p.r(3, 2, 6, 5, "#3d4350"); p.e(6, 4, 4.5, 3.6, "#3d4350"); p.r(5, 1, 3, 1, "#59616e");
    p.r(4, 4, 4, 3, "#11141b"); p.p(4, 5, "#ffcf5a"); p.p(7, 5, "#ffcf5a");
    p.r(3, 7, 6, 4, "#59616e"); p.r(3, 7, 6, 1, "#7a8494"); p.r(3, 9, 6, 1, "#2a2f3a");
    p.r(9, 7, 1, 3, "#59616e"); p.r(10, 5, 1, 5, "#cfd9e3");
    if (f) { p.r(3, 11, 2, 2, "#2a2f3a"); p.r(7, 11, 2, 1, "#2a2f3a"); } else { p.r(3, 11, 2, 1, "#2a2f3a"); p.r(7, 11, 2, 2, "#2a2f3a"); }
  }));
}
function shieldSpr(f: number): Spr {
  return get("sh" + f, () => makeSpr(16, 17, (p) => {
    p.r(7, 0, 2, 2, "#c0392b");
    p.e(8, 4, 4, 3.5, "#8e7d5b"); p.r(5, 4, 6, 2, "#171720"); p.p(6, 5, "#ff9b4a"); p.p(9, 5, "#ff9b4a");
    p.r(2, 8, 2, 4, "#8e7d5b"); p.r(12, 8, 2, 4, "#8e7d5b");
    p.r(4, 8, 8, 5, "#6d5f45"); p.r(4, 8, 8, 2, "#8e7d5b"); p.r(7, 8, 2, 5, "#4f4432");
    if (f) { p.r(5, 13, 2, 3, "#3a3226"); p.r(9, 13, 2, 2, "#3a3226"); } else { p.r(5, 13, 2, 2, "#3a3226"); p.r(9, 13, 2, 3, "#3a3226"); }
  }));
}
function chargerSpr(f: number): Spr {
  return get("ch" + f, () => makeSpr(18, 15, (p) => {
    p.r(0, 8, 2, 1, "#5e2418");
    p.e(7, 8, 6.5, 4.5, "#8d3b2a"); p.e(7, 7, 5, 2.5, "#a24a33");
    p.r(3, 3, 2, 3, "#5e2418"); p.r(6, 2, 2, 4, "#5e2418"); p.r(9, 3, 2, 3, "#5e2418");
    p.e(13, 7, 3.5, 3.2, "#b24f35"); p.r(14, 2, 1, 4, "#f1e6c8"); p.r(12, 3, 1, 3, "#f1e6c8");
    p.p(14, 6, "#ffe14a"); p.r(15, 8, 2, 2, "#d98a6a"); p.p(16, 8, "#4a1c12");
    p.r(3, 12, 2, f ? 2 : 3, "#4a1c12"); p.r(6, 12, 2, f ? 3 : 2, "#4a1c12"); p.r(10, 12, 2, f ? 2 : 3, "#4a1c12");
  }));
}
function beetleSpr(f: number): Spr {
  return get("be" + f, () => makeSpr(13, 11, (p) => {
    p.p(3, 0, "#5a2f14"); p.p(9, 0, "#5a2f14");
    p.r(4, 1, 5, 2, "#5a2f14"); p.p(4, 2, "#ffe36b"); p.p(8, 2, "#ffe36b");
    p.e(6, 6, 5.5, 4, "#d98a3d"); p.e(6, 5, 4.5, 2.5, "#eaa55a"); p.r(6, 3, 1, 7, "#7a431c");
    p.p(3, 5, "#f6d9a0"); p.p(9, 5, "#f6d9a0"); p.p(4, 7, "#f6d9a0"); p.p(8, 7, "#f6d9a0");
    const o = f ? 1 : 0;
    p.r(0, 6 + o, 2, 1, "#5a2f14"); p.r(11, 6 + o, 2, 1, "#5a2f14"); p.r(1, 8 + (1 - o), 2, 1, "#5a2f14"); p.r(10, 8 + (1 - o), 2, 1, "#5a2f14");
  }));
}
function casterSpr(f: number): Spr {
  return get("ca" + f, () => makeSpr(14, 17, (p) => {
    p.r(11, 3, 1, 12, "#8a6b3b"); p.r(10, 2, 3, 1, "#c9a35a");
    p.r(2, 9, 9, 5, "#5a3d9a"); p.e(6, 12, 5.5, 3.5, "#5a3d9a"); p.r(2, 14, 9, 1, "#7b5cc4");
    p.r(4, 10, 5, 1, "#e0b64a");
    p.r(4, 3, 5, 4, "#3c2a70"); p.e(6, 4, 4.2, 3.6, "#3c2a70"); p.r(4, 4, 5, 3, "#0e0b1c");
    p.p(5, 5, "#7ff3ff"); p.p(8, 5, "#7ff3ff");
    p.r(10, 8, 2, 2, "#5a3d9a");
    if (f) { p.p(4, 15, "#3c2a70"); p.p(8, 15, "#3c2a70"); } else { p.p(5, 15, "#3c2a70"); p.p(7, 15, "#3c2a70"); }
  }, undefined, 0.62));
}
function healerSpr(mode: number, f: number): Spr {
  const c1 = mode ? "#7a4fc0" : "#3fae6b", c2 = mode ? "#a77be8" : "#74d89a", c3 = mode ? "#d9b8ff" : "#c9ffd9";
  return get(`he${mode}${f}`, () => makeSpr(14, 16, (p) => {
    p.r(11, 5, 1, 9, "#8a6b3b"); p.d(11, 4, 1.6, c3);
    p.r(2, 8, 9, 5, c1); p.e(6, 11, 5.5, 3.6, c1); p.r(2, 13, 9, 1, c2); p.r(4, 9, 5, 1, "#e0b64a");
    p.e(6, 4, 4.2, 3.8, c2); p.r(4, 4, 5, 3, "#e8cfa8"); p.p(5, 5, "#2a2a2a"); p.p(8, 5, "#2a2a2a");
    p.p(6, 10, "#fff"); p.r(5, 11, 3, 1, "#fff");
    if (f) p.r(4, 14, 2, 1, c1); else p.r(7, 14, 2, 1, c1);
  }, undefined, 0.62));
}

function sprFor(e: S3Enemy): Spr {
  const s = e.s3!, f = ((s.t * 7) | 0) & 1;
  switch (s.arch) {
    case "swarmer": return swarmerSpr(f);
    case "shield": return shieldSpr(f);
    case "charger": return chargerSpr(s.st === 1 ? 0 : f);
    case "beetle": return beetleSpr(f);
    case "caster": return casterSpr(f);
    default: return healerSpr(s.mode, f);
  }
}

export function drawArch(ctx: CanvasRenderingContext2D, e: S3Enemy, w: World3): void {
  const s = e.s3!, sp = sprFor(e);
  const bob = s.arch === "caster" || s.arch === "healer" ? Math.round(Math.sin(s.t * 3 + s.wob) * 1) - 1 : 0;
  const x = Math.round(e.x), y = Math.round(e.y) + bob;
  let flip = s.arch === "shield" ? Math.cos(s.face) < 0 : s.arch === "charger" && s.st >= 1 && s.st <= 2 ? Math.cos(s.ang) < 0 : w.g.p.x < e.x;
  if (s.march) flip = s.march.vx < 0;
  const fade = s.t < 0.35 && !s.march ? s.t / 0.35 : 1;
  ctx.save();
  ctx.globalAlpha = (s.phantom ? 0.62 : 1) * fade;
  shadow(ctx, x, Math.round(e.y) + e.r * 0.75, e.r * 1.15, 0.32);
  if (e.elite) {                                                   // crimson elite outline
    const pulse = 0.55 + 0.35 * Math.sin(s.t * 6);
    const sil = vSil(sp, "#ff4d5a");
    ctx.globalAlpha *= pulse;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) blit(ctx, sp, sil, x, y, flip, ox, oy);
    ctx.globalAlpha = (s.phantom ? 0.62 : 1) * fade;
  }
  const base = e.flash > 0 ? vWhite(sp) : e.freeze > 0 ? vIce(sp) : s.phantom ? vGhost(sp) : sp.c;
  blit(ctx, sp, base, x, y, flip);
  if (e.slow > 0 && e.freeze <= 0) { ctx.globalAlpha *= 0.3; blit(ctx, sp, vIce(sp), x, y, flip); ctx.globalAlpha = (s.phantom ? 0.62 : 1) * fade; }
  if (s.glow > 0.02) {                                              // telegraph glow
    glowDisc(ctx, x, y, e.r + 4, s.arch === "healer" ? (s.mode ? "#b46bff" : "#5af0a0") : "#ff4d5a", s.glow * 0.3);
    ctx.globalAlpha *= s.glow * 0.55; blit(ctx, sp, vWhite(sp), x, y, flip); ctx.globalAlpha = (s.phantom ? 0.62 : 1) * fade;
  }
  if (s.arch === "shield") drawShield(ctx, e);
  else if (s.arch === "beetle" && s.st === 1) {
    const rate = 8 + (1 - s.fuse / 0.55) * 22, on = ((s.t * rate) | 0) & 1;
    if (on) { glowDisc(ctx, x, y, e.r + 3, "#ff4d5a", 0.4); ctx.globalAlpha *= 0.65; blit(ctx, sp, vWhite(sp), x, y, flip); }
    ctx.globalAlpha = 1; pxDisc(ctx, x, y - 6, 1, on ? "#fff3a0" : "#ff7b3a");
  } else if (s.arch === "caster") {
    const ox = flip ? -5 : 5, wind = s.st === 1 ? 1 - s.stT / 0.55 : 0;
    const r = 1.6 + wind * 2.4;
    glowDisc(ctx, x + ox, y - 11, r + 2.5, "#7ff3ff", 0.25 + wind * 0.4);
    pxDisc(ctx, x + ox, y - 11, r, wind > 0.5 ? "#ffffff" : "#7ff3ff");
  }
  if (e.elite && e.hp < e.maxHp) {                                  // tiny HP pip bar for elites only
    ctx.globalAlpha = 0.9; const bw = 14, bx = x - 7, by = y - Math.round(e.r) - 9;
    ctx.fillStyle = "#0b0d14"; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
    ctx.fillStyle = "#ff4d5a"; ctx.fillRect(bx, by, Math.max(1, Math.round((bw * e.hp) / e.maxHp)), 2);
  }
  ctx.restore();
}

function drawShield(ctx: CanvasRenderingContext2D, e: S3Enemy): void {
  const s = e.s3!;
  const broken = s.gb > 0, flash = s.blockFlash > 0;
  const rr = e.r + 3.5;
  for (let a = -0.95; a <= 0.96; a += 0.19) {
    const px = Math.round(e.x + Math.cos(s.face + a) * rr) - 1, py = Math.round(e.y + Math.sin(s.face + a) * rr * 0.95) - 1;
    if (broken && ((a * 10) | 0) % 2) continue;
    ctx.fillStyle = flash ? "#ffffff" : broken ? "#6c7b88" : Math.abs(a) < 0.3 ? "#e8f2fb" : "#b9c8d6";
    ctx.fillRect(px, py, 3, 3);
    ctx.fillStyle = OUTL; ctx.fillRect(px + (Math.cos(s.face + a) > 0 ? 3 : -1), py + 1, 1, 1);
  }
}
const OUTL = "#0b0d14";

/** ground layer: charger telegraph line, healer/summoner aura, summon circle */
export function drawArchGround(ctx: CanvasRenderingContext2D, e: S3Enemy, w: World3): void {
  const s = e.s3!;
  if (s.arch === "charger" && s.st === 1) {
    const prog = 1 - s.stT / 0.5;
    ctx.save();
    ctx.translate(e.x, e.y); ctx.rotate(s.ang);
    ctx.globalAlpha = 0.35 + 0.5 * prog;
    ctx.fillStyle = "#ff4d5a"; ctx.fillRect(6, -1, 190, 2);            // thin red 0.5s telegraph line
    ctx.globalAlpha = 0.25 + 0.4 * prog; ctx.fillRect(190, -4, 4, 8); ctx.fillRect(186, -2, 4, 4);
    ctx.restore();
  } else if (s.arch === "healer") {
    const col = s.mode ? "#b46bff" : "#5af0a0";
    const pulse = 0.5 + 0.5 * Math.sin(s.t * 3);
    glowDisc(ctx, e.x, e.y, 46, col, 0.05 + 0.03 * pulse);
    ringStroke(ctx, e.x, e.y, 46, col, 0.35 + 0.15 * pulse, 1, [2, 3]);
    for (let i = 0; i < 6; i++) {
      const a = s.t * 0.8 + (i * TAU) / 6;
      ctx.fillStyle = col; ctx.globalAlpha = 0.55; ctx.fillRect(Math.round(e.x + Math.cos(a) * 46), Math.round(e.y + Math.sin(a) * 46 * 0.98), 2, 2);
    }
    ctx.globalAlpha = 1;
    if (s.mode && s.st === 1) {                                         // summoning circle
      const pr = 1 - s.stT / 0.7;
      ringStroke(ctx, s.tx, s.ty, 8 + 10 * pr, "#d9b8ff", 0.9, 1);
      glowDisc(ctx, s.tx, s.ty, 18 * pr, "#b46bff", 0.3);
    }
  }
  void w;
}

