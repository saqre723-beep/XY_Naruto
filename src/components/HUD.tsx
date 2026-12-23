import type { HeroDef, HudState } from "../game/types";
import { HeroPortrait } from "./Preview";
import { fmtTime } from "./Menus";
import { AutoCastToggle } from "./Stage2Hud";
import { HudCompact } from "./HudCompact";

interface Props {
  hud: HudState | null;
  hero: HeroDef;
  muted: boolean;
  showFps: boolean;
  onPause: () => void;
  onMute: () => void;
  onSpecial: () => void;
}

/** Compact in-game HUD (Stage 3 HudCompact: 30px row + 2px XP + 3px Chakra flush at top:0) */
export function HUD({ hud, hero, muted, showFps, onPause, onMute, onSpecial }: Props) {
  if (!hud) return null;
  const xpPct = hud.xpNext > 0 ? Math.max(0, Math.min(1, hud.xp / hud.xpNext)) : 0;
  const cd = Math.ceil(hud.spCd * (hero.special.cd || 1));
  return (
    <HudCompact
      hp={hud.hp}
      maxHp={hud.maxHp}
      level={hud.level}
      xpPct={xpPct}
      score={hud.score}
      wave={hud.wave}
      s2={hud.s2}
      s3={hud.s3}
      portrait={
        <div style={{ width: 22, height: 24, overflow: "hidden", display: "grid", placeItems: "center", border: "1px solid #000", background: "#16302a", flex: "0 0 auto" }}>
          <div style={{ transform: "scale(0.85) translateY(1px)" }}>
            <HeroPortrait hero={hero} scale={1} />
          </div>
        </div>
      }
      right={
        <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
          <span style={{ fontSize: 9, color: "#9fd8c6", whiteSpace: "nowrap", marginRight: 2 }}>
            {fmtTime(hud.time)}
            {showFps ? ` · ${hud.fps}` : ""}
          </span>
          <AutoCastToggle compact />
          <button
            className={`hud-btn wide${hud.spReady ? " ready" : ""}`}
            style={{ height: 22, minWidth: 34, padding: "0 5px", fontSize: 9 }}
            onClick={onSpecial}
            aria-label="Special ability"
            title="Special (Space / Q)"
          >
            <span>{hud.spReady ? hero.special.name.toUpperCase() : `${cd}s`}</span>
          </button>
          <button
            className="hud-btn"
            style={{ width: 28, height: 22, fontSize: 8, background: muted ? "#7a2a34" : undefined }}
            onClick={onMute}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "OFF" : "SND"}
          </button>
          <button className="hud-btn" style={{ width: 24, height: 22, fontSize: 10 }} onClick={onPause} aria-label="Pause">
            ❚❚
          </button>
        </div>
      }
    />
  );
}
