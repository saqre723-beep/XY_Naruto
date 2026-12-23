import { useState } from "react";
import { MenuShell } from "./MenuShell";
import { HeroAnim, HeroPortrait, StatBar, WeaponIcon } from "./Preview";
import { AutoCastSetting } from "./Stage2Hud";
import { RecordsStrip } from "./Stage3Select";
import { HEROES, heroById } from "../game/content/characters";
import { STAGES, stageById } from "../game/content/stages";
import { PLANNED_WEAPONS, WEAPONS, weaponById } from "../game/content/weapons";
import type { HeroDef, HudState, RunResult, Score, Settings, UpgradeChoice } from "../game/types";

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ------------------------------------------------------------------ */
/* START                                                                */
/* ------------------------------------------------------------------ */
interface StartProps {
  heroId: string;
  stageId: string;
  scores: Score[];
  muted: boolean;
  onMute: () => void;
  go: (s: "heroes" | "stages" | "arsenal" | "settings" | "editor") => void;
  onPlay: () => void;
}

export function StartScreen({ heroId, stageId, scores, muted, onMute, go, onPlay }: StartProps) {
  const hero = heroById(heroId);
  const stage = stageById(stageId);
  const best = scores[0];
  return (
    <MenuShell
      title="X Y SHINOBI"
      titleAr="إكس واي شينوبي"
      right={
        <button className="pbtn sm" onClick={onMute} aria-label="Toggle sound">
          {muted ? "SOUND OFF" : "SOUND ON"}
        </button>
      }
      footer={
        <>
          <button className="pbtn ghost" onClick={() => go("editor")}>
            Edit Controls
          </button>
          <button className="pbtn primary" onClick={onPlay}>
            ▶ PLAY
          </button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "stretch", minHeight: "100%" }}>
        <div className="panel" style={{ flex: "1 1 230px", display: "flex", gap: 12, alignItems: "center", justifyContent: "center" }}>
          <HeroAnim hero={hero} scale={6} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11 }} className="dim">
              YOUR SHINOBI
            </div>
            <div style={{ fontSize: 20, color: "#ffb13b", textShadow: "2px 2px 0 #000" }}>{hero.name.toUpperCase()}</div>
            <div className="ar" style={{ fontSize: 16 }}>
              {hero.nameAr}
            </div>
            <div style={{ fontSize: 11, marginTop: 4 }} className="dim">
              {hero.title}
            </div>
            <div style={{ fontSize: 11, marginTop: 8 }} className="dim">
              STAGE
            </div>
            <div style={{ fontSize: 12 }}>{stage.name}</div>
            <div className="ar" style={{ fontSize: 12 }}>
              {stage.nameAr}
            </div>
            <div style={{ fontSize: 11, marginTop: 8 }}>
              BEST: <span style={{ color: "#ffd23a" }}>{best ? best.score.toLocaleString("en-US") : "—"}</span>
            </div>
          </div>
        </div>
        <div style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {(
              [
                ["heroes", "HEROES", "الأبطال"],
                ["stages", "STAGES", "المراحل"],
                ["arsenal", "ARSENAL", "الترسانة"],
                ["settings", "SETTINGS", "الإعدادات"],
              ] as const
            ).map(([k, en, ar]) => (
              <button key={k} className="pbtn" style={{ minHeight: 48, display: "flex", flexDirection: "column", gap: 0, lineHeight: 1.2 }} onClick={() => go(k)}>
                <span>{en}</span>
                <span className="ar" style={{ fontSize: 12, opacity: 0.8 }}>
                  {ar}
                </span>
              </button>
            ))}
          </div>
          <div className="panel" style={{ fontSize: 11, lineHeight: 1.6 }}>
            <div style={{ color: "#5be3c9", marginBottom: 2 }}>CONTROLS</div>
            <div>WASD / ARROWS — MOVE</div>
            <div>MOUSE — AIM &amp; SHOOT · F — AUTO-FIRE</div>
            <div>SPACE / Q — SPECIAL · TAB — SWITCH JUTSU</div>
            <div>SHIFT — KAWARIMI · E — OVERDRIVE</div>
            <div>P / ESC — PAUSE</div>
            <div className="dim" style={{ marginTop: 3 }}>
              TOUCH: LEFT STICK MOVES · RIGHT STICK AIMS &amp; SHOOTS
            </div>
          </div>
        </div>
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* HEROES                                                               */
/* ------------------------------------------------------------------ */
export function HeroesScreen({ current, onSelect, onBack }: { current: string; onSelect: (id: string) => void; onBack: () => void }) {
  const [sel, setSel] = useState(current);
  const h: HeroDef = heroById(sel);
  const w = weaponById(h.startWeapon);
  const hp = Math.round(h.baseHp * h.mods.hpMult);
  const spd = Math.round(h.baseSpeed * h.mods.speedMult);
  return (
    <MenuShell
      title="HEROES"
      titleAr="الأبطال"
      onBack={onBack}
      right={<span className="tag">10 / 10 UNLOCKED</span>}
      noPad
      footer={
        <>
          <button className="pbtn ghost" onClick={onBack}>
            Cancel
          </button>
          <button className="pbtn primary" onClick={() => onSelect(sel)}>
            ✓ SELECT {h.name.toUpperCase()}
          </button>
        </>
      }
    >
      <div className="split" style={{ padding: 10 }}>
        <div className="col grow">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))", gap: 8 }}>
            {HEROES.map((x) => (
              <div key={x.id} className={`card${x.id === sel ? " sel" : ""}`} onClick={() => setSel(x.id)}>
                <HeroPortrait hero={x} scale={3} />
                <div style={{ fontSize: 12, marginTop: 2 }}>{x.name.toUpperCase()}</div>
                <div className="ar dim" style={{ fontSize: 12 }}>
                  {x.nameAr}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="col side">
          <div className="panel">
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <HeroAnim hero={h} scale={4} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, color: "#ffb13b" }}>{h.name.toUpperCase()}</div>
                <div className="ar" style={{ fontSize: 15 }}>
                  {h.nameAr}
                </div>
                <div className="dim" style={{ fontSize: 11 }}>
                  {h.title} · <span className="ar">{h.titleAr}</span>
                </div>
              </div>
            </div>
            <div style={{ marginTop: 8 }}>
              <StatBar label="HP" value={hp} max={150} color="#ff5a4d" />
              <StatBar label="SPEED" value={spd} max={110} color="#5be3c9" />
              <StatBar label="ARMOR" value={h.mods.armor} max={6} color="#9fb4c8" />
            </div>
            <div style={{ fontSize: 11, marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <WeaponIcon sprite={w.sprite} scale={2} />
              <span>
                <span className="dim">START: </span>
                {w.name}
              </span>
            </div>
            <div style={{ fontSize: 11, marginTop: 8 }}>
              <div style={{ color: "#5be3c9" }}>
                PASSIVE · {h.passive.name} · <span className="ar">{h.passive.nameAr}</span>
              </div>
              <div className="dim">{h.passive.desc}</div>
            </div>
            <div style={{ fontSize: 11, marginTop: 8 }}>
              <div style={{ color: "#ffb13b" }}>
                SPECIAL · {h.special.name} · <span className="ar">{h.special.nameAr}</span> · {h.special.cd}s
              </div>
              <div className="dim">{h.special.desc}</div>
            </div>
          </div>
        </div>
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* STAGES                                                               */
/* ------------------------------------------------------------------ */
export function StagesScreen({ current, onSelect, onBack }: { current: string; onSelect: (id: string) => void; onBack: () => void }) {
  const [sel, setSel] = useState(current);
  return (
    <MenuShell
      title="STAGES"
      titleAr="المراحل"
      onBack={onBack}
      footer={
        <>
          <button className="pbtn ghost" onClick={onBack}>
            Cancel
          </button>
          <button className="pbtn primary" disabled={!stageById(sel).playable} onClick={() => onSelect(sel)}>
            ✓ SELECT STAGE
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
        {STAGES.map((s, i) => (
          <div key={s.id} className={`card${s.id === sel ? " sel" : ""}${s.playable ? "" : " locked"}`} style={{ textAlign: "left" }} onClick={() => s.playable && setSel(s.id)}>
            <div
              style={{
                height: 46,
                marginBottom: 6,
                border: "2px solid #000",
                background: `repeating-linear-gradient(90deg, ${s.palette.floors[0]} 0 8px, ${s.palette.floors[1]} 8px 16px)`,
                display: "grid",
                placeItems: "center",
                fontSize: 18,
                color: "#fff",
                textShadow: "2px 2px 0 #000",
              }}
            >
              {s.playable ? `STAGE ${i + 1}` : `LOCKED · ${i + 1}`}
            </div>
            <div style={{ fontSize: 13 }}>{s.name}</div>
            <div className="ar" style={{ fontSize: 13 }}>
              {s.nameAr}
            </div>
            <div className="dim" style={{ fontSize: 11, marginTop: 3 }}>
              {s.subtitle}
            </div>
            <div style={{ fontSize: 11, marginTop: 4 }}>
              BOSS: <span style={{ color: s.playable ? "#ff7a7a" : "#8db3a3" }}>{s.playable ? s.boss.name : "???"}</span>
            </div>
          </div>
        ))}
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* ARSENAL                                                              */
/* ------------------------------------------------------------------ */
export function ArsenalScreen({ onBack }: { onBack: () => void }) {
  const locked = Math.max(0, PLANNED_WEAPONS - WEAPONS.length);
  return (
    <MenuShell
      title="ARSENAL"
      titleAr="الترسانة"
      onBack={onBack}
      right={
        <span className="tag">
          {WEAPONS.length} / {PLANNED_WEAPONS} JUTSU
        </span>
      }
      footer={
        <button className="pbtn primary" onClick={onBack}>
          ‹ BACK
        </button>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 8 }}>
        {WEAPONS.map((w) => {
          const owner = HEROES.find((h) => h.id === w.heroId);
          return (
            <div key={w.id} className="panel" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div style={{ width: 48, display: "grid", placeItems: "center", flex: "0 0 auto" }}>
                <WeaponIcon sprite={w.sprite} scale={3} />
              </div>
              <div style={{ minWidth: 0, fontSize: 11 }}>
                <div style={{ fontSize: 13, color: w.color }}>{w.name}</div>
                <div className="ar dim" style={{ fontSize: 12 }}>
                  {w.nameAr}
                </div>
                <div className="dim">{w.desc}</div>
                <div style={{ marginTop: 2 }}>
                  DMG {w.dmg} · CD {w.cd}s · x{w.kind === "melee" ? 1 : w.count}
                </div>
                {owner && <div style={{ color: "#5be3c9" }}>STARTER: {owner.name.toUpperCase()}</div>}
              </div>
            </div>
          );
        })}
        {Array.from({ length: Math.min(locked, 4) }).map((_, i) => (
          <div key={i} className="panel" style={{ opacity: 0.5, display: "grid", placeItems: "center", minHeight: 70, fontSize: 12 }}>
            ??? · UNLOCKS IN STAGE 2
          </div>
        ))}
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* SETTINGS                                                             */
/* ------------------------------------------------------------------ */
interface SettingsProps {
  settings: Settings;
  onChange: (s: Settings) => void;
  onBack: () => void;
  onEditControls: () => void;
  onResetScores: () => void;
}

export function SettingsScreen({ settings, onChange, onBack, onEditControls, onResetScores }: SettingsProps) {
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  return (
    <MenuShell
      title="SETTINGS"
      titleAr="الإعدادات"
      onBack={onBack}
      footer={
        <button className="pbtn primary" onClick={onBack}>
          ✓ DONE
        </button>
      }
    >
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <div className="row-set">
          <span>MASTER VOLUME</span>
          <input type="range" min={0} max={100} value={Math.round(settings.volume * 100)} onChange={(e) => set("volume", Number(e.target.value) / 100)} style={{ width: 160 }} />
        </div>
        <div className="row-set">
          <span>MUTE ALL SOUND</span>
          <input className="tog" type="checkbox" checked={settings.muted} onChange={(e) => set("muted", e.target.checked)} />
        </div>
        <div className="row-set">
          <span>SCREEN SHAKE</span>
          <input className="tog" type="checkbox" checked={settings.shake} onChange={(e) => set("shake", e.target.checked)} />
        </div>
        <div className="row-set">
          <span>DAMAGE NUMBERS</span>
          <input className="tog" type="checkbox" checked={settings.damageNumbers} onChange={(e) => set("damageNumbers", e.target.checked)} />
        </div>
        <div className="row-set">
          <span>SHOW FPS</span>
          <input className="tog" type="checkbox" checked={settings.showFps} onChange={(e) => set("showFps", e.target.checked)} />
        </div>
        <div className="row-set">
          <span>
            FORCE TOUCH CONTROLS <span className="dim">(on desktop)</span>
          </span>
          <input className="tog" type="checkbox" checked={settings.forceTouch} onChange={(e) => set("forceTouch", e.target.checked)} />
        </div>
        <AutoCastSetting />
        <div className="row-set">
          <span>
            TOUCH CONTROLS <span className="dim">(layout · auto-fire · haptics)</span>
          </span>
          <button className="pbtn sm" onClick={onEditControls}>
            EDIT CONTROLS
          </button>
        </div>
        <div className="row-set">
          <span>HIGH SCORES</span>
          <button
            className={`pbtn sm ${confirm ? "danger" : ""}`}
            onClick={() => {
              if (confirm) {
                onResetScores();
                setConfirm(false);
              } else setConfirm(true);
            }}
          >
            {confirm ? "TAP AGAIN TO CONFIRM" : "RESET"}
          </button>
        </div>
        <div className="dim" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
          X Y SHINOBI works 100% offline: no network, no web fonts, no audio files. Install it from your browser menu to play full-screen.
        </div>
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* PAUSE                                                                */
/* ------------------------------------------------------------------ */
interface PauseProps {
  hud: HudState | null;
  heroId: string;
  stageId: string;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onSettings: () => void;
  onEditControls: () => void;
}

export function PauseScreen({ hud, heroId, stageId, onResume, onRestart, onQuit, onSettings, onEditControls }: PauseProps) {
  const hero = heroById(heroId);
  return (
    <MenuShell
      glass
      title="PAUSED"
      titleAr="إيقاف مؤقت"
      footer={
        <button className="pbtn primary" onClick={onResume}>
          ▶ RESUME
        </button>
      }
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", alignItems: "stretch" }}>
        <div className="panel" style={{ flex: "1 1 220px", maxWidth: 320, display: "flex", gap: 10, alignItems: "center" }}>
          <HeroAnim hero={hero} scale={4} />
          <div style={{ fontSize: 12, lineHeight: 1.6 }}>
            <div style={{ color: "#ffb13b", fontSize: 14 }}>
              {hero.name.toUpperCase()} <span className="ar">{hero.nameAr}</span>
            </div>
            <div className="dim">{stageById(stageId).name}</div>
            {hud && (
              <>
                <div>
                  {hud.waveMax >= 9999 ? `WAVE ${hud.wave}` : `WAVE ${hud.wave}/${hud.waveMax}`} · {fmtTime(hud.time)}
                </div>
                <div>
                  SCORE {hud.score.toLocaleString("en-US")} · KILLS {hud.kills}
                </div>
                <div>
                  LV {hud.level} · HP {hud.hp}/{hud.maxHp}
                </div>
              </>
            )}
          </div>
        </div>
        <div style={{ flex: "1 1 200px", maxWidth: 280, display: "grid", gap: 8, alignContent: "start" }}>
          <button className="pbtn" onClick={onSettings}>
            Settings
          </button>
          <button className="pbtn" onClick={onEditControls}>
            Edit Controls
          </button>
          <button className="pbtn" onClick={onRestart}>
            Restart Run
          </button>
          <button className="pbtn danger" onClick={onQuit}>
            Quit To Menu
          </button>
        </div>
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* END (game over / victory)                                            */
/* ------------------------------------------------------------------ */
export function EndScreen({ result, scores, onAgain, onMenu }: { result: RunResult; scores: Score[]; onAgain: () => void; onMenu: () => void }) {
  const hero = heroById(result.heroId);
  return (
    <MenuShell
      glass
      title={result.victory ? "VICTORY!" : "GAME OVER"}
      titleAr={result.victory ? "نصر!" : "انتهت اللعبة"}
      footer={
        <>
          <button className="pbtn ghost" onClick={onMenu}>
            Menu
          </button>
          <button className="pbtn primary" onClick={onAgain}>
            ↻ PLAY AGAIN
          </button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
        <div className="panel" style={{ flex: "1 1 230px", maxWidth: 340 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 6 }}>
            <HeroAnim hero={hero} scale={4} />
            <div>
              <div style={{ color: result.victory ? "#7dffb0" : "#ff7a7a", fontSize: 16 }}>{result.victory ? "STAGE CLEARED!" : "YOU FELL IN BATTLE"}</div>
              {result.newBest && <span className="tag" style={{ background: "#e8892b", color: "#1b0d00" }}>NEW BEST!</span>}
            </div>
          </div>
          <div className="statrow">
            <span>SCORE</span>
            <span style={{ color: "#ffd23a" }}>{result.score.toLocaleString("en-US")}</span>
          </div>
          <div className="statrow">
            <span>WAVE</span>
            <span>{result.wave}</span>
          </div>
          <div className="statrow">
            <span>TIME</span>
            <span>{fmtTime(result.time)}</span>
          </div>
          <div className="statrow">
            <span>KILLS</span>
            <span>{result.kills}</span>
          </div>
          <div className="statrow">
            <span>LEVEL</span>
            <span>{result.level}</span>
          </div>
          <div style={{ marginTop: 8 }}>
            <RecordsStrip stageId={result.stageId} />
          </div>
        </div>
        <div className="panel" style={{ flex: "1 1 200px", maxWidth: 300 }}>
          <div style={{ color: "#5be3c9", fontSize: 12, marginBottom: 4 }}>TOP SCORES</div>
          {scores.slice(0, 5).map((s, i) => (
            <div key={i} className="statrow">
              <span>
                {i + 1}. {heroById(s.heroId).name.toUpperCase()} {s.victory ? "★" : ""}
              </span>
              <span>{s.score.toLocaleString("en-US")}</span>
            </div>
          ))}
          {!scores.length && <div className="dim">—</div>}
        </div>
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* LEVEL UP                                                             */
/* ------------------------------------------------------------------ */
export function LevelUpScreen({ level, choices, onPick }: { level: number; choices: UpgradeChoice[]; onPick: (id: string) => void }) {
  return (
    <MenuShell
      glass
      title={`LEVEL UP! · LV ${level}`}
      titleAr="ترقية!"
      footer={
        <>
          <span className="dim" style={{ fontSize: 11 }}>
            PICK ONE UPGRADE
          </span>
          <button className="pbtn ghost" onClick={() => onPick("skip")}>
            Skip (+20% HP)
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, maxWidth: 640, margin: "0 auto" }}>
        {choices.map((c) => (
          <div key={c.id} className="card" style={{ borderColor: c.color, minHeight: 110 }} onClick={() => onPick(c.id)}>
            <div
              style={{
                display: "inline-block",
                padding: "2px 8px",
                border: "2px solid #000",
                background: c.color,
                color: "#10140f",
                fontSize: 13,
                marginBottom: 4,
              }}
            >
              {c.icon}
            </div>
            <div style={{ fontSize: 13 }}>{c.name}</div>
            <div className="ar dim" style={{ fontSize: 12 }}>
              {c.nameAr}
            </div>
            <div className="dim" style={{ fontSize: 11, marginTop: 4 }}>
              {c.desc}
            </div>
          </div>
        ))}
      </div>
    </MenuShell>
  );
}

/* ------------------------------------------------------------------ */
/* ROTATE OVERLAY                                                       */
/* ------------------------------------------------------------------ */
export function RotateOverlay() {
  return (
    <div className="rotate-overlay" role="alert">
      <div className="rotate-phone" />
      <div style={{ fontSize: 18, color: "#ffb13b" }}>ROTATE YOUR PHONE TO LANDSCAPE</div>
      <div className="ar" style={{ fontSize: 18 }}>
        قم بتدوير هاتفك إلى الوضع الأفقي
      </div>
      <div className="dim" style={{ fontSize: 12 }}>
        Game paused · اللعبة متوقفة مؤقتاً
      </div>
    </div>
  );
}
