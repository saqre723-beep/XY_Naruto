/* STAGE 3 — Stage3Select.tsx
   Strict 3-row flex layout: header / scrollable 3×2 stage grid / pinned bottom "SELECT STAGE" bar.
   Fits 844×390 and 667×375. Also exports <RecordsStrip/> for the EndScreen. */
import { useEffect, useRef, useState } from "react";
import { STAGES6, paintSwatch, buildFloor, Stage6 } from "../game/stage3/stages6";
import { VILLAINS } from "../game/stage3/villains";
import { Diff3, DIFF, StageId3 } from "../game/stage3/host3";
import { useData3, setPrefs3, getRec3, fmtTime, fmtNum, Rec3 } from "../game/stage3/storage3";

export interface Stage3Pick { index: number; id: StageId3; diff: Diff3; endless: boolean }
interface Props {
  onSelect: (p: Stage3Pick) => void;
  onBack?: () => void;
  /** optional: stage ids to show as locked */
  locked?: string[];
}

const SW_POS: Partial<Record<StageId3, string>> = { end_valley: "50% 0%", mist_bridge: "50% 8%" };

function Swatch({ s }: { s: Stage6 }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) paintSwatch(ref.current, s.id); }, [s.id]);
  return <canvas ref={ref} width={360} height={150} className="s3s-sw" style={{ objectPosition: SW_POS[s.id] || "50% 50%" }} />;
}

function Records({ rec }: { rec: Rec3 }) {
  const has = rec.bestWave > 0;
  return (
    <div className="s3s-rec">
      <span><small>BEST WAVE</small><b>{has ? rec.bestWave : "–"}</b></span>
      <span><small>TIME</small><b>{has ? fmtTime(rec.bestTime) : "–"}</b></span>
      <span><small>SCORE</small><b>{has ? fmtNum(rec.bestScore) : "–"}</b></span>
    </div>
  );
}

export function Stage3Select({ onSelect, onBack, locked = [] }: Props) {
  const data = useData3();
  const [sel, setSel] = useState<StageId3>((STAGES6.find((s) => s.id === data.prefs.lastStage) || STAGES6[0]).id);
  const { diff, endless } = data.prefs;
  const cur = STAGES6.find((s) => s.id === sel) || STAGES6[0];
  const v = VILLAINS[cur.villain];
  // pre-warm the selected stage floor so the run starts without a hitch
  useEffect(() => { const t = setTimeout(() => buildFloor(cur.id), 80); return () => clearTimeout(t); }, [cur.id]);

  const go = () => {
    if (locked.includes(cur.id)) return;
    setPrefs3({ lastStage: cur.id });
    onSelect({ index: STAGES6.indexOf(cur), id: cur.id, diff, endless });
  };

  return (
    <div className="s3s">
      <style>{CSS}</style>
      <header className="s3s-head">
        {onBack && <button className="s3s-btn" onClick={onBack} aria-label="Back">‹ BACK</button>}
        <h1>STAGES</h1>
        <div className="s3s-seg" role="group" aria-label="Mode">
          <button className={endless ? "on" : ""} onClick={() => setPrefs3({ endless: true })}>ENDLESS</button>
          <button className={!endless ? "on" : ""} onClick={() => setPrefs3({ endless: false })}>10 WAVES</button>
        </div>
        <span className="s3s-sp" />
        <div className="s3s-seg" role="group" aria-label="Difficulty">
          {(Object.keys(DIFF) as Diff3[]).map((d) => (
            <button key={d} className={(diff === d ? "on " : "") + d} onClick={() => setPrefs3({ diff: d })}>{DIFF[d].label}</button>
          ))}
        </div>
      </header>

      <main className="s3s-grid">
        {STAGES6.map((s) => {
          const vv = VILLAINS[s.villain], rec = getRec3(s.id), isLocked = locked.includes(s.id);
          return (
            <button key={s.id} className={"s3s-card" + (s.id === sel ? " sel" : "") + (isLocked ? " lock" : "")} onClick={() => setSel(s.id)} onDoubleClick={go} aria-pressed={s.id === sel}>
              <div className="s3s-swwrap"><Swatch s={s} />{isLocked && <i className="s3s-lock">LOCKED</i>}</div>
              <div className="s3s-name"><b>{s.name}</b><span dir="rtl" lang="ar">{s.nameAr}</span></div>
              <div className="s3s-vil" title={vv.epithet}>☠ {vv.name}</div>
              <Records rec={rec} />
            </button>
          );
        })}
      </main>

      <footer className="s3s-foot">
        <div className="s3s-info">
          <b>{cur.name}</b>
          <span>☠ {v.name} · {DIFF[diff].label} · {endless ? "ENDLESS" : "10 WAVES"}</span>
        </div>
        <button className="s3s-go" onClick={go} disabled={locked.includes(cur.id)}>SELECT STAGE ▶</button>
      </footer>
    </div>
  );
}

/** For EndScreen: this run vs. best, with NEW BEST badges. */
export function RecordsStrip({ stageId }: { stageId?: string }) {
  const d = useData3();
  const last = d.last;
  const id = stageId || last?.stageId;
  if (!id) return null;
  const rec = d.records[id] || { bestWave: 0, bestTime: 0, bestScore: 0 };
  const mine = last && last.stageId === id ? last : null;
  const row = (label: string, now: string | null, best: string, fresh: boolean) => (
    <div className="rs-col">
      <small>{label}</small>
      {now !== null && <b>{now}{fresh && <i>NEW BEST!</i>}</b>}
      <em>BEST {best}</em>
    </div>
  );
  return (
    <div className="rs">
      <style>{RS_CSS}</style>
      {row("WAVE", mine ? String(mine.wave) : null, String(rec.bestWave || "–"), !!mine?.newWave)}
      {row("SURVIVED", mine ? fmtTime(mine.time) : null, rec.bestTime ? fmtTime(rec.bestTime) : "–", !!mine?.newTime)}
      {row("SCORE", mine ? fmtNum(mine.score) : null, rec.bestScore ? fmtNum(rec.bestScore) : "–", !!mine?.newScore)}
    </div>
  );
}

const RS_CSS = `
.rs{display:flex;gap:8px;justify-content:center;margin:6px 0;font:700 10px/1.2 ui-monospace,Menlo,Consolas,monospace;text-transform:uppercase;letter-spacing:.04em}
.rs-col{min-width:84px;padding:4px 8px;background:#0f201a;border:1px solid #2f6a55;display:flex;flex-direction:column;gap:2px;align-items:center}
.rs-col small{color:#8db3a3;font-size:8px}.rs-col b{color:#e9f4ec;font-size:13px;display:flex;gap:4px;align-items:center}
.rs-col b i{font-style:normal;font-size:7px;color:#0b0d14;background:#ffd24a;padding:1px 3px;animation:rs-b .6s steps(2) infinite}
.rs-col em{font-style:normal;color:#ffb13b;font-size:8px}
@keyframes rs-b{50%{opacity:.5}}
`;

const CSS = `
.s3s{position:fixed;inset:0;display:flex;flex-direction:column;height:100dvh;min-height:0;box-sizing:border-box;background:#050b09;color:#e9f4ec;
  font:700 10px/1.15 ui-monospace,"SFMono-Regular",Menlo,Consolas,"Courier New",monospace;text-transform:uppercase;letter-spacing:.03em;
  padding:0 env(safe-area-inset-right,0) 0 env(safe-area-inset-left,0);user-select:none;-webkit-user-select:none;touch-action:manipulation}
.s3s-head{flex:none;height:34px;display:flex;align-items:center;gap:8px;padding:0 8px;background:#0f201a;border-bottom:2px solid #2f6a55}
.s3s-head h1{margin:0;font-size:12px;color:#ffb13b;letter-spacing:.18em}
.s3s-sp{flex:1}
.s3s-btn{all:unset;cursor:pointer;padding:5px 8px;border:1px solid #2f6a55;color:#8db3a3;background:#050b09}
.s3s-btn:active{background:#2f6a55;color:#fff}
.s3s-seg{display:flex;border:1px solid #2f6a55;background:#050b09}
.s3s-seg button{all:unset;cursor:pointer;padding:5px 8px;color:#8db3a3;font-size:9px;letter-spacing:.08em}
.s3s-seg button+button{border-left:1px solid #2f6a55}
.s3s-seg button.on{background:#5be3c9;color:#0b0d14}
.s3s-seg button.on.jonin{background:#ffb13b}.s3s-seg button.on.kage{background:#ff4d5a;color:#fff}
.s3s-grid{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(118px,1fr);gap:6px;padding:6px;-webkit-overflow-scrolling:touch}
.s3s-card{all:unset;box-sizing:border-box;cursor:pointer;min-width:0;min-height:0;display:flex;flex-direction:column;gap:3px;padding:4px;background:#0f201a;border:2px solid #1d3a30;overflow:hidden;position:relative}
.s3s-card.sel{border-color:#ffb13b;background:#142a21;box-shadow:0 0 0 1px #0b0d14,0 0 12px #ffb13b33}
.s3s-card.lock{opacity:.5}
.s3s-swwrap{position:relative;flex:1 1 0;min-height:26px;border:1px solid #0b0d14;overflow:hidden;background:#050b09}
.s3s-sw{display:block;width:100%;height:100%;object-fit:cover;image-rendering:auto}
.s3s-lock{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;background:#000a;color:#ff4d5a;letter-spacing:.2em}
.s3s-name{display:flex;align-items:baseline;justify-content:space-between;gap:4px;min-width:0}
.s3s-name b{font-size:10px;color:#e9f4ec;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s3s-name span{font-size:9px;color:#8db3a3;white-space:nowrap;text-transform:none;font-family:system-ui,sans-serif;font-weight:600}
.s3s-vil{font-size:8px;color:#ff8a94;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s3s-rec{display:grid;grid-template-columns:repeat(3,auto);gap:2px 6px;justify-content:space-between;padding-top:2px;border-top:1px solid #1d3a30}
.s3s-rec span{display:flex;flex-direction:column;gap:1px;min-width:0}
.s3s-rec small{font-size:6px;color:#8db3a3;letter-spacing:.06em}
.s3s-rec b{font-size:10px;color:#5be3c9;font-variant-numeric:tabular-nums}
.s3s-foot{flex:none;height:40px;display:flex;align-items:center;gap:8px;padding:0 8px;background:#0f201a;border-top:2px solid #2f6a55}
.s3s-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.s3s-info b{font-size:11px;color:#ffb13b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s3s-info span{font-size:8px;color:#8db3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s3s-go{all:unset;cursor:pointer;box-sizing:border-box;padding:0 16px;height:30px;display:grid;place-items:center;background:#ffb13b;color:#0b0d14;font-size:11px;letter-spacing:.14em;
  box-shadow:inset -2px -2px 0 #b9770f,inset 2px 2px 0 #ffd98a,0 0 0 2px #0b0d14}
.s3s-go:active{transform:translateY(1px);filter:brightness(.9)}
.s3s-go:disabled{opacity:.4}
@media (max-height:360px){.s3s-head{height:30px}.s3s-foot{height:36px}.s3s-grid{grid-auto-rows:minmax(104px,1fr)}}
@media (max-width:640px){.s3s-head h1{display:none}}
`;
