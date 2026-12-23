/* STAGE 3 — HudCompact.tsx
   Compact top HUD shell: <= 34px tall, flush top:0, only LEFT/RIGHT safe-area padding,
   XP bar (2px teal) and Chakra/Overdrive bar (3px gold) glued edge-to-edge with ZERO gap.
   You keep your own widgets (portrait / AUTO / special cd / SND / pause) and pass them in as slots.
   All numbers are formatted en-US so digits never turn Arabic-Indic. */
import type { CSSProperties, ReactNode } from "react";
import type { Stage3HudState } from "../game/stage3/host3";

export const fmtNum = (n: number): string => Math.round(n).toLocaleString("en-US");

export interface ChakraLike { chakra: number; chakraMax: number; od: number; odMax: number; odReady: boolean }

/** Drop-in replacement body for Stage 2's <ChakraBar hud={hud.s2}/> (zero margin, 3px, segmented). */
export function ChakraBar3({ hud }: { hud?: ChakraLike | null }) {
  if (!hud) return <div className="hud3-chakra" />;
  const odOn = hud.od > 0;
  const pct = odOn ? hud.od / Math.max(0.001, hud.odMax) : hud.chakra / Math.max(0.001, hud.chakraMax);
  const cls = "hud3-chakra" + (odOn ? " od" : hud.odReady ? " ready" : "");
  return (
    <div className={cls}>
      <i style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%` }} />
    </div>
  );
}

/** `WAVE 12` (never /10 in Endless) + `BEST W15` badge. */
export function WaveChip({ wave, s3 }: { wave: number; s3?: Stage3HudState | null }) {
  const w = s3?.on ? s3.wave : wave;
  const best = s3?.on ? s3.bestWave : 0;
  return (
    <span className="hud3-wave">
      <b>WAVE {w}{s3?.on && s3.waveMax > 0 ? `/${s3.waveMax}` : ""}</b>
      {best > 0 && <em>BEST W{best}</em>}
      {s3?.eclipse && <u>ECLIPSE</u>}
    </span>
  );
}

export interface HudCompactProps {
  hp: number; maxHp: number; level: number;
  /** 0..1 */ xpPct: number;
  score: number; wave: number;
  s2?: ChakraLike | null;
  s3?: Stage3HudState | null;
  portrait?: ReactNode;
  /** extra left-side widgets after LV (optional) */
  left?: ReactNode;
  /** right-side widgets: AUTO ON, special cooldown, SND, pause … (pointer-events enabled) */
  right?: ReactNode;
  style?: CSSProperties;
}

export function HudCompact(p: HudCompactProps) {
  const hpPct = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
  const b = p.s3?.boss;
  const bn = p.s3?.banner;
  return (
    <div className="hud3" style={p.style}>
      <style>{HUD3_CSS}</style>
      <div className="hud3-row">
        {p.portrait && <div className="hud3-portrait">{p.portrait}</div>}
        <div className="hud3-hp" title="HP">
          <i style={{ width: `${hpPct * 100}%` }} />
          <b>{fmtNum(Math.max(0, p.hp))}/{fmtNum(p.maxHp)}</b>
        </div>
        <span className="hud3-lv">LV {p.level}</span>
        {p.left}
        <WaveChip wave={p.wave} s3={p.s3} />
        <span className="hud3-score">{fmtNum(p.score)}</span>
        <span className="hud3-spacer" />
        <div className="hud3-right">{p.right}</div>
        <div className="hud3-xp"><i style={{ width: `${Math.max(0, Math.min(1, p.xpPct)) * 100}%` }} /></div>
      </div>
      <ChakraBar3 hud={p.s2} />
      {b && (
        <div className={"hud3-boss" + (b.phase === 2 ? " p2" : "") + (b.intro ? " intro" : "")}>
          <span>{b.intro ? "CHALLENGER" : b.phase === 2 ? "PHASE 2" : "MILESTONE BOSS"} · {b.name.toUpperCase()}</span>
          <div><i style={{ width: `${Math.max(0, Math.min(1, b.hp / Math.max(1, b.max))) * 100}%` }} /></div>
        </div>
      )}
      {bn && (
        <div className="hud3-banner" key={bn.id} style={{ borderColor: bn.col, ["--c" as string]: bn.col }}>
          <strong>{bn.text}</strong>
          {bn.sub && <small>{bn.sub}</small>}
        </div>
      )}
    </div>
  );
}

export const HUD3_CSS = `
.hud3{position:absolute;top:0;left:0;right:0;z-index:30;margin:0;padding:0;gap:0;pointer-events:none;
  font:700 10px/1 ui-monospace,"SFMono-Regular",Menlo,Consolas,"Courier New",monospace;color:#e9f4ec;letter-spacing:.03em;text-transform:uppercase}
.hud3-row{position:relative;height:30px;min-height:0;box-sizing:border-box;display:flex;align-items:center;gap:6px;margin:0;
  padding:0 max(6px,env(safe-area-inset-right,0px)) 2px max(6px,env(safe-area-inset-left,0px));
  background:linear-gradient(#10221bf2,#0b1713f2)}
.hud3-portrait{width:24px;height:24px;flex:none;overflow:hidden;border:1px solid #2f6a55;background:#050b09;display:grid;place-items:center}
.hud3-portrait>*{max-width:100%;max-height:100%;image-rendering:pixelated}
.hud3-hp{position:relative;flex:none;width:68px;height:10px;background:#2a1216;border:1px solid #0b0d14;box-shadow:0 0 0 1px #2f6a55}
.hud3-hp i{display:block;height:100%;background:linear-gradient(#ff7480,#ff4d5a 55%,#c9303e)}
.hud3-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:7px;font-weight:800;text-shadow:0 1px 0 #0b0d14,1px 0 0 #0b0d14,-1px 0 0 #0b0d14}
.hud3-lv{flex:none;padding:2px 4px;background:#ffb13b;color:#0b0d14;font-size:9px}
.hud3-wave{flex:none;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.hud3-wave b{color:#5be3c9;font-size:11px}
.hud3-wave em{font-style:normal;font-size:7px;color:#8db3a3;border:1px solid #2f6a55;padding:1px 3px}
.hud3-wave u{text-decoration:none;font-size:7px;color:#ff4d5a;border:1px solid #ff4d5a;padding:1px 3px;animation:hud3-blink 1s steps(2) infinite}
.hud3-score{flex:none;color:#ffb13b;font-size:10px;font-variant-numeric:tabular-nums}
.hud3-spacer{flex:1 1 0;min-width:0}
.hud3-right{flex:none;display:flex;align-items:center;gap:5px;pointer-events:auto}
.hud3-xp{position:absolute;left:0;right:0;bottom:0;height:2px;margin:0;background:#0a1a15}
.hud3-xp i{display:block;height:100%;background:#5be3c9}
.hud3-chakra{display:block;position:relative;height:3px;margin:0;padding:0;border:0;background:#1d1409;overflow:hidden}
.hud3-chakra i{display:block;height:100%;background:linear-gradient(90deg,#ff8a1f,#ffb13b);
  -webkit-mask:repeating-linear-gradient(90deg,#000 0 calc(10% - 2px),transparent calc(10% - 2px) 10%);mask:repeating-linear-gradient(90deg,#000 0 calc(10% - 2px),transparent calc(10% - 2px) 10%)}
.hud3-chakra.ready i{background:#ffd24a}
.hud3-chakra.od i{background:linear-gradient(90deg,#ffd24a,#fff3a0);animation:hud3-blink .5s steps(2) infinite}
.hud3-boss{position:absolute;left:50%;top:36px;transform:translateX(-50%);width:min(56%,360px);display:flex;flex-direction:column;gap:2px;align-items:stretch}
.hud3-boss span{font-size:8px;text-align:center;color:#ffd24a;text-shadow:0 1px 0 #0b0d14,1px 0 0 #0b0d14,-1px 0 0 #0b0d14;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hud3-boss div{height:5px;background:#2a1216;border:1px solid #0b0d14;box-shadow:0 0 0 1px #6b2a34}
.hud3-boss i{display:block;height:100%;background:linear-gradient(#ff7480,#ff4d5a)}
.hud3-boss.p2 i{background:linear-gradient(#e08cff,#b46bff)}
.hud3-boss.intro i{background:linear-gradient(#ffd98a,#ffb13b)}
.hud3-banner{position:absolute;left:50%;top:56px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;
  padding:3px 12px 4px;background:#0b0d14e6;border:0 solid #ffb13b;border-left-width:2px;border-right-width:2px;white-space:nowrap;
  animation:hud3-pop 2.6s both}
.hud3-banner strong{font-size:11px;letter-spacing:.14em;color:var(--c,#ffb13b)}
.hud3-banner small{font-size:7px;color:#8db3a3;letter-spacing:.12em}
@keyframes hud3-pop{0%{opacity:0;transform:translate(-50%,-6px)}8%{opacity:1;transform:translate(-50%,0)}86%{opacity:1}100%{opacity:0}}
@keyframes hud3-blink{50%{opacity:.45}}
@media (max-width:620px){.hud3-wave em{display:none}.hud3-hp{width:54px}}
`;
