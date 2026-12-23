import { useEffect, useRef, useState } from "react";
import { MenuShell } from "./MenuShell";
import { SpecialVisual, StickVisual, WeaponVisual, controlRect, toNormalised } from "./TouchControls";
import type { ControlId, HeroDef, TouchLayout } from "../game/types";
import { presetLayout, defaultLayout, type PresetName } from "../game/storage";
import { weaponById } from "../game/content/weapons";
import type { Insets } from "./useViewport";

interface Props {
  initial: TouchLayout;
  hero: HeroDef;
  vw: number;
  vh: number;
  insets: Insets;
  onSave: (l: TouchLayout) => void;
  onCancel: () => void;
}

const NAMES: Record<ControlId, string> = { move: "MOVE", aim: "AIM", special: "SPECIAL", weapon: "SWITCH" };
const IDS: ControlId[] = ["move", "aim", "special", "weapon"];

export function LayoutEditor({ initial, hero, vw, vh, insets, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState<TouchLayout>(() => JSON.parse(JSON.stringify(initial)) as TouchLayout);
  const [sel, setSel] = useState<ControlId>("move");
  const areaRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 400, h: 200 });
  const drag = useRef<{ id: ControlId; pid: number; sx: number; sy: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // preview keeps the exact aspect ratio of the real screen -> WYSIWYG normalised coordinates
  const k = Math.max(0.2, Math.min((box.w - 8) / vw, (box.h - 8) / vh));
  const pw = Math.round(vw * k);
  const ph = Math.round(vh * k);

  const rects = {
    move: controlRect("move", draft.move, vw, vh, insets),
    aim: controlRect("aim", draft.aim, vw, vh, insets),
    special: controlRect("special", draft.special, vw, vh, insets),
    weapon: controlRect("weapon", draft.weapon, vw, vh, insets),
  };

  const patch = (id: ControlId, p: Partial<TouchLayout["move"]>) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...p } }));

  const onDown = (id: ControlId) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSel(id);
    const r = rects[id];
    drag.current = { id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, cx: r.cx, cy: r.cy };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    const px = d.cx + (e.clientX - d.sx) / k;
    const py = d.cy + (e.clientY - d.sy) / k;
    setDraft((cur) => {
      const n = toNormalised(d.id, cur[d.id], px, py, vw, vh, insets, cur.snap);
      return { ...cur, [d.id]: { ...cur[d.id], x: n.x, y: n.y } };
    });
  };
  const onUp = (e: React.PointerEvent) => {
    if (drag.current?.pid === e.pointerId) drag.current = null;
  };

  const cfg = draft[sel];
  const weapon = weaponById(hero.startWeapon);

  const place = (id: ControlId, node: React.ReactNode) => {
    const r = rects[id];
    const c = draft[id];
    const s = r.size * k;
    return (
      <div
        key={id}
        onPointerDown={onDown(id)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={{
          position: "absolute",
          left: (r.cx - r.size / 2) * k,
          top: (r.cy - r.size / 2) * k,
          width: s,
          height: s,
          touchAction: "none",
          cursor: "grab",
          opacity: c.visible ? c.opacity : 0.28,
          outline: sel === id ? "2px dashed #ffd23a" : c.visible ? "none" : "2px dotted #8db3a3",
          outlineOffset: 3,
          borderRadius: "50%",
        }}
      >
        {node}
        <div style={{ position: "absolute", left: 0, right: 0, top: -13, textAlign: "center", fontSize: 9, color: "#ffd23a", pointerEvents: "none", textShadow: "1px 1px 0 #000" }}>
          {sel === id ? NAMES[id] : ""}
        </div>
      </div>
    );
  };

  const preset = (n: PresetName) => setDraft((d) => presetLayout(n, d));
  const chip = (on: boolean, label: string, fn: () => void) => (
    <button key={label} className={`pbtn sm ${on ? "" : "ghost"}`} style={{ minHeight: 26, padding: "1px 8px", fontSize: 10, background: on ? "#2f8f62" : undefined }} onClick={fn}>
      {on ? "✓ " : ""}
      {label}
    </button>
  );

  return (
    <MenuShell
      title="EDIT CONTROLS"
      titleAr="تعديل التحكم"
      noPad
      right={
        <div style={{ display: "flex", gap: 4 }}>
          {IDS.map((id) => (
            <button
              key={id}
              className={`pbtn sm ${sel === id ? "primary" : "ghost"}`}
              style={{ minWidth: 0, minHeight: 28, padding: "1px 8px", fontSize: 10, opacity: draft[id].visible ? 1 : 0.55 }}
              onClick={() => setSel(id)}
            >
              {NAMES[id]}
            </button>
          ))}
        </div>
      }
      footer={
        <div style={{ display: "flex", flexDirection: "column", gap: 5, width: "100%" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", justifyContent: "center", fontSize: 10 }}>
            <span style={{ color: "#ffd23a" }}>{NAMES[sel]}:</span>
            <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
              SCALE {Math.round(cfg.scale * 100)}%
              <input type="range" min={60} max={150} step={5} value={Math.round(cfg.scale * 100)} style={{ width: 90 }} onChange={(e) => patch(sel, { scale: Number(e.target.value) / 100 })} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
              OPACITY {Math.round(cfg.opacity * 100)}%
              <input type="range" min={25} max={100} step={5} value={Math.round(cfg.opacity * 100)} style={{ width: 90 }} onChange={(e) => patch(sel, { opacity: Number(e.target.value) / 100 })} />
            </label>
            {chip(cfg.visible, "VISIBLE", () => patch(sel, { visible: !cfg.visible }))}
            {chip(draft.snap, "SNAP GRID", () => setDraft((d) => ({ ...d, snap: !d.snap })))}
            {chip(draft.autoFire, "AUTO-FIRE", () => setDraft((d) => ({ ...d, autoFire: !d.autoFire })))}
            {chip(draft.haptics, "HAPTICS", () => setDraft((d) => ({ ...d, haptics: !d.haptics })))}
            {chip(draft.moveMode === "dynamic", draft.moveMode === "dynamic" ? "FLOATING STICK" : "FIXED STICK", () => setDraft((d) => ({ ...d, moveMode: d.moveMode === "dynamic" ? "fixed" : "dynamic" })))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", justifyContent: "center" }}>
            <button className="pbtn sm ghost" style={{ minHeight: 28 }} onClick={() => preset("default")}>
              Default
            </button>
            <button className="pbtn sm ghost" style={{ minHeight: 28 }} onClick={() => preset("compact")}>
              Compact
            </button>
            <button className="pbtn sm ghost" style={{ minHeight: 28 }} onClick={() => preset("wide")}>
              Wide
            </button>
            <button className="pbtn sm ghost" style={{ minHeight: 28 }} onClick={() => preset("left")}>
              Left-Handed
            </button>
            <button className="pbtn sm danger" style={{ minHeight: 28 }} onClick={() => setDraft(defaultLayout())}>
              Reset
            </button>
            <button className="pbtn sm ghost" style={{ minHeight: 28 }} onClick={onCancel}>
              Cancel
            </button>
            <button className="pbtn primary" style={{ minHeight: 32, minWidth: 110, fontSize: 14 }} onClick={() => onSave(draft)}>
              ✓ SAVE
            </button>
          </div>
        </div>
      }
    >
      <div ref={areaRef} style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", touchAction: "none", overflow: "hidden" }}>
        <div
          style={{
            position: "relative",
            width: pw,
            height: ph,
            border: "2px solid #2f6a55",
            background: "repeating-linear-gradient(90deg,#0f2a22 0 16px,#123329 16px 32px)",
            overflow: "hidden",
            touchAction: "none",
          }}
        >
          {draft.snap && (
            <div
              style={{
                position: "absolute",
                left: insets.l * k,
                right: insets.r * k,
                top: insets.t * k,
                bottom: insets.b * k,
                backgroundImage: "linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)",
                backgroundSize: `${((vw - insets.l - insets.r) * k) / 20}px ${((vh - insets.t - insets.b) * k) / 20}px`,
                pointerEvents: "none",
              }}
            />
          )}
          {/* safe-area frame + HUD stub */}
          <div style={{ position: "absolute", left: insets.l * k, right: insets.r * k, top: insets.t * k, bottom: insets.b * k, border: "1px dashed rgba(93,227,201,0.35)", pointerEvents: "none" }} />
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: Math.max(8, (44 + insets.t) * k), background: "rgba(3,8,6,0.7)", fontSize: 8, color: "#8db3a3", display: "grid", placeItems: "center", pointerEvents: "none" }}>HUD</div>
          <div style={{ position: "absolute", left: "50%", top: "50%", width: 20 * Math.max(1, Math.round(k * 3)), height: 24 * Math.max(1, Math.round(k * 3)), transform: "translate(-50%,-50%)", opacity: 0.0 }} />
          {place("move", <StickVisual size={rects.move.size * k} label="MOVE" tint="#5be3c9" />)}
          {place("aim", <StickVisual size={rects.aim.size * k} label={draft.autoFire ? "AUTO" : "AIM"} tint={draft.autoFire ? "#ffd23a" : "#ff7a5a"} />)}
          {place("special", <SpecialVisual size={rects.special.size * k} hero={hero} ready />)}
          {place("weapon", <WeaponVisual size={rects.weapon.size * k} sprite={weapon.sprite} count={2} />)}
        </div>
      </div>
    </MenuShell>
  );
}
