/**
 * STAGE 2 — Ninja Scrolls.
 *  • 6 passive scrolls (Lv 1–5)
 *  • 4 element scrolls (catalysts for Combo Evolutions)
 * Pure data, no engine imports.
 */
export type ScrollId = "band" | "brace" | "sandals" | "vest" | "magnet" | "curse";
export type ElementId = "wind" | "lightning" | "oil" | "shadow";

export const MAX_SCROLL_LEVEL = 5;

/** Cumulative stat deltas for a scroll at a given level. */
export interface Deltas {
  cdr: number; // fraction of cooldown removed (added to p.cdr)
  amount: number; // +projectiles for Stage 2 jutsu
  dmg: number; // added to p.dmgMult
  speed: number; // added to p.speedMult
  dodge: number; // added to p.dodge
  maxHp: number; // added to p.maxHp (and p.hp)
  armor: number; // added to p.armor
  magnet: number; // +fraction pickup radius (Stage 2 orbs/items)
  area: number; // +fraction area (Stage 2 jutsu)
  curse: number; // curse level (enemy count/hp/speed)
  xp: number; // added to p.xpMult
  ryo: number; // +fraction Ryo
}

export const ZERO_DELTAS: Deltas = {
  cdr: 0, amount: 0, dmg: 0, speed: 0, dodge: 0, maxHp: 0, armor: 0, magnet: 0, area: 0, curse: 0, xp: 0, ryo: 0,
};

export interface ScrollDef {
  id: ScrollId;
  name: string;
  nameAr: string;
  desc: string;
  color: string;
  lines: string[]; // per-level description (5)
}

export const SCROLLS: ScrollDef[] = [
  {
    id: "band", name: "Chakra Band", nameAr: "رباط الشاكرا", color: "#5be3c9",
    desc: "Faster cooldowns. Lv4 grants +1 projectile to every jutsu.",
    lines: ["-5% cooldown", "-10% cooldown", "-15% cooldown", "-20% cooldown, +1 AMOUNT", "-25% cooldown, +1 AMOUNT"],
  },
  {
    id: "brace", name: "Weighted Brace", nameAr: "سوار الأوزان", color: "#ffb13b",
    desc: "Raw might. Every hit lands harder.",
    lines: ["+10% might", "+20% might", "+30% might", "+40% might", "+50% might"],
  },
  {
    id: "sandals", name: "Ninja Sandals", nameAr: "صندل النينجا", color: "#8fbf3a",
    desc: "Move faster and slip past blows.",
    lines: ["+6% speed, +3% dodge", "+12% speed, +6% dodge", "+18% speed, +9% dodge", "+24% speed, +12% dodge", "+30% speed, +15% dodge"],
  },
  {
    id: "vest", name: "Flak Vest", nameAr: "سترة الحماية", color: "#6fa8ff",
    desc: "More vitality, a little armor.",
    lines: ["+12 max HP", "+24 max HP, +1 armor", "+36 max HP, +1 armor", "+48 max HP, +2 armor", "+60 max HP, +2 armor"],
  },
  {
    id: "magnet", name: "Magnet Scroll", nameAr: "لفافة المغناطيس", color: "#c46bff",
    desc: "Wider pickup range and jutsu area.",
    lines: ["+20% pickup, +6% area", "+40% pickup, +12% area", "+60% pickup, +18% area", "+80% pickup, +24% area", "+100% pickup, +30% area"],
  },
  {
    id: "curse", name: "Curse Seal Mark", nameAr: "ختم اللعنة", color: "#ff4d5a",
    desc: "Raises Curse: more, tougher, faster enemies — but +XP% and +Ryo%.",
    lines: ["Curse 1: +10% XP, +15% Ryo", "Curse 2: +20% XP, +30% Ryo", "Curse 3: +30% XP, +45% Ryo", "Curse 4: +40% XP, +60% Ryo", "Curse 5: +50% XP, +75% Ryo"],
  },
];

export const SCROLL_BY_ID: Record<ScrollId, ScrollDef> = Object.fromEntries(SCROLLS.map((s) => [s.id, s])) as Record<ScrollId, ScrollDef>;

export function scrollDeltas(id: ScrollId, lv: number): Deltas {
  const L = Math.max(0, Math.min(MAX_SCROLL_LEVEL, lv | 0));
  const d: Deltas = { ...ZERO_DELTAS };
  switch (id) {
    case "band": d.cdr = 0.05 * L; d.amount = L >= 4 ? 1 : 0; break;
    case "brace": d.dmg = 0.1 * L; break;
    case "sandals": d.speed = 0.06 * L; d.dodge = 0.03 * L; break;
    case "vest": d.maxHp = 12 * L; d.armor = Math.floor(L / 2); break;
    case "magnet": d.magnet = 0.2 * L; d.area = 0.06 * L; break;
    case "curse": d.curse = L; d.xp = 0.1 * L; d.ryo = 0.15 * L; break;
  }
  return d;
}

export function sumDeltas(levels: Record<ScrollId, number>): Deltas {
  const t: Deltas = { ...ZERO_DELTAS };
  for (const s of SCROLLS) {
    const d = scrollDeltas(s.id, levels[s.id] || 0);
    (Object.keys(t) as (keyof Deltas)[]).forEach((k) => { t[k] += d[k]; });
  }
  return t;
}

export function scrollBadge(id: ScrollId, lv: number): string {
  if (lv <= 1) return "NEW SCROLL";
  switch (id) {
    case "band": return lv === 4 ? "+1 AMOUNT" : "-5% COOLDOWN";
    case "brace": return "+10% MIGHT";
    case "sandals": return "+6% SPEED";
    case "vest": return lv % 2 === 0 ? "+12 HP +1 ARMOR" : "+12 MAX HP";
    case "magnet": return "+20% RANGE";
    case "curse": return `CURSE ${lv}`;
  }
}

export interface ElementScroll {
  id: ElementId;
  name: string;
  nameAr: string;
  color: string;
  desc: string;
}

export const ELEMENT_SCROLLS: ElementScroll[] = [
  { id: "wind", name: "Wind Scroll", nameAr: "لفافة الريح", color: "#8ff0c8", desc: "Catalyst: evolves a MAX Rasengan." },
  { id: "lightning", name: "Lightning Scroll", nameAr: "لفافة البرق", color: "#ffe14a", desc: "Catalyst: evolves a MAX Chidori." },
  { id: "oil", name: "Oil Scroll", nameAr: "لفافة الزيت", color: "#ff7a2f", desc: "Catalyst: evolves a MAX Fireball." },
  { id: "shadow", name: "Shadow Scroll", nameAr: "لفافة الظل", color: "#7a5cff", desc: "Catalyst: evolves a MAX Fuma Shuriken." },
];

export const ELEMENT_BY_ID: Record<ElementId, ElementScroll> = Object.fromEntries(ELEMENT_SCROLLS.map((e) => [e.id, e])) as Record<ElementId, ElementScroll>;
