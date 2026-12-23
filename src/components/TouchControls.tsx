import { useCallback, useEffect, useRef, useState } from "react";
import type { ControlCfg, ControlId, HeroDef, HudState, TouchLayout } from "../game/types";
import type { Engine } from "../game/Engine";
import { weaponById } from "../game/content/weapons";
import { HeroPortrait, WeaponIcon } from "./Preview";
import { Stage2Buttons } from "./Stage2Hud";
import type { Insets } from "./useViewport";

/* ------------------------------------------------------------------ */
/* shared geometry (also used by the layout editor)                      */
/* ------------------------------------------------------------------ */
export const unitFor = (vw: number, vh: number) => Math.max(88, Math.min(150, Math.min(vw, vh) * 0.3));

export function controlSize(id: ControlId, cfg: ControlCfg, vw: number, vh: number): number {
  const u = unitFor(vw, vh);
  const base = id === "move" || id === "aim" ? u : id === "special" ? u * 0.66 : u * 0.46;
  return Math.round(base * cfg.scale);
}

export interface Rect {
  cx: number;
  cy: number;
  size: number;
}

/** Normalised (0..1, inside the safe area) -> pixel centre, clamped so the control stays fully on-screen. */
export function controlRect(id: ControlId, cfg: ControlCfg, vw: number, vh: number, ins: Insets): Rect {
  const size = controlSize(id, cfg, vw, vh);
  const x0 = ins.l;
  const x1 = vw - ins.r;
  const y0 = ins.t;
  const y1 = vh - ins.b;
  const cx = Math.max(x0 + size / 2, Math.min(x1 - size / 2, x0 + cfg.x * (x1 - x0)));
  const cy = Math.max(y0 + size / 2, Math.min(y1 - size / 2, y0 + cfg.y * (y1 - y0)));
  return { cx, cy, size };
}

/** inverse of controlRect: pixel centre -> normalised coordinates (clamped to the safe bounds) */
export function toNormalised(id: ControlId, cfg: ControlCfg, px: number, py: number, vw: number, vh: number, ins: Insets, snap: boolean): { x: number; y: number } {
  const size = controlSize(id, cfg, vw, vh);
  const x0 = ins.l;
  const x1 = vw - ins.r;
  const y0 = ins.t;
  const y1 = vh - ins.b;
  const cx = Math.max(x0 + size / 2, Math.min(x1 - size / 2, px));
  const cy = Math.max(y0 + size / 2, Math.min(y1 - size / 2, py));
  let x = (cx - x0) / Math.max(1, x1 - x0);
  let y = (cy - y0) / Math.max(1, y1 - y0);
  if (snap) {
    x = Math.round(x * 20) / 20;
    y = Math.round(y * 20) / 20;
  }
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
}

/* ------------------------------------------------------------------ */
/* presentational pieces                                                */
/* ------------------------------------------------------------------ */
export function StickVisual({ size, kx = 0, ky = 0, label, tint = "#5be3c9", active = false }: { size: number; kx?: number; ky?: number; label?: string; tint?: string; active?: boolean }) {
  const knob = Math.round(size * 0.42);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        border: `${Math.max(2, Math.round(size / 36))}px solid #000`,
        background: `radial-gradient(circle, rgba(10,24,20,0.5) 0 55%, rgba(30,70,58,0.55) 56% 100%)`,
        boxShadow: `inset 0 0 0 3px ${tint}55, 3px 3px 0 rgba(0,0,0,0.5)`,
        position: "relative",
        opacity: active ? 1 : 0.92,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: size / 2 - knob / 2 + kx,
          top: size / 2 - knob / 2 + ky,
          width: knob,
          height: knob,
          borderRadius: "50%",
          background: tint,
          border: "3px solid #000",
          boxShadow: "inset -3px -3px 0 rgba(0,0,0,0.3), inset 3px 3px 0 rgba(255,255,255,0.35)",
        }}
      />
      {label && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 2, textAlign: "center", fontSize: Math.max(8, size / 12), color: "#d9f3ea", textShadow: "1px 1px 0 #000" }}>{label}</div>
      )}
    </div>
  );
}

export function SpecialVisual({ size, hero, cd = 0, ready = true }: { size: number; hero: HeroDef; cd?: number; ready?: boolean }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        position: "relative",
        border: "3px solid #000",
        background: ready ? "radial-gradient(circle,#ffb13b 0 45%,#e8892b 46% 100%)" : "radial-gradient(circle,#2a4a40 0 45%,#1d3a30 46% 100%)",
        boxShadow: ready ? "0 0 0 3px #ffd23a88, 3px 3px 0 rgba(0,0,0,0.5)" : "3px 3px 0 rgba(0,0,0,0.5)",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        animation: ready ? "pulse 0.8s steps(2) infinite" : undefined,
      }}
    >
      <div style={{ transform: `scale(${Math.max(1, Math.floor(size / 40))})`, transformOrigin: "center", imageRendering: "pixelated" }}>
        <HeroPortrait hero={hero} scale={1} />
      </div>
      {!ready && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: `conic-gradient(rgba(0,0,0,0.72) ${Math.round(cd * 360)}deg, rgba(0,0,0,0) 0deg)`,
          }}
        />
      )}
      <div style={{ position: "absolute", bottom: 1, left: 0, right: 0, textAlign: "center", fontSize: Math.max(8, size / 7), color: "#fff", textShadow: "1px 1px 0 #000, -1px -1px 0 #000" }}>
        {ready ? "SP" : ""}
      </div>
    </div>
  );
}

export function WeaponVisual({ size, sprite, count = 1 }: { size: number; sprite: string; count?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        border: "3px solid #000",
        background: "radial-gradient(circle,#27493e 0 50%,#1a332b 51% 100%)",
        boxShadow: "3px 3px 0 rgba(0,0,0,0.5), inset 0 0 0 2px #5be3c966",
        display: "grid",
        placeItems: "center",
        position: "relative",
      }}
    >
      <WeaponIcon sprite={sprite} scale={Math.max(1, Math.floor(size / 36))} />
      {count > 1 && <div style={{ position: "absolute", bottom: 0, right: 3, fontSize: Math.max(8, size / 5), textShadow: "1px 1px 0 #000" }}>⟳</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* live controls                                                        */
/* ------------------------------------------------------------------ */
interface Props {
  engine: Engine | null;
  layout: TouchLayout;
  hud: HudState | null;
  hero: HeroDef;
  vw: number;
  vh: number;
  insets: Insets;
  haptic: (ms: number) => void;
}

interface StickState {
  active: boolean;
  bx: number;
  by: number;
  kx: number;
  ky: number;
}

export function TouchControls({ engine, layout, hud, hero, vw, vh, insets, haptic }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [mv, setMv] = useState<StickState>({ active: false, bx: 0, by: 0, kx: 0, ky: 0 });
  const [am, setAm] = useState<StickState>({ active: false, bx: 0, by: 0, kx: 0, ky: 0 });
  const movePtr = useRef<number | null>(null);
  const aimPtr = useRef<number | null>(null);

  const moveR = controlRect("move", layout.move, vw, vh, insets);
  const aimR = controlRect("aim", layout.aim, vw, vh, insets);
  const spR = controlRect("special", layout.special, vw, vh, insets);
  const wpR = controlRect("weapon", layout.weapon, vw, vh, insets);

  // release everything when the controls unmount (menus, pause...)
  useEffect(() => {
    return () => {
      engine?.setMove(0, 0);
      engine?.setAim(0, 0, false);
    };
  }, [engine]);

  const local = useCallback((e: React.PointerEvent) => {
    const r = layerRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }, []);

  /* ---- movement stick (fixed or dynamic) ---- */
  const moveDown = (e: React.PointerEvent) => {
    if (movePtr.current !== null) return;
    movePtr.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = local(e);
    let bx = moveR.cx;
    let by = moveR.cy;
    if (layout.moveMode === "dynamic") {
      const half = moveR.size / 2;
      bx = Math.max(insets.l + half, Math.min(vw - insets.r - half, p.x));
      by = Math.max(insets.t + half, Math.min(vh - insets.b - half, p.y));
    }
    setMv({ active: true, bx, by, kx: 0, ky: 0 });
    moveMove(e, bx, by);
  };
  const moveMove = (e: React.PointerEvent, cbx?: number, cby?: number) => {
    if (movePtr.current !== e.pointerId) return;
    const p = local(e);
    const bx = cbx ?? mv.bx;
    const by = cby ?? mv.by;
    const maxR = moveR.size * 0.4;
    let dx = p.x - bx;
    let dy = p.y - by;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setMv((s) => ({ ...s, active: true, bx, by, kx: dx, ky: dy }));
    const m = Math.min(1, Math.hypot(dx, dy) / maxR);
    if (m < 0.14) engine?.setMove(0, 0);
    else {
      const a = Math.atan2(dy, dx);
      engine?.setMove(Math.cos(a) * m, Math.sin(a) * m);
    }
  };
  const moveUp = (e: React.PointerEvent) => {
    if (movePtr.current !== e.pointerId) return;
    movePtr.current = null;
    setMv((s) => ({ ...s, active: false, kx: 0, ky: 0 }));
    engine?.setMove(0, 0);
  };

  /* ---- aim / shoot stick (fixed) ---- */
  const aimDown = (e: React.PointerEvent) => {
    if (aimPtr.current !== null) return;
    aimPtr.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setAm({ active: true, bx: aimR.cx, by: aimR.cy, kx: 0, ky: 0 });
    aimMove(e);
  };
  const aimMove = (e: React.PointerEvent) => {
    if (aimPtr.current !== e.pointerId) return;
    const p = local(e);
    const maxR = aimR.size * 0.4;
    let dx = p.x - aimR.cx;
    let dy = p.y - aimR.cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setAm({ active: true, bx: aimR.cx, by: aimR.cy, kx: dx, ky: dy });
    const m = Math.hypot(dx, dy) / maxR;
    if (m < 0.18) engine?.setAim(0, 0, false);
    else engine?.setAim(dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy), true);
  };
  const aimUp = (e: React.PointerEvent) => {
    if (aimPtr.current !== e.pointerId) return;
    aimPtr.current = null;
    setAm((s) => ({ ...s, active: false, kx: 0, ky: 0 }));
    engine?.setAim(0, 0, false);
  };

  const cdFrac = hud ? hud.spCd : 0;
  const ready = hud ? hud.spReady : true;
  const weapon = hud ? weaponById(engine?.p?.weapons[hud.weaponIdx]?.def.id ?? hero.startWeapon) : weaponById(hero.startWeapon);

  return (
    <div className="tc-layer" ref={layerRef}>
      {/* movement */}
      {layout.move.visible && (
        <>
          {layout.moveMode === "dynamic" && (
            <div
              className="tc-el"
              style={{ left: insets.l, top: Math.round(vh * 0.2), width: Math.round(vw * 0.48), bottom: insets.b, opacity: 0 }}
              onPointerDown={moveDown}
              onPointerMove={(e) => moveMove(e)}
              onPointerUp={moveUp}
              onPointerCancel={moveUp}
            />
          )}
          {layout.moveMode === "fixed" && (
            <div
              className="tc-el"
              style={{ left: moveR.cx - moveR.size * 0.65, top: moveR.cy - moveR.size * 0.65, width: moveR.size * 1.3, height: moveR.size * 1.3 }}
              onPointerDown={moveDown}
              onPointerMove={(e) => moveMove(e)}
              onPointerUp={moveUp}
              onPointerCancel={moveUp}
            />
          )}
          <div
            style={{
              position: "absolute",
              left: (mv.active ? mv.bx : moveR.cx) - moveR.size / 2,
              top: (mv.active ? mv.by : moveR.cy) - moveR.size / 2,
              pointerEvents: "none",
              opacity: layout.move.opacity * (mv.active || layout.moveMode === "fixed" ? 1 : 0.6),
            }}
          >
            <StickVisual size={moveR.size} kx={mv.kx} ky={mv.ky} label="MOVE" tint="#5be3c9" active={mv.active} />
          </div>
        </>
      )}

      {/* aim & shoot */}
      {layout.aim.visible && (
        <>
          <div
            className="tc-el"
            style={{ left: aimR.cx - aimR.size * 0.65, top: aimR.cy - aimR.size * 0.65, width: aimR.size * 1.3, height: aimR.size * 1.3 }}
            onPointerDown={aimDown}
            onPointerMove={aimMove}
            onPointerUp={aimUp}
            onPointerCancel={aimUp}
          />
          <div style={{ position: "absolute", left: aimR.cx - aimR.size / 2, top: aimR.cy - aimR.size / 2, pointerEvents: "none", opacity: layout.aim.opacity }}>
            <StickVisual size={aimR.size} kx={am.kx} ky={am.ky} label={layout.autoFire ? "AUTO" : "AIM"} tint={layout.autoFire ? "#ffd23a" : "#ff7a5a"} active={am.active} />
          </div>
        </>
      )}

      {/* special ability + Stage 2 Kawarimi / Overdrive buttons */}
      {layout.special.visible && (
        <div
          className="tc-el"
          style={{ left: spR.cx - spR.size / 2, top: spR.cy - spR.size / 2, width: spR.size, height: spR.size, opacity: layout.special.opacity, overflow: "visible" }}
        >
          <div
            style={{ width: "100%", height: "100%", borderRadius: "50%" }}
            onPointerDown={(e) => {
              e.preventDefault();
              engine?.pressSpecial();
              if (ready) haptic(18);
            }}
          >
            <SpecialVisual size={spR.size} hero={hero} cd={cdFrac} ready={ready} />
          </div>
          <div onPointerDown={(e) => e.stopPropagation()}>
            <Stage2Buttons
              hud={hud?.s2}
              onDash={() => {
                engine?.s2.pressDash();
                haptic(12);
              }}
              onOverdrive={() => {
                engine?.s2.pressOverdrive();
                haptic(20);
              }}
            />
          </div>
        </div>
      )}

      {/* weapon switch */}
      {layout.weapon.visible && (
        <div
          className="tc-el"
          style={{ left: wpR.cx - wpR.size / 2, top: wpR.cy - wpR.size / 2, width: wpR.size, height: wpR.size, opacity: layout.weapon.opacity, borderRadius: "50%" }}
          onPointerDown={(e) => {
            e.preventDefault();
            engine?.pressSwitch();
            haptic(8);
          }}
        >
          <WeaponVisual size={wpR.size} sprite={weapon.sprite} count={hud?.weaponCount ?? 1} />
        </div>
      )}
    </div>
  );
}
