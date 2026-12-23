/**
 * STAGE 2 — procedural pixel-art for 20 jutsu (+4 evolved), scrolls, pickups, breakables, orbs.
 * Standalone: own pixel buffer (`Px`), own tiny canvas cache. Output `JSpr` is structurally
 * identical to Stage 1's `Spr` {c,ax,ay,w,h,key}.
 *
 * Tier = visual form of a weapon level:
 *   0 → Lv1-3 base · 1 → Lv4-6 bright rim · 2 → Lv7 upgraded silhouette · 3 → Lv8 gold-rimmed apex
 */
import { specOf } from "./content/weapons20";

export type Tier = 0 | 1 | 2 | 3;
export interface JSpr { c: HTMLCanvasElement; ax: number; ay: number; w: number; h: number; key: string }

const TAU = Math.PI * 2;
const D = "#0b0d14", ST = "#c9d3dc", ST2 = "#7a8794", WH = "#ffffff", GOLD = "#ffd24a", RD = "#e0382c", CR = "#f4e9c8", WD = "#7a4a24";

// ─────────────────────────────────────────────── pixel buffer
export class Px {
  d: (string | null)[];
  constructor(readonly w: number, readonly h: number) { this.d = new Array(w * h).fill(null); }
  p(x: number, y: number, c: string) {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix >= 0 && iy >= 0 && ix < this.w && iy < this.h) this.d[iy * this.w + ix] = c;
    return this;
  }
  g(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.d[y * this.w + x]; }
  r(x: number, y: number, w: number, h: number, c: string) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this; }
  ell(cx: number, cy: number, rx: number, ry: number, c: string | null) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) { if (c) this.p(x, y, c); else if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = null; }
      }
    return this;
  }
  disc(cx: number, cy: number, rad: number, c: string) { return this.ell(cx, cy, rad, rad, c); }
  cut(cx: number, cy: number, rad: number) { return this.ell(cx, cy, rad, rad, null); }
  ring(cx: number, cy: number, rad: number, c: string, th = 1) {
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++)
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= rad && d > rad - th) this.p(x, y, c);
      }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    let x = Math.floor(x0), y = Math.floor(y0);
    const X = Math.floor(x1), Y = Math.floor(y1);
    const dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1;
    let e = dx + dy;
    for (let i = 0; i < 400; i++) {
      this.p(x, y, c);
      if (x === X && y === Y) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x += sx; }
      if (e2 <= dx) { e += dx; y += sy; }
    }
    return this;
  }
  poly(pts: number[][], c: string) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++)
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
        const px = x + 0.5, py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.p(x, y, c);
      }
    return this;
  }
  out(c: string) {
    const src = this.d.slice();
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (src[y * this.w + x]) continue;
        const n = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h ? null : src[yy * this.w + xx]);
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) this.d[y * this.w + x] = c;
      }
    return this;
  }
  bmp(rows: string[], ox: number, oy: number, c: string, c2?: string) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") this.p(ox + i, oy + j, c); else if (ch === "+" && c2) this.p(ox + i, oy + j, c2); }));
    return this;
  }
}

const rp = (pts: number[][], a: number, cx: number, cy: number, s = 1) =>
  pts.map(([x, y]) => [cx + (x * Math.cos(a) - y * Math.sin(a)) * s, cy + (x * Math.sin(a) + y * Math.cos(a)) * s]);

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ─────────────────────────────────────────────── weapon draw table
interface T { n: Tier; col: string; rim: string; f: number }
type Draw = (b: Px, t: T) => void;

const fumaBlades = (b: Px, t: T, c1: string, c2: string, hub: string) => {
  const cx = b.w / 2, cy = b.h / 2;
  const big = [[2.8, -1.6], [11.2, -4], [12.6, 1.6], [7.8, 0.2], [2.8, 2.4]];
  const n = t.n >= 2 ? 8 : 4;
  for (let k = 0; k < n; k++) {
    const a = (k * TAU) / n + (k % 2 ? 0.0 : 0), s = n === 8 && k % 2 ? 0.72 : 1;
    b.poly(rp(big, a, cx, cy, s), k % 2 && n === 8 ? c2 : c1);
    b.line(cx + Math.cos(a) * 4 * s, cy + Math.sin(a) * 4 * s, cx + Math.cos(a) * 10.5 * s, cy + Math.sin(a) * 10.5 * s, WH);
  }
  b.disc(cx, cy, 3.8, hub); b.disc(cx, cy, 2.7, c2); b.cut(cx, cy, 1.3);
};

const W: Record<string, Draw> = {
  j_kunai(b, t) {
    b.ring(3, 10, 2.4, ST2); b.r(5, 9, 4, 2, WD); b.r(5, 9, 4, 1, "#9a6a3a");
    const blade = t.n >= 2 ? [[9, 9], [11, 6.2], [17, 8.6], [20, 10], [17, 11.4], [11, 13.8], [9, 11]] : [[9, 9.2], [11, 7], [16, 9], [19, 10], [16, 11], [11, 13], [9, 10.8]];
    b.poly(blade, t.n >= 1 ? "#e6edf3" : ST); b.line(10, 10, 18, 10, WH); b.line(10, 9, 14, 9, "#eaf2f8");
    if (t.n >= 2) { b.r(6, 8, 3, 4, CR); b.p(7, 9, RD); b.p(7, 10, RD); b.p(8, 11, RD); }
  },
  j_shuriken(b, t) {
    const n = t.n >= 2 ? 6 : 4, pts: number[][] = [];
    for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, R = i % 2 ? 3.4 : 9.2; pts.push([10 + Math.cos(a) * R, 10 + Math.sin(a) * R]); }
    b.poly(pts, t.col); b.disc(10, 10, 3.6, "#e9f4ff"); b.cut(10, 10, 1.4);
    for (let i = 0; i < n; i++) { const a = (i * TAU) / n - Math.PI / 2; b.line(10 + Math.cos(a) * 4, 10 + Math.sin(a) * 4, 10 + Math.cos(a) * 8, 10 + Math.sin(a) * 8, WH); }
  },
  j_tag(b, t) {
    b.r(6, 3, 8, 14, CR); b.r(6, 3, 8, 1, WH); b.p(7, 17, CR); b.p(9, 17, CR); b.p(12, 17, CR); b.p(13, 16, CR);
    b.r(9, 6, 2, 8, RD); b.r(7, 8, 6, 1, RD); b.r(8, 12, 4, 1, RD); b.r(6, 5, 1, 10, "#d8cba0");
    b.p(10, 2, GOLD); b.p(11, 1, WH); if (t.f) { b.p(9, 1, "#ff7a2f"); b.p(12, 2, "#ffd25a"); }
    if (t.n >= 2) { b.r(3, 6, 3, 8, CR); b.r(4, 8, 1, 4, RD); b.r(14, 6, 3, 8, CR); b.r(15, 8, 1, 4, RD); }
  },
  j_senbon(b, t) {
    const ys = t.n >= 2 ? [7, 10, 13] : [10];
    ys.forEach((y, i) => { const o = i === 1 ? 0 : 2; b.line(2 + o, y, 17 + (i === 1 ? 1 : 0), y, "#cfe4d8"); b.p(18 + (i === 1 ? 1 : 0), y, WH); b.r(1 + o, y - 1, 2, 1, t.rim); b.r(1 + o, y + 1, 2, 1, t.rim); b.p(3 + o, y, t.rim); });
  },
  j_smoke(b, t) {
    b.disc(7, 12, 4.6, "#aab3b8"); b.disc(13, 12, 4.4, "#aab3b8"); b.disc(11, 11, 5.6, "#cfd6d9"); b.disc(10, 6.5, 4.6, "#e6ebed"); b.disc(9, 5.6, 1.7, WH);
    if (t.n >= 2) { b.disc(4, 8, 2.6, "#e6ebed"); b.disc(16, 7, 2.6, "#e6ebed"); }
  },
  j_fuma(b, t) { fumaBlades(b, t, t.col, t.n >= 1 ? "#bcd0ea" : "#a4b2c8", "#55627a"); },
  j_katon(b, t) {
    const o = t.f ? 2 : 0, R = t.n >= 2 ? 7 : 6;
    b.poly([[9, 10], [1, 5 + o], [6, 9], [0, 10], [6, 11], [1, 15 - o]], "#e2461f");
    b.poly([[9, 10], [3, 7 + o], [7, 9.6], [3, 10], [7, 10.4], [3, 13 - o]], "#ffb040");
    b.disc(13, 10, R, "#c93a16"); b.disc(13, 10, R - 1.4, "#ff7a2f"); b.disc(14, 10, R - 3, "#ffd25a"); b.disc(14.5, 10, R - 4.6, WH);
    if (t.n >= 2) { b.poly([[10, 4], [12, 0.5 + o], [14, 4]], "#ff7a2f"); b.poly([[10, 16], [12, 19.5 - o], [14, 16]], "#ff7a2f"); }
  },
  j_suiton(b, t) {
    const o = t.f ? 1 : 0;
    b.poly([[3, 6], [10, 5], [17, 8], [21.5, 10], [17, 12], [10, 15], [3, 14], [7, 10]], t.col);
    b.poly([[8, 7], [16, 9], [19, 10], [14, 10.4]], "#6fc8ff"); b.poly([[7, 12], [17, 11], [20, 11], [11, 14.5]], "#2a78d0");
    b.poly([[7, 5.4], [2, 0.5], [11, 4.6]], t.rim); b.poly([[7, 14.6], [2, 19.5], [11, 15.4]], t.rim);
    b.p(13, 8, WH); b.p(14, 8, D); b.p(19, 11, WH); b.p(17, 11, WH); b.line(3, 8 + o, 0, 6 + o, t.rim); b.line(3, 12 - o, 0, 14 - o, t.rim);
    if (t.n >= 2) { b.poly([[9, 4.5], [10, 1], [13, 5]], GOLD); b.disc(10, 10, 1.4, "#aef0ff"); }
  },
  j_futon(b, t) {
    b.disc(10, 10, 9, t.col); b.cut(5.4, 10, 8);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.g(x, y) && !b.g(x + 1, y)) b.p(x, y, "#eafff6");
    if (t.n >= 2) { b.line(12, 4, 17, 7, WH); b.line(12, 16, 17, 13, WH); }
  },
  j_doton(b, t) {
    const n = t.n >= 2 ? 5 : 3, hs = [9, 15, 11, 14, 8];
    b.r(1, 16, 18, 3, "#6b4a2a");
    for (let i = 0; i < n; i++) {
      const x = n === 3 ? 3 + i * 5.5 : 1.5 + i * 3.9, h = hs[i % 5] + (n === 3 ? 2 : 0), w = n === 3 ? 4 : 3;
      b.poly([[x, 17], [x + w / 2, 17 - h - 2], [x + w, 17]], t.col); b.poly([[x + w / 2, 17], [x + w / 2, 17 - h - 2], [x + w, 17]], "#8a6a3a");
    }
    b.line(2, 17, 18, 17, t.rim);
  },
  j_clones(b, t) {
    b.disc(10, 5, 3.4, "#f2c9a0"); b.r(6, 3, 8, 2, "#2a3a8a"); b.r(8, 3, 4, 2, t.rim);
    b.r(6, 9, 8, 6, t.col); b.r(4, 9, 2, 5, t.col); b.r(14, 9, 2, 5, t.col); b.r(6, 15, 3, 4, "#2a3a8a"); b.r(11, 15, 3, 4, "#2a3a8a"); b.r(9, 9, 2, 6, t.rim);
    b.p(9, 5, D); b.p(12, 5, D);
  },
  j_rasengan(b, t) {
    const R = t.n >= 2 ? 9 : 8.4;
    b.disc(10, 10, R, "#2a9ae0"); b.disc(10, 10, R - 1.6, t.col);
    for (let a = 0; a < 11; a += 0.2) { const r = a * 0.78; b.p(10 + Math.cos(a + t.f * 0.5) * r, 10 + Math.sin(a + t.f * 0.5) * r, WH); }
    b.disc(10, 10, 1.8, WH); if (t.n >= 2) b.ring(10, 10, 9.6, "#aef0ff");
  },
  j_chidori(b, t) {
    const n = t.n >= 2 ? 12 : 8, rnd = mulberry(7 + t.f);
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + t.f * 0.2, L = (t.n >= 2 ? 9.6 : 8.6) - (i % 2) * 2.4, m = 5 + rnd() * 2;
      const mx = 10 + Math.cos(a + 0.35) * m, my = 10 + Math.sin(a + 0.35) * m;
      b.line(10 + Math.cos(a) * 3, 10 + Math.sin(a) * 3, mx, my, t.rim); b.line(mx, my, 10 + Math.cos(a) * L, 10 + Math.sin(a) * L, i % 2 ? "#9fd6ff" : t.rim);
    }
    b.disc(10, 10, 4.6, "#9fd6ff"); b.disc(10, 10, 3.4, "#e9f6ff"); b.disc(10, 10, 1.8, WH);
  },
  j_spear(b, t) {
    const cy = b.h / 2, rnd = mulberry(3);
    b.r(3, cy - 1, 19, 2, "#4a4f5c"); b.line(3, cy - 1, 21, cy - 1, "#6a7080");
    b.poly([[21, cy - 3.2], [30, cy], [21, cy + 3.2]], "#aab3c2"); b.line(21, cy, 29, cy, WH);
    if (t.n >= 2) { b.poly([[14, cy - 1], [18, cy - 4.4], [20, cy - 1]], "#8a93a5"); b.poly([[14, cy + 1], [18, cy + 4.4], [20, cy + 1]], "#8a93a5"); }
    for (let i = 0; i < 16; i++) b.p(1 + rnd() * 26, cy - 3 + rnd() * 6, rnd() > 0.5 ? "#8a7a5c" : "#5a5040");
    b.r(1, cy - 1, 3, 2, t.rim);
  },
  j_amaterasu(b, t) {
    const o = t.f ? 1.2 : 0;
    b.poly([[10, 0.5 + o], [14, 6], [16.5, 11.5], [14.5, 17], [10, 19.5], [5.5, 17], [3.5, 11.5], [6.5, 7.5], [8, 3.5]], "#1a1226");
    b.poly([[10, 5 + o], [13, 10], [12, 15.5], [10, 17], [8, 15.5], [7, 10]], "#2e1a52");
    b.poly([[10, 9], [11.4, 12], [10, 15], [8.6, 12]], "#7a5cff");
    b.p(14, 4 + o, t.rim); b.p(5, 8, t.rim); b.p(16, 12, t.rim); b.p(10, 0, t.rim);
    if (t.n >= 2) { b.poly([[16, 10], [19, 6 + o], [17, 13]], "#1a1226"); b.poly([[4, 11], [1, 7 + o], [3, 14]], "#1a1226"); }
  },
  j_birds(b, t) {
    const o = t.f ? 3 : 0;
    b.poly([[6, 11], [0.5, 8.5], [1.5, 13.5]], "#d8cfae"); b.disc(10, 11.5, 4.8, CR); b.disc(15, 9, 3.2, CR); b.poly([[17.5, 8.3], [20, 9.6], [17.5, 10.8]], GOLD);
    b.poly([[8, 10], [4, 2.5 + o], [13, 8]], "#e6dcc0"); b.line(6, 8, 5, 4 + o, "#b8ab86"); b.p(15, 8, D); b.p(9, 13, "#d8a85a"); b.p(11, 14, "#d8a85a");
    if (t.n >= 2) { b.poly([[8, 13], [4, 19.5 - o], [13, 14]], "#e6dcc0"); b.p(12, 5.5, GOLD); b.p(13, 6, GOLD); }
  },
  j_samehada(b, t) {
    const cy = b.h / 2, big = t.n >= 2 ? 1.5 : 0;
    b.poly([[4, cy - 3.5 - big], [24, cy - 5.5 - big], [27, cy], [24, cy + 5.5 + big], [4, cy + 3.5 + big]], t.col);
    for (let y = 0; y < b.h; y++) for (let x = 4; x < 26; x++) if (b.g(x, y) && (x + y * 2) % 4 === 0) b.p(x, y, "#2c527f");
    for (let x = 5; x < 24; x += 3) b.p(x, Math.floor(cy - 5.4 - big + (x / 24) * 0.4), t.rim);
    b.line(5, cy - 3, 25, cy - 4, t.rim); b.r(0, cy - 2.5, 6, 5, CR); b.r(1, cy - 2.5, 1, 5, "#c8bb92"); b.r(3, cy - 2.5, 1, 5, "#c8bb92"); b.r(4, cy - 5, 1, 10, "#2a2a34");
    if (t.n >= 2) { b.poly([[10, cy - 5.5 - big], [13, cy - 9.2], [16, cy - 6]], t.rim); b.poly([[10, cy + 5.5 + big], [13, cy + 9.2], [16, cy + 6]], t.rim); }
  },
  j_rasenshuriken(b, t) {
    const cx = b.w / 2, cy = b.h / 2, n = t.n >= 2 ? 8 : 4;
    for (let k = 0; k < n; k++) b.poly(rp([[3, -1.2], [11.4, -3.2], [12.4, 1.6], [6, 0.6]], (k * TAU) / n, cx, cy, n === 8 && k % 2 ? 0.75 : 1), k % 2 ? t.col : "#d8f6ff");
    b.disc(cx, cy, 6, "#3aa8e8"); b.disc(cx, cy, 5, t.col);
    for (let a = 0; a < 8; a += 0.25) { const r = a * 0.6; b.p(cx + Math.cos(a + t.f) * r, cy + Math.sin(a + t.f) * r, WH); }
    b.disc(cx, cy, 1.6, WH);
  },
  j_kirin(b, t) {
    b.poly([[0, 1], [5, 3], [3, 7], [9, 8], [6, 11], [12, 11], [12, 8], [9, 7]], t.rim);
    b.line(0, 2, 5, 4, WH); b.line(4, 7, 8, 9, WH);
    b.poly([[10, 3.5], [16, 3], [21, 8], [23, 10], [17, 12.5], [12, 14], [9, 10]], t.col); b.poly([[12, 6], [19, 8], [21, 10], [14, 10]], WH);
    b.poly([[10, 3.4], [6, 0], [14, 2.6]], t.rim); b.poly([[11, 13.6], [8, 18], [15, 13]], t.rim);
    b.p(16, 7, D); b.p(17, 7, D); b.p(21, 11, WH); b.p(19, 12, WH);
    if (t.n >= 2) { b.line(14, 2, 18, 0, t.rim); b.line(16, 14, 19, 17, t.rim); }
  },
  j_susanoo(b, t) {
    b.poly([[2, 16], [15, 3], [22, 3.5], [23, 9], [7, 19]], t.col); b.poly([[6, 15], [16, 6], [21, 6.5], [20, 9], [8, 17]], "#e6c2ff");
    b.line(3, 16, 22, 4, t.rim); b.r(1, 14, 5, 3, "#5a2a8a"); b.r(0, 12, 2, 7, "#3a1a5a");
    for (let i = 0; i < 6; i++) b.p(8 + i * 2.2, 14 - i * 1.9 + (i % 2), "#ffffff");
    if (t.n >= 2) { b.poly([[13, 3], [17, -1 + 1], [18, 3]], t.col); b.poly([[22, 8], [25, 5], [24, 11]], t.rim); b.line(8, 18, 14, 14, t.rim); }
  },
  // generic crescents used by projectile "waves"
  j_wave_s(b, t) { b.disc(12, 12, 11, t.col); b.cut(6.5, 12, 9.8); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.g(x, y) && !b.g(x + 1, y)) b.p(x, y, WH); },
  j_wave_p(b, t) { b.disc(12, 12, 11, "#b56bff"); b.cut(6.5, 12, 9.8); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.g(x, y) && !b.g(x + 1, y)) b.p(x, y, t.n >= 3 ? GOLD : "#ffd0ff"); },
  j_suiton_seg(b, t) { b.disc(5, 5, 4.4, t.col); b.disc(5, 5, 3, "#6fc8ff"); b.p(4, 3, WH); },
  // evolved forms
  j_odama(b, t) { W.j_rasenshuriken(b, { ...t, n: 3 }); b.ring(b.w / 2, b.h / 2, b.w / 2 - 0.5, GOLD); },
  j_indra(b, t) {
    const cy = b.h / 2, rnd = mulberry(11 + t.f);
    b.line(0, cy, 22, cy, "#fff59a"); b.line(0, cy - 1, 22, cy - 1, WH); b.line(0, cy + 1, 22, cy + 1, "#ffe14a");
    b.poly([[20, cy - 5], [31, cy], [20, cy + 5], [23, cy]], t.col); b.poly([[22, cy - 2], [29, cy], [22, cy + 2]], WH);
    for (let i = 0; i < 7; i++) { const x = 2 + i * 3, d = rnd() > 0.5 ? -1 : 1; b.line(x, cy, x + 2, cy + d * (3 + rnd() * 3), "#9fd6ff"); }
  },
  j_majestic(b, t) {
    const cy = b.h / 2, o = t.f ? 2 : 0;
    for (const dy of [-5, 0, 5]) { b.poly([[14, cy + dy], [2, cy + dy - 4 + o], [8, cy + dy - 1], [0, cy + dy], [8, cy + dy + 1], [2, cy + dy + 4 - o]], "#e2461f"); }
    b.disc(18, cy, 8, "#c93a16"); b.disc(18, cy, 6.6, "#ff5a2f"); b.disc(19, cy, 4.6, "#ffd25a"); b.disc(19.5, cy, 2.6, WH); b.ring(18, cy, 8.6, GOLD);
  },
  j_kage(b, t) { fumaBlades(b, { ...t, n: 2 }, "#5a3fc0", "#9a7aff", "#1a1230"); b.ring(b.w / 2, b.h / 2, b.w / 2 - 0.5, "#d9c9ff"); },
};

// canvas sizes (default 20×20)
const SZ: Record<string, [number, number]> = {
  j_fuma: [26, 26], j_kage: [28, 28], j_spear: [32, 12], j_samehada: [28, 18], j_rasenshuriken: [26, 26], j_odama: [30, 30], j_wave_s: [24, 24], j_wave_p: [24, 24],
  j_indra: [34, 14], j_suiton: [24, 20], j_kirin: [24, 20], j_susanoo: [26, 22], j_majestic: [30, 20], j_suiton_seg: [10, 10], j_birds: [22, 20],
};

// ─────────────────────────────────────────────── misc (scrolls / pickups / breakables / orbs)
const EMB: Record<string, string[]> = {
  band: ["#######", "#.....#", "#.###.#", "#.###.#", "#.....#", "#######"],
  brace: ["##...##", "#######", "#######", "##...##"],
  sandals: ["####...", "#####..", "#####..", "#####.#", ".####.#", "...###."],
  vest: [".##.##.", "#######", "##.#.##", "##.#.##", "#######"],
  magnet: ["##...##", "##...##", "##...##", ".#####.", "..###.."],
  curse: ["..###..", ".#.#.#.", "#..#..#", "#.###.#", ".#...#.", "..###.."],
  wind: ["..####.", "#....#.", "..##.#.", "....#..", ".####..", "#......"],
  lightning: ["...##..", "..##...", ".####..", "..##...", ".##....", "##....."],
  oil: ["...#...", "..###..", ".#####.", "#######", "#######", ".#####."],
  shadow: ["..###..", ".##....", "##.....", "##.....", ".##....", "..###.."],
  area: ["#.....#", ".#...#.", "..###..", "..###..", ".#...#.", "#.....#"],
  amount: ["...#...", "...#...", "#######", "...#...", "...#..."],
  damage: ["...#...", "..###..", "#######", ".#####.", "..#.#..", ".#...#."],
  cooldown: [".#####.", "#..#..#", "#..#..#", "#..##.#", "#.....#", ".#####."],
};
const SC_COL: Record<string, string> = { band: "#5be3c9", brace: "#ffb13b", sandals: "#8fbf3a", vest: "#6fa8ff", magnet: "#c46bff", curse: "#ff4d5a", wind: "#8ff0c8", lightning: "#ffe14a", oil: "#ff7a2f", shadow: "#9a7aff" };
const ORB_COL = ["#5be3c9", "#8fbf3a", "#c46bff", "#ffd24a"];

function misc(key: string, f: number): Px {
  const [kind, id] = key.split(":");
  if (kind === "sc" || kind === "el") {
    const b = new Px(16, 16), c = SC_COL[id] ?? GOLD;
    b.r(2, 3, 12, 10, CR); b.r(2, 3, 12, 1, WH); b.r(1, 2, 2, 12, c); b.r(13, 2, 2, 12, c); b.r(1, 2, 2, 1, WH); b.r(13, 2, 2, 1, WH);
    b.bmp(EMB[id] ?? EMB.band, 4, 5, c === CR ? D : darken(c)); b.bmp(EMB[id] ?? EMB.band, 4, 4, c);
    if (kind === "el") { b.p(8, 1, WH); b.p(7, 0, c); b.p(9, 0, c); }
    return b.out(D);
  }
  if (kind === "lb") { const b = new Px(16, 16); b.r(1, 1, 14, 14, "#2a1c05"); b.ring(8, 8, 7.4, GOLD, 1); b.bmp(EMB[id] ?? EMB.area, 4, 5, GOLD); return b.out(D); }
  if (kind === "orb") {
    const t = +id, c = ORB_COL[t] ?? ORB_COL[0], r = 2.6 + t * 0.9, s = Math.ceil(r * 2 + 3), b = new Px(s, s), m = s / 2;
    b.disc(m, m, r + 0.8, f ? "#ffffff55" : "#ffffff22"); b.disc(m, m, r, c); b.disc(m - r * 0.25, m - r * 0.25, r * 0.55, WH); b.p(m + r * 0.4, m + r * 0.4, darken(c));
    if (t >= 2) { b.p(m, 0, WH); b.p(m, s - 1, WH); b.p(0, m, WH); b.p(s - 1, m, WH); }
    return b;
  }
  const b = new Px(kind === "bk" ? 22 : 16, kind === "bk" ? 26 : 16);
  switch (key) {
    case "it:ramen":
      b.poly([[2, 8], [14, 8], [12, 14.5], [4, 14.5]], "#d94a3a"); b.r(3, 14, 10, 1, "#8a2a1e"); b.r(1, 7, 14, 2, WH);
      b.r(3, 5, 10, 3, "#f4d77a"); b.p(4, 4, "#f4d77a"); b.p(7, 4, "#f4d77a"); b.p(11, 4, "#f4d77a"); b.disc(11, 6, 1.7, WH); b.p(11, 6, "#ff6b8a"); b.disc(6, 6.4, 1.8, WH); b.p(6, 6, "#ffb13b");
      b.line(12, 1, 15, 6, WD); b.line(14, 1, 15, 4, WD); b.p(5 + f, 2, "#ffffff99"); b.p(8 - f, 1, "#ffffff99"); b.p(9, 3, "#ffffff77");
      return b.out(D);
    case "it:onigiri":
      b.poly([[8, 1.5], [14.5, 13], [1.5, 13]], WH); b.poly([[8, 4], [12, 12], [4, 12]], "#eef3ee"); b.r(4, 9, 8, 4, "#14281c"); b.r(5, 9, 6, 1, "#23402c"); b.p(7, 5, "#d8e0d8"); b.p(9, 7, "#d8e0d8");
      return b.out(D);
    case "it:scroll": {
      b.r(2, 4, 12, 8, CR); b.r(1, 3, 3, 10, RD); b.r(12, 3, 3, 10, RD); b.r(1, 3, 3, 1, "#ff8a7a"); b.r(12, 3, 3, 1, "#ff8a7a");
      b.disc(8, 8, 2.6, f ? "#9ff7e6" : "#5be3c9"); b.cut(8, 8, 1); b.p(8, 2 - f, "#5be3c9"); b.p(5, 1, WH); b.p(11, 1 + f, WH);
      return b.out(D);
    }
    case "it:ryo": {
      const rx = [5.6, 3.8, 1.4, 3.8][f & 3];
      b.ell(8, 8, rx + 0.6, 5.9, "#b8860b"); b.ell(8, 8, rx, 5.2, GOLD); b.ell(8, 8, Math.max(0.5, rx - 1.4), 3.8, "#ffe98a");
      if (rx > 3) { b.r(7, 7, 2, 2, "#b8860b"); b.p(5, 5, WH); }
      return b.out(D);
    }
    case "it:bomb":
      b.r(1, 4, 14, 11, "#8a5a2b"); b.r(1, 4, 14, 2, "#b07a3c"); b.r(1, 13, 14, 2, "#5a3a1a"); b.line(3, 6, 12, 13, "#6b4423"); b.line(12, 6, 3, 13, "#6b4423");
      b.r(5, 1, 6, 6, CR); b.r(7, 2, 2, 4, RD); b.r(6, 3, 4, 1, RD); b.p(8, 0, f ? WH : GOLD); b.p(9, 0, "#ff7a2f");
      return b.out(D);
    case "it:hourglass":
      b.r(3, 0, 10, 2, "#5be3c9"); b.r(3, 14, 10, 2, "#5be3c9"); b.poly([[4, 2], [12, 2], [8.5, 8], [12, 14], [4, 14], [7.5, 8]], "#bfe9ff");
      b.poly([[5, 2.6], [11, 2.6], [8, 6.4]], f ? "#ffe98a" : GOLD); b.poly([[5.4, 13.4], [10.6, 13.4], [8, 10]], GOLD); b.p(8, 8 + f, GOLD); b.p(6, 3, WH);
      return b.out(D);
    case "bk:crate":
      b.r(1, 6, 20, 18, "#8a5a2b"); b.r(1, 6, 20, 2, "#b07a3c"); b.r(1, 22, 20, 2, "#5a3a1a"); b.r(3, 8, 2, 14, "#6b4423"); b.r(17, 8, 2, 14, "#6b4423");
      b.line(4, 8, 17, 21, "#6b4423"); b.line(17, 8, 4, 21, "#6b4423"); b.line(5, 8, 18, 21, "#5a3a1a"); b.p(3, 9, GOLD); b.p(18, 9, GOLD); b.p(3, 21, GOLD); b.p(18, 21, GOLD);
      return b.out(D);
    case "bk:dummy":
      b.r(10, 12, 2, 12, WD); b.r(5, 23, 12, 3, "#6b4a2a"); b.r(1, 9, 20, 2, WD); b.r(5, 7, 12, 12, "#d9b45a"); b.r(5, 12, 12, 1, "#8a6a2a"); b.r(5, 16, 12, 1, "#8a6a2a");
      b.disc(11, 4, 3.8, "#e8c878"); b.r(7, 3, 8, 1.4, "#c8302a"); b.disc(11, 13, 4.4, WH); b.disc(11, 13, 3.3, RD); b.disc(11, 13, 2, WH); b.disc(11, 13, 0.9, RD);
      return b.out(D);
    case "bk:barrel":
      b.ell(11, 5, 8, 3, "#8a1a16"); b.r(3, 5, 16, 18, "#c8302a"); b.r(2, 9, 18, 10, "#c8302a"); b.ell(11, 23, 8, 2.6, "#8a1a16"); b.r(3, 5, 3, 18, "#e0483f");
      b.r(2, 7, 18, 2, "#2a1a1a"); b.r(2, 20, 18, 2, "#2a1a1a"); b.r(2, 12, 18, 1, "#2a1a1a"); b.ell(11, 5, 7, 2.2, "#a8221c");
      b.poly([[11, 11], [15, 15.5], [11, 20], [7, 15.5]], GOLD); b.poly([[11, 13.5], [13, 16], [11, 18], [9, 16]], f ? WH : "#ff7a2f");
      return b.out(D);
  }
  return b;
}
// wooden log left behind by the Substitution Dash (20×12)
function logPx(): Px {
  const b = new Px(20, 12);
  b.r(3, 2, 14, 8, "#7a4a24"); b.r(3, 2, 14, 2, "#9a6a3a"); b.r(3, 8, 14, 2, "#4a2c14"); b.ell(3.5, 6, 3, 4.2, "#c89a5a"); b.ell(3.5, 6, 1.8, 2.8, "#a67a40"); b.ell(3.5, 6, 0.8, 1.2, "#7a4a24");
  b.ell(16.5, 6, 2.6, 4, "#5a3a1a"); b.line(7, 4, 13, 4, "#5a3a1a"); b.line(6, 7, 12, 7, "#5a3a1a"); b.p(10, 3, "#b0804a");
  return b.out(D);
}
function darken(h: string) {
  const [r, g, b] = rgba(h);
  return `rgb(${(r * 0.45) | 0},${(g * 0.45) | 0},${(b * 0.45) | 0})`;
}
// ─────────────────────────────────────────────── caches & public API
const px0 = new Map<string, Px>();
const sprites = new Map<string, JSpr>();
const icons = new Map<string, string>();

const FRAMES = (key: string) => (key.startsWith("it:ryo") ? 4 : 2);

/** Pure pixel buffer (no DOM) — handy for Node dumps/tests. */
export function pxFor(key: string, tier: Tier = 0, frame = 0): Px {
  const k = `${key}|${tier}|${frame}`;
  let p = px0.get(k);
  if (p) return p;
  if (key === "fx:log") p = logPx();
  else if (W[key]) {
    const sp = specOf(key);
    const [w, h] = SZ[key] ?? [20, 20];
    p = new Px(w, h);
    const t: T = { n: tier, col: sp?.color ?? (key === "j_wave_s" ? "#3b6ea5" : "#b56bff"), rim: tier >= 3 ? GOLD : sp?.rim ?? "#ffffff", f: frame & 1 };
    W[key](p, t);
    p.out(tier === 0 ? D : tier >= 3 ? GOLD : t.rim);
    if (tier >= 3) { p.p(2, 2, WH); }
  } else p = misc(key, frame % FRAMES(key));
  px0.set(k, p);
  return p;
}

function rotatePx(src: Px, ang: number): Px {
  const n = Math.ceil(Math.hypot(src.w, src.h)) + 1, out = new Px(n, n);
  const cx = src.w / 2, cy = src.h / 2, ca = Math.cos(ang), sa = Math.sin(ang);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - n / 2, dy = y + 0.5 - n / 2;
      const sx = Math.floor(dx * ca + dy * sa + cx), sy = Math.floor(-dx * sa + dy * ca + cy);
      const c = src.g(sx, sy);
      if (c) out.d[y * n + x] = c;
    }
  return out;
}

const hexCache = new Map<string, [number, number, number, number]>();
function rgba(c: string): [number, number, number, number] {
  let v = hexCache.get(c);
  if (v) return v;
  if (c.startsWith("#")) {
    let h = c.slice(1);
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255];
  } else {
    const m = c.match(/[\d.]+/g)?.map(Number) ?? [255, 255, 255, 1];
    v = [m[0], m[1], m[2], m[3] !== undefined && m.length > 3 ? Math.round(m[3] * 255) : 255];
  }
  hexCache.set(c, v);
  return v;
}

function toCanvas(p: Px): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = p.w; c.height = p.h;
  const ctx = c.getContext("2d")!, img = ctx.createImageData(p.w, p.h);
  p.d.forEach((col, i) => { if (!col) return; const [r, g, b, a] = rgba(col); img.data.set([r, g, b, a], i * 4); });
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Sprite for world drawing. `ang` rotates on the pixel grid (32 buckets). */
export function jutsuSprite(key: string, tier: Tier = 0, ang = 0, frame = 0): JSpr {
  const bucket = ((Math.round(ang / (TAU / 32)) % 32) + 32) % 32;
  const k = `${key}|${tier}|${frame}|${bucket}`;
  let s = sprites.get(k);
  if (s) return s;
  const base = pxFor(key, tier, frame);
  const p = bucket === 0 ? base : rotatePx(base, (bucket * TAU) / 32);
  s = { c: toCanvas(p), ax: p.w / 2, ay: p.h / 2, w: p.w, h: p.h, key: k };
  sprites.set(k, s);
  return s;
}

export const tierOfLevel = (lv: number, evo = false): Tier => (evo || lv >= 8 ? 3 : lv >= 7 ? 2 : lv >= 4 ? 1 : 0);

/** Data-URL icon (use with CSS `image-rendering: pixelated`). Keys: j_* | sc:* | el:* | lb:* | it:* | orb:n | bk:* */
export function jutsuIconURL(key: string, lv = 8): string {
  const k = `${key}|${lv}`;
  let u = icons.get(k);
  if (u) return u;
  const evo = !!specOf(key)?.evolved;
  const p = pxFor(key, W[key] ? tierOfLevel(lv, evo) : 0, 0);
  const side = Math.max(p.w, p.h) + 2, sq = new Px(side, side);
  const ox = Math.floor((side - p.w) / 2), oy = Math.floor((side - p.h) / 2);
  p.d.forEach((c, i) => { if (c) sq.p(ox + (i % p.w), oy + Math.floor(i / p.w), c); });
  u = toCanvas(sq).toDataURL();
  icons.set(k, u);
  return u;
}

// ─────────────────────────────────────────────── small canvas helpers (world space, 1 unit = 1 art pixel)
export function drawJ(ctx: CanvasRenderingContext2D, s: JSpr, x: number, y: number, sc = 1, alpha = 1) {
  ctx.imageSmoothingEnabled = false;
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(s.c, Math.round(x - s.ax * sc), Math.round(y - s.ay * sc), s.w * sc, s.h * sc);
  if (alpha < 1) ctx.globalAlpha = 1;
}

export function pxDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha = 1) {
  if (r < 0.5) return;
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  const X = Math.round(cx), Y = Math.round(cy), R = Math.round(r);
  for (let dy = -R; dy <= R; dy++) { const h = Math.floor(Math.sqrt(R * R - dy * dy + 0.5)); ctx.fillRect(X - h, Y + dy, h * 2 + 1, 1); }
  ctx.globalAlpha = 1;
}

export function pxRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha = 1, th = 1) {
  if (r < 1) return;
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  const X = Math.round(cx), Y = Math.round(cy), R = Math.round(r), ri = Math.max(0, R - th);
  for (let dy = -R; dy <= R; dy++) {
    const xo = Math.floor(Math.sqrt(R * R - dy * dy + 0.5));
    if (Math.abs(dy) > ri) ctx.fillRect(X - xo, Y + dy, xo * 2 + 1, 1);
    else { const xi = Math.floor(Math.sqrt(ri * ri - dy * dy + 0.5)); ctx.fillRect(X - xo, Y + dy, xo - xi + 1, 1); ctx.fillRect(X + xi, Y + dy, xo - xi + 1, 1); }
  }
  ctx.globalAlpha = 1;
}

export function pxLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, size = 1, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  let x = Math.round(x0), y = Math.round(y0);
  const X = Math.round(x1), Y = Math.round(y1), dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1;
  let e = dx + dy;
  const o = Math.floor(size / 2);
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(x - o, y - o, size, size);
    if (x === X && y === Y) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x += sx; }
    if (e2 <= dx) { e += dx; y += sy; }
  }
  ctx.globalAlpha = 1;
}
