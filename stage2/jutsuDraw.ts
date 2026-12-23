/**
 * STAGE 2 — drawing for jutsu shots + fx. World space, 1 unit = 1 art pixel
 * (same coordinate convention as Stage 1's drawFx / drawSpr).
 */
import type { Stage2 } from "./Stage2";
import type { Shot } from "./model";
import { drawJ, jutsuSprite, pxDisc, pxLine, pxRing, type Tier } from "../jutsuSprites";

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function jag(ctx: CanvasRenderingContext2D, pts: number[][], col: string, w: number, amp = 4) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(2, Math.floor(len / 9));
    const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1);
    let px = x0, py = y0;
    for (let j = 1; j <= k; j++) {
      const f = j / k, o = j === k ? 0 : rnd(-amp, amp);
      const qx = x0 + (x1 - x0) * f + nx * o, qy = y0 + (y1 - y0) * f + ny * o;
      pxLine(ctx, px, py, qx, qy, col, w);
      px = qx; py = qy;
    }
  }
}

/** Under-entity layer: flames, spikes, smoke, telegraphs. */
export function drawJutsuGround(s: Stage2, ctx: CanvasRenderingContext2D) {
  for (const f of s.flames) {
    const fade = Math.min(1, (f.dur - f.t) / 0.6), t8 = Math.floor(f.t * 8);
    const c0 = f.black ? "#0d0a14" : "#c93a16", c1 = f.black ? "#2e1a52" : "#ff7a2f", tip = f.black ? "#7a5cff" : "#ffd25a";
    pxDisc(ctx, f.x, f.y + 1, f.r, c0, 0.38 * fade);
    pxRing(ctx, f.x, f.y + 1, f.r, tip, 0.7 * fade, 1);
    const n = Math.ceil(f.r / 2.6);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + f.x, rr = ((i + 1) / n) * f.r * 0.9, x = Math.round(f.x + Math.cos(a) * rr), y = Math.round(f.y + Math.sin(a) * rr * 0.7);
      const h = 4 + ((i * 7 + t8) % 5);
      ctx.globalAlpha = fade;
      ctx.fillStyle = c1; ctx.fillRect(x - 1, y - h, 3, h);
      ctx.fillStyle = c0; ctx.fillRect(x, y - h + 1, 1, h - 1);
      ctx.fillStyle = tip; ctx.fillRect(x, y - h - 2, 1, 2);
      ctx.globalAlpha = 1;
    }
  }
  for (const f of s.fx) {
    if (f.t < 0) continue;
    const d = f.d;
    if (f.k === "spikes") {
      for (let i = 0; i < d.len; i++) {
        const age = f.t - i * 0.05;
        if (age < 0) continue;
        const prof = age < 0.12 ? age / 0.12 : age < 0.5 ? 1 : Math.max(0, 1 - (age - 0.5) / 0.2);
        const H = Math.round((9 + 5 * (d.st.size - 1)) * prof * (0.8 + 0.2 * ((i * 5) % 3) / 2 + 0.2));
        if (H < 1) continue;
        const x = Math.round(f.x + Math.cos(d.a) * (14 + i * 13)), y = Math.round(f.y + Math.sin(d.a) * (14 + i * 13)) + 3;
        for (let r = 0; r < H; r++) {
          const w = Math.max(1, Math.round(6 * (1 - r / H)));
          ctx.fillStyle = r > H * 0.7 ? d.st.rim : "#b08a55";
          ctx.fillRect(x - (w >> 1), y - r, w, 1);
          ctx.fillStyle = "#6b4a2a"; ctx.fillRect(x + (w >> 1), y - r, 1, 1);
        }
      }
    } else if (f.k === "smoke") {
      const pr = Math.min(1, f.t / 0.5), R = d.R * (1 - (1 - pr) * (1 - pr)), fade = Math.max(0, (f.t - 0.5) / 0.25);
      pxDisc(ctx, f.x, f.y, R, "#cfd6d9", 0.26 * (1 - fade));
      for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + f.t * 2; pxDisc(ctx, f.x + Math.cos(a) * R * 0.82, f.y + Math.sin(a) * R * 0.82, 4 + pr * 5, i % 2 ? "#e6ebed" : "#ffffff", 0.5 * (1 - fade)); }
      pxRing(ctx, f.x, f.y, R, d.st.rim, 0.7 * (1 - fade), 1);
    } else if (f.k === "kirin") {
      const p = Math.min(1, f.t / d.tele);
      if (f.t < d.tele + 0.1) {
        pxDisc(ctx, f.x, f.y, d.R * p, "#000000", 0.2);
        pxRing(ctx, f.x, f.y, d.R * (1 - 0.15 * Math.sin(f.t * 30)), d.st.rim, 0.5 + 0.5 * p, 1);
        pxRing(ctx, f.x, f.y, d.R * 0.55, "#ffffff", 0.5 * p, 1);
        if (Math.random() < 0.6) { ctx.fillStyle = d.st.rim; ctx.fillRect(Math.round(f.x + rnd(-d.R, d.R)), Math.round(f.y - rnd(8, 60) * p), 1, 2); }
      }
    }
  }
}

function drawShot(ctx: CanvasRenderingContext2D, sh: Shot) {
  const st = sh.st, tier = st.tier as Tier, yo = sh.d?.h ?? 0;
  if (st.aura) pxDisc(ctx, sh.x, sh.y - yo, sh.r + 4, st.rim, 0.15 + 0.05 * Math.sin(sh.t * 14));
  if (st.gold) pxRing(ctx, sh.x, sh.y - yo, sh.r + 5, "#ffd24a", 0.35, 1);
  switch (sh.k) {
    case "dragon": {
      const hist: number[][] = sh.d.hist;
      for (let i = 20; i >= 4; i -= 4) {
        const h = hist[Math.min(i, hist.length - 1)];
        if (h) drawJ(ctx, jutsuSprite("j_suiton_seg", tier, 0, 0), h[0], h[1], 1, 0.35 + 0.65 * (1 - i / 24));
      }
      drawJ(ctx, jutsuSprite("j_suiton", tier, sh.ang, Math.floor(sh.t * 10) & 1), sh.x, sh.y);
      break;
    }
    case "tag": {
      const blink = sh.t > sh.life - 0.45 && Math.floor(sh.t * 18) % 2 === 0;
      if (sh.t >= sh.d.fly) { pxRing(ctx, sh.x, sh.y, sh.d.R, "#ff5a3c", blink ? 0.6 : 0.18, 1); pxDisc(ctx, sh.x, sh.y + 1, 4, "#000", 0.25); }
      if (!blink || sh.t < sh.d.fly) drawJ(ctx, jutsuSprite("j_tag", tier, sh.t < sh.d.fly ? sh.t * 18 : 0, Math.floor(sh.t * 12) & 1), sh.x, sh.y - yo, 0.7);
      else drawJ(ctx, jutsuSprite("j_tag", tier, 0, 1), sh.x, sh.y, 0.7, 0.55);
      break;
    }
    case "orb": {
      pxDisc(ctx, sh.x, sh.y, sh.r + 3, "#6fd0ff", 0.22);
      drawJ(ctx, jutsuSprite(sh.spr, tier, sh.ang, Math.floor(sh.t * 14) & 1), sh.x, sh.y, Math.max(1, sh.r / 9));
      break;
    }
    case "vortex": {
      pxRing(ctx, sh.x, sh.y, sh.d.PR * (0.7 + 0.3 * Math.sin(sh.t * 10)), "#8fe0ff", 0.25, 1);
      pxRing(ctx, sh.x, sh.y, sh.d.PR * 0.5, "#ffffff", 0.2, 1);
      drawJ(ctx, jutsuSprite(sh.spr, tier, sh.ang, Math.floor(sh.t * 14) & 1), sh.x, sh.y);
      break;
    }
    case "boom": {
      pxDisc(ctx, sh.x, sh.y, sh.r + 2, st.rim, 0.12);
      drawJ(ctx, jutsuSprite(sh.spr, tier, sh.ang, 0), sh.x, sh.y);
      break;
    }
    case "fire":
      pxDisc(ctx, sh.x, sh.y, sh.r + 4, "#ff7a2f", 0.2);
      drawJ(ctx, jutsuSprite(sh.spr, tier, sh.ang, Math.floor(sh.t * 14) & 1), sh.x, sh.y);
      break;
    default:
      drawJ(ctx, jutsuSprite(sh.spr, tier, sh.ang, Math.floor(sh.t * 12) & 1), sh.x, sh.y - yo);
  }
}

/** Above-entity layer: projectiles, clones, lightning, blasts, sweeps. */
export function drawJutsuTop(s: Stage2, ctx: CanvasRenderingContext2D) {
  for (const c of s.clones) {
    const fade = Math.min(1, (c.dur - c.t) / 0.4, c.t / 0.15 + 0.2);
    pxDisc(ctx, c.x, c.y + 8, 6, "#000", 0.25 * fade);
    drawJ(ctx, jutsuSprite("j_clones", c.st.tier as Tier, 0, 0), c.x, c.y, 1, 0.78 * fade);
  }
  for (const sh of s.shots) drawShot(ctx, sh);
  for (const f of s.fx) {
    if (f.t < 0) continue;
    const d = f.d, p = Math.min(1, f.t / f.dur);
    switch (f.k) {
      case "boom":
        pxDisc(ctx, f.x, f.y, d.R * (0.35 + 0.5 * p), d.col2, (1 - p) * 0.55);
        pxDisc(ctx, f.x, f.y, d.R * 0.5 * (1 - p), "#ffffff", 1 - p);
        pxRing(ctx, f.x, f.y, d.R * (0.4 + 0.6 * p), d.col, 1 - p, 2);
        break;
      case "ring":
        pxRing(ctx, f.x, f.y, d.R * (0.25 + 0.75 * p), d.col, 1 - p, 2);
        pxRing(ctx, f.x, f.y, d.R * (0.15 + 0.6 * p), "#ffffff", (1 - p) * 0.5, 1);
        break;
      case "bolt":
        ctx.globalAlpha = 1 - p * 0.6;
        jag(ctx, d.pts, d.col, d.w + 2, 5);
        jag(ctx, d.pts, "#ffffff", d.w, 3);
        ctx.globalAlpha = 1;
        break;
      case "beam": {
        const x1 = f.x + Math.cos(d.a) * d.L, y1 = f.y + Math.sin(d.a) * d.L, pts = [[f.x, f.y], [x1, y1]];
        pxLine(ctx, f.x, f.y, x1, y1, d.col, 7, (1 - p) * 0.35);
        jag(ctx, pts, d.col, 4, 3); jag(ctx, pts, "#ffffff", 2, 2);
        break;
      }
      case "kirin":
        if (f.t >= d.tele) {
          const q = (f.t - d.tele) / 0.3;
          if (q < 1) {
            const pts: number[][] = [];
            for (let i = 0; i <= 7; i++) pts.push([f.x + (i === 7 ? 0 : rnd(-7, 7)), f.y - 190 + (190 * i) / 7]);
            ctx.globalAlpha = 1 - q * 0.7;
            jag(ctx, pts, d.st.rim, 6, 6); jag(ctx, pts, "#ffffff", 3, 3);
            ctx.globalAlpha = 1;
            drawJ(ctx, jutsuSprite("j_kirin", d.st.tier as Tier, Math.PI / 2, 0), f.x, f.y - 12, 1.6, 1 - q);
          }
        }
        break;
      case "sweep": {
        const cover = -d.arc / 2 + d.arc * Math.min(1, f.t / (f.dur * 0.85)), fade = 1 - Math.max(0, (f.t - f.dur * 0.85) / (f.dur * 0.15));
        for (let u = 0; u <= 1; u += 0.03) {
          const th = d.a + cover - u * 1.5, w = Math.max(1, Math.round(9 * (1 - u))), rr = d.R * 0.82;
          if (th < d.a - d.arc / 2) break;
          const cx = Math.cos(th), cy = Math.sin(th);
          pxLine(ctx, f.x + cx * (rr - w), f.y + cy * (rr - w), f.x + cx * (rr + w), f.y + cy * (rr + w), u < 0.15 ? "#ffffff" : u < 0.5 ? "#ffd0ff" : d.st.col, 2, fade * (1 - u * 0.5));
        }
        const hx = f.x + Math.cos(d.a + cover) * d.R * 0.82, hy = f.y + Math.sin(d.a + cover) * d.R * 0.82;
        drawJ(ctx, jutsuSprite("j_susanoo", d.st.tier as Tier, d.a + cover + Math.PI / 2 + 0.6, 0), hx, hy, 1.3, fade);
        break;
      }
      case "cleave": {
        const head = d.a + d.dir * (-1.05 + 2.1 * p), fade = 1 - p * 0.5;
        for (let u = 0; u <= 1; u += 0.04) {
          const th = head - d.dir * u * 1.3, w = Math.max(1, Math.round(6 * (1 - u))), rr = d.R * 0.8, cx = Math.cos(th), cy = Math.sin(th);
          pxLine(ctx, f.x + cx * (rr - w), f.y + cy * (rr - w), f.x + cx * (rr + w), f.y + cy * (rr + w), u < 0.2 ? "#ffffff" : u < 0.6 ? d.st.rim : d.st.col, 2, fade);
        }
        break;
      }
      case "slice":
        for (let i = 0; i < 7; i++) { const a = (i * TAU) / 7 + 0.3; pxLine(ctx, f.x + Math.cos(a) * d.R * 0.2, f.y + Math.sin(a) * d.R * 0.2, f.x + Math.cos(a) * d.R * (0.5 + 0.5 * p), f.y + Math.sin(a) * d.R * (0.5 + 0.5 * p), i % 2 ? d.col : "#ffffff", 1, 1 - p); }
        pxRing(ctx, f.x, f.y, d.R * (0.4 + 0.6 * p), d.col, 1 - p, 1);
        break;
      case "puff":
        for (let i = 0; i < d.n; i++) { const a = (i * TAU) / d.n + 0.5, r = 3 + p * 13; pxDisc(ctx, f.x + Math.cos(a) * r * 0.8, f.y + Math.sin(a) * r * 0.6 - p * 4, 3 + p * 4, i % 2 ? "#ffffff" : "#dfe6e8", (1 - p) * 0.9); }
        pxDisc(ctx, f.x, f.y - p * 3, 5 + p * 5, "#ffffff", (1 - p) * 0.6);
        break;
    }
  }
}
