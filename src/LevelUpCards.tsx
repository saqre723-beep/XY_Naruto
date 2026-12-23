/**
 * STAGE 2 — compact 3-card level-up picker with clear badges, golden evolution borders, Reroll + Skip.
 * Works with Stage 1 UpgradeChoice cards too (they just lack badge/iconKey and show their `icon` emoji).
 */
import { useEffect } from "react";
import type { UpgradeChoice } from "../game/types";
import type { Card } from "../game/stage2/model";
import { PixelIcon } from "./Stage2Hud";

export type AnyCard = UpgradeChoice & Partial<Card>;

interface Props {
  choices: AnyCard[];
  level: number;
  rerolls: number;
  skips: number;
  onPick: (id: string) => void;
  onReroll: () => void;
  onSkip: () => void;
}

const badgeTone = (c: AnyCard) =>
  c.gold ? "bg-[#ffd24a] text-[#2a1c05]" : c.badge === "NEW JUTSU" ? "bg-[#5be3c9] text-[#06100c]" : c.badge === "LIMIT BREAK" ? "bg-[#ff4d5a] text-white" : "bg-[#0b0d14] text-[#e9f4ec] border border-[#2f6a55]";

export function LevelUpCards({ choices, level, rerolls, skips, onPick, onReroll, onSkip }: Props) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const i = ["Digit1", "Digit2", "Digit3"].indexOf(e.code);
      if (i >= 0 && choices[i]) onPick(choices[i].id);
      else if (e.code === "KeyR" && rerolls > 0) onReroll();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [choices, rerolls, onPick, onReroll]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 text-[#e9f4ec] backdrop-blur-sm"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}
    >
      <header className="flex h-8 shrink-0 items-center justify-center gap-2 border-b border-[#2f6a55] bg-[#0f201a]/80">
        <span className="text-xs font-black tracking-[0.25em] text-[#ffb13b]">LEVEL UP</span>
        <span className="border border-[#ffb13b] px-1.5 text-[10px] font-bold text-[#ffb13b]">LV {level}</span>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-3 items-stretch gap-2 px-3 py-2">
        {choices.slice(0, 3).map((c, i) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c.id)}
            className={`group relative flex min-h-0 flex-col items-center justify-between overflow-hidden border-2 bg-[#0f201a] p-1.5 text-center transition-transform active:scale-95 ${c.gold ? "animate-pulse" : ""}`}
            style={{ borderColor: c.gold ? "#ffd24a" : c.color, boxShadow: c.gold ? "0 0 14px #ffd24a, inset 0 0 10px rgba(255,210,74,.25)" : `inset 0 0 0 1px ${c.color}33` }}
          >
            <span className="absolute left-1 top-0.5 text-[8px] text-[#8db3a3]">{i + 1}</span>
            {c.badge && <span className={`mt-0.5 px-1.5 py-px text-[9px] font-black leading-tight tracking-wide ${badgeTone(c)}`}>{c.badge}</span>}
            <div className="flex flex-1 items-center justify-center py-1">
              {c.iconKey ? <PixelIcon k={c.iconKey} lv={c.iconLv || 8} size={40} /> : <span className="text-3xl">{c.icon}</span>}
            </div>
            <div className="w-full min-w-0">
              <div className="truncate text-[11px] font-bold leading-tight" style={{ color: c.color }}>{c.name}</div>
              <div dir="rtl" className="truncate text-[9px] leading-tight text-[#8db3a3]">{c.nameAr}</div>
              {c.lvText && <div className="mt-0.5 text-[9px] font-bold text-[#ffb13b]">{c.lvText}{c.rarity ? ` · ${c.rarity}` : ""}</div>}
              <p className="mt-0.5 line-clamp-3 text-[9px] leading-snug text-[#c8dccf]">{c.desc}</p>
            </div>
          </button>
        ))}
      </main>

      <footer className="flex h-9 shrink-0 items-center justify-center gap-3 border-t border-[#2f6a55] bg-[#0f201a]/80">
        <button type="button" disabled={rerolls <= 0} onClick={onReroll} className="border border-[#5be3c9] px-3 py-1 text-[10px] font-bold tracking-wider text-[#5be3c9] disabled:opacity-30">
          ⟳ REROLL ({rerolls})
        </button>
        <button type="button" disabled={skips <= 0} onClick={onSkip} className="border border-[#ffb13b] px-3 py-1 text-[10px] font-bold tracking-wider text-[#ffb13b] disabled:opacity-30">
          SKIP +30 RYO ({skips})
        </button>
      </footer>
    </div>
  );
}
