/**
 * STAGE 2 — HUD pieces. All standalone, no Stage 1 imports.
 *   <PixelIcon/>        pixel icon for any Stage 2 key (j_* | sc:* | el:* | lb:* | it:* | orb:n)
 *   <ChakraBar/>        slim orange-gold bar — put it directly under the XP bar
 *   <AutoCastToggle/>   ON/OFF pill (HUD)   ·   <AutoCastSetting/>  full row (Settings screen)
 *   <Stage2Buttons/>    Kawarimi + Overdrive round buttons — render INSIDE the Special button's positioned wrapper
 */
import { useMemo, type CSSProperties } from "react";
import { jutsuIconURL } from "../game/jutsuSprites";
import { toggleAutoCast, usePrefs } from "../game/stage2/storage2";
import type { Stage2HudState } from "../game/stage2/model";

export function PixelIcon({ k, lv = 8, size = 32, className = "", style }: { k: string; lv?: number; size?: number; className?: string; style?: CSSProperties }) {
  const url = useMemo(() => jutsuIconURL(k, lv), [k, lv]);
  return <img src={url} alt="" draggable={false} width={size} height={size} className={className} style={{ imageRendering: "pixelated", width: size, height: size, ...style }} />;
}

export function ChakraBar({ hud, className = "" }: { hud?: Stage2HudState; className?: string }) {
  const pct = hud ? Math.max(0, Math.min(1, hud.chakra / hud.chakraMax)) * 100 : 0;
  const active = !!hud && hud.od > 0, ready = !!hud && hud.odReady;
  return (
    <div className={`relative h-[5px] w-full overflow-hidden border border-[#0b0d14] bg-[#1a1208] ${className}`} role="progressbar" aria-label="Chakra" aria-valuenow={Math.round(pct)}>
      <div
        className={`h-full ${ready ? "animate-pulse" : ""}`}
        style={{
          width: `${pct}%`,
          background: active ? "linear-gradient(90deg,#fff2a0,#ffd25a)" : "linear-gradient(90deg,#c8650f,#ffb13b 70%,#ffd25a)",
          boxShadow: active || ready ? "0 0 6px #ffb13b" : "none",
          transition: "width 120ms linear",
        }}
      />
      {/* pixel tick marks */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "repeating-linear-gradient(90deg,transparent 0 5px,rgba(0,0,0,.35) 5px 6px)" }} />
    </div>
  );
}

export function AutoCastToggle({ compact = false }: { compact?: boolean }) {
  const { autoCast } = usePrefs();
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggleAutoCast}
      aria-pressed={autoCast}
      title="Auto-Cast"
      className={`pointer-events-auto select-none border font-bold tracking-wider ${compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-1 text-[10px]"} ${
        autoCast ? "border-[#5be3c9] bg-[#0f2a22]/90 text-[#5be3c9]" : "border-[#8db3a3]/50 bg-black/60 text-[#8db3a3]"
      }`}
    >
      AUTO {autoCast ? "ON" : "OFF"}
    </button>
  );
}

export function AutoCastSetting() {
  const { autoCast } = usePrefs();
  return (
    <div className="flex items-center justify-between gap-3 border border-[#2f6a55] bg-[#0f201a] px-3 py-2">
      <div>
        <div className="text-xs font-bold text-[#e9f4ec]">Auto-Cast Jutsu</div>
        <div className="text-[10px] text-[#8db3a3]">ON: every jutsu fires by itself · OFF: only while you aim (selected jutsu)</div>
      </div>
      <button
        type="button"
        onClick={toggleAutoCast}
        aria-pressed={autoCast}
        className={`relative h-5 w-10 shrink-0 border ${autoCast ? "border-[#5be3c9] bg-[#0f3a2f]" : "border-[#2f6a55] bg-[#06100c]"}`}
      >
        <span className={`absolute top-0.5 h-3.5 w-4 ${autoCast ? "right-0.5 bg-[#5be3c9]" : "left-0.5 bg-[#8db3a3]"}`} />
      </button>
    </div>
  );
}

const round = "pointer-events-auto absolute flex touch-none select-none items-center justify-center rounded-full border-2 font-black";

/**
 * Mount inside the Special button's *outer positioned wrapper* (the element styled from layout.special).
 * The two buttons are anchored to it, so they follow the Layout Editor's move / scale / opacity / visibility for Special.
 */
export function Stage2Buttons({ hud, onDash, onOverdrive }: { hud?: Stage2HudState; onDash: () => void; onOverdrive: () => void }) {
  const cd = hud && hud.dashCd > 0 ? (hud.dashCd / hud.dashMax) * 100 : 0;
  const ready = !!hud?.odReady, active = !!hud && hud.od > 0;
  const swallow = (fn: () => void) => (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); fn(); };
  return (
    <>
      <button
        type="button"
        aria-label="Substitution Dash (Kawarimi)"
        onPointerDown={swallow(onDash)}
        className={`${round} h-10 w-10 border-[#e9f4ec]/70 bg-[#0f201a]/80`}
        style={{ right: "calc(100% + 8px)", bottom: "10%" }}
      >
        <PixelIcon k="fx:log" size={26} />
        {cd > 0 && <span className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(rgba(0,0,0,.72) ${cd}%, transparent 0)` }} />}
        {cd > 0 && <span className="absolute text-[10px] text-white">{Math.ceil(hud!.dashCd)}</span>}
      </button>
      <button
        type="button"
        aria-label="Chakra Overdrive (Sage Mode)"
        onPointerDown={swallow(onOverdrive)}
        disabled={!ready}
        className={`${round} h-10 w-10 text-[8px] leading-none ${ready ? "animate-pulse border-[#ffd25a] bg-[#3a2406]/90 text-[#ffd25a]" : active ? "border-[#ffd25a] bg-[#ffb13b]/30 text-[#fff2a0]" : "border-[#ffb13b]/30 bg-black/50 text-[#ffb13b]/40"}`}
        style={{ left: "50%", bottom: "calc(100% + 8px)", transform: "translateX(-50%)", boxShadow: ready || active ? "0 0 12px #ffb13b" : "none" }}
      >
        {active ? Math.ceil(hud!.od) : "SAGE"}
      </button>
    </>
  );
}
