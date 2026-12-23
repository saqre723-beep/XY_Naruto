/**
 * STAGE 2 — the 20 jutsu: casting, projectile/fx simulation, status effects.
 * Called only from Stage2.ts. Draw code lives in jutsuDraw.ts.
 */
import type { Stage2 } from "./Stage2";
import type { Shot } from "./model";
import { dealDamage, knockEnemy, setRoot, setSlow, setStun, type S2Enemy } from "./host";
import { levelStats, SPECS, type LvStats, type Spec } from "../content/weapons20";
import { jsfx } from "../jutsuAudio";

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const angTo = (x0: number, y0: number, x1: number, y1: number) => Math.atan2(y1 - y0, x1 - x0);
export const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
const fan = (a: number, i: number, n: number, step: number) => a + (i - (n - 1) / 2) * step;
const NEUTRAL: LvStats = levelStats(SPECS[0], 1);

/** Max distance at which auto-cast starts a jutsu. */
export const RANGE: Record<string, number> = {
  kunai: 220, shuriken: 200, tag: 170, senbon: 200, smoke: 70, fuma: 150, katon: 200, suiton: 190, futon: 200, doton: 110, clones: 200,
  rasengan: 90, chidori: 150, spear: 230, amaterasu: 170, birds: 220, samehada: 60, rasenshuriken: 200, kirin: 190, susanoo: 85,
};

// ───────────────────────────────────────────────────────── shared helpers
export interface Tgt { x: number; y: number; e?: S2Enemy }

/** Pick `n` targets. Auto-cast: nearest enemies. Manual: enemies in the aim cone, else points along the aim ray. */
export function pickTargets(s: Stage2, n: number, range: number, a: number, dist: number): Tgt[] {
  const g = s.g, p = g.p;
  const near = g.enemies
    .filter((e) => !e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < range * range && (s.autoCast() && !s.aimActive ? true : Math.abs(angDiff(angTo(p.x, p.y, e.x, e.y), a)) < 0.75))
    .map((e) => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) + Math.random() * 26 }))
    .sort((u, v) => u.d - v.d);
  if (near.length) return Array.from({ length: n }, (_, i) => { const e = near[i % near.length].e; return { x: e.x, y: e.y, e }; });
  if (s.autoCast() && !s.aimActive) return [];
  return Array.from({ length: n }, (_, i) => { const aa = fan(a, i, n, 0.35); return { x: p.x + Math.cos(aa) * (dist + i * 6), y: p.y + Math.sin(aa) * (dist + i * 6) }; });
}

function nearestExcl(s: Stage2, x: number, y: number, maxD: number, skip: Set<object>): S2Enemy | null {
  let best: S2Enemy | null = null, bd = maxD * maxD;
  for (const e of s.g.enemies) {
    if (e.dead || skip.has(e)) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

export function ignite(s: Stage2, e: S2Enemy, dps: number, dur: number, black = false, depth = 0) {
  if (e.dead) return;
  let st = s.status.get(e);
  if (!st) { st = { burn: 0, dps: 0, black: false, depth: 0, tick: 0 }; s.status.set(e, st); }
  if (st.burn <= 0) { s.burning.push(e); st.tick = 0.15; st.black = false; st.depth = depth; st.dps = 0; }
  st.burn = Math.max(st.burn, dur); st.dps = Math.max(st.dps, dps); st.black = st.black || black;
}

export function hitEnemy(s: Stage2, e: S2Enemy, dmg: number, ang: number, knock: number, st: LvStats, o: { slow?: number; stun?: number; noPerk?: boolean } = {}) {
  if (e.dead) return;
  const g = s.g;
  dealDamage(g, e, dmg);
  if (e.dead) { g.burst(e.x, e.y, 3, [st.rim, st.col], 26, 0.3, 1); return; }
  knockEnemy(e, ang, knock);
  e.flash = Math.max(e.flash, 0.1);
  if (!o.noPerk) {
    if (st.burn > 0) ignite(s, e, dmg * 0.5 * st.burn, 2.5);
    if (st.slow > 0) setSlow(e, st.slow);
  }
  if (o.slow) setSlow(e, o.slow);
  if (o.stun) setStun(e, o.stun);
  g.burst(e.x, e.y, 2, [st.rim, st.col], 22, 0.3, 1);
  jsfx.event("hit");
}

export function explode(s: Stage2, x: number, y: number, R: number, dmg: number, st: LvStats,
  o: { col?: string; col2?: string; knock?: number; noPerk?: boolean; slow?: number; sfx?: boolean } = {}) {
  const g = s.g;
  for (const e of g.enemies) {
    if (e.dead) continue;
    const dx = e.x - x, dy = e.y - y, rr = R + e.r;
    if (dx * dx + dy * dy <= rr * rr) hitEnemy(s, e, dmg, Math.atan2(dy, dx), o.knock ?? st.knock, st, { noPerk: o.noPerk, slow: o.slow });
  }
  s.hurtBrkAt(x, y, R, dmg);
  const c1 = o.col ?? st.col, c2 = o.col2 ?? st.rim;
  s.fx.push({ k: "boom", x, y, t: 0, dur: 0.38, d: { R, col: c1, col2: c2 } });
  g.burst(x, y, Math.min(14, 6 + (R >> 2)), [c1, c2, "#ffffff"], 70 + R, 0.5, 2);
  g.shake(Math.min(4, 1 + R / 18));
  if (o.sfx !== false) jsfx.event("boom");
}

/** Neutral explosion (barrels, bombs) — no weapon perks. */
export const blastAt = (s: Stage2, x: number, y: number, R: number, dmg: number, col: string, col2: string) =>
  explode(s, x, y, R, dmg, { ...NEUTRAL, col, rim: col2 }, { noPerk: true, knock: 60 });

export function shockwave(s: Stage2, x: number, y: number, st: LvStats, dmg: number) {
  if (st.shock <= 0) return;
  const R = 22 + 10 * st.shock;
  s.fx.push({ k: "ring", x, y, t: 0, dur: 0.35, d: { R, col: st.rim } });
  s.later(0.1, () => {
    for (const e of s.g.enemies) if (!e.dead && (e.x - x) ** 2 + (e.y - y) ** 2 <= (R + e.r) ** 2) hitEnemy(s, e, dmg * 0.5, angTo(x, y, e.x, e.y), st.knock * 0.6, st, { noPerk: true });
    s.hurtBrkAt(x, y, R, dmg * 0.5);
  });
}

export function addFlame(s: Stage2, x: number, y: number, r: number, dps: number, dur: number, black: boolean) {
  if (s.flames.length > 40) s.flames.shift();
  s.flames.push({ x, y, r, dps, t: 0, dur, black, tick: 0 });
}

interface BoltO { x?: number; y?: number; speed?: number; dmg?: number; pierce?: number; life?: number; r?: number; spin?: number; chain?: number; eliteMul?: number; endShock?: number; noPerk?: boolean }

export function bolt(s: Stage2, spr: string, a: number, st: LvStats, o: BoltO = {}): Shot {
  const p = s.g.p, sp = o.speed ?? st.speed;
  const sh: Shot = {
    k: "bolt", x: o.x ?? p.x + Math.cos(a) * 6, y: o.y ?? p.y + Math.sin(a) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
    r: Math.max(3, (o.r ?? 3) * Math.sqrt(st.size)), dmg: o.dmg ?? st.dmg, life: o.life ?? st.life, t: 0, ang: a, spr, st,
    pierce: o.pierce ?? st.pierce, hit: new Set(),
    d: { spin: o.spin ?? 0, chain: o.chain ?? 0, eliteMul: o.eliteMul ?? 1, endShock: o.endShock ?? 0, noPerk: !!o.noPerk },
  };
  s.shots.push(sh);
  return sh;
}

function arcBolt(s: Stage2, st: LvStats, sx: number, sy: number, first: S2Enemy | undefined, tx: number, ty: number, jumps: number, dmg: number) {
  const pts: number[][] = [[sx, sy]], seen = new Set<object>();
  let cur = first, d = dmg;
  if (!cur) pts.push([tx, ty]);
  for (let j = 0; cur && j <= jumps; j++) {
    const [px, py] = pts[pts.length - 1];
    seen.add(cur); pts.push([cur.x, cur.y]);
    hitEnemy(s, cur, d, angTo(px, py, cur.x, cur.y), st.knock, st, { stun: 0.15, noPerk: true });
    d *= 0.88;
    cur = nearestExcl(s, cur.x, cur.y, 80, seen) ?? undefined;
  }
  s.fx.push({ k: "bolt", x: sx, y: sy, t: 0, dur: 0.24, d: { pts, col: st.rim, w: st.tier >= 2 ? 2 : 1 } });
}

// ───────────────────────────────────────────────────────── the 20 casts
type Cast = (s: Stage2, st: LvStats, a: number) => void;

const CAST: Record<string, Cast> = {
  kunai(s, st, a) {
    for (let i = 0; i < st.count; i++) bolt(s, "j_kunai", fan(a, i, st.count, st.spread), st);
    jsfx.play("kunai", st.punch);
  },
  shuriken(s, st, a) {
    for (let i = 0; i < st.count; i++) bolt(s, "j_shuriken", fan(a, i, st.count, st.spread), st, { spin: 14, chain: st.chain, r: 4 });
    jsfx.play("shuriken", st.punch);
  },
  senbon(s, st, a) {
    for (let i = 0; i < st.count; i++) bolt(s, "j_senbon", fan(a, i, st.count, st.spread * 0.55), st, { r: 2 });
    jsfx.play("senbon", st.punch);
  },
  futon(s, st, a) {
    for (let i = 0; i < st.count; i++) bolt(s, "j_futon", fan(a, i, st.count, st.spread), st, { r: 7 });
    jsfx.play("futon", st.punch);
  },
  spear(s, st, a) {
    for (let i = 0; i < st.count; i++) bolt(s, "j_spear", fan(a, i, st.count, st.spread), st, { r: 4, pierce: 99, eliteMul: 1.6, endShock: st.shock });
    jsfx.play("spear", st.punch);
  },
  tag(s, st, a) {
    const p = s.g.p;
    pickTargets(s, st.count, 170, a, 70).forEach((t) =>
      s.shots.push({
        k: "tag", x: p.x, y: p.y, vx: 0, vy: 0, r: 2, dmg: st.dmg, life: st.life + 0.35, t: 0, ang: 0, spr: "j_tag", st, pierce: 0, hit: new Set(),
        d: { sx: p.x, sy: p.y, tx: t.x + rnd(-8, 8), ty: t.y + rnd(-8, 8), fly: 0.32, h: 0, R: 28 * st.size },
      }));
    jsfx.play("tag", st.punch);
  },
  smoke(s, st) {
    for (let i = 0; i < st.count; i++) s.fx.push({ k: "smoke", x: s.g.p.x, y: s.g.p.y, t: -i * 0.28, dur: 0.75, d: { R: 52 * st.size, st, hit: new Set<object>(), shk: false } });
    jsfx.play("smoke", st.punch);
  },
  fuma(s, st, a) {
    const n = st.count;
    for (let i = 0; i < n; i++) {
      const aa = a + (i * TAU) / n;
      s.shots.push({
        k: "boom", x: s.g.p.x, y: s.g.p.y, vx: Math.cos(aa) * st.speed, vy: Math.sin(aa) * st.speed, r: 9 * Math.sqrt(st.size), dmg: st.dmg, life: st.life * 2.2, t: 0, ang: aa,
        spr: st.evo ? "j_kage" : "j_fuma", st, pierce: 99, hit: new Set(), d: { ph: 0, out: st.life * 0.45, spd: st.speed },
      });
    }
    jsfx.play("fuma", st.punch);
  },
  katon(s, st, a) {
    for (let i = 0; i < st.count; i++) {
      const aa = fan(a, i, st.count, st.spread);
      s.shots.push({
        k: "fire", x: s.g.p.x + Math.cos(aa) * 8, y: s.g.p.y + Math.sin(aa) * 8, vx: Math.cos(aa) * st.speed, vy: Math.sin(aa) * st.speed, r: 6 * Math.sqrt(st.size), dmg: st.dmg,
        life: st.life, t: 0, ang: aa, spr: st.evo ? "j_majestic" : "j_katon", st, pierce: 0, hit: new Set(), d: { R: 26 * st.size },
      });
    }
    jsfx.play("katon", st.punch);
  },
  suiton(s, st, a) {
    for (let i = 0; i < st.count; i++) {
      const aa = st.count > 1 ? a + (i - (st.count - 1) / 2) * 0.7 : a;
      const p = s.g.p;
      s.shots.push({
        k: "dragon", x: p.x, y: p.y, vx: 0, vy: 0, r: 7 * Math.sqrt(st.size), dmg: st.dmg, life: st.life, t: 0, ang: aa, spr: "j_suiton", st, pierce: 99, hit: new Set(),
        d: { bx: p.x, by: p.y, hist: [] as number[][], ph: rnd(0, TAU), amp: 8 },
      });
    }
    jsfx.play("suiton", st.punch);
  },
  doton(s, st, a) {
    const p = s.g.p, len = Math.round(7 + (st.size - 1) * 8);
    for (let i = 0; i < st.count; i++) {
      const aa = st.count > 1 ? a + (i - (st.count - 1) / 2) * 0.55 : a;
      s.fx.push({ k: "spikes", x: p.x, y: p.y, t: 0, dur: len * 0.05 + 0.75, d: { a: aa, len, st, done: new Array(len).fill(false) } });
    }
    jsfx.play("doton", st.punch);
  },
  clones(s, st, a) {
    const p = s.g.p, n = Math.min(st.count, 6);
    s.clones = s.clones.filter((c) => c.t < c.dur).slice(-(6 - n));
    for (let i = 0; i < n; i++) {
      const c = { slot: i, n, x: p.x + Math.cos(a + (i * TAU) / n) * 16, y: p.y + Math.sin(a + (i * TAU) / n) * 16, t: 0, dur: 2 + st.life, cd: 0.1 + i * 0.07, st };
      s.clones.push(c);
      s.fx.push({ k: "puff", x: c.x, y: c.y, t: 0, dur: 0.4, d: { n: 5 } });
    }
    jsfx.play("clones", st.punch);
  },
  rasengan(s, st, a) {
    const p = s.g.p;
    for (let i = 0; i < st.count; i++) {
      const aa = st.count > 1 ? a + (i - (st.count - 1) / 2) * 0.8 : a;
      s.shots.push({
        k: "orb", x: p.x + Math.cos(aa) * 14, y: p.y + Math.sin(aa) * 14, vx: Math.cos(aa) * st.speed, vy: Math.sin(aa) * st.speed, r: 10 * Math.sqrt(st.size), dmg: st.dmg,
        life: st.life, t: 0, ang: aa, spr: "j_rasengan", st, pierce: 99, hit: new Set(), d: { tick: 0, R: 30 * st.size },
      });
    }
    jsfx.play("rasengan", st.punch);
  },
  chidori(s, st, a) {
    const p = s.g.p;
    if (st.evo) {
      // Indra's Arrow: piercing beam, chains from the first victims
      const L = 250, hw = 12 * Math.sqrt(st.size), ca = Math.cos(a), sa = Math.sin(a), hits: S2Enemy[] = [];
      for (const e of s.g.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y, f = dx * ca + dy * sa, pd = Math.abs(-dx * sa + dy * ca);
        if (f > 0 && f < L && pd < hw + e.r) { hitEnemy(s, e, st.dmg, a, st.knock, st, { noPerk: true, stun: 0.2 }); hits.push(e); }
      }
      s.hurtBrkLine(p.x, p.y, a, L, hw, st.dmg);
      s.fx.push({ k: "beam", x: p.x, y: p.y, t: 0, dur: 0.3, d: { a, L, col: st.col, col2: "#ffffff" } });
      hits.slice(0, 3).forEach((e) => arcBolt(s, st, e.x, e.y, nearestExcl(s, e.x, e.y, 80, new Set(hits)) ?? undefined, e.x, e.y, 2 + st.chain, st.dmg * 0.6));
      s.g.shake(3); s.flash = Math.max(s.flash, 0.12);
    } else {
      pickTargets(s, st.count, 150, a, 90).forEach((t) => arcBolt(s, st, p.x, p.y, t.e, t.x, t.y, 2 + st.chain, st.dmg));
    }
    jsfx.play("chidori", st.punch);
  },
  amaterasu(s, st, a) {
    pickTargets(s, st.count, 170, a, 80).forEach((t) => {
      const dps = st.dmg * 1.6 * (1 + 0.25 * st.burn);
      addFlame(s, t.x, t.y, 16 * st.size * (1 + 0.12 * st.burn), dps, st.life, true);
      if (t.e) ignite(s, t.e, dps, 3, true, 0);
    });
    jsfx.play("amaterasu", st.punch);
  },
  birds(s, st, a) {
    const p = s.g.p;
    for (let i = 0; i < st.count; i++) {
      const aa = fan(a, i, st.count, st.spread * 0.7);
      s.shots.push({
        k: "bird", x: p.x, y: p.y, vx: Math.cos(aa) * st.speed, vy: Math.sin(aa) * st.speed, r: 5, dmg: st.dmg, life: st.life, t: 0, ang: aa, spr: "j_birds", st, pierce: 0, hit: new Set(),
        d: { R: 22 * st.size, spd: st.speed * 1.5, tgt: null as S2Enemy | null, rt: 0 },
      });
    }
    jsfx.play("birds", st.punch);
  },
  samehada(s, st, a) {
    for (let i = 0; i < st.count; i++) s.later(i * 0.2, () => cleave(s, st, a, i % 2 ? -1 : 1));
  },
  rasenshuriken(s, st, a) {
    const p = s.g.p;
    for (let i = 0; i < st.count; i++) {
      const aa = st.count > 1 ? a + (i - (st.count - 1) / 2) * (st.spread || 0.5) : a;
      s.shots.push({
        k: "vortex", x: p.x + Math.cos(aa) * 10, y: p.y + Math.sin(aa) * 10, vx: Math.cos(aa) * st.speed, vy: Math.sin(aa) * st.speed, r: 10 * Math.sqrt(st.size), dmg: st.dmg,
        life: st.life, t: 0, ang: aa, spr: st.evo ? "j_odama" : "j_rasenshuriken", st, pierce: 99, hit: new Set(), d: { tick: 0, PR: 62 * st.size, R: 50 * st.size },
      });
    }
    jsfx.play("rasenshuriken", st.punch);
  },
  kirin(s, st, a) {
    pickTargets(s, st.count, 190, a, 90).forEach((t, i) =>
      s.fx.push({ k: "kirin", x: t.x, y: t.y, t: -i * 0.18, dur: 1.05, d: { st, R: 24 * st.size, struck: false, tele: 0.55, e: t.e ?? null } }));
    jsfx.play("kirin", st.punch);
  },
  susanoo(s, st, a) {
    const p = s.g.p, n = st.count, R = 70 * Math.sqrt(st.size);
    for (let i = 0; i < n; i++) {
      const aa = a + (i * TAU) / n;
      s.fx.push({ k: "sweep", x: p.x, y: p.y, t: 0, dur: 0.36, d: { a: aa, R, arc: 2.6, st, hit: new Set<object>() } });
      if (st.shock > 0) bolt(s, "j_wave_p", aa, st, { speed: 200, life: 0.55, dmg: st.dmg * 0.6, pierce: 99, r: 9, noPerk: true });
    }
    s.g.shake(3);
    jsfx.play("susanoo", st.punch);
  },
};

function cleave(s: Stage2, st: LvStats, a: number, dir: number) {
  const g = s.g, p = g.p, R = 44 * Math.sqrt(st.size) + 4, half = 1.05;
  let n = 0;
  for (const e of g.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > R + e.r) continue;
    if (Math.abs(angDiff(angTo(p.x, p.y, e.x, e.y), a)) > half + e.r / Math.max(8, d)) continue;
    hitEnemy(s, e, st.dmg, a, st.knock, st, { noPerk: true }); n++;
  }
  s.hurtBrkAt(p.x + Math.cos(a) * R * 0.5, p.y + Math.sin(a) * R * 0.5, R * 0.6, st.dmg);
  if (n > 0) {
    const heal = Math.min(3, n * st.dmg * 0.012);
    if (heal > 0.15) { g.healPlayer(heal, true); g.addText(p.x, p.y - 12, `+${heal.toFixed(1)}`, "#8fd0ff", 0.8); }
    g.shake(2);
  }
  if (st.shock > 0) bolt(s, "j_wave_s", a, st, { speed: 210, life: 0.5, dmg: st.dmg * 0.6, pierce: 99, r: 9, noPerk: true });
  s.fx.push({ k: "cleave", x: p.x, y: p.y, t: 0, dur: 0.24, d: { a, R, dir, st } });
  jsfx.play("samehada", st.punch);
}

export function fireWeapon(s: Stage2, spec: Spec, st: LvStats, a: number) {
  const f = CAST[spec.b];
  if (f) f(s, st, a);
}

// ───────────────────────────────────────────────────────── simulation
function touching(s: Stage2, x: number, y: number, r: number): boolean {
  for (const e of s.g.enemies) if (!e.dead && (e.x - x) ** 2 + (e.y - y) ** 2 < (r + e.r) ** 2) return true;
  for (const b of s.brk) if (!b.dead && (b.x - x) ** 2 + (b.y - y) ** 2 < (r + b.r) ** 2) return true;
  return false;
}

function collide(s: Stage2, sh: Shot, onHit: (e: S2Enemy) => void): boolean {
  for (const e of s.g.enemies) {
    if (e.dead || sh.hit.has(e)) continue;
    const dx = e.x - sh.x, dy = e.y - sh.y, rr = sh.r + e.r;
    if (dx * dx + dy * dy > rr * rr) continue;
    sh.hit.add(e); onHit(e); sh.pierce--;
    if (sh.pierce < 0) return true;
  }
  for (const b of s.brk) {
    if (b.dead || sh.hit.has(b)) continue;
    const dx = b.x - sh.x, dy = b.y - sh.y, rr = sh.r + b.r;
    if (dx * dx + dy * dy > rr * rr) continue;
    sh.hit.add(b); s.hurtBrk(b, sh.dmg); sh.pierce--;
    if (sh.pierce < 0) return true;
  }
  return false;
}

function updateShot(s: Stage2, sh: Shot, dt: number): boolean {
  const g = s.g, p = g.p, st = sh.st, d = sh.d;
  sh.t += dt;
  switch (sh.k) {
    case "bolt": {
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (d.spin) sh.ang += d.spin * dt;
      if (st.trail && Math.random() < 0.6) g.burst(sh.x, sh.y, 1, [st.rim], 5, 0.2, 1);
      const dead = collide(s, sh, (e) => {
        const dmg = sh.dmg * (d.eliteMul > 1 && (e.elite || e.boss) ? d.eliteMul : 1);
        hitEnemy(s, e, dmg, Math.atan2(sh.vy, sh.vx), st.knock, st, { noPerk: d.noPerk });
        if (d.chain > 0) {
          const n = nearestExcl(s, sh.x, sh.y, 110, sh.hit);
          if (n) {
            const a = angTo(sh.x, sh.y, n.x, n.y), sp = Math.hypot(sh.vx, sh.vy);
            sh.vx = Math.cos(a) * sp; sh.vy = Math.sin(a) * sp; sh.ang = a; d.chain--; sh.life = Math.max(sh.life, sh.t + 0.5); sh.pierce = Math.max(sh.pierce, 1);
          }
        }
      });
      if (dead || sh.t >= sh.life) {
        if (d.endShock > 0) { explode(s, sh.x, sh.y, 14 + 6 * d.endShock, sh.dmg * 0.6, st, { noPerk: true, col: "#9a8a68", col2: "#e0c48a", sfx: false }); }
        else if (dead) g.burst(sh.x, sh.y, 3, [st.rim], 30, 0.25, 1);
        return true;
      }
      return false;
    }
    case "tag": {
      if (sh.t < d.fly) { const f = sh.t / d.fly; sh.x = d.sx + (d.tx - d.sx) * f; sh.y = d.sy + (d.ty - d.sy) * f; d.h = Math.sin(f * Math.PI) * 14; }
      else { d.h = 0; sh.x = d.tx; sh.y = d.ty; }
      if (sh.t >= sh.life) {
        explode(s, sh.x, sh.y, d.R, sh.dmg, st, { col: "#ff7a2f", col2: "#ffd25a", noPerk: true });
        shockwave(s, sh.x, sh.y, st, sh.dmg);
        return true;
      }
      return false;
    }
    case "boom": { // boomerang (fuma / kage storm)
      if (d.ph === 0) {
        sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        if (sh.t >= d.out) { d.ph = 1; sh.hit.clear(); shockwave(s, sh.x, sh.y, st, sh.dmg); if (st.shock > 0) jsfx.event("boom"); }
      } else {
        const a = angTo(sh.x, sh.y, p.x, p.y), sp = d.spd * 1.25;
        sh.vx = Math.cos(a) * sp; sh.vy = Math.sin(a) * sp; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        if (Math.hypot(p.x - sh.x, p.y - sh.y) < 10) return true;
      }
      sh.ang += 18 * dt; sh.pierce = 99;
      if (st.trail && Math.random() < 0.5) g.burst(sh.x, sh.y, 1, [st.rim, st.col], 8, 0.25, 1);
      collide(s, sh, (e) => hitEnemy(s, e, sh.dmg, Math.atan2(sh.vy, sh.vx), st.knock, st, { noPerk: true }));
      return sh.t >= sh.life;
    }
    case "fire": {
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (Math.random() < 0.8) g.burst(sh.x - sh.vx * 0.02, sh.y, 1, ["#ff7a2f", "#ffd25a", "#c93a16"], 14, 0.3, 2);
      if (touching(s, sh.x, sh.y, sh.r) || sh.t >= sh.life) {
        explode(s, sh.x, sh.y, d.R, sh.dmg, st, { col: st.evo ? "#ff5a2f" : "#ff7a2f", col2: "#ffd25a" });
        if (st.evo) addFlame(s, sh.x, sh.y, d.R * 0.8, st.dmg * 0.35, 3, false);
        return true;
      }
      return false;
    }
    case "dragon": {
      d.bx += Math.cos(sh.ang) * st.speed * dt; d.by += Math.sin(sh.ang) * st.speed * dt;
      const off = Math.sin(sh.t * 8 + d.ph) * d.amp, nx = -Math.sin(sh.ang), ny = Math.cos(sh.ang);
      sh.x = d.bx + nx * off; sh.y = d.by + ny * off;
      d.hist.unshift([sh.x, sh.y]); if (d.hist.length > 40) d.hist.pop();
      const pts: number[][] = [[sh.x, sh.y]];
      for (let i = 4; i < d.hist.length; i += 4) pts.push(d.hist[i]);
      const rr = 6 * Math.sqrt(st.size);
      for (const e of g.enemies) {
        if (e.dead || sh.hit.has(e)) continue;
        for (const [px, py] of pts) if ((e.x - px) ** 2 + (e.y - py) ** 2 < (rr + e.r) ** 2) { sh.hit.add(e); hitEnemy(s, e, sh.dmg, sh.ang, st.knock, st); break; }
      }
      for (const b of s.brk) if (!b.dead && !sh.hit.has(b) && (b.x - sh.x) ** 2 + (b.y - sh.y) ** 2 < (rr + b.r + 4) ** 2) { sh.hit.add(b); s.hurtBrk(b, sh.dmg); }
      if (Math.random() < 0.6) g.burst(sh.x, sh.y, 1, ["#aef0ff", "#3aa0ff"], 12, 0.3, 1);
      return sh.t >= sh.life;
    }
    case "orb": { // Rasengan
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.ang += 10 * dt;
      d.tick -= dt;
      if (d.tick <= 0) {
        d.tick = 0.14;
        for (const e of g.enemies) if (!e.dead && (e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 < (sh.r + e.r) ** 2) hitEnemy(s, e, sh.dmg, Math.atan2(sh.vy, sh.vx), st.knock * 0.5, st, { noPerk: true });
        s.hurtBrkAt(sh.x, sh.y, sh.r, sh.dmg);
      }
      if (Math.random() < 0.7) g.burst(sh.x, sh.y, 1, [st.col, "#ffffff"], 28, 0.25, 1);
      if (sh.t >= sh.life) {
        explode(s, sh.x, sh.y, d.R, sh.dmg * 2.2, st, { col: "#6fd0ff", col2: "#ffffff", noPerk: true, knock: st.knock });
        shockwave(s, sh.x, sh.y, st, sh.dmg * 2);
        return true;
      }
      return false;
    }
    case "bird": {
      d.rt -= dt;
      if (d.rt <= 0 || (d.tgt && d.tgt.dead)) { d.rt = 0.15; d.tgt = g.nearest(sh.x, sh.y, 220) ?? null; }
      let h = Math.atan2(sh.vy, sh.vx);
      if (d.tgt) { const df = angDiff(angTo(sh.x, sh.y, d.tgt.x, d.tgt.y), h), lim = 5.5 * dt; h += Math.max(-lim, Math.min(lim, df)); }
      const sp = Math.min(d.spd, Math.hypot(sh.vx, sh.vy) + 260 * dt);
      sh.vx = Math.cos(h) * sp; sh.vy = Math.sin(h) * sp; sh.ang = h; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      if (Math.random() < 0.5) g.burst(sh.x, sh.y, 1, ["#f3ead2", "#ffd25a"], 10, 0.25, 1);
      if (touching(s, sh.x, sh.y, sh.r) || sh.t >= sh.life) {
        explode(s, sh.x, sh.y, d.R, sh.dmg, st, { col: "#ffd25a", col2: "#ffffff", noPerk: true });
        if (st.shock > 0) for (let k = 0; k < 3; k++) s.later(0.1 + k * 0.08, () => explode(s, sh.x + rnd(-16, 16), sh.y + rnd(-16, 16), 13 + 4 * st.shock, sh.dmg * 0.4, st, { col: "#ffd25a", col2: "#fff", noPerk: true, sfx: false }));
        return true;
      }
      return false;
    }
    case "vortex": { // Rasenshuriken / Odama
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.ang += 12 * dt;
      for (const e of g.enemies) {
        if (e.dead) continue;
        const dx = sh.x - e.x, dy = sh.y - e.y, dd = Math.hypot(dx, dy);
        if (dd < d.PR && dd > 3) { const f = (e.boss ? 0.25 : 1) * 95 * dt; e.x += (dx / dd) * f; e.y += (dy / dd) * f; }
      }
      d.tick -= dt;
      if (d.tick <= 0) {
        d.tick = 0.2;
        for (const e of g.enemies) if (!e.dead && (e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 < (sh.r * 1.3 + e.r) ** 2) hitEnemy(s, e, sh.dmg * 0.35, sh.ang, 4, st, { noPerk: true });
        s.hurtBrkAt(sh.x, sh.y, sh.r, sh.dmg * 0.3);
      }
      if (Math.random() < 0.8) g.burst(sh.x + rnd(-d.PR, d.PR) * 0.4, sh.y + rnd(-d.PR, d.PR) * 0.4, 1, ["#8fe0ff", "#ffffff"], 10, 0.3, 1);
      if (sh.t >= sh.life) {
        explode(s, sh.x, sh.y, d.R, sh.dmg * 1.8, st, { col: "#8fe0ff", col2: "#ffffff" });
        s.fx.push({ k: "slice", x: sh.x, y: sh.y, t: 0, dur: 0.4, d: { R: d.R, col: st.rim } });
        return true;
      }
      return false;
    }
  }
  return true;
}

function updateFx(s: Stage2, f: { k: string; x: number; y: number; t: number; dur: number; d: any }, dt: number): boolean { // eslint-disable-line @typescript-eslint/no-explicit-any
  const g = s.g, p = g.p, d = f.d;
  f.t += dt;
  if (f.t < 0) return false;
  switch (f.k) {
    case "smoke": {
      f.x = p.x; f.y = p.y;
      const st: LvStats = d.st, pr = Math.min(1, f.t / 0.5), R = d.R * (1 - (1 - pr) * (1 - pr));
      if (f.t < 0.5) {
        for (const e of g.enemies) if (!e.dead && !d.hit.has(e) && (e.x - f.x) ** 2 + (e.y - f.y) ** 2 < (R + e.r) ** 2) { d.hit.add(e); hitEnemy(s, e, st.dmg, angTo(f.x, f.y, e.x, e.y), st.knock, st, { slow: 1.1, noPerk: true }); }
        for (const b of s.brk) if (!b.dead && !d.hit.has(b) && (b.x - f.x) ** 2 + (b.y - f.y) ** 2 < (R + b.r) ** 2) { d.hit.add(b); s.hurtBrk(b, st.dmg); }
        if (Math.random() < 0.7) { const a = rnd(0, TAU); g.burst(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R, 1, ["#e6ebed", "#cfd6d9"], 10, 0.5, 3); }
      }
      if (!d.shk && f.t > 0.3 && st.shock > 0) { d.shk = true; shockwave(s, f.x, f.y, st, st.dmg); }
      break;
    }
    case "spikes": {
      const st: LvStats = d.st, rr = 11 * Math.sqrt(st.size);
      for (let i = 0; i < d.len; i++) {
        if (d.done[i] || f.t < i * 0.05) continue;
        d.done[i] = true;
        const sx = f.x + Math.cos(d.a) * (14 + i * 13), sy = f.y + Math.sin(d.a) * (14 + i * 13);
        for (const e of g.enemies) if (!e.dead && (e.x - sx) ** 2 + (e.y - sy) ** 2 < (rr + e.r) ** 2) { hitEnemy(s, e, st.dmg, d.a, st.knock, st, { stun: 0.5, noPerk: true }); setRoot(e, 0.9); }
        s.hurtBrkAt(sx, sy, rr, st.dmg);
        g.burst(sx, sy, 2, ["#b08a55", "#e0c48a"], 26, 0.35, 1, 40);
        if (i === d.len - 1) shockwave(s, sx, sy, st, st.dmg);
      }
      break;
    }
    case "kirin": {
      const st: LvStats = d.st;
      if (d.e && !d.e.dead && f.t < d.tele * 0.7) { f.x = d.e.x; f.y = d.e.y; }
      if (!d.struck && f.t >= d.tele) {
        d.struck = true;
        explode(s, f.x, f.y, d.R, st.dmg, st, { col: "#ffe14a", col2: "#ffffff", noPerk: true, knock: st.knock });
        if (st.chain > 0) {
          const seen = new Set<object>();
          for (let k = 0; k < st.chain; k++) {
            const n = nearestExcl(s, f.x, f.y, 70, seen);
            if (!n) break;
            seen.add(n); arcBolt(s, st, f.x, f.y, n, n.x, n.y, 0, st.dmg * 0.5);
          }
        }
        s.flash = Math.max(s.flash, 0.28); g.shake(6);
      }
      break;
    }
    case "sweep": {
      f.x = p.x; f.y = p.y;
      const st: LvStats = d.st, pr = Math.min(1, f.t / (f.dur * 0.85)), cover = -d.arc / 2 + d.arc * pr;
      for (const e of g.enemies) {
        if (e.dead || d.hit.has(e)) continue;
        const dd = Math.hypot(e.x - f.x, e.y - f.y);
        if (dd > d.R + e.r || dd < 8) continue;
        const rel = angDiff(angTo(f.x, f.y, e.x, e.y), d.a);
        if (rel >= -d.arc / 2 - 0.1 && rel <= cover) { d.hit.add(e); hitEnemy(s, e, st.dmg, angTo(f.x, f.y, e.x, e.y), st.knock, st, { noPerk: true }); }
      }
      for (const b of s.brk) {
        if (b.dead || d.hit.has(b)) continue;
        const dd = Math.hypot(b.x - f.x, b.y - f.y);
        if (dd > d.R + b.r) continue;
        const rel = angDiff(angTo(f.x, f.y, b.x, b.y), d.a);
        if (rel >= -d.arc / 2 - 0.1 && rel <= cover) { d.hit.add(b); s.hurtBrk(b, st.dmg); }
      }
      break;
    }
  }
  return f.t >= f.dur;
}

export function updateStatus(s: Stage2, dt: number) {
  const g = s.g;
  for (let i = s.burning.length - 1; i >= 0; i--) {
    const e = s.burning[i], st = s.status.get(e);
    if (!st || e.dead || st.burn <= 0) { if (st) st.burn = 0; s.burning.splice(i, 1); continue; }
    st.burn -= dt; st.tick -= dt;
    if (st.tick <= 0) {
      st.tick = 0.3;
      dealDamage(g, e, st.dps * 0.3);
      g.burst(e.x, e.y - e.r * 0.5, 1, st.black ? ["#1a1226", "#7a5cff"] : ["#ff7a2f", "#ffd25a"], 8, 0.4, 1);
    }
  }
}

export function updateJutsu(s: Stage2, dt: number) {
  for (let i = s.timers.length - 1; i >= 0; i--) {
    const t = s.timers[i];
    t.t -= dt;
    if (t.t <= 0) { s.timers.splice(i, 1); t.fn(); }
  }
  for (let i = s.shots.length - 1; i >= 0; i--) if (updateShot(s, s.shots[i], dt)) s.shots.splice(i, 1);
  for (let i = s.fx.length - 1; i >= 0; i--) if (updateFx(s, s.fx[i], dt)) s.fx.splice(i, 1);
  // flames
  for (let i = s.flames.length - 1; i >= 0; i--) {
    const f = s.flames[i];
    f.t += dt; f.tick -= dt;
    if (f.t >= f.dur) { s.flames.splice(i, 1); continue; }
    if (f.tick <= 0) {
      f.tick = 0.3;
      for (const e of s.g.enemies) if (!e.dead && (e.x - f.x) ** 2 + (e.y - f.y) ** 2 < (f.r + e.r) ** 2) ignite(s, e, f.dps, 1.4, f.black, 0);
      s.hurtBrkAt(f.x, f.y, f.r, f.dps * 0.3);
    }
  }
  // shadow clones
  for (let i = s.clones.length - 1; i >= 0; i--) {
    const c = s.clones[i], p = s.g.p;
    c.t += dt;
    if (c.t >= c.dur) { s.fx.push({ k: "puff", x: c.x, y: c.y, t: 0, dur: 0.4, d: { n: 5 } }); s.clones.splice(i, 1); continue; }
    const a = (c.slot * TAU) / c.n + c.t * 0.9, tx = p.x + Math.cos(a) * 22, ty = p.y + Math.sin(a) * 14;
    c.x += (tx - c.x) * Math.min(1, dt * 8); c.y += (ty - c.y) * Math.min(1, dt * 8);
    c.cd -= dt * s.fireMult();
    if (c.cd <= 0) {
      const e = s.g.nearest(c.x, c.y, 190);
      if (e) {
        c.cd = 0.42;
        bolt(s, "j_kunai", angTo(c.x, c.y, e.x, e.y), c.st, { x: c.x, y: c.y, speed: 260, life: 0.8, dmg: c.st.dmg * 0.85, pierce: c.st.pierce });
        jsfx.play("kunai", false);
      } else c.cd = 0.15;
    }
  }
  updateStatus(s, dt);
}
