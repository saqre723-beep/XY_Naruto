/* STAGE 3 — villains.ts · 6 original villains. Wave-1 intro challenger + 2-phase Milestone Boss.
   Telegraphs: red / cyan / purple ground zones 0.45–0.75s. Bubbles: short UPPERCASE English only. */
import { S3Enemy, World3, VillainId, StageId3, TeleCol, TAU, rnd, rotToward, clamp, TUNING } from "./host3";
import { newE3, steer, tickStatus, spdScale } from "./enemies3";
import { Spr, makeSpr, blit, vWhite, vGhost, shadow, glowDisc, ringStroke, pxDisc } from "./draw3";

export type AtkId =
  | "pools" | "spit" | "lunge" | "cross" | "mirrors" | "blink" | "bombs" | "carpet" | "summon" | "bigBomb"
  | "well" | "rain" | "push" | "crush" | "spiral" | "voidRing" | "cleave" | "slam" | "crescent" | "squad";

export interface VDef {
  id: VillainId; name: string; nameAr: string; epithet: string; stage: StageId3;
  hp: number; r: number; speed: number; dmg: number; range: number;
  glow: string; tele: TeleCol; add: "swarmer" | "beetle" | "shield" | "charger";
  introLine: string; phase2Line: string; taunts: string[];
  p1: AtkId[]; p2: AtkId[]; partner: "none" | "ice" | "puppet";
}

export const VILLAINS: Record<VillainId, VDef> = {
  alchemist: {
    id: "alchemist", name: "Serpent Alchemist", nameAr: "كيميائي الأفعى", epithet: "Venom brewer of the cedar roots", stage: "cedar",
    hp: 2200, r: 12, speed: 34, dmg: 14, range: 105, glow: "#8bd05a", tele: "purple", add: "swarmer",
    introLine: "HISSSS...", phase2Line: "SHEDDING SKIN!", taunts: ["DRINK UP!", "SSSLOW DOWN."],
    p1: ["pools", "spit", "lunge"], p2: ["pools", "spit", "lunge", "push", "summon"], partner: "none",
  },
  cleaver: {
    id: "cleaver", name: "Mist Cleaver & Ice Mask", nameAr: "سيّاف الضباب وقناع الجليد", epithet: "Twin blades of the Mist Bridge", stage: "mist_bridge",
    hp: 2400, r: 13, speed: 37, dmg: 15, range: 70, glow: "#5bd8ff", tele: "cyan", add: "swarmer",
    introLine: "WHO GOES THERE?", phase2Line: "TOO SLOW.", taunts: ["TOO SLOW.", "BLINK AND DIE."],
    p1: ["cross", "lunge", "mirrors"], p2: ["cross", "lunge", "mirrors", "blink", "cleave"], partner: "ice",
  },
  bomber: {
    id: "bomber", name: "Clay Bomber & Puppeteer", nameAr: "مفجّر الطين ومحرّك الدمى", epithet: "Artists of the Red-Cloud Canyon", stage: "red_canyon",
    hp: 2300, r: 12, speed: 33, dmg: 14, range: 120, glow: "#ffb347", tele: "red", add: "beetle",
    introLine: "ART IS A BANG!", phase2Line: "ART GOES BOOM!", taunts: ["BOOM!", "WATCH THIS!"],
    p1: ["bombs", "carpet", "summon"], p2: ["bombs", "carpet", "summon", "bigBomb"], partner: "puppet",
  },
  sovereign: {
    id: "sovereign", name: "Gravity Sovereign", nameAr: "سيّد الجاذبية", epithet: "Ruler of the Hidden Rain rooftops", stage: "rain_village",
    hp: 2500, r: 12, speed: 31, dmg: 15, range: 125, glow: "#5bd8ff", tele: "cyan", add: "shield",
    introLine: "KNEEL.", phase2Line: "KNOW GRAVITY.", taunts: ["KNOW GRAVITY.", "FALL."],
    p1: ["well", "rain", "push"], p2: ["well", "rain", "push", "crush"], partner: "none",
  },
  phantom: {
    id: "phantom", name: "Spiral Mask Phantom", nameAr: "شبح القناع الحلزوني", epithet: "Lurker of the Stormy Waterfall Valley", stage: "end_valley",
    hp: 2400, r: 12, speed: 36, dmg: 14, range: 115, glow: "#c9a2ff", tele: "purple", add: "charger",
    introLine: "...", phase2Line: "NO ESCAPE.", taunts: ["NO ESCAPE.", "YOU CANNOT HIDE."],
    p1: ["blink", "spiral", "voidRing"], p2: ["blink", "spiral", "voidRing", "cross"], partner: "none",
  },
  warlord: {
    id: "warlord", name: "Red Moon Warlord", nameAr: "قائد القمر الأحمر", epithet: "Tyrant of the Crimson Moon Battlefield", stage: "war_moon",
    hp: 2700, r: 14, speed: 35, dmg: 17, range: 80, glow: "#ff4d5a", tele: "red", add: "shield",
    introLine: "I SMELL BLOOD.", phase2Line: "WAKE UP.", taunts: ["WAKE UP.", "FIGHT ME!"],
    p1: ["cleave", "slam", "crescent"], p2: ["cleave", "slam", "crescent", "squad", "carpet"], partner: "none",
  },
};
export const VILLAIN_BY_STAGE: Record<StageId3, VillainId> = {
  cedar: "alchemist", mist_bridge: "cleaver", red_canyon: "bomber", rain_village: "sovereign", end_valley: "phantom", war_moon: "warlord",
};

interface Chan { k: AtkId; t: number; dur: number; a: number; n: number; acc: number }
export interface VState {
  id: VillainId; intro: boolean; ms: number; asc: boolean; phase: 1 | 2; trans: number; power: number;
  busy: number; cd: number; seq: number; last: AtkId | ""; chan: Chan | null;
  ghost: boolean; vis: number; dashT: number; dashA: number;
  exitT: number; maxT: number; tauntT: number; pa: number; lineT: number;
}
export const vstate = (e: S3Enemy): VState | null => (e.s3 && e.s3.arch === "villain" ? (e.s3.v as VState) : null);

/** Spawns the intro challenger (ms = 0) or a milestone boss (ms >= 1). */
export function spawnVillain(w: World3, id: VillainId, intro: boolean, ms: number): S3Enemy | null {
  const def = VILLAINS[id];
  const pt = w.safeSpawn([], 170);
  const e = w.alloc(pt.x, pt.y);
  if (!e) return null;
  const df = w.diff, wv = w.wave;
  const asc = !intro && ms >= 2 && ms % 2 === 0;                     // every 10th wave: ascended
  const grow = 1 + 0.55 * (ms - 1) + 0.05 * (ms - 1) * (ms - 1);
  const hp = intro ? def.hp * 0.14 * df.hp : def.hp * grow * (asc ? 1.3 : 1) * df.hp;
  e.r = intro ? def.r - 1 : def.r + (asc ? 1 : 0);
  e.maxHp = e.hp = Math.round(hp);
  e.speed = def.speed * Math.sqrt(spdScale(wv)) * df.spd;
  e.dmg = Math.round(def.dmg * w.dmgScale() * 0.9);
  e.boss = !intro; e.elite = true; e.dead = false;
  e.xp = intro ? 14 : TUNING.bossXp; e.score = Math.round((intro ? 300 : 1000 + ms * 250) * df.score);
  e.kx = e.ky = 0; e.flash = 0; e.slow = e.freeze = e.stun = e.root = 0;
  const s = newE3("villain");
  s.noGuard = true; s.life = -1;
  s.face = Math.atan2(w.g.p.y - pt.y, w.g.p.x - pt.x);
  const v: VState = {
    id, intro, ms, asc, phase: 1, trans: 0, power: intro ? 0.85 : 1 + 0.07 * (ms - 1) + (asc ? 0.15 : 0),
    busy: 1.0, cd: intro ? 1.8 : 1.4, seq: (Math.random() * 3) | 0, last: "", chan: null,
    ghost: false, vis: 0, dashT: 0, dashA: 0, exitT: 0, maxT: intro ? 26 : 9999, tauntT: rnd(4, 7), pa: Math.random() * TAU, lineT: 0,
  };
  s.v = v;
  e.s3 = s;
  w.say(e, intro ? def.introLine : def.taunts[0], 1.8);
  return e;
}

/* ============================ AI ============================ */
export function stepVillain(e: S3Enemy, w: World3): void {
  const s = e.s3!, v = s.v as VState, def = VILLAINS[v.id], dt = w.dt, p = w.g.p;
  s.t += dt;
  tickStatus(e, dt);
  e.x += e.kx * dt * 0.3; e.y += e.ky * dt * 0.3;
  const kd = Math.exp(-9 * dt); e.kx *= kd; e.ky *= kd;
  s.hitCd = Math.max(0, s.hitCd - dt); s.glow = Math.max(0, s.glow - dt * 2);
  v.vis += ((v.ghost ? 0 : 1) - v.vis) * Math.min(1, 9 * dt);
  v.pa += dt * 1.1;
  if (s.bubble) { s.bubble.t += dt; if (s.bubble.t > s.bubble.dur) s.bubble = null; }
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
  s.face = rotToward(s.face, Math.atan2(ny, nx), 3 * dt);

  // intro challenger leaves after a while
  if (v.intro) {
    v.maxT -= dt;
    if (v.maxT <= 0 && v.exitT <= 0) { v.exitT = 1.2; w.say(e, "NEXT TIME.", 1.2); }
    if (v.exitT > 0) {
      v.exitT -= dt; v.ghost = v.exitT < 0.6;
      if (v.exitT <= 0) { w.g.burst(e.x, e.y, 10, ["#cfd9e3", "#8a94a3"], 50, 0.5, 2); w.vanish(e); }
      return;
    }
  }
  // Phase 2 trigger (milestone bosses only)
  if (!v.intro && v.phase === 1 && e.hp <= e.maxHp * 0.5) enterPhase2(e, w, def, v);
  if (v.trans > 0) { v.trans -= dt; s.glow = 1; s.vx *= 0.8; s.vy *= 0.8; return; }

  // dash (lunge)
  if (v.dashT > 0) {
    v.dashT -= dt;
    e.x += Math.cos(v.dashA) * 290 * dt; e.y += Math.sin(v.dashA) * 290 * dt;
    if (v.dashT <= 0) { v.busy = Math.max(v.busy, 0.45); }
    return;
  }
  if (v.chan) updateChan(e, w, v, def);

  const sp = e.speed * (v.phase === 2 ? 1.2 : 1) * (e.slow > 0 ? 0.6 : 1) * (1 + 0.1 * w.eclipse);
  v.busy = Math.max(0, v.busy - dt);
  v.cd -= dt;
  const k = v.busy > 0 || v.chan ? 0.22 : 1;
  let tx = 0, ty = 0;
  if (d > def.range + 22) { tx = nx * sp * k; ty = ny * sp * k; }
  else if (d < def.range - 22) { tx = -nx * sp * 0.7 * k; ty = -ny * sp * 0.7 * k; }
  else { tx = -ny * sp * 0.3 * k; ty = nx * sp * 0.3 * k; }
  steer(s, tx, ty, dt, 3);
  e.x += s.vx * dt; e.y += s.vy * dt;

  if (v.busy <= 0 && v.cd <= 0 && !v.chan && !v.ghost) {
    const list = pickList(def, v);
    let id = list[(v.seq++) % list.length];
    if (id === v.last && list.length > 1) id = list[(v.seq++) % list.length];
    v.last = id;
    begin(e, w, def, v, id);
    v.cd = Math.max(0.55, (v.intro ? 2.1 : 1.55) - 0.3 * (v.phase - 1) - (v.asc ? 0.15 : 0) + rnd(0, 0.5));
  }
  v.tauntT -= dt;
  if (v.tauntT <= 0 && !s.bubble) { w.say(e, def.taunts[(Math.random() * def.taunts.length) | 0], 1.5); v.tauntT = rnd(9, 14); }
}

function pickList(def: VDef, v: VState): AtkId[] {
  if (v.intro) return def.p1.slice(0, 2);
  if (v.phase === 2) return def.p2;
  return v.asc ? [...def.p1, def.p2[def.p2.length - 1]] : def.p1;
}

function enterPhase2(e: S3Enemy, w: World3, def: VDef, v: VState): void {
  const s = e.s3!;
  v.phase = 2; v.power *= 1.25; v.trans = 1.0; v.cd = 0.7; v.busy = 0; v.chan = null; v.ghost = false; s.glow = 1;
  w.say(e, def.phase2Line, 2.2);
  w.banner(def.phase2Line, def.name + " — PHASE 2", def.glow);
  for (const b of w.bullets) b.dead = true;
  w.shock(e.x, e.y, { speed: 170, maxR: 210, thick: 5, dmg: Math.round(10 * w.dmgScale()), col: def.glow, push: 22, gapA: Math.random() * TAU, gapW: 1.0 });
  w.g.shake(8);
  w.g.burst(e.x, e.y, 22, [def.glow, "#ffffff"], 110, 0.6, 2);
  switch (def.id) {
    case "alchemist": for (let i = 0; i < 4; i++) w.spawn("swarmer", e.x + Math.cos(i * 1.57) * 18, e.y + Math.sin(i * 1.57) * 18, { hpMul: 0.8 }); break;
    case "bomber": for (let i = 0; i < 3; i++) w.spawn("beetle", e.x + Math.cos(i * 2.1) * 20, e.y + Math.sin(i * 2.1) * 20); break;
    case "warlord": w.forceEclipse(40); break;
    case "phantom": for (let i = 0; i < 6; i++) w.spawn("swarmer", e.x + Math.cos(i * 1.05) * 22, e.y + Math.sin(i * 1.05) * 22, { phantom: true, life: 12 }); break;
    case "sovereign": w.pulls.push({ x: e.x, y: e.y, r: 120, t: 0.9, k: -70 }); break;
    default: break;
  }
}

/* ---------- attacks ---------- */
function begin(e: S3Enemy, w: World3, def: VDef, v: VState, id: AtkId): void {
  const s = e.s3!, p = w.g.p, P = v.power, col = def.tele;
  const ang = Math.atan2(p.y - e.y, p.x - e.x);
  const D = (b: number) => Math.round(b * w.dmgScale() * (0.9 + 0.1 * P));
  const dm = v.phase === 2 ? 0.88 : 1;
  const alive = () => !e.dead && !s.gone;
  const near = (r: number) => { const a = Math.random() * TAU, q = Math.random() * r; return { x: p.x + Math.cos(a) * q, y: p.y + Math.sin(a) * q }; };
  s.glow = 0.8;
  switch (id) {
    case "pools": {
      const n = 3 + v.phase + (v.ms >= 3 ? 1 : 0);
      for (let i = 0; i < n; i++) { const q = i === 0 ? { x: p.x, y: p.y } : near(56); w.circle(q.x, q.y, 22, (0.7 + i * 0.1) * dm, D(14), col); }
      v.busy = 0.6; break;
    }
    case "spit": {
      v.busy = 0.55; s.glow = 1;
      w.later(0.45, () => {
        if (!alive()) return;
        const a0 = Math.atan2(p.y - e.y, p.x - e.x), n = v.phase === 2 ? 5 : 3;
        for (let i = 0; i < n; i++) w.orb(e.x, e.y - 2, a0 + (i - (n - 1) / 2) * 0.22, 72, 4, D(9), "#9cff6a");
      });
      break;
    }
    case "lunge": {
      const a = ang, dl = 0.6 * dm;
      w.line(e.x, e.y, a, 205, 14, dl, D(18), col);
      v.busy = dl + 0.5; s.glow = 1;
      w.later(dl, () => { if (alive()) { v.dashT = 0.32; v.dashA = a; } });
      break;
    }
    case "cross": {
      const a0 = Math.random() * Math.PI, n = v.phase === 2 ? 3 : 2;
      for (let i = 0; i < n; i++) { const a = a0 + (i * Math.PI) / n; w.line(p.x - Math.cos(a) * 115, p.y - Math.sin(a) * 115, a, 230, 10, (0.6 + i * 0.07) * dm, D(16), col); }
      v.busy = 0.55; break;
    }
    case "mirrors": {
      const n = v.phase === 2 ? 6 : 4, R = v.phase === 2 ? 52 : 46, a0 = Math.random() * TAU;
      for (let i = 0; i < n; i++) w.circle(p.x + Math.cos(a0 + (i * TAU) / n) * R, p.y + Math.sin(a0 + (i * TAU) / n) * R, 20, (0.65 + i * 0.07) * dm, D(13), col);
      v.busy = 0.5; break;
    }
    case "blink": {
      const b = w.g.bounds, a = ang + Math.PI + rnd(-0.6, 0.6);
      const dx = clamp(p.x + Math.cos(a) * 48, b.x0 + 16, b.x1 - 16), dy = clamp(p.y + Math.sin(a) * 48, b.y0 + 16, b.y1 - 16);
      v.ghost = true; v.busy = 0.85;
      w.g.burst(e.x, e.y, 10, [def.glow, "#ffffff"], 60, 0.4, 2);
      w.circle(dx, dy, 28, 0.68 * dm, D(16), col, { fx: "boom" });
      w.later(0.68 * dm, () => {
        if (!alive()) return;
        e.x = dx; e.y = dy; v.ghost = false; v.vis = 0.3;
        w.g.burst(dx, dy, 12, [def.glow, "#ffffff"], 80, 0.4, 2);
        if (def.id === "cleaver") w.say(e, "TOO SLOW.", 1.2);
      });
      break;
    }
    case "bombs": {
      const n = v.phase === 2 ? 6 : 5;
      for (let i = 0; i < n; i++) { const q = i === 0 ? { x: p.x, y: p.y } : near(68); w.circle(q.x, q.y, 20, (0.6 + i * 0.12) * dm, D(15), col, { fx: "boom" }); }
      v.busy = 0.6; break;
    }
    case "carpet": {
      const n = v.phase === 2 ? 8 : 6;
      for (let i = 0; i < n; i++) w.circle(e.x + Math.cos(ang) * (26 + i * 30), e.y + Math.sin(ang) * (26 + i * 30), 19, (0.45 + i * 0.11) * dm, D(14), col, { fx: "boom" });
      v.busy = 0.5 + n * 0.08;
      if (v.phase === 2 && def.id === "bomber") w.say(e, "ART GOES BOOM!", 1.2);
      break;
    }
    case "summon": {
      w.circle(e.x, e.y, 16, 0.5, 0, col, { warn: true });
      v.busy = 0.7;
      w.later(0.5, () => {
        if (!alive() || w.addsAlive() >= 10) return;
        const n = v.phase === 2 ? 3 : 2;
        for (let i = 0; i < n; i++) w.spawn(def.add, e.x + rnd(-14, 14), e.y + rnd(-14, 14), { hpMul: 0.9 });
      });
      break;
    }
    case "bigBomb": {
      w.circle(p.x, p.y, 58, 0.85 * dm, D(24), col, { fx: "boom" });
      for (let i = 0; i < 4; i++) w.circle(p.x + Math.cos(i * 1.57 + 0.7) * 78, p.y + Math.sin(i * 1.57 + 0.7) * 78, 16, (1.0 + i * 0.08) * dm, D(12), col, { fx: "boom" });
      v.busy = 0.8; break;
    }
    case "well": {
      const tx = p.x + p.vx * 0.25, ty = p.y + p.vy * 0.25;
      w.circle(tx, ty, 62, 0.7 * dm, D(10), col, {
        fx: "pull",
        onFire: (z) => { w.pulls.push({ x: z.x, y: z.y, r: 76, t: 0.8, k: 95 }); w.circle(z.x, z.y, 18, 0.85, D(16), col, { fx: "boom" }); },
      });
      v.busy = 0.6; break;
    }
    case "rain": {
      for (let i = 0; i < 6; i++) { const q = i === 0 ? { x: p.x, y: p.y } : near(76); w.circle(q.x, q.y, 16, (0.5 + i * 0.13) * dm, D(10), col, { fx: "boom" }); }
      v.busy = 0.5; break;
    }
    case "push": {
      w.circle(e.x, e.y, 28, 0.55 * dm, 0, col, { warn: true });
      v.busy = 0.7;
      const gapA = ang + rnd(-1.2, 1.2);
      w.later(0.55 * dm, () => { if (alive()) w.shock(e.x, e.y, { speed: 140, maxR: 190, thick: 5, dmg: D(13), col: def.glow, push: 26, gapA, gapW: v.phase === 2 ? 0.8 : 1.0 }); });
      break;
    }
    case "crush": {
      w.circle(p.x, p.y, 80, 0.8 * dm, D(26), col, { fx: "boom" });
      w.later(0.2, () => w.g.shake(2));
      v.busy = 0.9; break;
    }
    case "spiral": {
      v.chan = { k: "spiral", t: 0, dur: 2.4 + (v.phase - 1) * 0.8, a: Math.random() * TAU, n: 0, acc: 0 };
      v.busy = v.chan.dur; break;
    }
    case "voidRing": {
      const R = 118, N = 16, gapA = Math.random() * TAU, cx = p.x, cy = p.y;
      for (let i = 0; i < N; i++) {
        const a = (i * TAU) / N + 0.1;
        if (Math.abs(((a - gapA + Math.PI * 3) % TAU) - Math.PI) < 0.42) continue;      // escape gap
        w.orb(cx + Math.cos(a) * R, cy + Math.sin(a) * R, a + Math.PI, 40, 3.5, D(9), "#c9a2ff", { warm: 0.6, life: 3.4 });
      }
      v.busy = 0.8;
      if (v.phase === 2) w.say(e, "NO ESCAPE.", 1.1);
      break;
    }
    case "cleave": {
      const L = 112 + (v.phase === 2 ? 14 : 0);
      w.line(e.x, e.y, ang, L, 46, 0.55 * dm, D(20), col);
      if (v.phase === 2) w.line(e.x, e.y, ang + Math.PI, L, 46, 0.9 * dm, D(20), col);
      v.busy = 0.7 + (v.phase === 2 ? 0.35 : 0); s.glow = 1; break;
    }
    case "slam": {
      const dl = 0.6 * dm;
      w.circle(e.x, e.y, 54, dl, D(18), col, {
        fx: "boom",
        onFire: (z) => { if (v.phase === 2) w.shock(z.x, z.y, { speed: 130, maxR: 160, thick: 4, dmg: D(10), col: def.glow, push: 18, gapA: Math.random() * TAU, gapW: 1.1 }); },
      });
      v.busy = dl + 0.35; break;
    }
    case "crescent": {
      v.busy = 0.65; s.glow = 1;
      w.later(0.5, () => {
        if (!alive()) return;
        const a0 = Math.atan2(p.y - e.y, p.x - e.x), n = v.phase === 2 ? 3 : 1;
        for (let i = 0; i < n; i++) w.orb(e.x, e.y, a0 + (i - (n - 1) / 2) * 0.32, 92, 8, D(14), "#ff6b7a", { kind: "crescent", life: 3.2 });
      });
      break;
    }
    case "squad": {
      if (w.addsAlive() >= 8) break;
      w.banner("CRIMSON ELITE SQUAD", "", "#ff4d5a");
      const kinds: ("shield" | "charger" | "swarmer")[] = ["shield", "charger", "swarmer"];
      kinds.forEach((k, i) => w.later(i * 0.5, () => { const q = w.safeSpawn(); w.spawn(k, q.x, q.y, { elite: true }); }));
      v.busy = 0.5; break;
    }
  }
}

function updateChan(e: S3Enemy, w: World3, v: VState, def: VDef): void {
  const c = v.chan!, dt = w.dt, D = (b: number) => Math.round(b * w.dmgScale() * (0.9 + 0.1 * v.power));
  c.t += dt; c.acc += dt;
  if (c.k === "spiral") {
    e.s3!.glow = 0.6;
    while (c.acc >= 0.09) {
      c.acc -= 0.09;
      const a = c.a + c.t * 3.2;
      w.orb(e.x, e.y, a, 58, 3.5, D(8), "#c9a2ff", { life: 4 });
      if (v.phase === 2) w.orb(e.x, e.y, a + Math.PI, 58, 3.5, D(8), "#c9a2ff", { life: 4 });
    }
  }
  if (c.t >= c.dur) v.chan = null;
  void def;
}

/* ---------- called by Stage3 ---------- */
export function guardVillain(e: S3Enemy, base: number): number {
  const v = vstate(e);
  if (!v) return base;
  if (v.ghost || v.vis < 0.2) return 0;                  // blinked away
  if (v.trans > 0) return base * 0.1;                    // phase-shift roar
  return base;
}
export const villainCanContact = (e: S3Enemy): boolean => {
  const v = vstate(e);
  return !!v && !v.ghost && v.dashT <= 0 && v.trans <= 0 && v.vis > 0.5;
};

/* ============================ SPRITES ============================ */
const CACHE: Record<string, Spr> = {};
const get = (k: string, b: () => Spr) => (CACHE[k] ??= b());

function bodySpr(id: VillainId, f: number): Spr {
  return get(id + f, () => {
    switch (id) {
      case "alchemist": return makeSpr(28, 33, (p) => {
        p.r(22, 6, 1, 25, "#6b4a2a"); p.d(22, 5, 2.4, "#8bd05a"); p.p(22, 5, "#e8ffd0");
        p.e(13, 22, 8.5, 9, "#2f5a38"); p.r(7, 12, 12, 8, "#2f5a38"); p.r(7, 12, 12, 2, "#3f7a4a");
        p.r(7, 19, 12, 2, "#8a5bd0"); p.r(8, 22, 3, 4, "#d63cbd"); p.r(16, 22, 3, 4, "#5af0a0"); p.p(9, 22, "#ffd6f7"); p.p(17, 22, "#d6ffe8");
        p.e(13, 8, 6.2, 6, "#1f3a28"); p.r(9, 7, 8, 5, "#d9c9a2"); p.r(9, 7, 8, 2, "#2a1f3a");
        p.r(10, 9, 2, 1, "#ffe14a"); p.r(14, 9, 2, 1, "#ffe14a"); p.r(11, 11, 4, 1, "#7a6a4a");
        p.r(4, 14, 4, 2, "#8bd05a"); p.r(5, 12, 3, 2, "#5a9a3a"); p.r(3, 10, 4, 3, "#8bd05a"); p.p(4, 11, "#ff4d5a"); p.p(7, 15, "#2f5a38");
        p.r(8, 29 + (f ? 0 : 1), 4, 3, "#1b2a1f"); p.r(14, 29 + (f ? 1 : 0), 4, 3, "#1b2a1f");
      }, undefined, 0.66);
      case "cleaver": return makeSpr(32, 34, (p) => {
        p.r(25, 3, 5, 22, "#b8c4d0"); p.r(29, 3, 1, 22, "#e6eef5"); p.r(24, 8, 1, 2, "#b8c4d0"); p.r(24, 14, 1, 2, "#b8c4d0"); p.r(25, 25, 5, 3, "#5a4a3a"); p.r(26, 28, 3, 2, "#3a2f26");
        p.r(7, 13, 17, 14, "#6f7d8f"); p.r(7, 13, 17, 3, "#8c9aac"); p.r(7, 22, 17, 2, "#2f3846"); p.r(14, 13, 3, 14, "#59667a");
        p.e(7, 15, 3.4, 3.4, "#8c9aac"); p.e(24, 15, 3.4, 3.4, "#8c9aac");
        p.e(15, 8, 5.2, 5.2, "#cfc2a8"); p.r(10, 7, 11, 4, "#e9e4d6"); p.r(10, 8, 11, 1, "#c9c2b0"); p.p(12, 9, "#ff4d5a"); p.p(18, 9, "#ff4d5a");
        p.r(11, 2, 3, 3, "#2f3846"); p.r(15, 1, 3, 4, "#2f3846"); p.r(19, 2, 2, 3, "#2f3846");
        p.r(9, 27 + (f ? 0 : 1), 5, 6, "#3b4452"); p.r(17, 27 + (f ? 1 : 0), 5, 6, "#3b4452");
      }, undefined, 0.64);
      case "bomber": return makeSpr(28, 31, (p) => {
        p.e(14, 20, 9, 8, "#c26a2e"); p.e(14, 18, 8, 5, "#d9822f"); p.r(5, 17, 18, 2, "#7a431c");
        p.e(14, 10, 5.4, 5.2, "#e8c9a0"); p.r(10, 9, 9, 2, "#6a3a1a"); p.p(12, 10, "#2a1a10"); p.p(16, 10, "#2a1a10"); p.r(12, 13, 5, 1, "#a8774a");
        p.r(9, 2, 2, 5, "#ffd24a"); p.r(12, 0, 2, 6, "#ffd24a"); p.r(15, 1, 2, 5, "#ffd24a"); p.r(18, 3, 2, 4, "#ffd24a");
        p.r(8, 14, 12, 2, "#d9302a");
        p.e(24, 21, 3.2, 3.2, "#d9a05a"); p.d(24, 17, 2.2, "#ff7b3a"); p.p(24, 14, "#fff3a0");
        p.r(3, 18, 3, 5, "#c26a2e");
        p.r(8, 27 + (f ? 0 : 1), 5, 4, "#3a2a1a"); p.r(15, 27 + (f ? 1 : 0), 5, 4, "#3a2a1a");
      }, undefined, 0.64);
      case "sovereign": return makeSpr(28, 35, (p) => {
        p.r(21, 6, 1, 23, "#3a4a6a"); p.d(21, 5, 2.8, "#05060a"); p.p(20, 4, "#5bd8ff");
        p.e(13, 22, 8, 11, "#2a3550"); p.r(6, 12, 14, 12, "#2a3550"); p.r(6, 12, 14, 2, "#3d4c70"); p.r(12, 14, 2, 18, "#1b2338");
        for (let i = 0; i < 4; i++) p.r(6 + i * 4, 31 + ((i + f) & 1), 3, 3, "#1b2338");
        p.e(13, 8, 6.4, 6.2, "#1b2338"); p.r(9, 7, 8, 5, "#e6e0f0"); p.p(11, 9, "#5bd8ff"); p.p(15, 9, "#5bd8ff"); p.r(11, 11, 4, 1, "#8a8aa0");
        p.r(4, 16, 3, 5, "#2a3550"); p.r(19, 16, 3, 5, "#2a3550");
      }, undefined, 0.62);
      case "phantom": return makeSpr(28, 35, (p) => {
        p.e(13, 23, 9, 11, "#1b1630"); p.r(6, 12, 14, 13, "#1b1630"); p.r(6, 12, 14, 2, "#2e2450");
        for (let i = 0; i < 4; i++) p.r(6 + i * 4, 32 + ((i + f) & 1), 3, 3, "#1b1630");
        p.e(13, 9, 7.2, 7, "#2a2050"); p.e(13, 10, 5.4, 5.8, "#d8c8ff");
        p.l(13, 10, 17, 10, "#8a6bd0"); p.l(17, 10, 17, 7, "#8a6bd0"); p.l(17, 7, 10, 7, "#8a6bd0"); p.l(10, 7, 10, 13, "#8a6bd0"); p.l(10, 13, 15, 13, "#8a6bd0");
        p.d(15, 10, 1.6, "#0b0d14"); p.p(15, 10, "#ff9bf0");
        p.r(3, 17, 3, 6, "#1b1630"); p.r(21, 17, 3, 6, "#1b1630"); p.r(3, 22, 2, 1, "#d8c8ff"); p.r(22, 22, 2, 1, "#d8c8ff");
      }, undefined, 0.62);
      default: return makeSpr(34, 37, (p) => {
        p.r(30, 0, 3, 26, "#c9d1da"); p.r(32, 0, 1, 26, "#ff6b7a"); p.r(29, 26, 5, 2, "#5a4a3a"); p.r(30, 28, 3, 3, "#3a2f26");
        p.r(3, 16, 5, 17, "#2a0a10"); p.r(3, 31, 2, 2, "#2a0a10");
        p.r(7, 14, 20, 16, "#4a1018"); p.r(7, 14, 20, 3, "#7a1a26"); p.r(7, 24, 20, 2, "#2a0a10"); p.r(15, 14, 4, 16, "#3a0c14");
        p.e(7, 16, 4.2, 4.2, "#7a1a26"); p.e(27, 16, 4.2, 4.2, "#7a1a26"); p.r(4, 11, 2, 4, "#d62b3a"); p.r(28, 11, 2, 4, "#d62b3a");
        p.e(17, 9, 5.4, 5.4, "#d8b9a0"); p.r(11, 4, 12, 5, "#2a0a10"); p.r(11, 9, 12, 1, "#2a0a10");
        p.r(9, 1, 2, 6, "#d62b3a"); p.r(8, 0, 2, 2, "#d62b3a"); p.r(23, 1, 2, 6, "#d62b3a"); p.r(24, 0, 2, 2, "#d62b3a");
        p.p(14, 10, "#ff4d5a"); p.p(20, 10, "#ff4d5a");
        p.r(11, 30 + (f ? 0 : 1), 5, 6, "#2a0a10"); p.r(18, 30 + (f ? 1 : 0), 5, 6, "#2a0a10");
      }, undefined, 0.64);
    }
  });
}
function iceMaskSpr(f: number): Spr {
  return get("ice" + f, () => makeSpr(14, 21, (p) => {
    p.e(7, 14, 5.5, 6, "#4a86c4"); p.r(2, 9, 10, 6, "#4a86c4"); p.r(2, 9, 10, 1, "#7fb6ea");
    for (let i = 0; i < 3; i++) p.r(3 + i * 4, 19 + ((i + f) & 1), 2, 2, "#2f5a8a");
    p.e(7, 6, 4.6, 5.2, "#e8f4ff"); p.r(4, 6, 2, 1, "#0b0d14"); p.r(9, 6, 2, 1, "#0b0d14"); p.r(6, 9, 3, 1, "#9ec6e8");
    p.p(7, 3, "#5bd8ff");
  }, undefined, 0.6));
}
function puppetSpr(f: number): Spr {
  return get("pup" + f, () => makeSpr(10, 15, (p) => {
    p.e(5, 4, 3.6, 3.6, "#d9a05a"); p.p(3, 4, "#2a1a10"); p.p(7, 4, "#2a1a10"); p.r(3, 6, 4, 1, "#8a5a2a");
    p.r(3, 8, 4, 4, "#a8472f"); p.r(1, 8, 2, 1, "#d9a05a"); p.r(7, 8, 2, 1, "#d9a05a");
    p.r(3, 12, 1, 2 + (f ? 1 : 0), "#d9a05a"); p.r(6, 12, 1, 2 + (f ? 0 : 1), "#d9a05a");
  }, undefined, 0.6));
}

export const bossSprite = (e: S3Enemy): Spr => {
  const v = vstate(e)!;
  return bodySpr(v.id, ((e.s3!.t * 3) | 0) & 1);
};

export function drawVillain(ctx: CanvasRenderingContext2D, e: S3Enemy, w: World3): void {
  const s = e.s3!, v = s.v as VState, def = VILLAINS[v.id];
  const sp = bossSprite(e);
  const floaty = v.id === "sovereign" || v.id === "phantom";
  const bob = floaty ? Math.round(Math.sin(s.t * 2.4) * 2) - 2 : 0;
  const x = Math.round(e.x), y = Math.round(e.y) + bob;
  const flip = w.g.p.x < e.x;
  const vis = clamp(v.vis, 0, 1);
  ctx.save();
  ctx.globalAlpha = vis;
  shadow(ctx, x, Math.round(e.y) + e.r * 0.85, e.r * 1.4, floaty ? 0.22 : 0.32);
  // partner (drawn behind or beside)
  if (def.partner !== "none") drawPartner(ctx, e, def, v, vis, flip);
  const img = e.flash > 0 ? vWhite(sp) : v.trans > 0 && ((s.t * 18) | 0) % 2 ? vWhite(sp) : sp.c;
  if (v.phase === 2) glowDisc(ctx, x, y - 2, e.r + 8, def.glow, 0.1 + 0.06 * Math.sin(s.t * 6));
  blit(ctx, sp, img, x, y, flip);
  if (e.slow > 0) { ctx.globalAlpha = vis * 0.25; blit(ctx, sp, vGhost(sp), x, y, flip); ctx.globalAlpha = vis; }
  if (s.glow > 0.02) { ctx.globalAlpha = vis * s.glow * 0.45; blit(ctx, sp, vWhite(sp), x, y, flip); }
  ctx.restore();
  if (v.id === "sovereign") {                                           // orbiting gravity rings
    ctx.save(); ctx.globalAlpha = vis * 0.8;
    for (let i = 0; i < 2; i++) {
      const a = s.t * (1.6 + i * 0.7) + i * 2;
      ringStroke(ctx, x, y - 4, 17 + i * 5, "#5bd8ff", 0.5, 1, [3, 3]);
      pxDisc(ctx, x + Math.cos(a) * (17 + i * 5), y - 4 + Math.sin(a) * (17 + i * 5) * 0.55, 1.4, "#bff3ff");
    }
    ctx.restore();
  }
}

function drawPartner(ctx: CanvasRenderingContext2D, e: S3Enemy, def: VDef, v: VState, vis: number, flip: boolean): void {
  const s = e.s3!;
  const a = v.pa, ox = Math.cos(a) * 26, oy = Math.sin(a * 1.3) * 7 - 8;
  const px = Math.round(e.x + ox), py = Math.round(e.y + oy);
  const f = ((s.t * 3) | 0) & 1;
  if (def.partner === "ice") {
    const sp = iceMaskSpr(f);
    glowDisc(ctx, px, py, 10, "#5bd8ff", 0.12);
    blit(ctx, sp, sp.c, px, py, flip);
  } else {
    const sp = puppetSpr(f);
    ctx.save(); ctx.globalAlpha = vis * 0.7; ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(e.x + 8, e.y - 10); ctx.lineTo(px - 1, py - 8); ctx.moveTo(e.x + 10, e.y - 8); ctx.lineTo(px + 2, py - 8); ctx.stroke();
    ctx.restore();
    blit(ctx, sp, sp.c, px, py, flip);
  }
}

/** ground layer: phase-2 aura ring, intro label ring */
export function drawVillainGround(ctx: CanvasRenderingContext2D, e: S3Enemy): void {
  const v = vstate(e)!, def = VILLAINS[v.id], s = e.s3!;
  if (v.ghost) return;
  const pulse = 0.5 + 0.5 * Math.sin(s.t * 4);
  ringStroke(ctx, e.x, e.y + 4, e.r + 7 + pulse * 2, def.glow, v.phase === 2 ? 0.55 : 0.22, 1, v.phase === 2 ? undefined : [2, 4]);
}

export function bossInfo(e: S3Enemy): { name: string; hp: number; max: number; phase: number; intro: boolean } {
  const v = vstate(e)!;
  return { name: VILLAINS[v.id].name, hp: Math.max(0, e.hp), max: e.maxHp, phase: v.phase, intro: v.intro };
}
