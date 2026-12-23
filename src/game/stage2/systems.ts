/**
 * STAGE 2 — Kawarimi dash, Chakra Overdrive, XP orbs, pickups, breakables (+ their drawing).
 * Called only from Stage2.ts.
 */
import type { Stage2 } from "./Stage2";
import type { Brk, BrkKind, Item, ItemKind } from "./model";
import { CHAKRA_MAX, DASH_CD, DASH_IFRAMES, DASH_SPEED, DASH_TIME, OD_MAGNET, OD_TIME, TAUNT_TIME } from "./model";
import { dealDamage, inView, magnetRadius, setFreeze, type S2Enemy } from "./host";
import { blastAt } from "./jutsu";
import { drawJ, jutsuSprite, pxDisc, pxRing } from "../jutsuSprites";
import { jsfx } from "../jutsuAudio";

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ───────────────────────────────────────────────────────── chakra / overdrive
export function gainChakra(s: Stage2, v: number) {
  if (s.od > 0) return;
  const was = s.chakra;
  s.chakra = Math.min(CHAKRA_MAX, s.chakra + v);
  if (was < CHAKRA_MAX && s.chakra >= CHAKRA_MAX) {
    s.g.addText(s.g.p.x, s.g.p.y - 16, "CHAKRA FULL!  [E]", "#ffd25a", 1);
    jsfx.event("full");
  }
}

export function pressOverdrive(s: Stage2) {
  const g = s.g, p = g.p;
  if (g.mode !== "playing" || s.od > 0 || s.chakra < CHAKRA_MAX) return;
  s.od = OD_TIME;
  s.flash = Math.max(s.flash, 0.35);
  s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.6, d: { R: 70, col: "#ffb13b" } });
  g.burst(p.x, p.y, 24, ["#ffd25a", "#ffb13b", "#ffffff"], 110, 0.7, 2);
  g.addText(p.x, p.y - 18, "SAGE MODE!", "#ffd25a", 1.2);
  g.shake(4);
  jsfx.event("overdrive");
}

export function updateOverdrive(s: Stage2, dt: number) {
  if (s.od <= 0) return;
  const g = s.g, p = g.p;
  s.od -= dt;
  s.chakra = (CHAKRA_MAX * Math.max(0, s.od)) / OD_TIME;
  if (Math.random() < 0.55) g.burst(p.x + rnd(-6, 6), p.y + rnd(-2, 8), 1, ["#ffd25a", "#ffb13b", "#fff2a0"], 14, 0.6, 1, -28);
  if (s.od <= 0) { s.od = 0; s.chakra = 0; jsfx.event("overdriveEnd"); g.addText(p.x, p.y - 14, "SAGE MODE END", "#ffb13b", 0.8); }
}

export const odMagnet = (s: Stage2) => (s.od > 0 ? OD_MAGNET : 0);

// ───────────────────────────────────────────────────────── Kawarimi (substitution dash)
export function pressDash(s: Stage2) {
  const g = s.g, p = g.p;
  if (g.mode !== "playing" || s.dashCd > 0 || s.dash) return;
  s.dashCd = DASH_CD;
  s.dash = { t: DASH_TIME, dx: s.mvx, dy: s.mvy };
  p.invuln = Math.max(p.invuln, DASH_IFRAMES);
  s.log = { x: p.x, y: p.y, t: 0, dur: TAUNT_TIME };
  s.fx.push({ k: "puff", x: p.x, y: p.y, t: 0, dur: 0.5, d: { n: 8 } });
  g.burst(p.x, p.y, 10, ["#ffffff", "#cfd6d9"], 40, 0.5, 2);
  jsfx.event("dash");
}

export function updateDash(s: Stage2, dt: number) {
  const g = s.g, p = g.p;
  if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
  if (s.dash) {
    const step = Math.min(dt, s.dash.t);
    p.x += s.dash.dx * DASH_SPEED * step; p.y += s.dash.dy * DASH_SPEED * step;
    g.clampPlayer();
    g.burst(p.x, p.y, 1, ["#ffffff", "#b0bec5"], 8, 0.3, 2);
    s.dash.t -= dt;
    if (s.dash.t <= 0) { s.fx.push({ k: "puff", x: p.x, y: p.y, t: 0, dur: 0.35, d: { n: 5 } }); s.dash = null; }
  }
  const L = s.log;
  if (L) {
    L.t += dt;
    if (L.t >= L.dur) { s.fx.push({ k: "puff", x: L.x, y: L.y, t: 0, dur: 0.5, d: { n: 8 } }); s.log = null; return; }
    // Taunt: Engine already moved each enemy toward the player this tick; add the difference so net motion = toward the log.
    for (const e of g.enemies) {
      if (e.dead || e.boss) continue;
      const dxl = L.x - e.x, dyl = L.y - e.y, dl = Math.hypot(dxl, dyl);
      if (dl > 120 || dl < 5) continue;
      const dxp = p.x - e.x, dyp = p.y - e.y, dp = Math.hypot(dxp, dyp) || 1;
      const sp = e.speed * dt * (e.freeze > 0 || e.stun > 0 || e.root > 0 ? 0 : e.slow > 0 ? 0.5 : 1);
      e.x += (dxl / dl - dxp / dp) * sp; e.y += (dyl / dl - dyp / dp) * sp;
    }
  }
}

// ───────────────────────────────────────────────────────── physics shared by orbs/items
interface Hop { x: number; y: number; vx: number; vy: number; z: number; vz: number; bounces: number }
function hop(o: Hop, dt: number, b: { x0: number; y0: number; x1: number; y1: number }) {
  if (o.z > 0 || o.vz > 0) {
    o.vz -= 430 * dt; o.z += o.vz * dt;
    if (o.z <= 0) { o.z = 0; if (o.vz < -45 && o.bounces < 3) { o.vz = -o.vz * 0.55; o.bounces++; } else o.vz = 0; }
  }
  o.x += o.vx * dt; o.y += o.vy * dt;
  const f = Math.max(0, 1 - dt * (o.z > 0 ? 0.6 : 3));
  o.vx *= f; o.vy *= f;
  if (o.x < b.x0) { o.x = b.x0; o.vx = Math.abs(o.vx) * 0.6; }
  if (o.x > b.x1) { o.x = b.x1; o.vx = -Math.abs(o.vx) * 0.6; }
  if (o.y < b.y0) { o.y = b.y0; o.vy = Math.abs(o.vy) * 0.6; }
  if (o.y > b.y1) { o.y = b.y1; o.vy = -Math.abs(o.vy) * 0.6; }
}

const orbTier = (v: number) => (v >= 25 ? 3 : v >= 8 ? 2 : v >= 3 ? 1 : 0);

// ───────────────────────────────────────────────────────── XP chakra orbs
export function spawnOrb(s: Stage2, x: number, y: number, v: number) {
  if (s.orbs.length > 240) {
    const o = s.orbs[(Math.random() * s.orbs.length) | 0];
    o.v += v; o.tier = Math.max(o.tier, orbTier(o.v));
    return;
  }
  const a = rnd(0, TAU), sp = rnd(30, 90);
  s.orbs.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, z: 2, vz: rnd(110, 170), v, tier: orbTier(v), t: 0, pull: false, ps: 0, bounces: 0 });
}

export function dropOrbs(s: Stage2, e: S2Enemy) {
  const base = e.xp > 0 ? e.xp : 1, n = e.boss ? 10 : e.elite ? 3 : 1;
  for (let i = 0; i < n; i++) spawnOrb(s, e.x, e.y, base / n);
  if (!e.boss && Math.random() < 0.06) spawnOrb(s, e.x, e.y, 3);
}

export function vacuumOrbs(s: Stage2) { for (const o of s.orbs) o.pull = true; }

export function updateOrbs(s: Stage2, dt: number) {
  const g = s.g, p = g.p, rad = magnetRadius(g) * s.magnetMul();
  for (let i = s.orbs.length - 1; i >= 0; i--) {
    const o = s.orbs[i];
    o.t += dt;
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
    if (!o.pull && o.t > 0.35 && d < rad) o.pull = true;
    if (o.pull) {
      o.ps = Math.min(320, (o.ps || 90) + 520 * dt);
      o.vx = (dx / d) * o.ps; o.vy = (dy / d) * o.ps; o.x += o.vx * dt; o.y += o.vy * dt; o.z = Math.max(0, o.z - 80 * dt); o.vz = 0;
    } else hop(o, dt, g.bounds);
    if (d < 8 && o.z < 7) {
      g.gainXp(o.v);
      gainChakra(s, 0.4 + 0.3 * o.tier);
      jsfx.event("orb");
      s.orbs.splice(i, 1);
    }
  }
}

// ───────────────────────────────────────────────────────── pickups
export function dropItem(s: Stage2, k: ItemKind, x: number, y: number, v = 1) {
  if (s.items.length > 70) s.items.shift();
  s.items.push({ k, x, y, vx: rnd(-45, 45), vy: rnd(-45, 45), z: 3, vz: rnd(90, 150), t: 0, v, pull: false, bounces: 0 });
}

export function rollEnemyDrops(s: Stage2, e: S2Enemy) {
  if (e.boss) {
    dropItem(s, "ramen", e.x, e.y); dropItem(s, "scroll", e.x, e.y);
    for (let i = 0; i < 10; i++) dropItem(s, "ryo", e.x, e.y);
    return;
  }
  if (e.elite) {
    for (let i = 0; i < 4; i++) dropItem(s, "ryo", e.x, e.y);
    const r = Math.random();
    if (r < 0.14) dropItem(s, "ramen", e.x, e.y); else if (r < 0.3) dropItem(s, "onigiri", e.x, e.y); else if (r < 0.42) dropItem(s, "scroll", e.x, e.y);
    return;
  }
  const r = Math.random();
  if (r < 0.055) dropItem(s, "ryo", e.x, e.y);
  else if (r < 0.069) dropItem(s, "onigiri", e.x, e.y);
  else if (r < 0.0725) dropItem(s, "ramen", e.x, e.y);
  else if (r < 0.0775) dropItem(s, "scroll", e.x, e.y);
  else if (r < 0.0805) dropItem(s, "bomb", e.x, e.y);
  else if (r < 0.0835) dropItem(s, "hourglass", e.x, e.y);
}

function paperBomb(s: Stage2) {
  const g = s.g, p = g.p;
  for (const e of g.enemies) {
    if (e.dead || !inView(g, e.x, e.y, 24)) continue;
    dealDamage(g, e, e.boss ? Math.max(40, e.maxHp * 0.08) : e.elite ? Math.max(120, e.maxHp * 0.5) : 99999);
    g.burst(e.x, e.y, 3, ["#ff7a2f", "#ffd25a"], 50, 0.4, 2);
  }
  for (const b of s.brk) if (!b.dead && inView(g, b.x, b.y, 24)) hurtBrk(s, b, 9999);
  s.flash = Math.max(s.flash, 0.55);
  g.shake(9);
  s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.6, d: { R: 170, col: "#ff7a2f" } });
  s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.45, d: { R: 110, col: "#ffd25a" } });
  g.addText(p.x, p.y - 16, "PAPER BOMB!", "#ff7a2f", 1.2);
  jsfx.event("bomb");
}

function hourglass(s: Stage2) {
  const g = s.g, p = g.p;
  for (const e of g.enemies) if (!e.dead && inView(g, e.x, e.y, 24)) setFreeze(e, 3.5);
  s.frozenT = 3.5;
  s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.7, d: { R: 140, col: "#9fe8ff" } });
  g.addText(p.x, p.y - 16, "TIME STOP!", "#9fe8ff", 1.1);
  jsfx.event("freeze");
}

function collectItem(s: Stage2, it: Item) {
  const g = s.g, p = g.p;
  switch (it.k) {
    case "ramen": g.healPlayer(p.maxHp * 0.45); g.addText(p.x, p.y - 14, "ICHIRAKU RAMEN!", "#ffb13b", 1); g.burst(p.x, p.y, 10, ["#ffb13b", "#ffffff"], 40, 0.6, 2, -20); jsfx.event("ramen"); break;
    case "onigiri": g.healPlayer(p.maxHp * 0.12); g.addText(p.x, p.y - 14, "ONIGIRI", "#e9f4ec", 0.9); jsfx.event("onigiri"); break;
    case "scroll": vacuumOrbs(s); gainChakra(s, 8); g.addText(p.x, p.y - 14, "CHAKRA SCROLL!", "#5be3c9", 1); jsfx.event("scroll"); break;
    case "ryo": { const v = it.v * (1 + s.applied.ryo); s.ryo += v; g.score += Math.round(10 * v); jsfx.event("ryo"); break; }
    case "bomb": paperBomb(s); break;
    case "hourglass": hourglass(s); break;
  }
}

export function updateItems(s: Stage2, dt: number) {
  const g = s.g, p = g.p, rad = magnetRadius(g) * s.magnetMul();
  for (let i = s.items.length - 1; i >= 0; i--) {
    const it = s.items[i];
    it.t += dt;
    const dx = p.x - it.x, dy = p.y - it.y, d = Math.hypot(dx, dy) || 1;
    if (it.k === "ryo" && !it.pull && it.t > 0.3 && d < rad) it.pull = true;
    if (it.pull) { const sp = Math.min(300, 100 + it.t * 160); it.x += (dx / d) * sp * dt; it.y += (dy / d) * sp * dt; it.z = Math.max(0, it.z - 60 * dt); it.vz = 0; }
    else hop(it, dt, g.bounds);
    if (d < 12 && it.t > 0.2) { collectItem(s, it); s.items.splice(i, 1); }
  }
}

// ───────────────────────────────────────────────────────── breakables
const BRK: Record<BrkKind, { hp: number; r: number }> = { crate: { hp: 18, r: 9 }, dummy: { hp: 70, r: 9 }, barrel: { hp: 14, r: 8 } };

export function spawnBrk(s: Stage2, initial: boolean, kind?: BrkKind, ax?: number, ay?: number) {
  const g = s.g, b = g.bounds, p = g.p;
  for (let tries = 0; tries < 14; tries++) {
    const x = ax ?? rnd(b.x0 + 20, b.x1 - 20), y = ay ?? rnd(b.y0 + 20, b.y1 - 20);
    if (ax === undefined && Math.hypot(x - p.x, y - p.y) < (initial ? 70 : 150)) continue;
    const r = Math.random(), k: BrkKind = kind ?? (r < 0.5 ? "crate" : r < 0.75 ? "barrel" : "dummy");
    s.brk.push({ k, x, y, r: BRK[k].r, hp: BRK[k].hp, maxHp: BRK[k].hp, flash: 0, dead: false });
    if (k === "barrel" && ax === undefined && Math.random() < 0.45) spawnBrk(s, initial, "barrel", x + rnd(-24, 24), y + rnd(-14, 14));
    return;
  }
}

export function initBreakables(s: Stage2) { s.brk = []; for (let i = 0; i < 9; i++) spawnBrk(s, true); }

function lootBrk(s: Stage2, b: Brk) {
  const r = Math.random(), x = b.x, y = b.y;
  if (b.k === "crate") {
    if (r < 0.28) dropItem(s, "onigiri", x, y);
    else if (r < 0.4) for (let i = 0; i < 3; i++) dropItem(s, "ryo", x, y);
    else if (r < 0.48) dropItem(s, "ramen", x, y);
    else if (r < 0.56) dropItem(s, "scroll", x, y);
    else if (r < 0.62) dropItem(s, "bomb", x, y);
    else if (r < 0.68) dropItem(s, "hourglass", x, y);
    else { spawnOrb(s, x, y, 3); spawnOrb(s, x, y, 3); dropItem(s, "ryo", x, y); }
  } else if (b.k === "dummy") {
    for (let i = 0; i < 6; i++) dropItem(s, "ryo", x, y);
    spawnOrb(s, x, y, 8);
    if (r < 0.3) dropItem(s, "ramen", x, y); else if (r < 0.45) dropItem(s, "scroll", x, y);
  } else {
    dropItem(s, "ryo", x, y); dropItem(s, "ryo", x, y);
    if (r < 0.18) dropItem(s, "bomb", x, y); else if (r < 0.3) dropItem(s, "onigiri", x, y);
  }
}

function barrelBoom(s: Stage2, b: Brk) {
  const g = s.g, p = g.p;
  blastAt(s, b.x, b.y, 46, 60, "#ff5a2f", "#ffd25a");
  if (Math.hypot(p.x - b.x, p.y - b.y) < 46) g.hurtPlayer(6);
}

function breakBrk(s: Stage2, b: Brk) {
  b.dead = true;
  s.g.burst(b.x, b.y, 8, b.k === "barrel" ? ["#c8302a", "#ff7a2f", "#2a1a1a"] : ["#8a5a2b", "#b07a3c", "#d9b45a"], 60, 0.5, 2, 60);
  lootBrk(s, b);
  if (b.k === "barrel") s.later(0.08, () => barrelBoom(s, b));
  else jsfx.event("crate");
}

export function hurtBrk(s: Stage2, b: Brk, dmg: number) {
  if (b.dead) return;
  b.hp -= dmg; b.flash = 0.12;
  s.g.burst(b.x, b.y, 2, ["#b07a3c", "#d9b45a"], 30, 0.3, 1);
  if (b.hp <= 0) breakBrk(s, b);
}

export function updateBreakables(s: Stage2, dt: number) {
  const g = s.g;
  s.brk = s.brk.filter((b) => !b.dead);
  for (const b of s.brk) b.flash = Math.max(0, b.flash - dt);
  s.brkTimer -= dt;
  if (s.brkTimer <= 0) { s.brkTimer = 5; if (s.brk.length < 11) spawnBrk(s, false); }
  // Stage 1 projectiles (if the engine exposes them) can smash crates too.
  if (g.projs) {
    for (const pr of g.projs) {
      for (const b of s.brk) {
        if (b.dead || (pr.x - b.x) ** 2 + (pr.y - b.y) ** 2 > (pr.r + b.r) ** 2) continue;
        let set = s.projHit.get(pr);
        if (!set) { set = new Set(); s.projHit.set(pr, set); }
        if (set.has(b)) continue;
        set.add(b); hurtBrk(s, b, pr.dmg || 6);
      }
    }
  }
}

// ───────────────────────────────────────────────────────── drawing
const shadow = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number) => {
  ctx.globalAlpha = 0.3; ctx.fillStyle = "#000";
  ctx.fillRect(Math.round(x - rx), Math.round(y - 1), rx * 2, 3); ctx.fillRect(Math.round(x - rx + 2), Math.round(y - 2), rx * 2 - 4, 1); ctx.fillRect(Math.round(x - rx + 2), Math.round(y + 2), rx * 2 - 4, 1);
  ctx.globalAlpha = 1;
};

/** Ground layer objects: breakables, pickups, orbs, the substitution log, aura underlay. */
export function drawWorld(s: Stage2, ctx: CanvasRenderingContext2D) {
  const g = s.g;
  for (const b of s.brk) {
    if (b.dead || !inView(g, b.x, b.y, 30)) continue;
    const spr = jutsuSprite(`bk:${b.k}`, 0, 0, b.k === "barrel" ? Math.floor(s.t * 2) & 1 : 0);
    shadow(ctx, b.x, b.y + b.r, b.r + 2);
    const jx = b.flash > 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    drawJ(ctx, spr, b.x + jx, b.y + b.r - spr.h / 2 + 3);
    if (b.k === "dummy" && b.hp < b.maxHp) { ctx.fillStyle = "#000"; ctx.fillRect(Math.round(b.x - 8), Math.round(b.y - 18), 16, 2); ctx.fillStyle = "#ff4d5a"; ctx.fillRect(Math.round(b.x - 8), Math.round(b.y - 18), Math.round((16 * b.hp) / b.maxHp), 2); }
  }
  if (s.log) {
    const L = s.log, a = Math.min(1, (L.dur - L.t) / 0.3);
    shadow(ctx, L.x, L.y + 5, 8);
    drawJ(ctx, jutsuSprite("fx:log", 0, 0, 0), L.x, L.y, 1, a);
    pxRing(ctx, L.x, L.y, 14 + (L.t * 40) % 16, "#ffffff", 0.22 * a, 1);
  }
  for (const it of s.items) {
    if (!inView(g, it.x, it.y, 16)) continue;
    const key = `it:${it.k}`, fr = it.k === "ryo" ? Math.floor(it.t * 10) % 4 : Math.floor(it.t * 3) & 1;
    const spr = jutsuSprite(key, 0, 0, fr), bob = it.z > 0 ? 0 : Math.sin(it.t * 4) * 1.2;
    shadow(ctx, it.x, it.y + 3, 4);
    if (it.k === "scroll" || it.k === "ramen") pxDisc(ctx, it.x, it.y - it.z - 2 + bob, 9, it.k === "scroll" ? "#5be3c9" : "#ffb13b", 0.12 + 0.05 * Math.sin(it.t * 6));
    drawJ(ctx, spr, it.x, it.y - it.z - 2 + bob);
  }
  for (const o of s.orbs) {
    if (!inView(g, o.x, o.y, 10)) continue;
    const spr = jutsuSprite(`orb:${o.tier}`, 0, 0, Math.floor(o.t * 6) & 1);
    shadow(ctx, o.x, o.y + 2, 2 + o.tier);
    drawJ(ctx, spr, o.x, o.y - o.z - 1);
  }
  drawAura(s, ctx, "back");
}

export function drawAura(s: Stage2, ctx: CanvasRenderingContext2D, pass: "back" | "front") {
  if (s.od <= 0) return;
  const p = s.g.p, t = s.t, fade = Math.min(1, s.od / 0.5);
  if (pass === "back") {
    pxDisc(ctx, p.x, p.y + 2, 16, "#ffd25a", 0.12 * fade);
    pxRing(ctx, p.x, p.y + 2, 15 + Math.sin(t * 8) * 1.5, "#ffb13b", 0.65 * fade, 2);
    pxRing(ctx, p.x, p.y + 2, 11, "#fff2a0", 0.35 * fade, 1);
  } else {
    for (let i = 0; i < 6; i++) { const a = t * 3 + (i * TAU) / 6; pxDisc(ctx, p.x + Math.cos(a) * 17, p.y + 2 + Math.sin(a) * 9, 1, i % 2 ? "#ffffff" : "#ffd25a", fade); }
  }
}

export function drawScreen(s: Stage2, ctx: CanvasRenderingContext2D, vw: number, vh: number) {
  if (s.flash > 0) { ctx.globalAlpha = Math.min(0.55, s.flash); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1; }
  if (s.frozenT > 0) { ctx.globalAlpha = Math.min(0.18, s.frozenT * 0.12); ctx.fillStyle = "#9fe8ff"; ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1; }
  if (s.od > 0) {
    const a = (0.1 + 0.04 * Math.sin(s.t * 6)) * Math.min(1, s.od);
    ctx.globalAlpha = a; ctx.fillStyle = "#ffb13b";
    ctx.fillRect(0, 0, vw, 3); ctx.fillRect(0, vh - 3, vw, 3); ctx.fillRect(0, 0, 3, vh); ctx.fillRect(vw - 3, 0, 3, vh);
    ctx.globalAlpha = a * 0.5; ctx.fillRect(0, 0, vw, 7); ctx.fillRect(0, vh - 7, vw, 7); ctx.fillRect(0, 0, 7, vh); ctx.fillRect(vw - 7, 0, 7, vh);
    ctx.globalAlpha = 1;
  }
}
