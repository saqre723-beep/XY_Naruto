/**
 * STAGE 2 — FULL 20-JUTSU ARSENAL (+4 evolved forms).
 * Standalone: only a type-only import from ../types.
 *
 * Every weapon id is namespaced `j_*` so it can never collide with the Stage 1 ids.
 * Level 1 → 8 transformation rules live in `levelStats()` (one place, data-driven).
 */
import type { WeaponDef, WeaponKind } from "../types";
import type { ElementId } from "./scrolls20";

export type Rarity = "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
export type Perk = "pierce" | "burn" | "slow" | "chain" | "shockwave";

export const RARITIES: Rarity[] = ["COMMON", "RARE", "EPIC", "LEGENDARY"];
export const RARITY_COLOR: Record<Rarity, string> = { COMMON: "#c9d3dc", RARE: "#5bb8ff", EPIC: "#c46bff", LEGENDARY: "#ffb13b" };
export const RARITY_AR: Record<Rarity, string> = { COMMON: "شائع", RARE: "نادر", EPIC: "ملحمي", LEGENDARY: "أسطوري" };

export const S2_MAX_LEVEL = 8;
export const S2_SLOTS = 3;
/** Global damage retune knob (grunt HP is assumed ≈ 18–30). */
export const S2_DMG_SCALE = 1;

export interface Spec {
  id: string; // j_kunai
  b: string; // behavior key (jutsu.ts)
  name: string;
  nameAr: string;
  rarity: Rarity;
  kind: WeaponKind;
  desc: string;
  unit: string; // noun for "+1 KUNAI" badges
  perk: Perk;
  add6: number; // projectiles added at Lv6
  dmg: number; cd: number; speed: number; count: number; spread: number;
  pierce: number; life: number; size: number; knock: number;
  color: string; rim: string;
  melee?: { range: number; arc: number };
  evolved?: boolean;
  from?: string; // base weapon id for evolved specs
}

function mk(
  id: string, rarity: Rarity, kind: WeaponKind, name: string, nameAr: string, unit: string, perk: Perk, add6: number,
  n: [number, number, number, number, number, number, number, number, number],
  color: string, rim: string, desc: string, extra: Partial<Spec> = {},
): Spec {
  return {
    id: `j_${id}`, b: id, name, nameAr, rarity, kind, desc, unit, perk, add6,
    dmg: n[0], cd: n[1], speed: n[2], count: n[3], spread: n[4], pierce: n[5], life: n[6], size: n[7], knock: n[8],
    color, rim, ...extra,
  };
}
//                                                       dmg  cd   spd  cnt spr   prc life size knock
export const SPECS: Spec[] = [
  // ───────── COMMON (5)
  mk("kunai", "COMMON", "fan", "Kunai", "كوناي", "KUNAI", "pierce", 1, [10, 0.7, 250, 1, 0.18, 0, 0.9, 1, 30], "#c9d3dc", "#ffffff", "Fast thrown blades at the nearest foe."),
  mk("shuriken", "COMMON", "burst", "Shuriken", "شوريكن", "SHURIKEN", "chain", 1, [8, 0.95, 190, 2, 0.3, 1, 1.3, 1, 15], "#9fb4c7", "#e9f4ff", "Spinning stars that pass through a foe."),
  mk("tag", "COMMON", "sticky", "Explosive Tag", "ورقة متفجرة", "TAG", "shockwave", 1, [18, 1.9, 140, 1, 0, 0, 0.9, 1, 60], "#f4e9c8", "#ff5a3c", "Paper bomb that sticks, then detonates."),
  mk("senbon", "COMMON", "fan", "Senbon Needles", "إبر سنبون", "NEEDLE", "slow", 2, [4.5, 0.55, 330, 3, 0.32, 0, 0.6, 1, 5], "#cfe4d8", "#7dffd6", "Rapid fan of needles."),
  mk("smoke", "COMMON", "wave", "Smoke Bomb Pulse", "نبضة الدخان", "PULSE", "shockwave", 1, [9, 2.6, 120, 1, 0, 99, 0.5, 1, 40], "#cfd6d9", "#ffffff", "Smoke pulse around you. Slows & shoves."),
  // ───────── RARE (6)
  mk("fuma", "RARE", "curve", "Giant Fuma Shuriken", "شوريكن فوما العملاق", "FUMA", "shockwave", 1, [16, 2.4, 170, 1, 0, 99, 1.6, 1, 25], "#7f8fa6", "#d7e6ff", "Huge boomerang that returns to you."),
  mk("katon", "RARE", "burst", "Fireball Jutsu", "كرة النار", "FIREBALL", "burn", 1, [20, 2.2, 130, 1, 0.22, 0, 1.4, 1, 40], "#ff7a2f", "#ffd25a", "Slow fireball that explodes in a blast."),
  mk("suiton", "RARE", "wave", "Water Dragon Wave", "موجة تنين الماء", "DRAGON", "slow", 1, [14, 2.6, 170, 1, 0, 99, 1.2, 1, 70], "#3aa0ff", "#aef0ff", "Serpentine dragon that shoves everything."),
  mk("futon", "RARE", "wave", "Wind Vacuum Blade", "شفرة فراغ الريح", "BLADE", "pierce", 1, [12, 1.3, 280, 1, 0.2, 3, 0.8, 1, 25], "#8ff0c8", "#eafff6", "Fast crescent that slices a line of foes."),
  mk("doton", "RARE", "melee", "Earth Wall Spikes", "أشواك جدار الأرض", "SPIKE LINE", "shockwave", 1, [15, 2.2, 140, 1, 0, 99, 1, 1, 10], "#b08a55", "#e0c48a", "Spike line erupts toward foes, rooting them.", { melee: { range: 80, arc: 0.3 } }),
  mk("clones", "RARE", "fan", "Shadow Clone Volley", "وابل استنساخ الظل", "CLONE", "pierce", 1, [8, 4.0, 240, 1, 0.1, 0, 2.4, 1, 15], "#5ab0ff", "#bfe3ff", "Clones appear and volley kunai."),
  // ───────── EPIC (6)
  mk("rasengan", "EPIC", "melee", "Rasengan", "راسينغان", "RASENGAN", "shockwave", 1, [10, 3.0, 80, 1, 0, 99, 1.1, 1, 90], "#6fd0ff", "#ffffff", "Spiraling sphere that grinds forward.", { melee: { range: 20, arc: 6.28 } }),
  mk("chidori", "EPIC", "burst", "Chidori", "تشيدوري", "CHIDORI", "chain", 1, [16, 1.5, 0, 1, 0, 0, 0.2, 1, 20], "#9fd6ff", "#fff59a", "Lightning that chains between foes."),
  mk("spear", "EPIC", "fan", "Iron Sand Spear", "رمح الرمل الحديدي", "SPEAR", "shockwave", 1, [22, 1.6, 420, 1, 0.12, 99, 0.6, 1, 50], "#3a3f4a", "#9aa4b5", "Pierces everything — bonus vs shields."),
  mk("amaterasu", "EPIC", "sticky", "Amaterasu Black Flame", "اللهب الأسود أماتيراسو", "FLAME", "burn", 1, [6, 3.0, 0, 1, 0, 0, 3.2, 1, 0], "#14121c", "#7a5cff", "Black flame that spreads slightly on KO."),
  mk("birds", "EPIC", "burst", "Clay Bird Bombs", "طيور الطين المتفجرة", "BIRD", "shockwave", 2, [20, 2.6, 120, 2, 0.6, 0, 2.2, 1, 45], "#f3ead2", "#ffd25a", "Homing explosive birds."),
  mk("samehada", "EPIC", "melee", "Samehada Shark Cleave", "ساميهادا", "CLEAVE", "shockwave", 1, [28, 1.5, 0, 1, 0, 99, 0.25, 1, 60], "#3b6ea5", "#8fd0ff", "Heavy cleave with a tiny lifesteal.", { melee: { range: 44, arc: 2.1 } }),
  // ───────── LEGENDARY (3)
  mk("rasenshuriken", "LEGENDARY", "burst", "Rasenshuriken", "راسينشوريكن", "RASENSHURIKEN", "slow", 1, [40, 4.2, 90, 1, 0, 99, 1.8, 1, 20], "#8fe0ff", "#ffffff", "Pulls foes in, then a wind slice shreds.") ,
  mk("kirin", "LEGENDARY", "burst", "Kirin Lightning Strike", "ضربة كيرين", "BOLT", "chain", 1, [80, 4.5, 0, 1, 0, 0, 0.6, 1, 100], "#e8f2ff", "#ffe14a", "Sky-to-ground dragon bolt."),
  mk("susanoo", "LEGENDARY", "wave", "Susanoo Blade Wave", "موجة نصل سوسانو", "SWEEP", "shockwave", 1, [55, 3.8, 0, 1, 0, 99, 0.5, 1, 120], "#b56bff", "#ffd0ff", "Giant spectral blade sweeps an arc.", { melee: { range: 78, arc: 2.6 } }),
];

/** Combo Evolutions: MAX Lv8 weapon + matching Element Scroll. */
export interface Evolution { weapon: string; scroll: ElementId; into: string }
export const EVOLUTIONS: Evolution[] = [
  { weapon: "j_rasengan", scroll: "wind", into: "j_odama" },
  { weapon: "j_chidori", scroll: "lightning", into: "j_indra" },
  { weapon: "j_katon", scroll: "oil", into: "j_majestic" },
  { weapon: "j_fuma", scroll: "shadow", into: "j_kage" },
];

const ev = (id: string, b: string, name: string, nameAr: string, from: string, color: string, rim: string, desc: string, n: Partial<Spec>): Spec => {
  const base = SPECS.find((s) => s.id === from)!;
  return { ...base, ...n, id, b, name, nameAr, rarity: "LEGENDARY", color, rim, desc, evolved: true, from, perk: n.perk ?? base.perk };
};

export const EVOLVED_SPECS: Spec[] = [
  ev("j_odama", "rasenshuriken", "Odama Rasenshuriken", "راسينشوريكن العملاق", "j_rasengan", "#8fe0ff", "#ffffff", "Giant wind sphere. Huge pull + shredding slices.", { kind: "burst", dmg: 46, cd: 4.2, speed: 100, count: 2, spread: 0.55, pierce: 99, life: 2, size: 1.3, knock: 30, perk: "slow" }),
  ev("j_indra", "chidori", "Indra's Arrow", "سهم إندرا", "j_chidori", "#ffe14a", "#ffffff", "Piercing lightning arrow that chains from every victim.", { dmg: 40, cd: 1.4, count: 1, size: 1.2, perk: "chain" }),
  ev("j_majestic", "katon", "Majestic Destroyer Flame", "لهب الدمار المهيب", "j_katon", "#ff5a2f", "#fff2a0", "Three colossal fireballs leaving burning ground.", { dmg: 40, cd: 2.6, speed: 150, count: 3, spread: 0.34, size: 1.35, perk: "burn" }),
  ev("j_kage", "fuma", "Kage Shuriken Storm", "عاصفة شوريكن الظل", "j_fuma", "#7a5cff", "#d9c9ff", "A storm of shadow fumas circling out and back.", { dmg: 24, cd: 2.4, speed: 190, count: 5, size: 1.1, perk: "shockwave" }),
];

export const ALL_SPECS: Spec[] = [...SPECS, ...EVOLVED_SPECS];
export const SPEC_BY_ID: Record<string, Spec> = Object.fromEntries(ALL_SPECS.map((s) => [s.id, s]));
export const specOf = (id: string | undefined): Spec | undefined => (id ? SPEC_BY_ID[id] : undefined);
export const evolutionFor = (weaponId: string): Evolution | undefined => EVOLUTIONS.find((e) => e.weapon === weaponId);
export const evolutionInto = (id: string): Evolution | undefined => EVOLUTIONS.find((e) => e.into === id);

// ─────────────────────────────────────────────── Level 1 → 8 transformations
export interface LvStats {
  lv: number;
  tier: 0 | 1 | 2 | 3; // 0=Lv1-3 base · 1=Lv4-6 bright rim+trail · 2=Lv7 upgraded silhouette+aura · 3=Lv8 gold apex
  evo: boolean; gold: boolean; trail: boolean; aura: boolean; punch: boolean;
  dmg: number; cd: number; speed: number; count: number; spread: number;
  pierce: number; life: number; size: number; knock: number;
  burn: number; slow: number; chain: number; shock: number; // secondary perk strengths (0 = inactive)
  col: string; rim: string;
}

const DMG = [1, 1, 1, 1.15, 1.15, 1.3, 1.4, 1.8];
const SIZE = [1, 1.2, 1.2, 1.2, 1.2, 1.2, 1.3, 1.5];
const SPD = [1, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.3];
const CDM = [1, 1, 1, 1, 1, 0.8, 0.8, 0.68];

export function levelStats(sp: Spec, lv: number): LvStats {
  const L = sp.evolved ? 8 : Math.max(1, Math.min(S2_MAX_LEVEL, Math.floor(lv) || 1));
  const i = L - 1;
  const pl = L >= 8 ? 3 : L >= 7 ? 2 : L >= 5 ? 1 : 0; // perk strength
  const count = sp.evolved ? sp.count : sp.count + (L >= 3 ? 1 : 0) + (L >= 6 ? sp.add6 : 0);
  return {
    lv: L, tier: L >= 8 ? 3 : L >= 7 ? 2 : L >= 4 ? 1 : 0, evo: !!sp.evolved, gold: L >= 8, trail: L >= 4, aura: L >= 7, punch: L >= 7,
    dmg: sp.dmg * S2_DMG_SCALE * DMG[i], cd: sp.cd * CDM[i], speed: sp.speed * SPD[i], count, spread: sp.spread,
    pierce: sp.pierce + (sp.perk === "pierce" && pl > 0 ? pl + 1 : 0), life: sp.life, size: sp.size * SIZE[i], knock: sp.knock,
    burn: sp.perk === "burn" ? pl : 0,
    slow: sp.perk === "slow" && pl > 0 ? 0.8 + 0.4 * pl : 0,
    chain: sp.perk === "chain" && pl > 0 ? pl + 1 : 0,
    shock: sp.perk === "shockwave" ? pl : 0,
    col: sp.color, rim: L >= 8 ? "#ffd24a" : sp.rim,
  };
}

// ─────────────────────────────────────────────── Text helpers (cards + Arsenal)
const NO_PLURAL = new Set(["KUNAI", "SHURIKEN", "FUMA", "RASENGAN", "CHIDORI", "RASENSHURIKEN"]);
export const plural = (unit: string, n: number) => (n > 1 && !NO_PLURAL.has(unit) ? `${unit}S` : unit);

export function perkBadge(sp: Spec, L: number): string {
  const pl = L >= 8 ? 3 : L >= 7 ? 2 : 1;
  switch (sp.perk) {
    case "pierce": return `PIERCE +${pl + 1}`;
    case "burn": return pl > 1 ? `BURN x${pl}` : "BURN";
    case "slow": return "SLOW";
    case "chain": return `CHAIN +${pl + 1}`;
    default: return "SHOCKWAVE";
  }
}

export function levelBadge(sp: Spec, L: number): string {
  switch (L) {
    case 1: return "NEW JUTSU";
    case 2: return "+20% AREA";
    case 3: return `+1 ${sp.unit}`;
    case 4: return "+15% DMG";
    case 5: return perkBadge(sp, 5);
    case 6: return `+${sp.add6} ${plural(sp.unit, sp.add6)}`;
    case 7: return "NEW FORM";
    default: return "MAX FORM";
  }
}

const PERK_TEXT: Record<Perk, (pl: number) => string> = {
  pierce: (pl) => `Pierces +${pl + 1} more enemies`,
  burn: (pl) => `Burns targets${pl > 1 ? ` (x${pl})` : ""} and enlarges flames`,
  slow: (pl) => `Slows enemies ${(0.8 + 0.4 * pl).toFixed(1)}s`,
  chain: (pl) => `Chains to +${pl + 1} extra targets`,
  shockwave: (pl) => `Shockwave ring (r${22 + 10 * pl}) on impact`,
};

export function levelLine(sp: Spec, L: number): string {
  switch (L) {
    case 1: return "Base form";
    case 2: return "Larger (+20% size) and faster (+15% speed)";
    case 3: return `+1 ${sp.unit} per cast`;
    case 4: return "Brighter pixel rim & trail, +15% damage";
    case 5: return PERK_TEXT[sp.perk](1);
    case 6: return `+${sp.add6} ${plural(sp.unit, sp.add6)}, cadence +25%`;
    case 7: return `Upgraded silhouette + aura, punchier SFX. ${PERK_TEXT[sp.perk](2)}`;
    default: return `MAX: gold-rimmed apex form, +25% size, +30% damage. ${PERK_TEXT[sp.perk](3)}`;
  }
}
export const levelLines = (sp: Spec): string[] => Array.from({ length: 8 }, (_, i) => levelLine(sp, i + 1));

// ─────────────────────────────────────────────── WeaponDef export for WEAPONS[] / registerWeapons()
export const toDef = (s: Spec): WeaponDef => ({
  id: s.id, name: s.name, nameAr: s.nameAr, desc: s.desc, kind: s.kind, dmg: s.dmg, cd: s.cd, speed: s.speed, count: s.count,
  spread: s.spread, pierce: s.pierce, life: s.life, size: s.size, knock: s.knock, sprite: s.id, color: s.color,
  ...(s.melee ? { melee: s.melee } : {}),
});

/** The 20 selectable jutsu (what you pass to registerWeapons). */
export const WEAPONS20: WeaponDef[] = SPECS.map(toDef);
/** Evolved forms — NOT registered in WEAPONS[] (granted only via evolution). */
export const EVOLVED_DEFS: Record<string, WeaponDef> = Object.fromEntries(EVOLVED_SPECS.map((s) => [s.id, toDef(s)]));
export const DEF_BY_ID: Record<string, WeaponDef> = { ...Object.fromEntries(WEAPONS20.map((d) => [d.id, d])), ...EVOLVED_DEFS };
