// Active special abilities for all 10 heroes: casting, per-frame updates and pixel FX drawing.
import type { Engine } from "./Engine";
import type { Enemy, Fx } from "./entities";
import { drawDisc, drawRing, drawSpr, heroSprite, pxLine, tinted, tortoiseSprite, drawShadow } from "./sprites";
import { sfx } from "./audio";

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
};

function segDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

function bolt(g: Engine, x1: number, y1: number, x2: number, y2: number, col: string, col2 = "#ffffff", dur = 0.28): void {
  g.fx.push({ kind: "bolt", x: x1, y: y1, x2, y2, t: 0, dur, col, col2 });
}

/* ------------------------------------------------------------------ */
/* CAST                                                                 */
/* ------------------------------------------------------------------ */
export function castSpecial(g: Engine): void {
  const p = g.p;
  const h = g.hero;
  p.spMax = h.special.cd * (1 - Math.min(0.5, p.cdr));
  p.spCd = p.spMax;
  p.auraT = 1.1;
  sfx.special();
  const a = p.aim;
  const ca = Math.cos(a);
  const sa = Math.sin(a);

  switch (h.id) {
    case "kitsu": {
      g.fx.push({ kind: "cyclone", x: p.x + ca * 10, y: p.y + sa * 10, t: 0, dur: 9, vx: ca * 190, vy: sa * 190, phase: 0, tick: 0, rot: 0, vt: 0 });
      g.shake(3);
      break;
    }
    case "kuro": {
      p.lock = { kind: "charge", t: 0.25, a };
      break;
    }
    case "gin": {
      const dist = 100;
      const b = g.bounds;
      const tx = Math.max(b.x0, Math.min(b.x1, p.x + ca * dist));
      const ty = Math.max(b.y0, Math.min(b.y1, p.y + sa * dist));
      for (const e of g.enemies) {
        if (!e.dead && segDist(e.x, e.y, p.x, p.y, tx, ty) < e.r + 12) g.damageEnemy(e, 34, { kx: ca, ky: sa, knock: 120 });
      }
      g.fx.push({ kind: "afterimage", x: p.x, y: p.y, t: 0, dur: 0.6, face: p.face, zap: false });
      bolt(g, p.x, p.y, tx, ty, "#6fd0ff", "#ffffff", 0.35);
      p.x = tx;
      p.y = ty;
      p.invuln = Math.max(p.invuln, 0.4);
      g.fx.push({ kind: "arc", x: tx, y: ty, t: 0, dur: 0.32, a, r: 60, half: 1.3, col: "#9fe8ff" });
      for (const e of g.inCircle(tx, ty, 60)) {
        if (Math.abs(angDiff(Math.atan2(e.y - ty, e.x - tx), a)) < 1.3) g.damageEnemy(e, 30, { kx: e.x - tx, ky: e.y - ty, knock: 140 });
      }
      for (let i = 0; i < 6; i++) {
        const aa = a + (i - 2.5) * 0.45;
        bolt(g, tx, ty, tx + Math.cos(aa) * 60, ty + Math.sin(aa) * 60, "#6fd0ff", "#ffffff", 0.3);
      }
      g.burst(tx, ty, 18, ["#ffffff", "#9fe8ff", "#6fd0ff"], 110, 0.4, 2);
      g.shake(4);
      break;
    }
    case "hana": {
      const R = 74 * p.area;
      for (const e of g.inCircle(p.x, p.y, R)) {
        g.damageEnemy(e, 44, { kx: e.x - p.x, ky: e.y - p.y, knock: 260 * p.knock, stun: 1.5 });
      }
      g.healPlayer(p.maxHp * 0.15, true);
      const cracks: number[][] = [];
      for (let i = 0; i < 12; i++) {
        let ang = (i / 12) * TAU + rnd(-0.2, 0.2);
        let x = 0;
        let y = 0;
        const pts = [0, 0];
        const len = R * rnd(0.55, 1);
        for (let d = 0; d < len; d += 6) {
          ang += rnd(-0.35, 0.35);
          x += Math.cos(ang) * 6;
          y += Math.sin(ang) * 6;
          pts.push(x, y);
        }
        cracks.push(pts);
      }
      g.fx.push({ kind: "quake", x: p.x, y: p.y, t: 0, dur: 2.4, R, cracks });
      for (let i = 0; i < 46; i++) {
        const aa = rnd(0, TAU);
        const sp = rnd(30, 120);
        g.parts.push({ x: p.x, y: p.y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp - 30, life: rnd(0.6, 1.4), max: 1.4, size: 2, color: ["#ff8fcf", "#ffd1ea", "#ffffff", "#ff5aa8"][i % 4], drag: 1.5, grav: 40, kind: 0 });
      }
      g.shake(9);
      sfx.boom();
      break;
    }
    case "tetsu": {
      p.gate = 5;
      p.gateKick = 0.3;
      g.addText(p.x, p.y - 22, "GATE OPEN!", "#7dffb0", 1);
      g.burst(p.x, p.y, 24, ["#2ecc71", "#9fffc0", "#ffffff"], 90, 0.6, 2);
      break;
    }
    case "raml": {
      g.fx.push({ kind: "tsunami", x: p.x, y: p.y, t: 0, dur: 1.3, R: 142 * p.area, hit: [] });
      g.shake(6);
      break;
    }
    case "raven": {
      g.moonT = 2.4;
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 300) e.freeze = Math.max(e.freeze, e.boss ? 0.6 : 1.5);
      }
      const c = g.hash.densest(1) ?? { x: p.x + ca * 60, y: p.y + sa * 60, n: 0 };
      const offs = [
        [0, 0],
        [-20, 12],
        [20, 12],
        [0, -18],
      ];
      for (const [ox, oy] of offs) g.fx.push({ kind: "blackflame", x: c.x + ox, y: c.y + oy, t: 0, dur: 6.5, r: 27 * p.area, tick: 0.1 });
      g.addText(c.x, c.y - 20, "BLACK FLAME", "#ff3b6b", 1);
      break;
    }
    case "hikari": {
      const list = g.enemies
        .filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 270)
        .sort((m, n) => Math.hypot(m.x - p.x, m.y - p.y) - Math.hypot(n.x - p.x, n.y - p.y))
        .slice(0, 4);
      const pts: { x: number; y: number }[] = list.map((e) => ({ x: e.x, y: e.y }));
      if (!pts.length) pts.push({ x: p.x + ca * 85, y: p.y + sa * 85 });
      pts.push({ x: p.x, y: p.y });
      p.lock = { kind: "chain", t: 99, i: 0, pts, timer: 0, hit: [] };
      p.invuln = Math.max(p.invuln, pts.length * 0.12 + 0.3);
      break;
    }
    case "yuki": {
      p.dome = 4.2;
      p.domeTick = 0;
      g.burst(p.x, p.y, 22, ["#9fe8ff", "#ffffff"], 100, 0.5, 2);
      break;
    }
    case "daigo": {
      const R = 108 * p.area;
      const half = 0.45;
      for (const e of g.inCircle(p.x, p.y, R)) {
        if (Math.abs(angDiff(Math.atan2(e.y - p.y, e.x - p.x), a)) < half) g.damageEnemy(e, 32, { kx: ca, ky: sa, knock: 140 * p.knock, burn: 3 });
      }
      g.fx.push({ kind: "flamecone", x: p.x, y: p.y, t: 0, dur: 0.7, a, R, half });
      for (let k = 1; k <= 5; k++) {
        const d = 22 + k * 18;
        g.fx.push({ kind: "firepatch", x: p.x + ca * d, y: p.y + sa * d, t: 0, dur: 4.5, r: 17 * p.area, tick: 0.15 });
      }
      const b = g.bounds;
      g.fx.push({
        kind: "stomp",
        x: Math.max(b.x0, Math.min(b.x1, p.x + ca * 74)),
        y: Math.max(b.y0, Math.min(b.y1, p.y + sa * 74)),
        t: 0,
        dur: 1.3,
        hit: false,
        r: 40 * p.area,
      });
      g.shake(4);
      break;
    }
  }
}

/* ------------------------------------------------------------------ */
/* PLAYER LOCK STATES (charge / dash / chain / kick)                    */
/* ------------------------------------------------------------------ */
export function updatePlayerLock(g: Engine, dt: number): boolean {
  const p = g.p;
  const L = p.lock;
  if (!L) return false;
  switch (L.kind) {
    case "charge": {
      L.t -= dt;
      p.invuln = Math.max(p.invuln, 0.05);
      for (let i = 0; i < 2; i++) {
        const aa = rnd(0, TAU);
        g.parts.push({ x: p.x + Math.cos(aa) * 12, y: p.y + Math.sin(aa) * 12, vx: -Math.cos(aa) * 60, vy: -Math.sin(aa) * 60, life: 0.2, max: 0.2, size: 1, color: Math.random() > 0.5 ? "#ffffff" : "#6fc0ff", drag: 0, grav: 0, kind: 0 });
      }
      if (Math.random() < 0.5) bolt(g, p.x, p.y, p.x + rnd(-16, 16), p.y + rnd(-16, 16), "#6fc0ff", "#ffffff", 0.12);
      if (L.t <= 0) {
        const a = L.a as number;
        p.lock = { kind: "dash", t: 0.24, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, hit: [] as number[] };
        g.shake(3);
        sfx.zap();
      }
      return true;
    }
    case "dash":
    case "kick": {
      L.t -= dt;
      p.invuln = Math.max(p.invuln, 0.1);
      const px = p.x;
      const py = p.y;
      p.x += (L.vx as number) * dt;
      p.y += (L.vy as number) * dt;
      g.clampPlayer();
      const hit = L.hit as number[];
      const isDash = L.kind === "dash";
      for (const e of g.inCircle(p.x, p.y, 15)) {
        if (hit.includes(e.id)) continue;
        hit.push(e.id);
        g.damageEnemy(e, isDash ? 40 : 22, { kx: L.vx as number, ky: L.vy as number, knock: isDash ? 120 : 220 * p.knock });
        if (!isDash) g.fx.push({ kind: "shock", x: e.x, y: e.y, t: 0, dur: 0.22, r: 16, col: "#ff9a2e" });
      }
      if (isDash) {
        bolt(g, px, py, p.x, p.y, "#4aa8ff", "#ffffff", 0.3);
        g.burst(p.x, p.y, 2, ["#ffffff", "#6fc0ff"], 60, 0.25, 1);
      } else {
        g.burst(p.x, p.y, 3, ["#2ecc71", "#ff3b3b", "#ffffff"], 50, 0.3, 2);
      }
      if (L.t <= 0) p.lock = null;
      return true;
    }
    case "chain": {
      L.timer -= dt;
      p.invuln = Math.max(p.invuln, 0.1);
      if (L.timer <= 0) {
        const pts = L.pts as { x: number; y: number }[];
        const pt = pts[L.i as number];
        const x0 = p.x;
        const y0 = p.y;
        p.x = pt.x;
        p.y = pt.y;
        g.clampPlayer();
        bolt(g, x0, y0, p.x, p.y, "#ffd23a", "#ffffff", 0.35);
        const hit = L.hit as number[];
        for (const e of g.enemies) {
          if (e.dead || hit.includes(e.id)) continue;
          if (segDist(e.x, e.y, x0, y0, p.x, p.y) < e.r + 12) {
            hit.push(e.id);
            g.damageEnemy(e, 32, { kx: p.x - x0, ky: p.y - y0, knock: 90 });
          }
        }
        g.burst(p.x, p.y, 10, ["#ffd23a", "#fff6c0", "#ffffff"], 110, 0.35, 2);
        g.fx.push({ kind: "shock", x: p.x, y: p.y, t: 0, dur: 0.2, r: 14, col: "#ffd23a" });
        sfx.zap();
        L.i += 1;
        L.timer = 0.1;
        if (L.i >= pts.length) {
          p.lock = null;
          p.invuln = Math.max(p.invuln, 0.3);
        }
      }
      return true;
    }
  }
  p.lock = null;
  return false;
}

/* timed buffs (Overdrive Gates / Palm Dome) */
export function updateBuffs(g: Engine, dt: number): void {
  const p = g.p;
  if (p.gate > 0) {
    p.gate -= dt;
    const prog = 1 - Math.max(0, p.gate) / 5;
    const cols = prog < 0.5 ? ["#2ecc71", "#9fffc0", "#ffffff"] : ["#ff3b3b", "#ff9a2e", "#ffd1a0"];
    for (let i = 0; i < 2; i++) {
      g.parts.push({ x: p.x + rnd(-7, 7), y: p.y + rnd(-2, 9), vx: rnd(-10, 10), vy: rnd(-60, -25), life: rnd(0.35, 0.6), max: 0.6, size: 2, color: cols[Math.floor(Math.random() * cols.length)], drag: 0.5, grav: 0, kind: 0 });
    }
    // HP recoil (balanced by huge power)
    if (p.hp > 1) p.hp = Math.max(1, p.hp - p.maxHp * 0.024 * dt);
    p.gateKick -= dt;
    if (p.gateKick <= 0 && !p.lock) {
      const t = g.nearest(p.x, p.y, 120);
      if (t) {
        const a = Math.atan2(t.y - p.y, t.x - p.x);
        p.lock = { kind: "kick", t: 0.16, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, hit: [] as number[] };
        p.gateKick = 0.75;
        sfx.melee();
      } else p.gateKick = 0.2;
    }
  }
  if (p.dome > 0) {
    p.dome -= dt;
    p.domeTick -= dt;
    const R = 58 * p.area;
    for (let i = g.eProjs.length - 1; i >= 0; i--) {
      const q = g.eProjs[i];
      if (Math.hypot(q.x - p.x, q.y - p.y) < R) {
        g.burst(q.x, q.y, 4, ["#9fe8ff", "#ffffff"], 40, 0.25, 1);
        g.eProjs.splice(i, 1);
      }
    }
    for (const e of g.inCircle(p.x, p.y, R)) {
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      const push = e.boss ? 14 : 55;
      e.x += ((e.x - p.x) / d) * push * dt;
      e.y += ((e.y - p.y) / d) * push * dt;
    }
    if (p.domeTick <= 0) {
      p.domeTick = 0.1;
      let n = 0;
      for (const e of g.inCircle(p.x, p.y, R)) {
        g.damageEnemy(e, 6, { kx: e.x - p.x, ky: e.y - p.y, knock: 60 * p.knock, silent: n++ % 3 !== 0 });
      }
      sfx.hit();
    }
  }
}

export function crushBurst(g: Engine, e: Enemy): void {
  g.fx.push({ kind: "sandburst", x: e.x, y: e.y, t: 0, dur: 0.4, r: 28 });
  g.damageEnemy(e, 24, { canCrit: false });
  for (const o of g.inCircle(e.x, e.y, 28)) if (o !== e) g.damageEnemy(o, 14, { canCrit: false, silent: true });
  g.burst(e.x, e.y, 14, ["#e8c25a", "#b4783a", "#fff0b0"], 90, 0.5, 2);
}

/* ------------------------------------------------------------------ */
/* FX UPDATE                                                            */
/* ------------------------------------------------------------------ */
export function updateFx(g: Engine, f: Fx, dt: number): boolean {
  const p = g.p;
  switch (f.kind) {
    case "cyclone": {
      f.rot += dt * 16;
      f.tick -= dt;
      if (f.phase === 0) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.tick <= 0) {
          f.tick = 0.07;
          for (const e of g.inCircle(f.x, f.y, 18)) g.damageEnemy(e, 8, { slow: 0.9, kx: f.vx, ky: f.vy, knock: 20, silent: Math.random() > 0.35 });
          sfx.zap();
        }
        g.burst(f.x, f.y, 2, ["#bff6ff", "#5ee0ff", "#ffffff"], 40, 0.35, 1);
        const b = g.bounds;
        if (f.t > 1.25 || f.x < b.x0 - 10 || f.x > b.x1 + 10 || f.y < b.y0 - 10 || f.y > b.y1 + 10) {
          f.phase = 1;
          f.vt = 0;
          g.shake(5);
          sfx.boom();
        }
      } else {
        f.vt += dt;
        for (const e of g.inCircle(f.x, f.y, 60)) {
          const d = Math.hypot(f.x - e.x, f.y - e.y) || 1;
          const k = e.boss ? 14 : 60;
          e.x += ((f.x - e.x) / d) * k * dt;
          e.y += ((f.y - e.y) / d) * k * dt;
        }
        if (f.tick <= 0) {
          f.tick = 0.12;
          for (const e of g.inCircle(f.x, f.y, 52)) g.damageEnemy(e, 7, { slow: 0.6, canCrit: false, silent: Math.random() > 0.3 });
        }
        if (Math.random() < 0.5) {
          const aa = rnd(0, TAU);
          g.parts.push({ x: f.x + Math.cos(aa) * 50, y: f.y + Math.sin(aa) * 50, vx: -Math.sin(aa) * 90, vy: Math.cos(aa) * 90, life: 0.4, max: 0.4, size: 1, color: "#bff6ff", drag: 0, grav: 0, kind: 0 });
        }
        if (f.vt > 1.4) return false;
      }
      return true;
    }
    case "afterimage": {
      if (!f.zap && f.t > 0.4) {
        f.zap = true;
        for (const e of g.inCircle(f.x, f.y, 40)) g.damageEnemy(e, 22, { kx: e.x - f.x, ky: e.y - f.y, knock: 100 });
        for (let i = 0; i < 6; i++) {
          const aa = (i / 6) * TAU;
          bolt(g, f.x, f.y, f.x + Math.cos(aa) * 40, f.y + Math.sin(aa) * 40, "#6fd0ff", "#ffffff", 0.25);
        }
        sfx.zap();
      }
      return true;
    }
    case "tsunami": {
      const k = Math.min(1, f.t / 0.8);
      const rad = f.R * (1 - (1 - k) * (1 - k));
      f.rad = rad;
      for (const e of g.enemies) {
        if (e.dead || f.hit.includes(e.id)) continue;
        const d = Math.hypot(e.x - f.x, e.y - f.y);
        if (d <= rad + e.r) {
          f.hit.push(e.id);
          g.damageEnemy(e, 26, { kx: e.x - f.x, ky: e.y - f.y, knock: 320 * p.knock, root: 1.8, crush: true });
        }
      }
      if (f.t < 0.9) {
        for (let i = 0; i < 3; i++) {
          const aa = rnd(0, TAU);
          g.parts.push({ x: f.x + Math.cos(aa) * rad, y: f.y + Math.sin(aa) * rad, vx: Math.cos(aa + 1.2) * 60, vy: Math.sin(aa + 1.2) * 60, life: 0.5, max: 0.5, size: 2, color: ["#e8c25a", "#b4783a", "#fff0b0"][i % 3], drag: 1, grav: 0, kind: 0 });
        }
      }
      return true;
    }
    case "blackflame": {
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.25;
        for (const e of g.inCircle(f.x, f.y, f.r)) g.damageEnemy(e, 9, { burn: 2.5, canCrit: false, silent: Math.random() > 0.25 });
      }
      if (Math.random() < 0.4) g.parts.push({ x: f.x + rnd(-f.r, f.r) * 0.8, y: f.y + rnd(-6, 6), vx: rnd(-6, 6), vy: rnd(-40, -20), life: 0.7, max: 0.7, size: 1, color: Math.random() > 0.5 ? "#7a1a9a" : "#ff2a6a", drag: 0, grav: 0, kind: 0 });
      return true;
    }
    case "firepatch": {
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.25;
        for (const e of g.inCircle(f.x, f.y, f.r)) g.damageEnemy(e, 8, { burn: 2, canCrit: false, silent: Math.random() > 0.25 });
      }
      if (Math.random() < 0.35) g.parts.push({ x: f.x + rnd(-f.r, f.r) * 0.8, y: f.y, vx: rnd(-6, 6), vy: rnd(-45, -20), life: 0.6, max: 0.6, size: 1, color: Math.random() > 0.5 ? "#ffd23a" : "#ff7a1a", drag: 0, grav: 0, kind: 0 });
      return true;
    }
    case "stomp": {
      if (!f.hit && f.t >= 0.55) {
        f.hit = true;
        for (const e of g.inCircle(f.x, f.y, f.r)) g.damageEnemy(e, 55, { kx: e.x - f.x, ky: e.y - f.y, knock: 160 * p.knock, stun: 0.8 });
        g.burst(f.x, f.y, 26, ["#c8b890", "#8a7a5a", "#ffffff", "#ff9a2e"], 120, 0.6, 2);
        g.fx.push({ kind: "shock", x: f.x, y: f.y, t: 0, dur: 0.3, r: f.r + 8, col: "#c8b890" });
        g.shake(10);
        sfx.boom();
      }
      return true;
    }
    default:
      return true;
  }
}

/* ------------------------------------------------------------------ */
/* FX DRAW                                                              */
/* ------------------------------------------------------------------ */
function drawSpiral(ctx: CanvasRenderingContext2D, x: number, y: number, rmax: number, rot: number, arms: number, c1: string, c2: string, size = 2): void {
  const N = Math.max(6, Math.floor(rmax * 0.8));
  for (let a = 0; a < arms; a++) {
    for (let k = 0; k < N; k++) {
      const r = 3 + (k / N) * (rmax - 3);
      const ang = rot + (a * TAU) / arms + k * 0.2;
      ctx.fillStyle = k > N * 0.55 ? c1 : c2;
      ctx.fillRect(Math.round(x + Math.cos(ang) * r - size / 2), Math.round(y + Math.sin(ang) * r - size / 2), size, size);
    }
  }
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, c0: string, c1: string, c2: string): void {
  const t3 = Math.max(1, Math.round(h / 3));
  ctx.fillStyle = c0;
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - t3, 5, t3);
  ctx.fillStyle = c1;
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - t3 * 2, 3, t3 * 2);
  ctx.fillStyle = c2;
  ctx.fillRect(Math.round(x), Math.round(y) - t3 * 3, 1, t3 * 2);
}

function flames(ctx: CanvasRenderingContext2D, f: Fx, pal: [string, string, string], n: number): void {
  const fl = Math.floor(f.t * 12);
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399) % TAU;
    const r = Math.sqrt(((i * 37 + 11) % 100) / 100) * f.r * 0.85;
    const hgt = 6 + ((i * 7 + fl * 13) % 8);
    flame(ctx, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7 + 4, hgt, pal[0], pal[1], pal[2]);
  }
}

export function drawFx(g: Engine, ctx: CanvasRenderingContext2D, f: Fx, layer: "ground" | "top"): void {
  const k = f.t / f.dur;
  switch (f.kind) {
    case "cyclone": {
      if (layer !== "top") return;
      if (f.phase === 0) {
        drawDisc(ctx, f.x, f.y, 14, "#38c8ff", 0.25, true);
        drawSpiral(ctx, f.x, f.y, 16, f.rot, 4, "#ffffff", "#5ee0ff", 2);
        drawDisc(ctx, f.x, f.y, 4, "#ffffff", 1);
        drawRing(ctx, f.x, f.y, 11, "#bff6ff", 1, 0.8, true);
      } else {
        const fade = Math.max(0, 1 - f.vt / 1.4);
        drawDisc(ctx, f.x, f.y, 52, "#38c8ff", 0.14 * (0.4 + fade), true);
        drawSpiral(ctx, f.x, f.y, 50, f.vt * 11, 5, "#bff6ff", "#38c8ff", 2);
        drawRing(ctx, f.x, f.y, 50, "#bff6ff", 1, 0.7 * fade + 0.2, true);
        drawRing(ctx, f.x, f.y, 26, "#ffffff", 1, 0.5, true);
      }
      return;
    }
    case "bolt": {
      if (layer !== "top") return;
      const dx = f.x2 - f.x;
      const dy = f.y2 - f.y;
      const len = Math.hypot(dx, dy) || 1;
      const segs = Math.max(2, Math.floor(len / 9));
      const nx = -dy / len;
      const ny = dx / len;
      const al = Math.max(0, 1 - k);
      const pts: number[] = [f.x, f.y];
      for (let i = 1; i < segs; i++) {
        const o = rnd(-5, 5);
        pts.push(f.x + (dx * i) / segs + nx * o, f.y + (dy * i) / segs + ny * o);
      }
      pts.push(f.x2, f.y2);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * al * 0.55;
      for (let i = 0; i < pts.length - 2; i += 2) pxLine(ctx, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], f.col, 3);
      ctx.globalAlpha = pa * al;
      for (let i = 0; i < pts.length - 2; i += 2) pxLine(ctx, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], f.col2, 1);
      ctx.globalAlpha = pa;
      return;
    }
    case "afterimage": {
      if (layer !== "top") return;
      const s = tinted(heroSprite(g.hero.id, g.hero.look, 0, f.face), "#6fd0ff", 0.65);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * (0.45 + 0.25 * Math.sin(f.t * 40)) * (f.zap ? Math.max(0, 1 - (f.t - 0.4) * 5) : 1);
      drawSpr(ctx, s, f.x, f.y);
      ctx.globalAlpha = pa;
      if (!f.zap) drawRing(ctx, f.x, f.y, 10 + Math.floor(f.t * 20), "#9fe8ff", 1, 0.6, true);
      return;
    }
    case "arc":
    case "slash": {
      if (layer !== "top") return;
      const prog = Math.min(1, f.t / (f.dur * 0.55));
      const al = Math.max(0, 1 - k * k);
      const half = f.kind === "arc" ? f.half : f.spin ? Math.PI : (f.arc as number) / 2;
      const a0 = f.a - half;
      const sweep = half * 2 * prog;
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * al;
      const cols: [string, string] = f.kind === "arc" ? ["#ffffff", f.col] : f.spin ? ["#ffffff", "#ff9a2e"] : ["#fff7c0", "#ffd23a"];
      const steps = Math.floor(f.r * 1.2);
      for (let i = 0; i < steps; i++) {
        const aa = a0 + (sweep * i) / steps;
        const trail = i / steps;
        const r1 = f.r * (0.82 + 0.18 * trail);
        ctx.fillStyle = trail > 0.7 ? cols[0] : cols[1];
        ctx.fillRect(Math.round(f.x + Math.cos(aa) * r1), Math.round(f.y + Math.sin(aa) * r1), 2, 2);
        if (trail > 0.35) {
          ctx.fillStyle = cols[1];
          ctx.fillRect(Math.round(f.x + Math.cos(aa) * (r1 - 3)), Math.round(f.y + Math.sin(aa) * (r1 - 3)), 1, 1);
        }
      }
      ctx.globalAlpha = pa;
      return;
    }
    case "quake": {
      if (layer === "ground") {
        const fade = Math.min(1, Math.max(0, (f.dur - f.t) / 1.0));
        const pa = ctx.globalAlpha;
        ctx.globalAlpha = pa * fade;
        for (const c of f.cracks as number[][]) {
          const show = Math.min(c.length / 2, Math.floor((f.t / 0.35) * (c.length / 2)));
          for (let i = 0; i < show - 1; i++) {
            const x0 = f.x + c[i * 2];
            const y0 = f.y + c[i * 2 + 1];
            const x1 = f.x + c[i * 2 + 2];
            const y1 = f.y + c[i * 2 + 3];
            pxLine(ctx, x0, y0 + 1, x1, y1 + 1, "#120805", 2);
            if (f.t < 1.4) pxLine(ctx, x0, y0, x1, y1, "#ff8fcf", 1);
          }
        }
        drawDisc(ctx, f.x, f.y, Math.round(f.R * 0.4), "#2a1410", 0.35 * fade, true);
        ctx.globalAlpha = pa;
      } else if (f.t < 0.5) {
        const r = f.R * Math.min(1, f.t / 0.3);
        drawRing(ctx, f.x, f.y, r, "#ffd1ea", 3, 1 - f.t / 0.5);
        drawRing(ctx, f.x, f.y, r * 0.8, "#ff8fcf", 2, 0.7 * (1 - f.t / 0.5), true);
      }
      return;
    }
    case "tsunami": {
      const rad = (f.rad as number) ?? 0;
      const fade = Math.max(0, 1 - Math.max(0, f.t - 0.8) / 0.5);
      if (layer === "ground") {
        drawDisc(ctx, f.x, f.y, Math.max(2, rad - 4), "#b4783a", 0.28 * fade, true);
        return;
      }
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * fade;
      drawRing(ctx, f.x, f.y, rad, "#b4783a", 6, 1);
      drawRing(ctx, f.x, f.y, rad - 1, "#e8c25a", 4, 1);
      drawRing(ctx, f.x, f.y, rad + 1, "#fff0b0", 1, 1, true);
      for (let i = 0; i < 36; i++) {
        const aa = (i / 36) * TAU + f.t * 3;
        const rr = rad - 3 - ((i * 7) % 14);
        ctx.fillStyle = i % 3 ? "#e8c25a" : "#fff0b0";
        ctx.fillRect(Math.round(f.x + Math.cos(aa) * rr), Math.round(f.y + Math.sin(aa) * rr), 2, 2);
      }
      ctx.globalAlpha = pa;
      return;
    }
    case "sandburst": {
      if (layer !== "top") return;
      const r = f.r * Math.min(1, k * 2);
      drawDisc(ctx, f.x, f.y, Math.max(2, r), "#e8c25a", 0.45 * (1 - k), true);
      drawRing(ctx, f.x, f.y, Math.max(2, r), "#fff0b0", 2, 1 - k);
      return;
    }
    case "blackflame": {
      const fade = Math.min(1, (f.dur - f.t) / 0.8);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * fade;
      if (layer === "ground") {
        drawDisc(ctx, f.x, f.y, f.r, "#10001a", 0.6, true);
        drawRing(ctx, f.x, f.y, f.r, "#ff2a6a", 1, 0.5, true);
      } else flames(ctx, f, ["#2a0538", "#7a1a9a", "#ff2a6a"], 16);
      ctx.globalAlpha = pa;
      return;
    }
    case "firepatch": {
      const fade = Math.min(1, (f.dur - f.t) / 0.8);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * fade;
      if (layer === "ground") {
        drawDisc(ctx, f.x, f.y, f.r, "#3a1206", 0.55, true);
        drawRing(ctx, f.x, f.y, f.r, "#ff7a1a", 1, 0.6, true);
      } else flames(ctx, f, ["#c8301a", "#ff7a1a", "#ffd23a"], 8);
      ctx.globalAlpha = pa;
      return;
    }
    case "flamecone": {
      if (layer !== "top") return;
      const reach = f.R * Math.min(1, f.t / 0.22);
      const al = Math.max(0, 1 - Math.max(0, f.t - 0.25) / 0.45);
      const fl = Math.floor(f.t * 25);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * al;
      for (let i = 0; i < 70; i++) {
        const u = ((i * 53 + fl * 17) % 100) / 100;
        const v = ((i * 29 + fl * 7) % 100) / 100;
        const d = reach * Math.pow(u, 0.7);
        const aa = f.a + (v - 0.5) * 2 * f.half * (0.35 + u * 0.65);
        ctx.fillStyle = u < 0.3 ? "#fff6c0" : u < 0.65 ? "#ffd23a" : u < 0.85 ? "#ff7a1a" : "#c8301a";
        const sz = u < 0.5 ? 3 : 2;
        ctx.fillRect(Math.round(f.x + Math.cos(aa) * d) - 1, Math.round(f.y + Math.sin(aa) * d) - 1, sz, sz);
      }
      ctx.globalAlpha = pa;
      return;
    }
    case "stomp": {
      if (layer === "ground") {
        const a = f.t < 0.55 ? 0.1 + 0.4 * (f.t / 0.55) : Math.max(0, 0.5 - (f.t - 0.55) * 0.8);
        drawShadow(ctx, f.x, f.y + 6, 30 * (0.5 + 0.5 * Math.min(1, f.t / 0.55)), "#000000", a);
        if (f.t > 0.55) drawRing(ctx, f.x, f.y, f.r, "#8a7a5a", 2, Math.max(0, 1 - (f.t - 0.55) * 1.5), true);
        return;
      }
      const spr = tortoiseSprite();
      if (f.t < 0.55) {
        const c = 1 - f.t / 0.55;
        drawSpr(ctx, spr, f.x, f.y - c * c * 130);
      } else if (f.t < 1.1) {
        const pa = ctx.globalAlpha;
        ctx.globalAlpha = pa * Math.min(1, (1.1 - f.t) * 3);
        const sq = f.t < 0.7 ? 3 : 0;
        ctx.drawImage(spr.c, Math.round(f.x - spr.ax - sq), Math.round(f.y - spr.ay + sq * 2), spr.w + sq * 2, spr.h - sq * 2);
        ctx.globalAlpha = pa;
      }
      return;
    }
    case "shock": {
      if (layer !== "top") return;
      drawRing(ctx, f.x, f.y, Math.max(2, f.r * Math.min(1, k * 1.6)), f.col, 2, 1 - k);
      return;
    }
    case "pop": {
      if (layer !== "top") return;
      drawRing(ctx, f.x, f.y, Math.max(2, f.r * Math.min(1, k * 2)), "#ffd23a", 2, 1 - k);
      drawDisc(ctx, f.x, f.y, Math.max(2, f.r * 0.6 * Math.min(1, k * 2)), "#fff6c0", 0.5 * (1 - k), true);
      return;
    }
  }
}

/** Player-attached chakra effects. `back` is drawn under the sprite, `front` above. */
export function drawPlayerFx(g: Engine, ctx: CanvasRenderingContext2D, pass: "back" | "front"): void {
  const p = g.p;
  const L = g.hero.look;
  const t = g.time;
  if (pass === "back") {
    const rage = g.isRage();
    if (p.auraT > 0 || rage || p.gate > 0 || p.lock) {
      let c1 = L.aura;
      let c2 = L.aura2;
      if (p.gate > 0) {
        const prog = 1 - p.gate / 5;
        c1 = prog < 0.5 ? "#2ecc71" : "#ff3b3b";
        c2 = prog < 0.5 ? "#9fffc0" : "#ff9a2e";
      }
      if (rage) {
        c1 = "#ff3b1a";
        c2 = "#ffb02e";
        drawDisc(ctx, p.x, p.y, 17, "#ff3b1a", 0.22, true);
        drawRing(ctx, p.x, p.y, 17, "#ffb02e", 1, 0.8, true);
        drawRing(ctx, p.x, p.y, 16 + (Math.floor(t * 10) % 2), "#ff3b1a", 1, 0.7);
      }
      const n = 18;
      const fl = Math.floor(t * 16);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + t * 1.5;
        const px = p.x + Math.cos(a) * 9;
        const py = p.y + Math.sin(a) * 9 * 0.8 + 4;
        const h = 3 + ((i * 5 + fl * 3) % 7);
        ctx.fillStyle = i % 2 ? c1 : c2;
        ctx.fillRect(Math.round(px) - 1, Math.round(py) - h, 2, h);
      }
    }
  } else {
    if (p.dome > 0) {
      const R = 58 * p.area;
      const fade = Math.min(1, p.dome / 0.5);
      const pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * fade;
      drawDisc(ctx, p.x, p.y, R, "#9fe8ff", 0.12, true);
      drawRing(ctx, p.x, p.y, R, "#9fe8ff", 2, 1);
      drawRing(ctx, p.x, p.y, R - 2, "#ffffff", 1, 0.9, true);
      drawRing(ctx, p.x, p.y, Math.round(R * 0.55), "#9fe8ff", 1, 0.7, true);
      const rot = t * 1.6;
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * TAU) / 8;
        const tx = -Math.sin(a);
        const ty = Math.cos(a);
        for (let j = 0; j < 3; j++) {
          const rr = R - 5 - j * 3;
          const cx = p.x + Math.cos(a) * rr;
          const cy = p.y + Math.sin(a) * rr;
          const broken = (i >> j) & 1;
          ctx.fillStyle = j === 1 ? "#ffffff" : "#bff6ff";
          for (let s = -3; s <= 3; s++) {
            if (broken && Math.abs(s) < 1) continue;
            ctx.fillRect(Math.round(cx + tx * s), Math.round(cy + ty * s), 1, 1);
          }
        }
      }
      const rot2 = -t * 2.4;
      for (let i = 0; i < 8; i++) {
        const a = rot2 + (i * TAU) / 8;
        ctx.fillStyle = "#ffffff";
        const rr = R * 0.55;
        ctx.fillRect(Math.round(p.x + Math.cos(a) * rr) - 1, Math.round(p.y + Math.sin(a) * rr) - 1, 2, 2);
      }
      ctx.globalAlpha = pa;
    }
  }
}

/** Screen-space overlay (called with scale-only transform). */
export function drawScreenFx(g: Engine, ctx: CanvasRenderingContext2D, vw: number, vh: number): void {
  if (g.moonT > 0) {
    const k = Math.min(1, g.moonT / 0.5, (2.4 - g.moonT) / 0.25);
    const pa = ctx.globalAlpha;
    ctx.globalAlpha = pa * 0.28 * k;
    ctx.fillStyle = "#c0102a";
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = pa * k;
    const cx = Math.round(vw / 2);
    const cy = 34;
    drawDisc(ctx, cx, cy, 20, "#7a0a1c", 1);
    drawDisc(ctx, cx, cy, 17, "#d41c3a", 1);
    drawDisc(ctx, cx - 3, cy - 3, 12, "#ff5a6a", 1);
    drawRing(ctx, cx, cy, 24, "#ff2a4a", 1, 0.6, true);
    ctx.fillStyle = "#7a0a1c";
    ctx.fillRect(cx + 6, cy - 6, 3, 3);
    ctx.fillRect(cx - 9, cy + 5, 4, 3);
    ctx.globalAlpha = pa;
  }
}
