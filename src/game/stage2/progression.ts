/**
 * STAGE 2 — XP curve, level-up card rolling, scrolls, combo evolutions, Limit Break.
 * Called only from Stage2.ts.
 */
import type { Stage2 } from "./Stage2";
import type { Card, LimitKind } from "./model";
import { LIMIT_KINDS } from "./model";
import type { UpgradeChoice } from "../types";
import {
  DEF_BY_ID, EVOLUTIONS, RARITY_COLOR, S2_MAX_LEVEL, S2_SLOTS, SPECS, evolutionFor, levelBadge, levelLine, specOf, type Spec,
} from "../content/weapons20";
import {
  ELEMENT_SCROLLS, MAX_SCROLL_LEVEL, SCROLLS, ZERO_DELTAS, scrollBadge, sumDeltas, type ElementId, type ElementScroll, type ScrollDef, type ScrollId,
} from "../content/scrolls20";
import { gainChakra } from "./systems";
import { markSeen } from "./storage2";
import { jsfx } from "../jutsuAudio";

/**
 * Hard-earned, non-linear XP curve (tuned for grunt xp ≈ 1 per kill).
 *  Lv1–4   : fast hook — 5 / 6 / 8 / 10 xp  (≈5–10 kills each)
 *  Lv5–12  : meaningful climb — 12 → 48 xp
 *  Lv13+   : tough, earned — ≈62 xp growing ~14% + linear tax per level
 */
export function xpFor(level: number): number {
  const L = Math.max(1, Math.floor(level));
  if (L <= 4) return [5, 6, 8, 10][L - 1];
  if (L <= 12) return Math.round(12 * Math.pow(1.22, L - 5));
  return Math.round(62 * Math.pow(1.14, L - 13) + 6 * (L - 13));
}

// ───────────────────────────────────────────────────────── scrolls → player stats
export function recompute(s: Stage2) {
  const p = s.g.p, n = sumDeltas(s.scrolls), o = s.applied;
  p.cdr += n.cdr - o.cdr;
  p.dmgMult += n.dmg - o.dmg;
  p.speedMult += n.speed - o.speed;
  p.dodge += n.dodge - o.dodge;
  p.armor += n.armor - o.armor;
  p.xpMult += n.xp - o.xp;
  const dh = n.maxHp - o.maxHp;
  if (dh) { p.maxHp += dh; p.hp = Math.max(1, p.hp + Math.max(0, dh)); }
  s.applied = n;
}

export const resetApplied = (s: Stage2) => { s.applied = { ...ZERO_DELTAS }; };

// ───────────────────────────────────────────────────────── cards
const lvText = (n: number) => `LV ${n}`;

function weaponCard(sp: Spec, nl: number, isNew: boolean, evoMatch: boolean): Card {
  return {
    id: `s2:w:${sp.id}`, name: isNew ? sp.name : `${sp.name}`, nameAr: sp.nameAr, desc: isNew ? sp.desc : levelLine(sp, nl),
    icon: sp.id, color: RARITY_COLOR[sp.rarity], badge: evoMatch ? "EVO MATCH!" : isNew ? "NEW JUTSU" : levelBadge(sp, nl), gold: evoMatch,
    kind: "weapon", iconKey: sp.id, iconLv: nl, lvText: isNew ? "NEW" : lvText(nl), rarity: sp.rarity,
  };
}

function scrollCard(sc: ScrollDef, nl: number): Card {
  return {
    id: `s2:s:${sc.id}`, name: sc.name, nameAr: sc.nameAr, desc: sc.lines[nl - 1], icon: `sc:${sc.id}`, color: sc.color,
    badge: scrollBadge(sc.id, nl), gold: false, kind: "scroll", iconKey: `sc:${sc.id}`, iconLv: 1, lvText: nl === 1 ? "NEW" : lvText(nl),
  };
}

function elementCard(el: ElementScroll, match: boolean, intoName: string): Card {
  return {
    id: `s2:e:${el.id}`, name: el.name, nameAr: el.nameAr, desc: match ? `Completes evolution → ${intoName}!` : `${el.desc} → ${intoName}`, icon: `el:${el.id}`, color: el.color,
    badge: match ? "EVO MATCH!" : "EVO SCROLL", gold: match, kind: "element", iconKey: `el:${el.id}`, iconLv: 1, lvText: "SCROLL",
  };
}

const LB_TEXT: Record<LimitKind, [string, string, string]> = {
  area: ["Limit Break: Area", "كسر الحد: المساحة", "+10% jutsu area"],
  amount: ["Limit Break: Amount", "كسر الحد: الكمية", "+1 projectile for every jutsu"],
  damage: ["Limit Break: Damage", "كسر الحد: الضرر", "+8% jutsu damage"],
  cooldown: ["Limit Break: Cooldown", "كسر الحد: التبريد", "-3% jutsu cooldown"],
};
const LB_BADGE: Record<LimitKind, string> = { area: "+10% AREA", amount: "+1 AMOUNT", damage: "+8% DAMAGE", cooldown: "-3% COOLDOWN" };

function limitCard(s: Stage2, k: LimitKind): Card {
  const n = s.lb[k] + 1;
  return {
    id: `s2:lb:${k}`, name: LB_TEXT[k][0], nameAr: LB_TEXT[k][1], desc: `${LB_TEXT[k][2]}  (${LB_BADGE[k]} · endless)`, icon: `lb:${k}`, color: "#ffd24a",
    badge: "LIMIT BREAK", gold: false, kind: "limit", iconKey: `lb:${k}`, iconLv: 1, lvText: `LB ${n}`,
  };
}

const passthrough = (b: UpgradeChoice): Card => ({ ...b, badge: "", gold: false, kind: "stat", iconKey: "", iconLv: 0, lvText: "" });

export function weaponsMaxed(s: Stage2): boolean {
  const ws = s.g.p.weapons;
  if (ws.length < S2_SLOTS) return false;
  return ws.every((w) => { const sp = specOf(w.def.id); return sp ? sp.evolved || w.level >= S2_MAX_LEVEL : w.level >= S2_MAX_LEVEL; });
}

const GATE = { COMMON: 1, RARE: 3, EPIC: 6, LEGENDARY: 10 } as const;
const WEIGHT = { COMMON: 4, RARE: 2.4, EPIC: 1.3, LEGENDARY: 0.6 } as const;

/** Roll 3 cards. `base` = whatever Stage 1's rollUpgrades(g) returned (kept as stat-card fallback). */
export function rollCards(s: Stage2, base: UpgradeChoice[]): Card[] {
  const p = s.g.p;
  const pool: { c: Card; w: number }[] = [];
  const jutsu = p.weapons.filter((w) => specOf(w.def.id));

  for (const w of jutsu) {
    const sp = specOf(w.def.id)!;
    if (sp.evolved || w.level >= S2_MAX_LEVEL) continue;
    const nl = w.level + 1, evo = evolutionFor(sp.id), match = nl === S2_MAX_LEVEL && !!evo && s.elements[evo.scroll];
    pool.push({ c: weaponCard(sp, nl, false, match), w: match ? 10 : 3.2 });
  }
  if (p.weapons.length < S2_SLOTS) {
    for (const sp of SPECS) {
      if (p.weapons.some((w) => w.def.id === sp.id) || p.level < GATE[sp.rarity]) continue;
      pool.push({ c: weaponCard(sp, 1, true, false), w: WEIGHT[sp.rarity] });
    }
  }
  for (const sc of SCROLLS) {
    const lv = s.scrolls[sc.id];
    if (lv >= MAX_SCROLL_LEVEL) continue;
    pool.push({ c: scrollCard(sc, lv + 1), w: lv ? 2.2 : 1.6 });
  }
  for (const el of ELEMENT_SCROLLS) {
    if (s.elements[el.id]) continue;
    const ev = EVOLUTIONS.find((e) => e.scroll === el.id)!, w = jutsu.find((x) => x.def.id === ev.weapon);
    if (!w) continue;
    pool.push({ c: elementCard(el, w.level >= S2_MAX_LEVEL, DEF_BY_ID[ev.into].name), w: w.level >= S2_MAX_LEVEL ? 10 : 1.2 });
  }
  const maxed = weaponsMaxed(s);
  if (maxed) for (const k of LIMIT_KINDS) pool.push({ c: limitCard(s, k), w: 6 });
  for (const b of base) pool.push({ c: passthrough(b), w: maxed ? 0.6 : 1.1 });

  const out: Card[] = [];
  const gold = pool.filter((x) => x.c.gold);
  if (gold.length) { const g = gold[(Math.random() * gold.length) | 0]; out.push(g.c); pool.splice(pool.indexOf(g), 1); }
  while (out.length < 3 && pool.length) {
    const tot = pool.reduce((a, x) => a + x.w, 0);
    let r = Math.random() * tot, i = 0;
    for (; i < pool.length - 1; i++) { r -= pool[i].w; if (r <= 0) break; }
    out.push(pool[i].c); pool.splice(i, 1);
  }
  // never show fewer than 3 cards — Limit Break is the endless fallback
  const ks = [...LIMIT_KINDS].sort(() => Math.random() - 0.5);
  for (const k of ks) { if (out.length >= 3) break; if (!out.some((c) => c.id === `s2:lb:${k}`)) out.push(limitCard(s, k)); }
  s.cards = out;
  s.lastBase = base;
  return out;
}

export function reroll(s: Stage2): Card[] | null {
  if (s.rerolls <= 0 || !s.cards.length) return null;
  s.rerolls--;
  jsfx.event("reroll");
  return rollCards(s, s.lastBase);
}

// ───────────────────────────────────────────────────────── applying
function gainWeapon(s: Stage2, id: string) {
  const g = s.g, p = g.p, w = p.weapons.find((x) => x.def.id === id);
  if (w) {
    w.level = Math.min(S2_MAX_LEVEL, w.level + 1);
    g.addText(p.x, p.y - 16, `${w.def.name} LV${w.level}`, RARITY_COLOR[specOf(id)?.rarity ?? "COMMON"], 1);
  } else if (p.weapons.length < S2_SLOTS && DEF_BY_ID[id]) {
    p.weapons.push({ def: DEF_BY_ID[id], level: 1, cd: 0, alt: 0 });
    g.addText(p.x, p.y - 16, `NEW: ${DEF_BY_ID[id].name}`, "#ffd25a", 1);
    markSeen(id);
  }
  s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.4, d: { R: 30, col: "#ffd25a" } });
}

export function checkEvolution(s: Stage2) {
  const g = s.g, p = g.p;
  for (const w of p.weapons) {
    const sp = specOf(w.def.id);
    const ev = sp && !sp.evolved ? evolutionFor(sp.id) : undefined;
    if (!ev || w.level < S2_MAX_LEVEL || !s.elements[ev.scroll]) continue;
    w.def = DEF_BY_ID[ev.into];
    s.flash = Math.max(s.flash, 0.6);
    g.addText(p.x, p.y - 22, `EVOLVED: ${w.def.name.toUpperCase()}!`, "#ffd25a", 1.3);
    g.burst(p.x, p.y, 36, ["#ffd25a", "#ffffff", "#ffb13b"], 150, 0.9, 2);
    s.fx.push({ k: "ring", x: p.x, y: p.y, t: 0, dur: 0.8, d: { R: 90, col: "#ffd25a" } });
    g.shake(6);
    jsfx.event("evolve");
    markSeen(ev.into);
  }
}

/** Returns true when the id was a Stage 2 card (Engine must then NOT call Stage 1's applyUpgrade). */
export function applyCard(s: Stage2, id: string): boolean {
  if (!id.startsWith("s2:")) return false;
  const [, kind, key] = id.split(":");
  switch (kind) {
    case "w": gainWeapon(s, key); break;
    case "s": s.scrolls[key as ScrollId] = Math.min(MAX_SCROLL_LEVEL, (s.scrolls[key as ScrollId] || 0) + 1); recompute(s); break;
    case "e": s.elements[key as ElementId] = true; break;
    case "lb": s.lb[key as LimitKind]++; break;
    case "skip":
      if (s.skips > 0) { s.skips--; s.ryo += 30; gainChakra(s, 10); s.g.addText(s.g.p.x, s.g.p.y - 14, "+30 RYO", "#ffd25a", 0.9); }
      break;
  }
  checkEvolution(s);
  s.cards = [];
  if (kind !== "skip") jsfx.event("card");
  return true;
}
