/* STAGE 3 — draw3.ts · self-contained canvas helpers (NO PixBuf). */
import { clamp } from "./host3";

export const OUT = "#0b0d14";
export const TELE: Record<"red" | "cyan" | "purple", string> = { red: "#ff4d5a", cyan: "#5bd8ff", purple: "#b46bff" };

/* ------------------------------ rng / noise ------------------------------ */
export function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x: number, y: number, s = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** smooth value noise, 0..1 */
export function vnoise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number, s = 0) => vnoise(x, y, s) * 0.62 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.38;

export function rgb(c: string): [number, number, number] {
  const h = c.replace("#", "");
  const n = h.length === 3 ? h.split("").map((q) => q + q).join("") : h;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}
export function mixHex(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  const f = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t);
  return `rgb(${f(0)},${f(1)},${f(2)})`;
}

export function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/* ------------------------------ sprites (auto-outline) ------------------------------ */
export interface Painter {
  r(x: number, y: number, w: number, h: number, c: string): void;
  p(x: number, y: number, c: string): void;
  d(cx: number, cy: number, r: number, c: string): void;
  e(cx: number, cy: number, rx: number, ry: number, c: string): void;
  l(x0: number, y0: number, x1: number, y1: number, c: string): void;
}
export interface Spr { c: HTMLCanvasElement; w: number; h: number; ox: number; oy: number; v: Map<string, HTMLCanvasElement> }

export function makeSpr(w: number, h: number, fn: (p: Painter) => void, outline = OUT, anchorY = 0.6): Spr {
  const W = w + 2, H = h + 2;
  const c = mkCanvas(W, H);
  const x = c.getContext("2d")!;
  const P: Painter = {
    r: (a, b, cw, ch, col) => { x.fillStyle = col; x.fillRect(a + 1, b + 1, cw, ch); },
    p: (a, b, col) => { x.fillStyle = col; x.fillRect(a + 1, b + 1, 1, 1); },
    d: (cx, cy, r, col) => {
      x.fillStyle = col;
      for (let j = -Math.ceil(r); j <= Math.ceil(r); j++)
        for (let i = -Math.ceil(r); i <= Math.ceil(r); i++)
          if (i * i + j * j <= r * r + 0.4) x.fillRect(Math.round(cx + i) + 1, Math.round(cy + j) + 1, 1, 1);
    },
    e: (cx, cy, rx, ry, col) => {
      x.fillStyle = col;
      for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j++)
        for (let i = -Math.ceil(rx); i <= Math.ceil(rx); i++)
          if ((i * i) / (rx * rx + 0.01) + (j * j) / (ry * ry + 0.01) <= 1.04) x.fillRect(Math.round(cx + i) + 1, Math.round(cy + j) + 1, 1, 1);
    },
    l: (x0, y0, x1, y1, col) => {
      x.fillStyle = col;
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) x.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) + 1, Math.round(y0 + ((y1 - y0) * i) / n) + 1, 1, 1);
    },
  };
  fn(P);
  // 1px auto outline
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const [or, og, ob] = rgb(outline);
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 40 ? 1 : 0;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (solid[k]) continue;
      if ((i > 0 && solid[k - 1]) || (i < W - 1 && solid[k + 1]) || (j > 0 && solid[k - W]) || (j < H - 1 && solid[k + W])) {
        d[k * 4] = or; d[k * 4 + 1] = og; d[k * 4 + 2] = ob; d[k * 4 + 3] = 255;
      }
    }
  x.putImageData(img, 0, 0);
  return { c, w: W, h: H, ox: Math.floor(W / 2), oy: Math.round(H * anchorY), v: new Map() };
}

/** Cached recoloured copy of a sprite (white flash, ice, ghost, silhouettes…). */
export function variant(s: Spr, key: string, fn: (r: number, g: number, b: number, a: number) => [number, number, number]): HTMLCanvasElement {
  let v = s.v.get(key);
  if (v) return v;
  v = mkCanvas(s.w, s.h);
  const x = v.getContext("2d")!;
  x.drawImage(s.c, 0, 0);
  const img = x.getImageData(0, 0, s.w, s.h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const o = fn(d[i], d[i + 1], d[i + 2], d[i + 3]);
    d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2];
  }
  x.putImageData(img, 0, 0);
  s.v.set(key, v);
  return v;
}
export const vWhite = (s: Spr) => variant(s, "w", () => [255, 255, 255]);
export const vIce = (s: Spr) => variant(s, "ice", (r, g, b) => { const l = (r + g + b) / 3; return [60 + l * 0.35, 150 + l * 0.5, 215 + l * 0.2]; });
export const vGhost = (s: Spr) => variant(s, "ghost", (r, g, b) => { const l = (r + g + b) / 3 / 255; return [110 + l * 120, 90 + l * 100, 190 + l * 65]; });
export const vSil = (s: Spr, col: string) => { const c = rgb(col); return variant(s, "sil" + col, () => c); };

/** Blit a sprite at integer coords; flip mirrors horizontally around x. */
export function blit(ctx: CanvasRenderingContext2D, s: Spr, img: HTMLCanvasElement, x: number, y: number, flip: boolean, dx = 0, dy = 0): void {
  const px = Math.round(x) + dx, py = Math.round(y) + dy - s.oy;
  if (flip) {
    ctx.save();
    ctx.translate(px, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -(s.w - s.ox), py);
    ctx.restore();
  } else ctx.drawImage(img, px - s.ox, py);
}

/* ------------------------------ primitives ------------------------------ */
export function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, a = 0.3): void {
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, rx * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
export function glowDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number): void {
  ctx.save();
  ctx.globalAlpha *= clamp(a, 0, 1);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
export function ringStroke(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number, lw = 1, dash?: number[]): void {
  ctx.save();
  ctx.globalAlpha *= clamp(a, 0, 1);
  ctx.strokeStyle = col; ctx.lineWidth = lw;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/* ------------------------------ 3x5 pixel font (A-Z 0-9 ! . : - + % / ' ?) ------------------------------ */
const G: Record<string, string> = {
  A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152",
  K: "55655", L: "44447", M: "77555", N: "75555", O: "25552", P: "65644", Q: "25573", R: "65655", S: "34216", T: "72222",
  U: "55557", V: "55552", W: "55577", X: "55255", Y: "55222", Z: "71247",
  "0": "75557", "1": "26227", "2": "61247", "3": "61216", "4": "55711", "5": "74616", "6": "34652", "7": "71222", "8": "25252", "9": "25316",
  "!": "22202", ".": "00002", ":": "02020", "-": "00700", "+": "02720", "%": "51245", "/": "11244", "'": "22000", "?": "61202", ",": "00024",
};
export const textW = (s: string, k = 1): number => s.length * 4 * k - k;
export function drawText(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, col: string, k = 1, outline: string | null = OUT, align: "l" | "c" | "r" = "l"): void {
  const s = str.toUpperCase();
  let cx = Math.round(x);
  if (align === "c") cx -= Math.floor(textW(s, k) / 2);
  else if (align === "r") cx -= textW(s, k);
  const cy = Math.round(y);
  const pass = (c: string, ox: number, oy: number) => {
    ctx.fillStyle = c;
    for (let i = 0; i < s.length; i++) {
      const g = G[s[i]];
      if (!g) continue;
      for (let r = 0; r < 5; r++) {
        const bits = g.charCodeAt(r) - 48;
        for (let b = 0; b < 3; b++) if (bits & (4 >> b)) ctx.fillRect(cx + (i * 4 + b) * k + ox, cy + r * k + oy, k, k);
      }
    }
  };
  if (outline) { pass(outline, k, 0); pass(outline, -k, 0); pass(outline, 0, k); pass(outline, 0, -k); }
  pass(col, 0, 0);
}

/** Comic speech bubble (world space, 1 unit = 1 art px). (x,y) = tail tip. */
export function drawBubble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, alpha = 1): void {
  const t = text.toUpperCase();
  const w = textW(t) + 7, h = 11;
  const bx = Math.round(x - w / 2), by = Math.round(y - h - 4);
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.fillStyle = OUT; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
  ctx.fillStyle = "#f6f1e2"; ctx.fillRect(bx, by, w, h);
  ctx.fillStyle = OUT;
  ctx.fillRect(bx, by, 1, 1); ctx.fillRect(bx + w - 1, by, 1, 1); ctx.fillRect(bx, by + h - 1, 1, 1); ctx.fillRect(bx + w - 1, by + h - 1, 1, 1);
  const tx = Math.round(x);
  ctx.fillRect(tx - 2, by + h, 5, 1); ctx.fillStyle = "#f6f1e2"; ctx.fillRect(tx - 1, by + h, 3, 1);
  ctx.fillStyle = OUT; ctx.fillRect(tx - 1, by + h + 1, 3, 1); ctx.fillStyle = "#f6f1e2"; ctx.fillRect(tx, by + h + 1, 1, 1);
  ctx.fillStyle = OUT; ctx.fillRect(tx, by + h + 2, 1, 1);
  drawText(ctx, t, bx + 4, by + 3, "#14161f", 1, null);
  ctx.restore();
}

/** Pixel-ish disc (used for crisp small orbs). */
export function pxDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string): void {
  ctx.fillStyle = col;
  const R = Math.ceil(r);
  for (let j = -R; j <= R; j++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - j * j) + 0.25));
    if (w >= 0) ctx.fillRect(Math.round(cx) - w, Math.round(cy) + j, w * 2 + 1, 1);
  }
}
