import type { HeroDef, HudState } from "../game/types";
import { HeroPortrait } from "./Preview";
import { fmtTime } from "./Menus";
import { ChakraBar, AutoCastToggle } from "./Stage2Hud";

interface Props {
  hud: HudState | null;
  hero: HeroDef;
  muted: boolean;
  showFps: boolean;
  onPause: () => void;
  onMute: () => void;
  onSpecial: () => void;
}

/** Slim in-game HUD (max-height 44px): HP + hero badge | wave/score | special, pause, mute */
export function HUD({ hud, hero, muted, showFps, onPause, onMute, onSpecial }: Props) {
  if (!hud) return null;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / hud.xpNext) * 100));
  const cd = Math.ceil(hud.spCd * (hero.special.cd || 1));
  return (
    <div className="hud-wrap">
      <div className="hud" style={{ position: "relative" }}>
        <div className="left">
          <div style={{ width: 26, height: 30, overflow: "hidden", display: "grid", placeItems: "center", border: "2px solid #000", background: "#16302a", flex: "0 0 auto" }}>
            <div style={{ transform: "translateY(2px)" }}>
              <HeroPortrait hero={hero} scale={1} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            <div className="bar" style={{ width: 112, height: 14 }}>
              <i style={{ width: `${hpPct}%`, background: hud.rage ? "repeating-linear-gradient(90deg,#ff8a1a 0 4px,#ff4d1a 4px 8px)" : undefined }} />
              <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 10, textShadow: "1px 1px 0 #000", color: "#fff" }}>
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div style={{ fontSize: 9, color: "#5be3c9" }}>
              LV {hud.level} · {hero.name.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="center">
          <div style={{ textAlign: "center", lineHeight: 1.15 }}>
            <div style={{ color: "#ffd23a", fontSize: 12 }}>
              WAVE {hud.wave}/{hud.waveMax}
            </div>
            <div style={{ fontSize: 11 }}>
              {hud.score.toLocaleString()} · {fmtTime(hud.time)}
              {showFps ? ` · ${hud.fps}FPS` : ""}
            </div>
          </div>
        </div>
        <div className="right">
          <AutoCastToggle compact />
          <button className={`hud-btn wide${hud.spReady ? " ready" : ""}`} onClick={onSpecial} aria-label="Special ability" title="Special (Space / Q)">
            <span style={{ fontSize: 10 }}>{hud.spReady ? hero.special.name.toUpperCase() : `${cd}s`}</span>
          </button>
          <button className="hud-btn" onClick={onMute} aria-label={muted ? "Unmute" : "Mute"} style={{ fontSize: 9, background: muted ? "#7a2a34" : undefined }}>
            {muted ? "OFF" : "SND"}
          </button>
          <button className="hud-btn" onClick={onPause} aria-label="Pause">
            ❚❚
          </button>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, background: "#0a1410" }}>
          <div style={{ width: `${xpPct}%`, height: "100%", background: "#5be3c9" }} />
        </div>
      </div>
      <ChakraBar hud={hud.s2} />
      {hud.boss && (
        <div style={{ display: "flex", justifyContent: "center", padding: "3px 0" }}>
          <div style={{ width: "min(360px, 60%)", fontSize: 10, textAlign: "center", textShadow: "1px 1px 0 #000", color: "#ff7a7a" }}>
            {hud.boss.name.toUpperCase()}
            <div className="bar" style={{ height: 9 }}>
              <i style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.max) * 100)}%`, background: "repeating-linear-gradient(90deg,#ff2a3a 0 4px,#b81a28 4px 8px)" }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
