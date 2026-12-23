/**
 * STAGE 2 — ARSENAL overlay. Strict 3-row flex layout (mobile landscape friendly):
 *   row 1: header        (shrink-0)
 *   row 2: rarity pills  (shrink-0, horizontally scrollable)
 *   row 3: content       (flex-1 min-h-0, its own scroll areas)
 * Shows all 20 jutsu + 4 combo evolutions + the 10 scrolls, with a Lv1→8 transformation preview.
 */
import { useMemo, useState } from "react";
import {
  EVOLUTIONS, RARITIES, RARITY_AR, RARITY_COLOR, SPECS, SPEC_BY_ID, levelLines, levelStats, type Rarity, type Spec,
} from "../game/content/weapons20";
import { ELEMENT_SCROLLS, SCROLLS } from "../game/content/scrolls20";
import { usePrefs } from "../game/stage2/storage2";
import { PixelIcon } from "./Stage2Hud";

type Filter = "ALL" | Rarity;
type Sel = { t: "w"; id: string } | { t: "s"; id: string } | { t: "e"; id: string };
const FORM = ["BASE", "BRIGHT RIM", "UPGRADED FORM", "APEX · GOLD"];

export function ArsenalOverlay({ onClose }: { onClose: () => void }) {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sel, setSel] = useState<Sel>({ t: "w", id: SPECS[0].id });
  const [lv, setLv] = useState(8);
  const { seen } = usePrefs();

  const list = useMemo(() => SPECS.filter((s) => filter === "ALL" || s.rarity === filter), [filter]);
  const counts = useMemo(() => Object.fromEntries(RARITIES.map((r) => [r, SPECS.filter((s) => s.rarity === r).length])) as Record<Rarity, number>, []);
  const showEvo = filter === "ALL" || filter === "LEGENDARY";

  const tile = (key: string, name: string, color: string, active: boolean, onClick: () => void, lvIcon = 8, mark = false) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center gap-0.5 border bg-[#0f201a] p-1 ${active ? "bg-[#163328]" : "hover:bg-[#12291f]"}`}
      style={{ borderColor: active ? "#ffb13b" : `${color}66` }}
    >
      <PixelIcon k={key} lv={lvIcon} size={34} />
      <span className="w-full truncate text-center text-[8px] font-bold leading-tight" style={{ color }}>{name}</span>
      {mark && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 bg-[#5be3c9]" title="Used in a run" />}
    </button>
  );

  const spec: Spec | undefined = sel.t === "w" ? SPEC_BY_ID[sel.id] : undefined;
  const st = spec ? levelStats(spec, lv) : null;
  const evo = spec ? EVOLUTIONS.find((e) => e.weapon === spec.id || e.into === spec.id) : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050b09] text-[#e9f4ec]"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
    >
      {/* ROW 1 — header */}
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-[#2f6a55] bg-[#0f201a] px-2">
        <button type="button" onClick={onClose} className="border border-[#2f6a55] px-2 py-0.5 text-[11px] font-bold text-[#5be3c9]">◀ BACK</button>
        <h1 className="text-xs font-black tracking-[0.3em] text-[#ffb13b]">ARSENAL</h1>
        <span className="text-[10px] text-[#8db3a3]">{SPECS.length}/20 JUTSU · {EVOLUTIONS.length} EVOLUTIONS</span>
        <span dir="rtl" className="ml-auto text-[11px] text-[#8db3a3]">الترسانة</span>
      </header>

      {/* ROW 2 — compact rarity pills */}
      <nav className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#2f6a55]/50 px-2 py-1" aria-label="Rarity filter">
        {(["ALL", ...RARITIES] as Filter[]).map((f) => {
          const c = f === "ALL" ? "#e9f4ec" : RARITY_COLOR[f], on = filter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className="shrink-0 rounded-full border px-2 py-px text-[9px] font-bold tracking-wider"
              style={{ borderColor: c, color: on ? "#06100c" : c, background: on ? c : "transparent" }}
            >
              {f} {f === "ALL" ? SPECS.length : counts[f]}
            </button>
          );
        })}
      </nav>

      {/* ROW 3 — content */}
      <main className="flex min-h-0 flex-1 flex-col gap-2 p-2 sm:flex-row">
        <section className="min-h-0 flex-1 overflow-y-auto pr-1 sm:flex-[1.1]">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] content-start gap-1.5">
            {list.map((s) => tile(s.id, s.name, RARITY_COLOR[s.rarity], sel.t === "w" && sel.id === s.id, () => { setSel({ t: "w", id: s.id }); setLv(8); }, 8, seen.includes(s.id)))}
          </div>
          {showEvo && (
            <>
              <h2 className="mb-1 mt-3 text-[9px] font-black tracking-[0.25em] text-[#ffd24a]">COMBO EVOLUTIONS · MAX LV8 + SCROLL</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-1.5">
                {EVOLUTIONS.map((e) => tile(e.into, SPEC_BY_ID[e.into].name, "#ffd24a", sel.t === "w" && sel.id === e.into, () => { setSel({ t: "w", id: e.into }); setLv(8); }, 8, seen.includes(e.into)))}
              </div>
            </>
          )}
          {filter === "ALL" && (
            <>
              <h2 className="mb-1 mt-3 text-[9px] font-black tracking-[0.25em] text-[#5be3c9]">NINJA SCROLLS</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-1.5">
                {SCROLLS.map((s) => tile(`sc:${s.id}`, s.name, s.color, sel.t === "s" && sel.id === s.id, () => setSel({ t: "s", id: s.id })))}
                {ELEMENT_SCROLLS.map((s) => tile(`el:${s.id}`, s.name, s.color, sel.t === "e" && sel.id === s.id, () => setSel({ t: "e", id: s.id })))}
              </div>
            </>
          )}
        </section>

        {/* detail */}
        <aside className="min-h-0 flex-1 overflow-y-auto border border-[#2f6a55] bg-[#0f201a] p-2 sm:flex-[0.9]">
          {spec && st && (
            <>
              <div className="flex items-center gap-2">
                <PixelIcon k={spec.id} lv={lv} size={56} className="shrink-0 border border-[#2f6a55] bg-[#06100c] p-1" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-black" style={{ color: spec.evolved ? "#ffd24a" : RARITY_COLOR[spec.rarity] }}>{spec.name}</div>
                  <div dir="rtl" className="truncate text-[11px] text-[#8db3a3]">{spec.nameAr}</div>
                  <div className="text-[9px] font-bold tracking-widest" style={{ color: RARITY_COLOR[spec.rarity] }}>{spec.evolved ? "EVOLVED" : spec.rarity} · {RARITY_AR[spec.rarity]}</div>
                </div>
              </div>
              <p className="mt-1.5 text-[10px] text-[#c8dccf]">{spec.desc}</p>

              {!spec.evolved && (
                <div className="mt-2 flex gap-1" role="tablist" aria-label="Level">
                  {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" onClick={() => setLv(n)} className={`h-6 flex-1 border text-[10px] font-bold ${lv === n ? "border-[#ffb13b] bg-[#ffb13b] text-[#06100c]" : "border-[#2f6a55] text-[#8db3a3]"}`}>{n}</button>
                  ))}
                </div>
              )}

              <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[9px]">
                {[["DMG", Math.round(st.dmg)], ["CD", `${st.cd.toFixed(1)}s`], ["AMT", st.count], ["SIZE", `x${st.size.toFixed(2)}`]].map(([k, v]) => (
                  <div key={k as string} className="border border-[#2f6a55] bg-[#06100c] py-0.5"><div className="text-[#8db3a3]">{k}</div><div className="font-bold text-[#ffb13b]">{v}</div></div>
                ))}
              </div>
              <div className="mt-1 text-[9px] font-bold" style={{ color: st.gold ? "#ffd24a" : "#5be3c9" }}>FORM: {FORM[st.tier]}</div>

              {!spec.evolved && (
                <ol className="mt-1.5 space-y-0.5">
                  {levelLines(spec).map((l, i) => (
                    <li key={i} className={`flex gap-1.5 border-l-2 px-1.5 py-0.5 text-[9px] leading-snug ${i + 1 === lv ? "border-[#ffb13b] bg-[#163328] text-[#e9f4ec]" : i + 1 < lv ? "border-[#2f6a55] text-[#c8dccf]" : "border-transparent text-[#6f9486]"}`}>
                      <b className="w-5 shrink-0 text-[#ffb13b]">L{i + 1}</b><span>{l}</span>
                    </li>
                  ))}
                </ol>
              )}

              {evo && (
                <div className="mt-2 flex items-center gap-1 border border-[#ffd24a]/60 bg-[#2a1c05]/60 p-1.5">
                  <PixelIcon k={evo.weapon} size={30} /><span className="text-[#ffd24a]">+</span>
                  <PixelIcon k={`el:${evo.scroll}`} size={30} /><span className="text-[#ffd24a]">→</span>
                  <PixelIcon k={evo.into} size={34} />
                  <div className="min-w-0 pl-1 text-[9px] leading-tight text-[#ffd24a]">
                    <b>{SPEC_BY_ID[evo.into].name}</b>
                    <div className="text-[#c8dccf]">MAX Lv8 {SPEC_BY_ID[evo.weapon].name} + {ELEMENT_SCROLLS.find((x) => x.id === evo.scroll)?.name}</div>
                  </div>
                </div>
              )}
            </>
          )}
          {sel.t === "s" && (() => {
            const s = SCROLLS.find((x) => x.id === sel.id)!;
            return (
              <>
                <div className="flex items-center gap-2"><PixelIcon k={`sc:${s.id}`} size={48} /><div><div className="text-sm font-black" style={{ color: s.color }}>{s.name}</div><div dir="rtl" className="text-[11px] text-[#8db3a3]">{s.nameAr}</div></div></div>
                <p className="mt-1.5 text-[10px] text-[#c8dccf]">{s.desc}</p>
                <ol className="mt-1.5 space-y-0.5">{s.lines.map((l, i) => <li key={i} className="flex gap-1.5 border-l-2 border-[#2f6a55] px-1.5 py-0.5 text-[9px]"><b className="w-5 text-[#ffb13b]">L{i + 1}</b>{l}</li>)}</ol>
              </>
            );
          })()}
          {sel.t === "e" && (() => {
            const e = ELEMENT_SCROLLS.find((x) => x.id === sel.id)!, ev = EVOLUTIONS.find((x) => x.scroll === e.id)!;
            return (
              <>
                <div className="flex items-center gap-2"><PixelIcon k={`el:${e.id}`} size={48} /><div><div className="text-sm font-black" style={{ color: e.color }}>{e.name}</div><div dir="rtl" className="text-[11px] text-[#8db3a3]">{e.nameAr}</div></div></div>
                <p className="mt-1.5 text-[10px] text-[#c8dccf]">{e.desc}</p>
                <div className="mt-2 flex items-center gap-1 border border-[#ffd24a]/60 p-1.5"><PixelIcon k={ev.weapon} size={30} /><span className="text-[#ffd24a]">+</span><PixelIcon k={`el:${e.id}`} size={30} /><span className="text-[#ffd24a]">→</span><PixelIcon k={ev.into} size={34} /><b className="pl-1 text-[9px] text-[#ffd24a]">{SPEC_BY_ID[ev.into].name}</b></div>
              </>
            );
          })()}
        </aside>
      </main>
    </div>
  );
}
