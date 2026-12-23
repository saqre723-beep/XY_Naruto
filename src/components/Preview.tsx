import { useEffect, useRef } from "react";
import type { HeroDef } from "../game/types";
import { heroPortraitURL, heroSprite, projSprite, weaponIconURL } from "../game/sprites";

export function HeroPortrait({ hero, scale = 3 }: { hero: HeroDef; scale?: number }) {
  return (
    <img
      className="pix"
      alt={hero.name}
      draggable={false}
      src={heroPortraitURL(hero.id, hero.look)}
      style={{ width: 20 * scale, height: 24 * scale, imageRendering: "pixelated" }}
    />
  );
}

/** Animated running preview (integer-scaled, crisp). */
export function HeroAnim({ hero, scale = 6 }: { hero: HeroDef; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    let i = 0;
    const draw = () => {
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, 20, 24);
      const fr = [0, 1, 0, 3][i % 4];
      const s = heroSprite(hero.id, hero.look, fr, 1);
      g.drawImage(s.c, 0, 0);
      i++;
    };
    draw();
    const t = window.setInterval(draw, 140);
    return () => window.clearInterval(t);
  }, [hero]);
  return (
    <canvas
      ref={ref}
      className="pix"
      width={20}
      height={24}
      style={{ width: 20 * scale, height: 24 * scale, imageRendering: "pixelated" }}
    />
  );
}

export function WeaponIcon({ sprite, scale = 2 }: { sprite: string; scale?: number }) {
  const dims = sprite === "fist" ? { w: 14, h: 12 } : (() => {
    const s = projSprite(sprite, 0);
    return { w: s.w, h: s.h };
  })();
  return (
    <img
      className="pix"
      alt=""
      draggable={false}
      src={weaponIconURL(sprite)}
      style={{ width: dims.w * scale, height: dims.h * scale, imageRendering: "pixelated" }}
    />
  );
}

export function StatBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, margin: "2px 0" }}>
      <span style={{ width: 38 }} className="dim">
        {label}
      </span>
      <div style={{ flex: 1, height: 8, background: "#0a1410", border: "2px solid #000" }}>
        <div style={{ width: `${Math.min(100, (value / max) * 100)}%`, height: "100%", background: color }} />
      </div>
      <span style={{ width: 30, textAlign: "right" }}>{value}</span>
    </div>
  );
}
