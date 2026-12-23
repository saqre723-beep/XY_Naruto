// Procedural pixel-art rendering engine. Every sprite is built from a PixBuf (a grid of
// colour cells), outlined with a 1px dark border and cached on an offscreen canvas.
// Nothing here uses smoothing/AA: all drawing is integer-aligned.
import type { HeroLook, StageDef } from "./types";
if (key.startsWith("j_")) return jutsuIconURL(key, 8);
type Col = string | null;

/* ------------------------------------------------------------------ */
/* colour parsing + PixBuf                                              */
/* ------------------------------------------------------------------ */
const colCache = new Map<string, [number, number, number, number]>();
function parseColor(c: string): [number, number, number, number] {
  let v = colCache.get(c);
  if (v) return v;
  let h = c.replace("#", "");
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  const n = parseInt(h.slice(0, 6), 16) || 0;
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) : 255;
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
  colCache.set(c, v);
  return v;
}

export class PixBuf {
  w: number;
  h: number;
  d: Col[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.d = new Array<Col>(w * h).fill(null);
  }
  set(x: number, y: number, c: Col): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  }
  get(x: number, y: number): Col {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.d[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: Col): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  disc(cx: number, cy: number, r: number, c: Col): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Col): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 400; i++) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  outline(c: string): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.d[y * this.w + x]) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
      }
    }
    for (const i of add) this.d[i] = c;
  }
  flipX(): PixBuf {
    const o = new PixBuf(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.d[y * this.w + (this.w - 1 - x)] = this.d[y * this.w + x];
    return o;
  }
  toCanvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext("2d")!;
    const img = g.createImageData(this.w, this.h);
    for (let i = 0; i < this.d.length; i++) {
      const col = this.d[i];
      if (!col) continue;
      const [r, gg, b, a] = parseColor(col);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = a;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
}

/* ------------------------------------------------------------------ */
/* sprite wrapper, tint cache                                           */
/* ------------------------------------------------------------------ */
export interface Spr {
  c: HTMLCanvasElement;
  ax: number;
  ay: number;
  w: number;
  h: number;
  key: string;
}

export function mkSpr(b: PixBuf, ax: number, ay: number, key: string): Spr {
  return { c: b.toCanvas(), ax, ay, w: b.w, h: b.h, key };
}

export function drawSpr(ctx: CanvasRenderingContext2D, s: Spr, x: number, y: number): void {
  ctx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay));
}

const tintCache = new Map<string, Spr>();
export function tinted(s: Spr, color: string, alpha = 1): Spr {
  const k = `${s.key}|${color}|${alpha}`;
  let t = tintCache.get(k);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const g = c.getContext("2d")!;
  g.drawImage(s.c, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(0, 0, s.w, s.h);
  t = { ...s, c, key: k };
  if (tintCache.size > 900) tintCache.clear();
  tintCache.set(k, t);
  return t;
}

/* ------------------------------------------------------------------ */
/* RNG                                                                  */
/* ------------------------------------------------------------------ */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* HERO SPRITES                                                         */
/* ------------------------------------------------------------------ */
const OUT = "#0b0d14";
const heroCache = new Map<string, Spr>();

function buildHero(L: HeroLook, frame: number, crit: boolean): PixBuf {
  const b = new PixBuf(20, 24);
  const OX = 2;
  const OY = 3;
  const P = (x: number, y: number, c: Col) => b.set(x + OX, y + OY, c);
  const R = (x: number, y: number, w: number, h: number, c: Col) => b.rect(x + OX, y + OY, w, h, c);
  const step = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const dy = frame === 1 || frame === 3 ? 1 : 0;
  const flick = frame % 2;

  /* --- back items (behind body) --- */
  if (L.back === "jar") {
    const c = L.backColor ?? "#b4783a";
    R(11, 4 + dy, 3, 2, "#7a4a1e");
    P(12, 3 + dy, "#d8c8a0");
    R(10, 6 + dy, 6, 9, c);
    R(11, 7 + dy, 1, 5, "#e6b46a");
    R(15, 7 + dy, 1, 7, "#7a4a1e");
    R(10, 10 + dy, 6, 1, "#5a3a1a");
  } else if (L.back === "scroll") {
    const c = L.backColor ?? "#e8d8a8";
    R(11, 1 + dy, 4, 16, c);
    R(14, 2 + dy, 1, 14, "#b8a878");
    R(10, 1 + dy, 6, 1, "#8a2a2a");
    R(10, 16 + dy, 6, 1, "#8a2a2a");
    R(11, 8 + dy, 4, 1, "#5a3a1a");
  }
  if (L.cape) {
    R(3, 11 + dy, 10, 8, L.cape);
    R(3, 18, 10, 1, L.capeTrim ?? L.cape);
    P(2, 13 + dy, L.cape);
    P(13, 13 + dy, L.cape);
    P(2, 14 + dy, L.capeTrim ?? L.cape);
    P(13, 14 + dy, L.capeTrim ?? L.cape);
  }
  if (L.hairStyle === "ponytail") {
    const h = L.hair;
    for (const [x, y] of [[13, 4], [14, 5], [14, 6], [14, 7], [14, 8], [13, 9], [13, 10], [14 - flick, 11], [14 - flick, 12]] as number[][]) {
      P(x, y + dy, h);
    }
    P(13, 5 + dy, h);
    P(13, 6 + dy, L.hairHi);
    P(13, 4 + dy, "#c01030");
  }

  /* --- legs --- */
  const outfitLong = L.outfit === "cloak" || L.outfit === "robe" || L.outfit === "coat";
  const leg = (x: number, bottom: number) => {
    R(x, 15, 3, bottom - 14, L.pants);
    if (L.legwarm) R(x, bottom - 3, 3, 3, L.legwarm);
    R(x, bottom, 3, 1, L.shoes);
    if (bottom === 19) P(x + (x < 7 ? -1 : 3), 19, L.shoes);
  };
  if (step === 0) {
    leg(5, 19);
    leg(8, 19);
  } else if (step === 1) {
    leg(4, 19);
    leg(9, 18);
  } else {
    leg(9, 19);
    leg(4, 18);
  }

  /* --- torso --- */
  const ty = 11 + dy;
  switch (L.outfit) {
    case "jumpsuit":
      R(4, ty, 8, 5, L.top);
      R(10, ty + 1, 2, 4, L.topDark);
      R(4, ty, 8, 1, L.accent);
      R(7, ty + 1, 1, 4, L.topDark);
      R(4, ty + 4, 8, 1, L.topDark);
      break;
    case "shirt":
      R(4, ty, 8, 5, L.top);
      R(10, ty + 1, 2, 4, L.topDark);
      R(4, ty - 1, 8, 2, L.accent);
      R(7, ty + 2, 2, 2, L.accent);
      R(4, ty + 4, 8, 1, "#d9deef");
      break;
    case "vest":
      R(4, ty, 8, 5, L.top);
      R(4, ty, 3, 5, L.accent);
      R(9, ty, 3, 5, L.accent);
      R(5, ty + 3, 1, 1, L.topDark);
      R(10, ty + 3, 1, 1, L.topDark);
      R(4, ty + 4, 8, 1, L.topDark);
      break;
    case "jacket":
      R(4, ty, 8, 5, L.top);
      R(4, ty, 8, 1, L.accent);
      R(4, ty, 1, 5, L.accent);
      R(11, ty, 1, 5, L.accent);
      R(10, ty + 1, 1, 4, L.topDark);
      R(4, ty + 4, 8, 1, L.topDark);
      if (L.cape) {
        P(5, ty, "#ffd23a");
        P(10, ty, "#ffd23a");
      }
      break;
    case "cloak":
      R(3, ty, 10, 8, L.top);
      R(3, ty - 1, 10, 2, L.topDark);
      R(11, ty + 2, 2, 6, L.topDark);
      for (const [x, y] of [[5, 13], [6, 13], [6, 14], [10, 15], [11, 15], [9, 16], [5, 17], [6, 17]] as number[][]) P(x, y + dy, L.accent);
      for (let x = 3; x < 13; x += 2) P(x, 18, L.accent);
      P(7, ty, L.accent);
      P(8, ty, L.accent);
      break;
    case "robe":
      R(3, ty, 10, 7, L.top);
      R(11, ty + 1, 2, 6, L.topDark);
      R(6, ty, 4, 3, L.accent);
      R(7, ty + 3, 2, 1, L.accent);
      R(3, ty + 4, 10, 1, "#2a2a3a");
      R(3, ty + 6, 10, 1, L.accent);
      break;
    case "coat":
      R(3, ty, 10, 6, L.top);
      R(3, ty - 1, 10, 2, L.topDark);
      R(11, ty + 1, 2, 5, L.topDark);
      R(3, ty + 3, 10, 1, L.accent);
      R(7, ty + 1, 2, 5, L.topDark);
      P(8, ty + 3, "#d8c8a0");
      break;
  }
  if (L.back === "scroll") {
    for (let i = 0; i < 6; i++) P(4 + i, ty + i * 0.8, "#5a3a1a");
  }
  void outfitLong;

  /* --- arms --- */
  const sleeve = L.outfit === "vest" && L.hairStyle === "bob" ? "#f4f4ee" : L.top;
  const arm = (x: number, y: number) => {
    R(x, y, 2, 4, sleeve);
    if (L.wraps) R(x, y + 2, 2, 2, L.wraps);
    R(x, y + 4, 2, 1, L.wraps ?? L.skin);
  };
  arm(2, ty + (step === 1 ? 1 : step === -1 ? -1 : 0));
  arm(12, ty + (step === 1 ? -1 : step === -1 ? 1 : 0));

  /* --- head --- */
  const hy = dy;
  R(5, 4 + hy, 6, 1, L.skin);
  R(4, 5 + hy, 8, 5, L.skin);
  R(5, 10 + hy, 6, 1, L.skin);
  P(3, 7 + hy, L.skin);
  P(12, 7 + hy, L.skin);
  P(3, 8 + hy, L.skin);
  P(12, 8 + hy, L.skin);

  /* --- hair --- */
  const h = L.hair;
  const hi = L.hairHi;
  const cols = (list: number[][]) => {
    for (const [x, top] of list) {
      R(x, top + hy, 1, 5 - top, h);
      P(x, top + hy, hi);
    }
  };
  switch (L.hairStyle) {
    case "spikyUp":
      R(4, 3 + hy, 8, 3, h);
      cols([[3, 3], [4, 2], [5, 0], [6, 1], [7, -2], [8, 0], [9, 0], [10, 1], [11, 2], [12, 3]]);
      R(3, 4 + hy, 1, 3, h);
      R(12, 4 + hy, 1, 3, h);
      P(7, 3 + hy, hi);
      P(9, 2 + hy, hi);
      break;
    case "spikyBack":
      R(4, 3 + hy, 8, 3, h);
      cols([[3, 4], [4, 2], [5, 1], [6, 0], [7, 1], [8, 0], [9, 1], [10, 1], [11, 2], [12, 4]]);
      R(4, 7 + hy, 1, 2, h);
      R(11, 7 + hy, 1, 2, h);
      P(13, 5 + hy, h);
      P(13, 4 + hy, hi);
      break;
    case "bob":
      R(4, 3 + hy, 8, 3, h);
      R(3, 4 + hy, 10, 2, h);
      R(3, 6 + hy, 2, 5, h);
      R(11, 6 + hy, 2, 5, h);
      R(5, 3 + hy, 4, 1, hi);
      P(3, 11 + hy, h);
      P(12, 11 + hy, h);
      break;
    case "bowl":
      R(4, 2 + hy, 8, 1, h);
      R(3, 3 + hy, 10, 3, h);
      R(3, 6 + hy, 1, 3, h);
      R(12, 6 + hy, 1, 3, h);
      R(5, 3 + hy, 4, 1, hi);
      R(5, 6 + hy, 2, 1, h);
      R(9, 6 + hy, 2, 1, h);
      break;
    case "ponytail":
      R(5, 2 + hy, 6, 1, h);
      R(4, 3 + hy, 8, 3, h);
      R(3, 4 + hy, 1, 5, h);
      R(12, 4 + hy, 1, 5, h);
      R(4, 7 + hy, 1, 4, h);
      R(11, 7 + hy, 1, 4, h);
      R(5, 3 + hy, 3, 1, hi);
      P(5, 9 + hy, "#8a6a5a");
      P(10, 9 + hy, "#8a6a5a");
      break;
    case "wild":
      R(4, 3 + hy, 8, 3, h);
      cols([[2, 5], [3, 2], [4, 0], [5, -1], [6, -2], [7, -1], [8, -2], [9, -1], [10, 0], [11, 1], [12, 2], [13, 5]]);
      R(2, 5 + hy, 2, 9, h);
      R(12, 5 + hy, 2, 9, h);
      P(2, 8 + hy, hi);
      P(13, 9 + hy, hi);
      P(5, 9 + hy, "#2a9d8f");
      P(10, 9 + hy, "#2a9d8f");
      break;
    case "fringe":
      R(4, 3 + hy, 8, 3, h);
      cols([[4, 2], [5, 1], [6, 0], [7, 1], [8, -1], [9, 1], [10, 0], [11, 2]]);
      R(3, 4 + hy, 1, 4, h);
      R(12, 4 + hy, 1, 4, h);
      R(4, 6 + hy, 1, 4, h);
      R(11, 6 + hy, 1, 4, h);
      break;
    case "slick":
      R(4, 3 + hy, 8, 4, h);
      R(3, 4 + hy, 2, 11, h);
      R(11, 4 + hy, 2, 11, h);
      R(5, 3 + hy, 3, 1, hi);
      P(3, 8 + hy, hi);
      P(12, 10 + hy, hi);
      break;
  }

  /* --- headband / metal plate --- */
  if (L.bandStyle === "center") {
    R(3, 5 + hy, 10, 2, L.band);
    R(6, 5 + hy, 4, 2, L.bandPlate);
    P(6, 5 + hy, "#ffffff");
    P(8, 6 + hy, "#7a869c");
    P(9, 6 + hy, "#7a869c");
    P(13, 6 + hy + flick, L.band);
    P(14, 7 + hy + flick, L.band);
  } else if (L.bandStyle === "tilt") {
    R(3, 4 + hy, 10, 2, L.band);
    R(4, 6 + hy, 4, 3, L.band);
    R(4, 4 + hy, 4, 2, L.bandPlate);
    P(4, 4 + hy, "#ffffff");
    P(13, 6 + hy + flick, L.band);
  } else if (L.bandStyle === "gem") {
    R(3, 5 + hy, 10, 1, L.band);
    P(7, 6 + hy, L.bandPlate);
    P(8, 6 + hy, L.bandPlate);
    P(7, 5 + hy, "#ff4d8a");
    P(8, 5 + hy, "#ff4d8a");
    P(13, 6 + hy + flick, L.band);
  }

  /* --- face --- */
  const eyeY = 7 + hy;
  const pale = L.eyeGlow;
  const eyeCol = crit ? "#ff1a3a" : L.eyes;
  if (L.mask) {
    R(4, 8 + hy, 8, 3, L.mask);
    P(7, 8 + hy, "#3a4458");
    if (L.bandStyle !== "tilt") {
      P(5, eyeY, "#ffffff");
      P(6, eyeY, eyeCol);
    }
    P(9, eyeY, eyeCol);
    P(10, eyeY, "#ffffff");
    if (crit) P(9, eyeY, "#ff1a3a");
  } else {
    for (const ex of [5, 9]) {
      const left = ex === 5;
      if (pale && !crit) {
        P(ex, eyeY, pale);
        P(ex + 1, eyeY, pale);
        P(ex, eyeY + 1, "#b8a8e8");
        P(ex + 1, eyeY + 1, "#b8a8e8");
      } else {
        P(left ? ex : ex + 1, eyeY, "#ffffff");
        P(left ? ex + 1 : ex, eyeY, eyeCol);
        P(left ? ex : ex + 1, eyeY + 1, "#ffffff");
        P(left ? ex + 1 : ex, eyeY + 1, eyeCol);
      }
    }
    P(7, 9 + hy, "#c86a5a");
    P(8, 9 + hy, "#c86a5a");
  }

  b.outline(OUT);
  return b;
}

export function heroSprite(id: string, L: HeroLook, frame: number, facing: 1 | -1, crit = false): Spr {
  const key = `hero|${id}|${frame}|${facing}|${crit ? 1 : 0}`;
  let s = heroCache.get(key);
  if (s) return s;
  let b = buildHero(L, frame, crit);
  if (facing === -1) b = b.flipX();
  s = mkSpr(b, 10, 14, key);
  heroCache.set(key, s);
  return s;
}

const portraitCache = new Map<string, string>();
export function heroPortraitURL(id: string, L: HeroLook): string {
  let u = portraitCache.get(id);
  if (!u) {
    u = heroSprite(id, L, 0, 1).c.toDataURL();
    portraitCache.set(id, u);
  }
  return u;
}

/* ------------------------------------------------------------------ */
/* ENEMY SPRITES                                                        */
/* ------------------------------------------------------------------ */
const enemyCache = new Map<string, Spr>();

function ninjaBuf(frame: number): PixBuf {
  const b = new PixBuf(18, 22);
  const O = 2;
  const R = (x: number, y: number, w: number, h: number, c: Col) => b.rect(x + O, y + O, w, h, c);
  const P = (x: number, y: number, c: Col) => b.set(x + O, y + O, c);
  const sw = frame === 1;
  const body = "#3d3560";
  R(sw ? 3 : 4, 14, 3, 4, "#2a2440");
  R(sw ? 8 : 7, 14, 3, sw ? 3 : 4, "#2a2440");
  R(sw ? 3 : 4, 17, 3, 1, "#6a6a7a");
  R(sw ? 8 : 7, sw ? 16 : 17, 3, 1, "#6a6a7a");
  R(3, 8, 8, 6, body);
  R(3, 12, 8, 1, "#a8304e");
  P(10, 13, "#a8304e");
  P(11, 14, "#a8304e");
  R(1, 8, 2, 5, body);
  R(11, 8, 2, 5, body);
  R(1, 13, 2, 1, "#d9a47a");
  R(11, 13, 2, 1, "#d9a47a");
  R(4, 2, 6, 6, "#2b2540");
  R(3, 3, 8, 4, "#2b2540");
  R(4, 4, 6, 2, "#14101f");
  P(5, 4, "#ffe14a");
  P(5, 5, "#ffe14a");
  P(8, 4, "#ffe14a");
  P(8, 5, "#ffe14a");
  R(3, 3, 8, 1, "#8a93a8");
  P(6, 3, "#ffffff");
  P(11, 6, "#a8304e");
  P(12, 7, "#a8304e");
  b.outline("#0b0a12");
  return b;
}

function banditBuf(frame: number): PixBuf {
  const b = new PixBuf(24, 24);
  const O = 2;
  const R = (x: number, y: number, w: number, h: number, c: Col) => b.rect(x + O, y + O, w, h, c);
  const P = (x: number, y: number, c: Col) => b.set(x + O, y + O, c);
  const sw = frame === 1;
  R(sw ? 5 : 6, 15, 4, 5, "#4a3a2a");
  R(sw ? 11 : 10, 15, 4, sw ? 4 : 5, "#4a3a2a");
  R(sw ? 5 : 6, 19, 4, 1, "#241a12");
  R(sw ? 11 : 10, sw ? 18 : 19, 4, 1, "#241a12");
  R(4, 8, 12, 8, "#c8a874");
  R(4, 8, 4, 8, "#6a3f20");
  R(12, 8, 4, 8, "#6a3f20");
  R(4, 14, 12, 1, "#3a2a1a");
  P(9, 14, "#ffd23a");
  R(1, 8, 3, 6, "#d9a47a");
  R(16, 8, 3, 6, "#d9a47a");
  R(1, 14, 3, 2, "#c8a874");
  // club
  R(19, 3, 3, 11, "#6a4a2a");
  R(19, 2, 3, 2, "#8a6a3a");
  P(19, 6, "#aab0bc");
  P(21, 9, "#aab0bc");
  R(18, 14, 4, 2, "#d9a47a");
  // head
  R(6, 2, 8, 7, "#d9a47a");
  R(6, 2, 8, 2, "#c0302a");
  P(14, 3, "#c0302a");
  P(15, 4, "#c0302a");
  P(8, 5, "#1a1008");
  P(11, 5, "#1a1008");
  R(7, 7, 6, 2, "#6a4a30");
  R(9, 8, 2, 1, "#2a1a10");
  b.outline("#140c06");
  return b;
}

function snakeBuf(frame: number): PixBuf {
  const b = new PixBuf(22, 14);
  const ph = frame === 1 ? Math.PI : 0;
  const n = 9;
  let hx = 0;
  let hy = 0;
  for (let i = 0; i < n; i++) {
    const x = 1 + i * 1.8;
    const y = 7 + Math.round(Math.sin(i * 0.9 + ph) * 2.4);
    const col = i % 2 ? "#3f9a4a" : "#2f7a3a";
    b.rect(Math.round(x), y - 1, 3, 3, col);
    b.set(Math.round(x) + 1, y + 1, "#d8d070");
    if (i === n - 1) {
      hx = Math.round(x);
      hy = y;
    }
  }
  b.rect(hx + 1, hy - 2, 5, 5, "#4faa56");
  b.set(hx + 4, hy - 1, "#ff3030");
  b.set(hx + 4, hy + 1, "#ff3030");
  b.set(hx + 6, hy, "#e02020");
  b.set(hx + 7, hy, "#e02020");
  b.set(hx + 2, hy - 2, "#2f7a3a");
  b.outline("#07140a");
  return b;
}

function bossBuf(frame: number): PixBuf {
  const b = new PixBuf(40, 44);
  const O = 3;
  const R = (x: number, y: number, w: number, h: number, c: Col) => b.rect(x + O, y + O, w, h, c);
  const P = (x: number, y: number, c: Col) => b.set(x + O, y + O, c);
  const sw = frame === 1;
  // legs
  R(sw ? 9 : 10, 26, 6, 10, "#3a3a46");
  R(sw ? 21 : 20, 26, 6, sw ? 9 : 10, "#3a3a46");
  R(sw ? 8 : 9, 35, 8, 2, "#1a1a20");
  R(sw ? 20 : 19, sw ? 34 : 35, 8, 2, "#1a1a20");
  // torso armour
  R(7, 13, 22, 14, "#4a4f5c");
  R(9, 14, 8, 11, "#6a7080");
  R(19, 14, 8, 11, "#5a6070");
  R(7, 24, 22, 2, "#ffb62e");
  R(16, 23, 4, 4, "#ffd23a");
  // pauldrons
  R(2, 11, 7, 7, "#8a8f9c");
  R(27, 11, 7, 7, "#8a8f9c");
  R(3, 12, 2, 2, "#c8ccd8");
  R(28, 12, 2, 2, "#c8ccd8");
  P(4, 10, "#c8ccd8");
  P(30, 10, "#c8ccd8");
  // arms
  R(2, 18, 5, 8, "#d9a47a");
  R(29, 18, 5, 8, "#d9a47a");
  R(2, 24, 5, 3, "#3a3a46");
  R(29, 24, 5, 3, "#3a3a46");
  // cleaver
  R(33, 4, 5, 20, "#b7c3d6");
  R(33, 4, 2, 20, "#e8eef8");
  R(36, 6, 2, 16, "#7d8aa5");
  R(32, 24, 7, 3, "#6a4a2a");
  // head + helm
  R(10, 5, 16, 9, "#d9a47a");
  R(9, 1, 18, 6, "#6a6f80");
  R(11, 0, 14, 2, "#8a8f9c");
  R(6, 0, 3, 5, "#e8e0c8");
  R(5, -1, 2, 3, "#e8e0c8");
  R(27, 0, 3, 5, "#e8e0c8");
  R(29, -1, 2, 3, "#e8e0c8");
  R(16, 2, 4, 5, "#8a8f9c");
  P(13, 8, "#ff2a2a");
  P(14, 8, "#ff2a2a");
  P(22, 8, "#ff2a2a");
  P(23, 8, "#ff2a2a");
  P(12, 6, "#9a3a30");
  P(12, 7, "#9a3a30");
  P(12, 9, "#9a3a30");
  R(11, 11, 14, 4, "#2a1a10");
  R(14, 11, 8, 1, "#d9a47a");
  b.outline("#0b0806");
  return b;
}

export type EnemyKind = "ninja" | "bandit" | "snake" | "boss";
export function enemySprite(kind: EnemyKind, frame: number, facing: 1 | -1): Spr {
  const key = `en|${kind}|${frame}|${facing}`;
  let s = enemyCache.get(key);
  if (s) return s;
  let b: PixBuf;
  let ax = 9;
  let ay = 12;
  if (kind === "ninja") b = ninjaBuf(frame);
  else if (kind === "bandit") {
    b = banditBuf(frame);
    ax = 12;
    ay = 13;
  } else if (kind === "snake") {
    b = snakeBuf(frame);
    ax = 11;
    ay = 7;
  } else {
    b = bossBuf(frame);
    ax = 20;
    ay = 24;
  }
  if (facing === -1) b = b.flipX();
  s = mkSpr(b, ax, ay, key);
  enemyCache.set(key, s);
  return s;
}

/* ------------------------------------------------------------------ */
/* PROJECTILE / ITEM SPRITES                                            */
/* ------------------------------------------------------------------ */
function kunaiBuf(light: string, mid: string, dark: string, ring = "#ffd24a", handle = "#6b4a2e"): PixBuf {
  const b = new PixBuf(15, 7);
  b.rect(1, 2, 3, 3, ring);
  b.set(2, 3, null);
  b.rect(4, 3, 3, 1, handle);
  b.rect(7, 2, 4, 1, light);
  b.rect(7, 3, 5, 1, mid);
  b.rect(7, 4, 4, 1, dark);
  b.set(12, 3, light);
  b.outline("#0e1220");
  return b;
}

function goldKunaiBuf(): PixBuf {
  const b = new PixBuf(15, 11);
  b.rect(1, 4, 3, 3, "#ffe680");
  b.set(2, 5, null);
  b.rect(4, 5, 3, 1, "#8a5a1e");
  b.rect(7, 4, 4, 1, "#fff3a0");
  b.rect(7, 5, 5, 1, "#ffd23a");
  b.rect(7, 6, 4, 1, "#c8901a");
  b.set(12, 5, "#fff3a0");
  // side prongs
  b.set(8, 3, "#ffd23a");
  b.set(9, 2, "#fff3a0");
  b.set(10, 2, "#fff3a0");
  b.set(8, 7, "#c8901a");
  b.set(9, 8, "#ffd23a");
  b.set(10, 8, "#ffd23a");
  b.outline("#2a1a06");
  return b;
}

function needleBuf(c1: string, c2: string, len = 9): PixBuf {
  const b = new PixBuf(len + 2, 3);
  b.rect(0, 1, len - 1, 1, c2);
  b.rect(len - 4, 1, 3, 1, c1);
  b.set(len - 1, 1, "#ffffff");
  return b;
}

function shardBuf(): PixBuf {
  const b = new PixBuf(9, 7);
  b.rect(1, 3, 7, 1, "#e8c25a");
  b.rect(2, 2, 5, 3, "#f2d68a");
  b.rect(3, 1, 3, 5, "#c99a3e");
  b.set(8, 3, "#fff0b0");
  b.set(3, 2, "#fff0b0");
  b.outline("#4a3210");
  return b;
}

function starBuf(size: number, body: string, edge: string, core: string, outline: string): PixBuf {
  const n = size * 2 + 1;
  const b = new PixBuf(n + 2, n + 2);
  const c = size + 1;
  for (let i = -size; i <= size; i++) {
    b.set(c + i, c, body);
    b.set(c, c + i, body);
  }
  const k = Math.max(1, Math.floor(size / 2));
  for (let i = 1; i <= k; i++) {
    b.set(c - i, c - i, edge);
    b.set(c + i, c - i, edge);
    b.set(c - i, c + i, edge);
    b.set(c + i, c + i, edge);
  }
  b.rect(c - 1, c - 1, 3, 3, edge);
  b.set(c, c, core);
  b.outline(outline);
  return b;
}

function waveBuf(): PixBuf {
  const b = new PixBuf(13, 21);
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 13; x++) {
      const dOut = Math.hypot(x - 2, y - 10);
      const dIn = Math.hypot(x + 2, y - 10);
      if (dOut <= 10 && dIn > 9) {
        b.set(x, y, dIn > 10.6 ? "#e8fbff" : dIn > 9.8 ? "#9fe8ff" : "#5ec0ff");
      }
    }
  }
  return b;
}

const baseCache = new Map<string, PixBuf>();
function projBase(key: string): PixBuf {
  let b = baseCache.get(key);
  if (b) return b;
  switch (key) {
    case "kunai":
      b = kunaiBuf("#f4f8ff", "#b7c3d6", "#7d8aa5");
      break;
    case "kunai_blue":
      b = kunaiBuf("#d8f0ff", "#6fc0ff", "#2f78d0", "#9fe8ff", "#2a3a5a");
      break;
    case "kunai_gold":
      b = goldKunaiBuf();
      break;
    case "needle":
      b = needleBuf("#e8fff4", "#7fdcb0");
      break;
    case "hairneedle":
      b = needleBuf("#ffffff", "#c8d0e0", 8);
      break;
    case "shard":
      b = shardBuf();
      break;
    case "crow":
      b = starBuf(4, "#3a2058", "#8a2aa0", "#ff3050", "#0c0614");
      break;
    case "eshuriken":
      b = starBuf(3, "#aab0c0", "#6a7088", "#ff6a4a", "#0c0c14");
      break;
    case "wave":
      b = waveBuf();
      break;
    case "eknife":
      b = kunaiBuf("#ffb0a0", "#d86a5a", "#8a3a30", "#6a4a2a", "#4a2a1a");
      break;
    default:
      b = needleBuf("#ffffff", "#aaaaaa");
  }
  baseCache.set(key, b);
  return b;
}

const rotCache = new Map<string, Spr>();
const ROT_STEPS = 24;
export function projSprite(key: string, ang: number): Spr {
  const TAU = Math.PI * 2;
  const idx = ((Math.round((ang / TAU) * ROT_STEPS) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS;
  const ck = `${key}#${idx}`;
  let s = rotCache.get(ck);
  if (s) return s;
  const base = projBase(key);
  const a = (idx / ROT_STEPS) * TAU;
  const R = Math.ceil(Math.hypot(base.w, base.h)) | 1;
  const out = new PixBuf(R, R);
  const oc = (R - 1) / 2;
  const cx = (base.w - 1) / 2;
  const cy = (base.h - 1) / 2;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const dx = x - oc;
      const dy = y - oc;
      const sx = Math.round(dx * ca + dy * sa + cx);
      const sy = Math.round(-dx * sa + dy * ca + cy);
      const c = base.get(sx, sy);
      if (c) out.d[y * R + x] = c;
    }
  }
  s = mkSpr(out, oc, oc, ck);
  rotCache.set(ck, s);
  return s;
}

export function weaponIconURL(key: string): string {
  if (key.startsWith("j_")) return jutsuIconURL(key, 8);
  const k = `icon|${key}`;
  let u = portraitCache.get(k);
  if (!u) {
    if (key === "fist") {
      const b = new PixBuf(14, 12);
      b.rect(2, 3, 9, 7, "#ffd23a");
      b.rect(2, 3, 9, 2, "#fff0a0");
      b.rect(10, 4, 3, 5, "#e8b030");
      for (let i = 0; i < 3; i++) b.set(4 + i * 2, 5, "#8a5a1e");
      b.rect(3, 9, 7, 2, "#f4f4ee");
      b.outline("#2a1a06");
      u = b.toCanvas().toDataURL();
    } else {
      u = projSprite(key, 0).c.toDataURL();
    }
    portraitCache.set(k, u);
  }
  return u;
}

/* gems & pickups */
const gemCache = new Map<number, Spr>();
export function gemSprite(tier: number): Spr {
  let s = gemCache.get(tier);
  if (s) return s;
  const pal: Record<number, [string, string, string]> = {
    0: ["#b8fff0", "#35d6c0", "#168a80"],
    1: ["#c8ffb0", "#5be37d", "#25903a"],
    2: ["#e8c8ff", "#a86af0", "#5a2aa8"],
    3: ["#fff0a8", "#ffc23a", "#c87a10"],
  };
  const [hi, mid, lo] = pal[tier] ?? pal[0];
  const b = new PixBuf(7, 7);
  b.set(3, 1, mid);
  b.rect(2, 2, 3, 1, mid);
  b.rect(1, 3, 5, 1, mid);
  b.rect(2, 4, 3, 1, lo);
  b.set(3, 5, lo);
  b.set(2, 2, hi);
  b.set(3, 2, hi);
  b.set(1, 3, hi);
  b.set(2, 3, hi);
  b.outline("#06201a");
  s = mkSpr(b, 3, 3, `gem${tier}`);
  gemCache.set(tier, s);
  return s;
}

let riceSpr: Spr | null = null;
export function riceSprite(): Spr {
  if (riceSpr) return riceSpr;
  const b = new PixBuf(11, 11);
  b.rect(4, 2, 3, 1, "#ffffff");
  b.rect(3, 3, 5, 1, "#ffffff");
  b.rect(2, 4, 7, 3, "#f6f6f0");
  b.rect(1, 7, 9, 2, "#e0e0d4");
  b.rect(3, 6, 5, 3, "#1a2a22");
  b.set(5, 4, "#ff5a4d");
  b.set(5, 3, "#ffffff");
  b.outline("#101810");
  riceSpr = mkSpr(b, 5, 5, "rice");
  return riceSpr;
}

let tortoise: Spr | null = null;
export function tortoiseSprite(): Spr {
  if (tortoise) return tortoise;
  const b = new PixBuf(44, 32);
  b.disc(20, 16, 14, "#4a7a3a");
  b.disc(18, 14, 11, "#5f9a48");
  for (const [x, y] of [[14, 10], [22, 10], [18, 16], [10, 16], [26, 16], [14, 22], [22, 22]] as number[][]) {
    b.disc(x, y, 3, "#7ab85a");
    b.set(x - 1, y - 1, "#b8e890");
  }
  b.rect(5, 25, 30, 3, "#2a4a22");
  b.rect(34, 14, 8, 8, "#9ab85a");
  b.rect(35, 12, 6, 3, "#8aa84a");
  b.set(39, 15, "#1a1a1a");
  b.set(40, 15, "#1a1a1a");
  b.rect(36, 20, 5, 1, "#4a5a22");
  b.rect(5, 27, 6, 4, "#8aa84a");
  b.rect(26, 27, 6, 4, "#8aa84a");
  b.rect(0, 20, 5, 3, "#8aa84a");
  b.outline("#0e1a0a");
  tortoise = mkSpr(b, 22, 28, "tortoise");
  return tortoise;
}

const crowCache: Spr[] = [];
export function crowSprite(frame: number): Spr {
  const f = frame % 2;
  if (crowCache[f]) return crowCache[f];
  const b = new PixBuf(9, 7);
  b.rect(3, 3, 4, 2, "#241a36");
  b.rect(6, 2, 2, 2, "#241a36");
  b.set(8, 3, "#e8a030");
  b.set(7, 2, "#ff3050");
  if (f === 0) {
    b.rect(2, 1, 3, 2, "#3a2a56");
    b.set(1, 0, "#3a2a56");
  } else {
    b.rect(2, 5, 3, 1, "#3a2a56");
    b.set(1, 6, "#3a2a56");
  }
  b.set(2, 3, "#241a36");
  b.outline("#0a0610");
  crowCache[f] = mkSpr(b, 4, 3, `crow${f}`);
  return crowCache[f];
}

/* ------------------------------------------------------------------ */
/* discs / rings / shadows (crisp, hand-rasterised)                      */
/* ------------------------------------------------------------------ */
const shapeCache = new Map<string, HTMLCanvasElement>();
function putShape(key: string, c: HTMLCanvasElement) {
  if (shapeCache.size > 700) shapeCache.clear();
  shapeCache.set(key, c);
}

export function drawDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha = 1, dither = false): void {
  r = Math.max(1, Math.round(r));
  const key = `d|${r}|${color}|${dither ? 1 : 0}`;
  let c = shapeCache.get(key);
  if (!c) {
    const size = r * 2 + 3;
    const b = new PixBuf(size, size);
    const m = r + 1;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - m, y - m);
        if (d <= r + 0.5 && (!dither || (x + y) % 2 === 0)) b.d[y * size + x] = color;
      }
    c = b.toCanvas();
    putShape(key, c);
  }
  const pa = ctx.globalAlpha;
  ctx.globalAlpha = pa * alpha;
  ctx.drawImage(c, Math.round(cx) - r - 1, Math.round(cy) - r - 1);
  ctx.globalAlpha = pa;
}

export function drawRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, thick = 1, alpha = 1, dither = false): void {
  r = Math.max(1, Math.round(r));
  const key = `r|${r}|${color}|${thick}|${dither ? 1 : 0}`;
  let c = shapeCache.get(key);
  if (!c) {
    const size = r * 2 + 3;
    const b = new PixBuf(size, size);
    const m = r + 1;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - m, y - m);
        if (d <= r + 0.5 && d > r + 0.5 - thick && (!dither || (x + y) % 2 === 0)) b.d[y * size + x] = color;
      }
    c = b.toCanvas();
    putShape(key, c);
  }
  const pa = ctx.globalAlpha;
  ctx.globalAlpha = pa * alpha;
  ctx.drawImage(c, Math.round(cx) - r - 1, Math.round(cy) - r - 1);
  ctx.globalAlpha = pa;
}

export function drawShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, color = "#000000", alpha = 0.38): void {
  rx = Math.max(2, Math.round(rx));
  const key = `s|${rx}|${color}`;
  let c = shapeCache.get(key);
  if (!c) {
    const ry = Math.max(1, Math.round(rx * 0.42));
    const b = new PixBuf(rx * 2 + 1, ry * 2 + 1);
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const nx = (x - rx) / (rx + 0.3);
        const ny = (y - ry) / (ry + 0.3);
        if (nx * nx + ny * ny <= 1) b.d[y * b.w + x] = color;
      }
    c = b.toCanvas();
    putShape(key, c);
  }
  const pa = ctx.globalAlpha;
  ctx.globalAlpha = pa * alpha;
  ctx.drawImage(c, Math.round(cx) - rx, Math.round(cy) - Math.round(rx * 0.42));
  ctx.globalAlpha = pa;
}

/** Crisp 1px-stepped line (used for lightning, beams, cracks). */
export function pxLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, size = 1): void {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(x0, y0, size, size);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/* ------------------------------------------------------------------ */
/* PIXEL FONT (3x5)                                                     */
/* ------------------------------------------------------------------ */
const FONT: Record<string, string> = {
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "111001111100111",
  "3": "111001111001111",
  "4": "101101111001001",
  "5": "111100111001111",
  "6": "111100111101111",
  "7": "111001001010010",
  "8": "111101111101111",
  "9": "111101111001111",
  A: "010101111101101",
  B: "110101110101110",
  C: "011100100100011",
  D: "110101101101110",
  E: "111100110100111",
  F: "111100110100100",
  G: "011100101101011",
  H: "101101111101101",
  I: "111010010010111",
  J: "001001001101010",
  K: "101101110101101",
  L: "100100100100111",
  M: "101111111101101",
  N: "110101101101101",
  O: "010101101101010",
  P: "110101110100100",
  Q: "010101101110011",
  R: "110101110101101",
  S: "011100010001110",
  T: "111010010010010",
  U: "101101101101111",
  V: "101101101101010",
  W: "101101111111101",
  X: "101101010101101",
  Y: "101101010010010",
  Z: "111001010100111",
  "!": "010010010000010",
  "+": "000010111010000",
  "-": "000000111000000",
  "%": "101001010100101",
  ".": "000000000000010",
  ":": "000010000010000",
  "/": "001001010100100",
};

export function textWidth(str: string, scale = 1): number {
  return str.length * 4 * scale - scale;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  align: "center" | "left" = "center",
  shadow: string | null = "#000000"
): void {
  const s = str.toUpperCase();
  let px = Math.round(align === "center" ? x - textWidth(s, scale) / 2 : x);
  const py = Math.round(y);
  for (let pass = shadow ? 0 : 1; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? (shadow as string) : color;
    const ox = pass === 0 ? scale : 0;
    const oy = pass === 0 ? scale : 0;
    let cx = px;
    for (let i = 0; i < s.length; i++) {
      const g = FONT[s[i]];
      if (g) {
        for (let k = 0; k < 15; k++) {
          if (g[k] === "1") ctx.fillRect(cx + (k % 3) * scale + ox, py + Math.floor(k / 3) * scale + oy, scale, scale);
        }
      }
      cx += 4 * scale;
    }
  }
  px = 0;
}

/* ------------------------------------------------------------------ */
/* FOREST FLOOR + TREES                                                 */
/* ------------------------------------------------------------------ */
function treeBuf(variant: number, colors: string[]): PixBuf {
  const b = new PixBuf(36, 44);
  const [c0, c1, c2, c3] = colors;
  const rnd = mulberry32(900 + variant * 17);
  // trunk
  b.rect(14, 30, 8, 13, "#3a2418");
  b.rect(14, 30, 2, 13, "#52331f");
  b.rect(20, 30, 2, 13, "#2a180f");
  b.rect(11, 41, 14, 3, "#2a180f");
  b.rect(10, 42, 3, 2, "#3a2418");
  b.rect(23, 42, 3, 2, "#3a2418");
  // canopy blobs
  const blobs: [number, number, number][] = [
    [18, 14, 12 + (variant % 2)],
    [9, 21, 8],
    [27, 21, 8],
    [18, 25, 9],
    [12, 12, 7],
    [24, 12, 7],
  ];
  for (const [x, y, r] of blobs) b.disc(x, y, r, c0);
  for (const [x, y, r] of blobs) b.disc(x - 1, y - 1, r - 2, c1);
  for (const [x, y, r] of blobs.slice(0, 3)) b.disc(x - 3, y - 3, Math.max(2, r - 6), c2);
  for (let i = 0; i < 26; i++) {
    const x = 6 + Math.floor(rnd() * 24);
    const y = 4 + Math.floor(rnd() * 22);
    if (b.get(x, y)) {
      b.set(x, y, c3);
      if (rnd() > 0.5) b.set(x + 1, y, c3);
    }
  }
  b.outline("#04100c");
  return b;
}

const treeSprites = new Map<string, HTMLCanvasElement[]>();
export function treeCanvases(stage: StageDef): HTMLCanvasElement[] {
  let t = treeSprites.get(stage.id);
  if (!t) {
    t = [0, 1, 2, 3].map((v) => treeBuf(v, stage.palette.tree).toCanvas());
    treeSprites.set(stage.id, t);
  }
  return t;
}

export interface FloorInfo {
  canvas: HTMLCanvasElement;
  bounds: { x0: number; y0: number; x1: number; y1: number };
}

const floorCache = new Map<string, FloorInfo>();

/** Dark twilight tiled floor, cached once per stage on an offscreen canvas. */
export function buildFloor(stage: StageDef): FloorInfo {
  const hit = floorCache.get(stage.id);
  if (hit) return hit;
  const W = stage.arena.w;
  const H = stage.arena.h;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  const rnd = mulberry32(20240611);
  const pal = stage.palette;

  // base tiles
  for (let ty = 0; ty < H / 16; ty++)
    for (let tx = 0; tx < W / 16; tx++) {
      g.fillStyle = pal.floors[Math.floor(rnd() * pal.floors.length)];
      g.fillRect(tx * 16, ty * 16, 16, 16);
    }
  // tile seams (very subtle)
  g.fillStyle = "rgba(0,0,0,0.12)";
  for (let ty = 0; ty < H / 16; ty++) g.fillRect(0, ty * 16, W, 1);
  for (let tx = 0; tx < W / 16; tx++) g.fillRect(tx * 16, 0, 1, H);
  // pixel noise
  for (let i = 0; i < (W * H) / 26; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.16)";
    g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
  }
  // dirt patches
  const blob = (color: string, rim: string | null, n: number, rmin: number, rmax: number, dith: boolean) => {
    for (let i = 0; i < n; i++) {
      const cx = 40 + rnd() * (W - 80);
      const cy = 50 + rnd() * (H - 100);
      const r = rmin + rnd() * (rmax - rmin);
      const ry = r * (0.5 + rnd() * 0.4);
      const ph = rnd() * 6;
      for (let y = -ry - 2; y <= ry + 2; y++)
        for (let x = -r - 2; x <= r + 2; x++) {
          const wob = 1 + Math.sin(Math.atan2(y, x) * 3 + ph) * 0.14;
          const d = Math.sqrt((x / r) * (x / r) + (y / ry) * (y / ry)) * wob;
          if (d < 1) {
            const px = Math.floor(cx + x);
            const py = Math.floor(cy + y);
            if (d > 0.82 && dith && (px + py) % 2) continue;
            g.fillStyle = d > 0.9 && rim ? rim : color;
            g.fillRect(px, py, 1, 1);
          }
        }
    }
  };
  blob(pal.dirt, "rgba(0,0,0,0.35)", 26, 14, 30, true);
  blob(pal.moss, null, 90, 8, 22, true);
  blob("rgba(0,0,0,0.18)", null, 40, 10, 28, true);
  // dirt specks
  for (let i = 0; i < 260; i++) {
    g.fillStyle = "rgba(90,66,44,0.55)";
    g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 2, 1);
  }
  // grass tufts
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    g.fillStyle = "#2f7a4a";
    g.fillRect(x, y, 1, 3);
    g.fillRect(x + 2, y + 1, 1, 2);
    g.fillStyle = "#4aa86a";
    g.fillRect(x, y, 1, 1);
    g.fillRect(x + 2, y + 1, 1, 1);
  }
  // stones
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    g.fillStyle = "#2a3836";
    g.fillRect(x, y, 4, 3);
    g.fillStyle = "#4a5c58";
    g.fillRect(x, y, 3, 1);
    g.fillStyle = "#16201e";
    g.fillRect(x + 1, y + 3, 3, 1);
  }
  // fallen leaves
  for (let i = 0; i < 340; i++) {
    g.fillStyle = pal.leaf[Math.floor(rnd() * pal.leaf.length)];
    g.globalAlpha = 0.7;
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    g.fillRect(x, y, 2, 1);
    g.fillRect(x + 1, y + 1, 1, 1);
    g.globalAlpha = 1;
  }
  // mushrooms / ferns
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    g.fillStyle = "#e8e0c8";
    g.fillRect(x + 1, y + 2, 1, 2);
    g.fillStyle = "#c8403a";
    g.fillRect(x, y, 3, 2);
    g.fillStyle = "#fff";
    g.fillRect(x + 1, y, 1, 1);
  }

  // trees + roots on the border
  const trees = treeCanvases(stage);
  const list: { x: number; y: number; v: number }[] = [];
  for (let x = -6; x < W + 20; x += 19 + Math.floor(rnd() * 6)) {
    list.push({ x: x + rnd() * 6, y: 24 + rnd() * 5, v: Math.floor(rnd() * 4) });
    list.push({ x: x + 10 + rnd() * 6, y: 38 + rnd() * 5, v: Math.floor(rnd() * 4) });
    list.push({ x: x + rnd() * 6, y: H + 2 - rnd() * 4, v: Math.floor(rnd() * 4) });
    list.push({ x: x + 10 + rnd() * 6, y: H - 14 + rnd() * 4, v: Math.floor(rnd() * 4) });
  }
  for (let y = 44; y < H - 20; y += 17 + Math.floor(rnd() * 6)) {
    list.push({ x: 8 + rnd() * 5, y, v: Math.floor(rnd() * 4) });
    list.push({ x: 24 + rnd() * 5, y: y + 8, v: Math.floor(rnd() * 4) });
    list.push({ x: W - 8 - rnd() * 5, y, v: Math.floor(rnd() * 4) });
    list.push({ x: W - 24 - rnd() * 5, y: y + 8, v: Math.floor(rnd() * 4) });
  }
  // roots creeping inward
  for (let i = 0; i < 80; i++) {
    const side = Math.floor(rnd() * 4);
    let x = side === 0 ? rnd() * W : side === 1 ? rnd() * W : side === 2 ? 34 : W - 34;
    let y = side === 0 ? 46 : side === 1 ? H - 46 : rnd() * H;
    let a = side === 0 ? Math.PI / 2 : side === 1 ? -Math.PI / 2 : side === 2 ? 0 : Math.PI;
    const len = 18 + rnd() * 40;
    for (let k = 0; k < len; k++) {
      a += (rnd() - 0.5) * 0.5;
      x += Math.cos(a);
      y += Math.sin(a);
      g.fillStyle = "#24160f";
      g.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      g.fillStyle = "#3a2418";
      g.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
  }
  list.sort((a, b) => a.y - b.y);
  for (const t of list) g.drawImage(trees[t.v], Math.round(t.x - 18), Math.round(t.y - 43));

  // soft moon-light pools (dithered)
  for (let i = 0; i < 9; i++) {
    const cx = 120 + rnd() * (W - 240);
    const cy = 110 + rnd() * (H - 220);
    const r = 26 + rnd() * 30;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.sqrt(x * x + y * y) / r;
        if (d < 1 && (x + y) % 2 === 0 && rnd() > d) {
          g.fillStyle = "rgba(140,220,200,0.07)";
          g.fillRect(Math.floor(cx + x), Math.floor(cy + y), 1, 1);
        }
      }
  }

  const info: FloorInfo = { canvas: c, bounds: { x0: 44, y0: 54, x1: W - 44, y1: H - 50 } };
  floorCache.set(stage.id, info);
  return info;
}

/* retro stepped vignette, scaled up with smoothing disabled */
let vig: HTMLCanvasElement | null = null;
export function vignetteCanvas(): HTMLCanvasElement {
  if (vig) return vig;
  const w = 96;
  const h = 54;
  const b = new PixBuf(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1;
      const ny = (y / (h - 1)) * 2 - 1;
      const d = Math.sqrt(nx * nx * 0.8 + ny * ny * 1.1);
      const a = Math.max(0, Math.min(1, (d - 0.62) / 0.75));
      const step = Math.round(a * 5) / 5;
      if (step > 0) b.d[y * w + x] = `#02060a${Math.round(step * 0.62 * 255).toString(16).padStart(2, "0")}`;
    }
  vig = b.toCanvas();
  return vig;
}
