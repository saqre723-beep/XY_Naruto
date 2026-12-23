/* STAGE 3 — stages6.ts · 6 playable stages: defs, cached offscreen tilemap floors, ambient particles, screen haze. */
import { StageId3, VillainId, ArchId, BASE_KIND, clamp, TAU } from "./host3";
import { VILLAINS, VILLAIN_BY_STAGE } from "./villains";
import { mkCanvas, hash2, fbm, rgb, mulberry, pxDisc } from "./draw3";

export interface Stage6 {
  id: StageId3; name: string; nameAr: string; subtitle: string; villain: VillainId;
  swatch: [string, string, string];
  palette: { floors: string[]; moss: string; dirt: string; leaf: string; tint: string; tree: string };
  bias: Partial<Record<ArchId, number>>;
  waveSeconds: number;
}

export const STAGES6: Stage6[] = [
  {
    id: "cedar", name: "Cedar Forest", nameAr: "غابة الأرز", subtitle: "Twilight emerald woods · roots & falling leaves", villain: "alchemist",
    swatch: ["#10211a", "#173826", "#2a2016"],
    palette: { floors: ["#0d1c16", "#10211a", "#13261d"], moss: "#173826", dirt: "#221d15", leaf: "#c98a2e", tint: "#0a2a1e", tree: "#050d0a" },
    bias: { swarmer: 1.3, beetle: 0.8 }, waveSeconds: 28,
  },
  {
    id: "mist_bridge", name: "Mist Bridge", nameAr: "جسر الضباب", subtitle: "Wet slate planks over a dark river", villain: "cleaver",
    swatch: ["#1d2833", "#27343f", "#06121b"],
    palette: { floors: ["#1d2833", "#222f3b", "#27343f"], moss: "#1a2b2c", dirt: "#0a1017", leaf: "#9fb6c8", tint: "#78a0c0", tree: "#06121b" },
    bias: { charger: 1.3, caster: 1.2 }, waveSeconds: 28,
  },
  {
    id: "red_canyon", name: "Red-Cloud Canyon", nameAr: "وادي السحب الحمراء", subtitle: "Dusk terracotta stone & drifting sand", villain: "bomber",
    swatch: ["#3b211c", "#4a2b22", "#8a5a3a"],
    palette: { floors: ["#35201b", "#3b211c", "#43261f"], moss: "#4a2b22", dirt: "#5a3a28", leaf: "#c98a55", tint: "#c85a28", tree: "#2a1512" },
    bias: { beetle: 1.6, shield: 1.1 }, waveSeconds: 28,
  },
  {
    id: "rain_village", name: "Hidden Rain Rooftops", nameAr: "أسطح المطر الخفية", subtitle: "Steel slate tiles, puddles & storm light", villain: "sovereign",
    swatch: ["#19212b", "#232e3a", "#101b29"],
    palette: { floors: ["#19212b", "#1e2833", "#232e3a"], moss: "#162330", dirt: "#0f151c", leaf: "#8fb0d0", tint: "#0a1428", tree: "#0c1219" },
    bias: { caster: 1.4, healer: 1.2 }, waveSeconds: 28,
  },
  {
    id: "end_valley", name: "Stormy Waterfall Valley", nameAr: "وادي الشلال العاصف", subtitle: "Wet cliff stone, foam & crimson haze", villain: "phantom",
    swatch: ["#121820", "#1a222c", "#7fa8c4"],
    palette: { floors: ["#121820", "#161d26", "#1a222c"], moss: "#10211f", dirt: "#0a0e13", leaf: "#ff6b7a", tint: "#6a0a1c", tree: "#080b10" },
    bias: { charger: 1.2, healer: 1.3 }, waveSeconds: 28,
  },
  {
    id: "war_moon", name: "Crimson Moon Battlefield", nameAr: "ساحة القمر القرمزي", subtitle: "Scorched cracked earth under a blood moon", villain: "warlord",
    swatch: ["#1a1211", "#5a1a14", "#2a2626"],
    palette: { floors: ["#150f0e", "#1a1211", "#1e1513"], moss: "#2a2626", dirt: "#080505", leaf: "#ff8a3a", tint: "#780a14", tree: "#0a0505" },
    bias: { shield: 1.3, charger: 1.2 }, waveSeconds: 28,
  },
];
export const STAGE_IDS = STAGES6.map((s) => s.id);
export const stageOf = (id: string): Stage6 => STAGES6.find((s) => s.id === id) || STAGES6[0];

/** Build a StageDef-compatible object (structurally what types.ts StageDef needs). */
export function toStageDef(s: Stage6, base?: Record<string, unknown>) {
  const v = VILLAINS[VILLAIN_BY_STAGE[s.id]];
  return {
    ...(base || {}),
    id: s.id, name: s.name, nameAr: s.nameAr, subtitle: s.subtitle, playable: true,
    arena: { w: 1120, h: 720 }, waveSeconds: s.waveSeconds,
    bossWave: 99999,                                   // Stage 3 owns bosses (milestones); Engine boss-wave never triggers
    boss: { name: v.name, nameAr: v.nameAr },
    palette: base && (base as { palette?: unknown }).palette ? (base as { palette: unknown }).palette : s.palette,
    spawn: () => [{ kind: BASE_KIND, w: 1 }],
  };
}
/** Replaces the contents of Stage 1's STAGES array in place with the 6 playable stages (keeps your cedar fields). */
export function applyStages3(list: unknown[]): void {
  const old = list as Record<string, unknown>[];
  const next = STAGES6.map((s) => toStageDef(s, old.find((o) => o && o.id === s.id)));
  old.splice(0, old.length, ...next);
}

/* ====================================================================== FLOORS */
type PxFn = (x: number, y: number, o: number[]) => void;
const mix = (o: number[], c: number[], t: number) => { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; };
const set = (o: number[], c: number[], k = 0) => { o[0] = c[0] + k; o[1] = c[1] + k; o[2] = c[2] + k; };
const pal = (...c: string[]) => c.map(rgb);
const VO = [0, 0, 0];
function vor(x: number, y: number, cell: number, seed: number): number[] {
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const fx = (gx + 0.15 + 0.7 * hash2(gx, gy, seed)) * cell, fy = (gy + 0.15 + 0.7 * hash2(gx, gy, seed + 1)) * cell;
      const d = Math.hypot(x - fx, y - fy);
      if (d < d1) { d2 = d1; d1 = d; id = gx * 7919 + gy; } else if (d < d2) d2 = d;
    }
  VO[0] = d1; VO[1] = d2; VO[2] = id;
  return VO;
}

const BD = 22; // decorative border band (px)

function pixelFn(id: StageId3, h: number): PxFn {
  switch (id) {
    case "cedar": {
      const A = pal("#0d1c16", "#10211a", "#13261d", "#0f1f18"), MOSS = rgb("#133021"), MOSS2 = rgb("#16392a"), DIRT = rgb("#221d15");
      return (x, y, o) => {
        set(o, A[(hash2(x >> 4, y >> 4, 1) * 4) | 0], hash2(x, y, 3) > 0.94 ? 6 : hash2(x, y, 3) < 0.05 ? -4 : 0);
        const m = fbm(x / 26, y / 26, 11);
        if (m > 0.64) mix(o, MOSS, 0.7);
        if (m > 0.74 && (x ^ y) & 1) mix(o, MOSS2, 0.55);
        if (Math.abs(fbm(x / 70, y / 70, 5) - 0.5) < 0.026) mix(o, DIRT, 0.9);
      };
    }
    case "mist_bridge": {
      const P = pal("#1d2833", "#222f3b", "#1a242e", "#27343f"), GAP = rgb("#0a1017"), WET = rgb("#3f5568");
      const W1 = rgb("#06121b"), W2 = rgb("#0b1d2a"), W3 = rgb("#123246");
      return (x, y, o) => {
        if (y < BD || y >= h - BD) {                                     // dark river
          set(o, W1);
          const rip = (x + y * 3 + ((y >> 3) * 17)) % 29;
          if (rip < 2) mix(o, W3, 0.8); else if (rip < 5 && hash2(x >> 2, y, 4) > 0.5) mix(o, W2, 0.9);
          return;
        }
        const yy = y - BD, row = Math.floor(yy / 10), v = yy % 10;
        const off = hash2(row, 0, 4) * 90, sx = x + off, idx = Math.floor(sx / 84), u = sx - idx * 84;
        set(o, P[(hash2(idx, row, 5) * 4) | 0], v < 2 ? 3 : 0);
        if (v === 9) set(o, GAP); else if (u < 1) set(o, GAP);
        else if (hash2(x >> 3, y, 6) > 0.93) mix(o, WET, 0.18);
        if (hash2(x, y, 7) > 0.988) mix(o, WET, 0.55);
      };
    }
    case "red_canyon": {
      const S = pal("#35201b", "#3b211c", "#43261f", "#3f2620"), CRK = rgb("#1c0e0c"), SAND = rgb("#7a4e32");
      return (x, y, o) => {
        const q = vor(x, y, 40, 21), gap = q[1] - q[0];
        set(o, S[(hash2(q[2], 0, 22) * 4) | 0], hash2(x, y, 23) > 0.9 ? 3 : 0);
        if (gap < 2.3) set(o, CRK);
        else if (gap < 4 && (x + y) % 2 === 0) { o[0] += 5; o[1] += 3; o[2] += 2; }
        if (hash2(x, y, 9) > 0.976) mix(o, SAND, 0.55);
        const dune = fbm(x / 50, y / 40, 31);
        if (dune > 0.66 && (x + y) % 3 === 0) mix(o, SAND, 0.18);
      };
    }
    case "rain_village": {
      const T = pal("#19212b", "#1e2833", "#232e3a", "#1b2530"), DK = rgb("#0f151c"), HI = rgb("#2f3d4d"), PU = rgb("#101b29"), PH = rgb("#2c4259");
      return (x, y, o) => {
        const row = y >> 3, v = y & 7, sx = x + (row & 1) * 6, idx = Math.floor(sx / 12), u = sx - idx * 12;
        set(o, T[(hash2(idx, row, 41) * 4) | 0], v < 2 ? 3 : v > 5 ? -3 : 0);
        if (v === 7 || u === 0) set(o, DK);
        else if (v === 0 && u > 1) mix(o, HI, 0.35);
        if (hash2(x, y, 43) > 0.99) mix(o, HI, 0.4);
        const pd = fbm(x / 38, y / 24, 9);
        if (pd > 0.69) { set(o, PU); if (hash2(x >> 2, y >> 1, 12) > 0.93 && pd > 0.72) mix(o, PH, 0.7); }
      };
    }
    case "end_valley": {
      const C = pal("#121820", "#161d26", "#1a222c", "#141b24"), EDGE = rgb("#0a0e13"), WETC = rgb("#27384a"), MS = rgb("#10211f");
      const FALL = rgb("#1b3346"), FOAM = rgb("#9fc4de"), FALL2 = rgb("#7fa8c4");
      return (x, y, o) => {
        if (y < 56) {                                                       // waterfall curtain
          set(o, FALL);
          const col = (x * 13 + ((x >> 2) * 7)) % 11, streak = hash2(x >> 1, (y + ((x >> 1) * 5)) >> 3, 51);
          if (col < 2 || streak > 0.82) mix(o, FALL2, 0.35 + 0.35 * hash2(x, y >> 2, 52));
          if (y > 50) mix(o, FOAM, 0.4 + 0.5 * hash2(x, y, 53));
          return;
        }
        if (y < 66) { set(o, FALL); mix(o, FOAM, hash2(x >> 1, y, 54) > 0.45 ? 0.75 : 0.25); return; }   // foam line
        const q = vor(x, y, 17, 55), gap = q[1] - q[0];
        set(o, C[(hash2(q[2], 0, 56) * 4) | 0]);
        if (gap < 1.6) set(o, EDGE);
        else if (gap < 3 && (x + y) % 2 === 0) { o[0] += 4; o[1] += 5; o[2] += 6; }
        if (hash2(x, y, 57) > 0.985) mix(o, WETC, 0.7);
        if (fbm(x / 30, y / 30, 58) > 0.66) mix(o, MS, 0.8);
      };
    }
    default: { // war_moon
      const E = pal("#150f0e", "#1a1211", "#1e1513", "#171010"), CR = rgb("#080505"), LAVA = rgb("#5a1a14"), ASH = rgb("#2a2626");
      return (x, y, o) => {
        const q = vor(x, y, 38, 61), gap = q[1] - q[0];
        set(o, E[(hash2(q[2], 0, 62) * 4) | 0], hash2(x, y, 63) > 0.93 ? 4 : 0);
        const ash = fbm(x / 34, y / 34, 64);
        if (ash > 0.64) mix(o, ASH, (x ^ y) & 1 ? 0.5 : 0.25);
        if (gap < 2) { set(o, CR); }
        else if (gap < 3.1 && hash2(q[2], 1, 65) < 0.34) set(o, LAVA);
      };
    }
  }
}

function details(id: StageId3, x: CanvasRenderingContext2D, w: number, h: number): void {
  const rng = mulberry(id.length * 7919 + 13), area = (w * h) / (1120 * 720);
  const N = (n: number) => Math.max(2, Math.round(n * area));
  const R = (a: number, b: number) => a + rng() * (b - a);
  const rect = (px: number, py: number, rw: number, rh: number, c: string, a = 1) => { x.globalAlpha = a; x.fillStyle = c; x.fillRect(Math.round(px), Math.round(py), rw, rh); x.globalAlpha = 1; };
  const blob = (cx: number, cy: number, r: number, c: string, a = 1) => { x.globalAlpha = a; pxDisc(x, cx, cy, r, c); x.globalAlpha = 1; };
  const edgePts = (n: number, f: (px: number, py: number, side: number) => void) => {
    for (let i = 0; i < n; i++) {
      const side = (rng() * 4) | 0;
      f(side < 2 ? R(0, w) : side === 2 ? R(0, BD * 0.6) : R(w - BD * 0.6, w), side === 0 ? R(0, BD * 0.6) : side === 1 ? R(h - BD * 0.6, h) : R(0, h), side);
    }
  };
  switch (id) {
    case "cedar": {
      for (let i = 0; i < N(34); i++) {                                     // roots (random walks)
        let px = R(0, w), py = rng() < 0.5 ? R(0, 60) : R(h - 60, h), a = R(0, TAU);
        for (let k = 0; k < R(30, 90); k++) {
          a += R(-0.35, 0.35); px += Math.cos(a) * 1.6; py += Math.sin(a) * 1.6;
          rect(px, py, 2, 2, "#2a2016"); rect(px, py - 1, 2, 1, "#3a2c1c", 0.8);
        }
      }
      for (let i = 0; i < N(260); i++) rect(R(0, w), R(0, h), 2, 1, rng() < 0.6 ? "#c98a2e" : "#6aa87a", 0.28);
      for (let i = 0; i < N(120); i++) { const gx = R(0, w), gy = R(0, h); rect(gx, gy, 1, 3, "#1f4a33"); rect(gx + 2, gy + 1, 1, 2, "#1c4430"); rect(gx - 2, gy + 1, 1, 2, "#245a3c"); }
      for (let i = 0; i < N(30); i++) { const sx = R(0, w), sy = R(0, h); blob(sx, sy, 2.4, "#26322d"); rect(sx - 1, sy - 2, 2, 1, "#3a4a42"); }
      for (let i = 0; i < N(20); i++) { const mx = R(0, w), my = R(0, h); rect(mx, my, 1, 3, "#cfc6a8", 0.7); rect(mx - 1, my - 1, 3, 2, "#2f8c7a", 0.9); rect(mx, my - 1, 1, 1, "#7ff3d8"); }
      edgePts(N(120), (px, py) => { const r = R(8, 17); blob(px, py, r, "#050d0a"); blob(px - 1, py - 2, r - 2, "#08150f"); if (rng() < 0.35) blob(px - 2, py - 4, r * 0.4, "#0f2a1c"); });
      break;
    }
    case "mist_bridge": {
      for (let i = 0; i < N(70); i++) { const nx = R(0, w), ny = BD + R(0, h - BD * 2); rect(nx, ny, 1, 1, "#05090e"); rect(nx + 1, ny, 1, 1, "#43596b", 0.6); }
      for (let i = 0; i < N(16); i++) { const px = R(8, w - 8), py = BD + R(8, h - BD * 2 - 8), rw = R(12, 26); x.globalAlpha = 0.75; x.fillStyle = "#0d1822"; x.beginPath(); x.ellipse(px, py, rw, rw * 0.38, 0, 0, TAU); x.fill(); x.globalAlpha = 0.5; x.fillStyle = "#35506a"; x.fillRect(Math.round(px - rw * 0.5), Math.round(py - 2), Math.round(rw * 0.7), 1); x.globalAlpha = 1; }
      for (const yy of [BD - 3, h - BD]) {                                  // railings
        rect(0, yy, w, 3, "#2a3744"); rect(0, yy, w, 1, "#43566a");
        for (let px = 6; px < w; px += 48) { rect(px, yy - 5, 5, 11, "#1d2833"); rect(px, yy - 5, 5, 2, "#43566a"); rect(px + 4, yy - 3, 1, 9, "#0b1118"); }
      }
      for (let i = 0; i < N(10); i++) rect(R(0, w), R(0, BD - 6), R(10, 30), 1, "#1a3a52", 0.8);
      break;
    }
    case "red_canyon": {
      for (let i = 0; i < N(26); i++) { const px = R(0, w), py = R(0, h); x.globalAlpha = 0.18; x.fillStyle = "#6a4430"; x.beginPath(); x.ellipse(px, py, R(14, 36), R(5, 11), R(-0.2, 0.2), 0, TAU); x.fill(); x.globalAlpha = 1; }
      for (let i = 0; i < N(50); i++) { const sx = R(0, w), sy = R(0, h); blob(sx, sy, 1.8, "#2a1512"); rect(sx - 1, sy - 2, 2, 1, "#6b3a28"); }
      for (let i = 0; i < N(30); i++) { const gx = R(0, w), gy = R(0, h); rect(gx, gy, 1, 3, "#7a5a2a", 0.8); rect(gx + 1, gy + 1, 1, 2, "#8a6a34", 0.7); }
      edgePts(N(60), (px, py, side) => {                                    // pillars / rock
        const pw = R(10, 22), ph = R(16, 34);
        const bx = Math.round(px), by = Math.round(side === 1 ? py - ph + BD * 0.5 : py);
        rect(bx, by, pw, ph, "#2a1512"); rect(bx, by, 3, ph, "#4a2418"); rect(bx + pw - 3, by, 3, ph, "#190b09"); rect(bx, by, pw, 2, "#6b3a28");
        for (let k = 0; k < 3; k++) rect(bx + 2, by + 5 + k * 8, pw - 4, 1, "#1c0e0c");
      });
      break;
    }
    case "rain_village": {
      for (let i = 0; i < N(14); i++) {                                     // vents / chimneys
        const px = R(10, w - 20), py = R(10, h - 20);
        rect(px, py, 10, 8, "#0c1219"); rect(px, py, 10, 2, "#2f3d4d"); rect(px + 2, py + 2, 6, 5, "#05080c"); rect(px + 1, py + 8, 10, 1, "#05080c", 0.7);
      }
      for (let i = 0; i < N(22); i++) { const px = R(0, w), py = R(0, h); rect(px, py, R(6, 16), 1, "#3a5370", 0.7); rect(px + 2, py + 2, R(3, 8), 1, "#2c4259", 0.6); }
      rect(0, 0, w, 5, "#0c1219"); rect(0, 5, w, 1, "#3a4a5c"); rect(0, h - 5, w, 5, "#0c1219"); rect(0, h - 6, w, 1, "#3a4a5c");
      rect(0, 0, 5, h, "#0c1219"); rect(5, 0, 1, h, "#3a4a5c"); rect(w - 5, 0, 5, h, "#0c1219"); rect(w - 6, 0, 1, h, "#3a4a5c");
      for (let i = 0; i < N(26); i++) rect(R(8, w - 8), R(8, h - 8), 1, 2, "#8fb0d0", 0.25);
      break;
    }
    case "end_valley": {
      for (let i = 0; i < N(26); i++) { const bx = R(0, w), by = R(70, h); blob(bx, by, R(4, 8), "#0d1219"); blob(bx - 1, by - 2, R(2, 4), "#1f2a38"); }
      for (let i = 0; i < N(120); i++) rect(R(0, w), R(70, h), 1, R(1, 3), "#27384a", 0.7);
      for (let i = 0; i < N(70); i++) rect(R(0, w), R(52, 70), R(1, 3), 1, "#e8f4ff", 0.5);
      x.globalAlpha = 1;
      const g = x.createLinearGradient(0, h * 0.4, 0, h); g.addColorStop(0, "rgba(120,10,30,0)"); g.addColorStop(1, "rgba(130,10,32,0.16)");
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      edgePts(N(40), (px, py) => { blob(px, py, R(7, 14), "#080b10"); blob(px - 1, py - 2, R(3, 6), "#141b25"); });
      break;
    }
    default: { // war_moon
      for (let i = 0; i < N(30); i++) { const sx = R(10, w - 10), sy = R(10, h - 20), hh = R(14, 26); rect(sx, sy, 1, hh, "#3a2a22"); rect(sx - 1, sy, 3, 3, "#8a2a2a"); rect(sx - 1, sy - 1, 3, 1, "#c9d1da", 0.6); if (rng() < 0.5) rect(sx + 1, sy + 4, 6, 4, "#5a1218", 0.8); }
      for (let i = 0; i < N(90); i++) rect(R(0, w), R(0, h), 2, 1, "#4a0e12", 0.5);
      for (let i = 0; i < N(34); i++) { const bx = R(0, w), by = R(0, h); blob(bx, by, 2, "#d9cdb0"); rect(bx - 2, by + 1, 5, 1, "#b8ac90"); rect(bx - 1, by - 1, 1, 1, "#0b0d14"); rect(bx + 1, by - 1, 1, 1, "#0b0d14"); }
      for (let i = 0; i < N(40); i++) { const rx = R(0, w), ry = R(0, h); blob(rx, ry, R(2, 4), "#0c0807"); rect(rx - 1, ry - 2, 2, 1, "#3a2a24"); }
      x.globalAlpha = 1; x.fillStyle = "rgba(120,10,20,0.1)"; x.fillRect(0, 0, w, h);
      edgePts(N(40), (px, py) => { blob(px, py, R(6, 12), "#0a0505"); blob(px - 1, py - 2, R(2, 5), "#241512"); });
      break;
    }
  }
  // universal soft edge vignette (arena border readability, low contrast)
  const e = 26;
  for (let side = 0; side < 4; side++) {
    const g = side < 2 ? x.createLinearGradient(0, side ? h : 0, 0, side ? h - e : e) : x.createLinearGradient(side === 2 ? 0 : w, 0, side === 2 ? e : w - e, 0);
    g.addColorStop(0, "rgba(0,0,0,0.42)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
}

const FLOORS = new Map<string, HTMLCanvasElement>();
/** Cached offscreen tilemap floor. 1 canvas px = 1 art px. */
export function buildFloor(id: StageId3, w = 1120, h = 720): HTMLCanvasElement {
  const key = `${id}|${w}|${h}`;
  const hit = FLOORS.get(key);
  if (hit) return hit;
  const c = mkCanvas(w, h), x = c.getContext("2d")!;
  const img = x.createImageData(w, h), d = img.data, o = [0, 0, 0], fn = pixelFn(id, h);
  let i = 0;
  for (let y = 0; y < h; y++)
    for (let px = 0; px < w; px++) {
      fn(px, y, o);
      d[i++] = o[0] < 0 ? 0 : o[0] > 255 ? 255 : o[0] | 0; d[i++] = o[1] < 0 ? 0 : o[1] > 255 ? 255 : o[1] | 0; d[i++] = o[2] < 0 ? 0 : o[2] > 255 ? 255 : o[2] | 0; d[i++] = 255;
    }
  x.putImageData(img, 0, 0);
  details(id, x, w, h);
  FLOORS.set(key, c);
  return c;
}
/** Small crop for the stage-select cards. */
export function paintSwatch(canvas: HTMLCanvasElement, id: StageId3): void {
  const w = canvas.width, h = canvas.height;
  const f = buildFloor(id, w, h);
  const x = canvas.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  x.drawImage(f, 0, 0);
}
export function clearFloors(): void { FLOORS.clear(); }

/* ====================================================================== AMBIENT */
interface Mote { x: number; y: number; vx: number; vy: number; ph: number; s: number; k: number }

export class Ambient {
  id: StageId3;
  motes: Mote[] = [];
  t = 0;
  flash = 0; nextFlash = 5;
  w = 0; h = 0;
  constructor(id: StageId3) { this.id = id; }

  private spawn(m: Mote | null, vw: number, vh: number, init: boolean): Mote {
    const r = Math.random, id = this.id;
    const o: Mote = m || { x: 0, y: 0, vx: 0, vy: 0, ph: r() * TAU, s: 1, k: 0 };
    o.x = r() * vw; o.y = r() * vh; o.ph = r() * TAU; o.s = 1;
    if (!init) { if (id === "rain_village" || id === "end_valley") o.y = -6; else if (id === "war_moon") { o.y = vh + 4; } else if (id === "red_canyon") { o.x = -6; } else o.x = -6; }
    switch (id) {
      case "cedar": o.k = r() < 0.6 ? 0 : 1; o.vx = 7 + r() * 8; o.vy = 5 + r() * 7; if (o.k === 1) { o.vx = 0; o.vy = 0; } break;
      case "mist_bridge": o.k = 0; o.vx = 5 + r() * 8; o.vy = 0; o.s = 0.7 + r() * 0.8; break;
      case "red_canyon": o.k = 0; o.vx = 45 + r() * 40; o.vy = 2 + r() * 4; break;
      case "rain_village": o.k = 0; o.vx = -34; o.vy = 170 + r() * 60; break;
      case "end_valley": o.k = r() < 0.7 ? 0 : 1; o.vx = -14; o.vy = o.k ? 14 : 95 + r() * 30; break;
      default: o.k = r() < 0.45 ? 1 : 0; o.vx = -4 + r() * 8; o.vy = o.k ? 8 + r() * 6 : -(14 + r() * 16); break;
    }
    return o;
  }
  private fit(vw: number, vh: number) {
    const want = Math.round(clamp((vw * vh) / (this.id === "mist_bridge" ? 5200 : 2400), 14, this.id === "mist_bridge" ? 26 : 64));
    if (this.motes.length !== want || vw !== this.w || vh !== this.h) {
      this.w = vw; this.h = vh;
      while (this.motes.length < want) this.motes.push(this.spawn(null, vw, vh, true));
      this.motes.length = want;
    }
  }
  update(dt: number, vw: number, vh: number): void {
    this.t += dt;
    this.fit(vw, vh);
    for (const m of this.motes) {
      m.x += (m.vx + (this.id === "cedar" && m.k === 0 ? Math.sin(this.t * 1.3 + m.ph) * 7 : 0)) * dt;
      m.y += (m.vy + (this.id === "war_moon" && m.k === 0 ? 0 : 0)) * dt;
      if (this.id === "cedar" && m.k === 1) { m.x += Math.sin(this.t * 0.9 + m.ph) * 4 * dt; m.y += Math.cos(this.t * 0.7 + m.ph) * 3 * dt; }
      const pad = this.id === "mist_bridge" ? 120 : 8;
      if (m.x > vw + pad || m.y > vh + pad || m.x < -pad || m.y < -pad) this.spawn(m, vw, vh, false);
    }
    if (this.id === "rain_village" || this.id === "end_valley") {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) { this.flash = 1; this.nextFlash = this.id === "rain_village" ? 7 + Math.random() * 8 : 14 + Math.random() * 14; }
    }
    this.flash = Math.max(0, this.flash - dt * 2.4);
  }
  /** world-space, above entities, subtle */
  drawWorld(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    ctx.save();
    const id = this.id, t = this.t;
    for (const m of this.motes) {
      const x = Math.round(cx + m.x), y = Math.round(cy + m.y);
      switch (id) {
        case "cedar":
          if (m.k === 0) { ctx.globalAlpha = 0.55; ctx.fillStyle = ((m.ph * 10) | 0) & 1 ? "#c98a2e" : "#6aa87a"; ctx.fillRect(x, y, 2, ((t * 3 + m.ph) | 0) & 1 ? 1 : 2); }
          else { const b = 0.5 + 0.5 * Math.sin(t * 2.2 + m.ph); ctx.globalAlpha = 0.1 * b; ctx.fillStyle = "#9bffd8"; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.globalAlpha = 0.25 + 0.6 * b; ctx.fillRect(x, y, 1, 1); }
          break;
        case "mist_bridge": {
          const wd = Math.round(70 * m.s), a = 0.045 + 0.02 * Math.sin(t * 0.4 + m.ph);
          ctx.globalAlpha = a; ctx.fillStyle = "#a9c0d4";
          ctx.fillRect(x, y, wd, 5); ctx.fillRect(x + 10, y - 3, wd - 22, 3); ctx.fillRect(x + 6, y + 5, wd - 14, 3);
          break;
        }
        case "red_canyon": ctx.globalAlpha = 0.34; ctx.fillStyle = m.ph > 3 ? "#d29a62" : "#a8683e"; ctx.fillRect(x, y, m.ph > 4.6 ? 3 : 2, 1); break;
        case "rain_village": ctx.globalAlpha = 0.34; ctx.fillStyle = "#8fb0d0"; ctx.fillRect(x, y, 1, 3); ctx.fillRect(x - 1, y + 3, 1, 2); break;
        case "end_valley":
          if (m.k === 0) { ctx.globalAlpha = 0.24; ctx.fillStyle = "#9cc3e0"; ctx.fillRect(x, y, 1, 3); }
          else { ctx.globalAlpha = 0.3; ctx.fillStyle = "#ff6b7a"; ctx.fillRect(x, y, 1, 1); }
          break;
        default:
          if (m.k === 0) { const f = 0.45 + 0.4 * Math.sin(t * 5 + m.ph); ctx.globalAlpha = f; ctx.fillStyle = f > 0.7 ? "#ffd28a" : "#ff8a3a"; ctx.fillRect(x, y, 1, 1); }
          else { ctx.globalAlpha = 0.3; ctx.fillStyle = "#8a8484"; ctx.fillRect(x, y, 2, 1); }
      }
    }
    ctx.restore();
  }
  /** screen-space (device px): stage haze, vignette, lightning, blood-moon eclipse */
  drawScreen(ctx: CanvasRenderingContext2D, vw: number, vh: number, eclipse: number): void {
    const id = this.id;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const tint: Record<StageId3, string> = {
      cedar: "rgba(6,40,28,0.07)", mist_bridge: "rgba(110,150,185,0.06)", red_canyon: "rgba(200,90,40,0.06)",
      rain_village: "rgba(8,18,40,0.12)", end_valley: "rgba(150,18,40,0.07)", war_moon: "rgba(120,10,20,0.1)",
    };
    ctx.fillStyle = tint[id]; ctx.fillRect(0, 0, vw, vh);
    const g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${0.34 + 0.3 * eclipse})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
    if (eclipse > 0.01) { ctx.fillStyle = `rgba(120,0,20,${0.13 * eclipse})`; ctx.fillRect(0, 0, vw, vh); }
    if (this.flash > 0.01) {
      const f = this.flash, a = (f > 0.6 ? 0.2 : f > 0.4 ? 0.04 : 0.14) * f;
      ctx.fillStyle = `rgba(190,215,255,${a})`; ctx.fillRect(0, 0, vw, vh);
    }
    ctx.restore();
  }
}
