// Level-up upgrade pool. Stage 2 can add more entries / passive items here.
import type { Engine } from "./Engine";
import type { UpgradeChoice } from "./types";
import { MAX_WEAPON_LEVEL, MAX_WEAPON_SLOTS, WEAPONS, weaponById } from "./content/weapons";

interface StatUp {
  id: string;
  name: string;
  nameAr: string;
  desc: string;
  icon: string;
  color: string;
  max: number;
  apply: (g: Engine) => void;
}

const STAT_UPS: StatUp[] = [
  { id: "u_dmg", name: "Sharpened Edge", nameAr: "حدّ مصقول", desc: "+12% damage", icon: "ATK", color: "#ff7a5a", max: 8, apply: (g) => (g.p.dmgMult *= 1.12) },
  { id: "u_rate", name: "Quick Hands", nameAr: "أيادٍ سريعة", desc: "+10% fire rate", icon: "SPD", color: "#ffd23a", max: 8, apply: (g) => (g.p.fireMult *= 1.1) },
  {
    id: "u_hp",
    name: "Iron Body",
    nameAr: "جسد حديدي",
    desc: "+20 max HP and heal 20",
    icon: "HP",
    color: "#ff5a6a",
    max: 8,
    apply: (g) => {
      g.p.maxHp += 20;
      g.p.hp = Math.min(g.p.maxHp, g.p.hp + 20);
    },
  },
  { id: "u_move", name: "Light Feet", nameAr: "قدمان خفيفتان", desc: "+8% move speed", icon: "RUN", color: "#5be3c9", max: 6, apply: (g) => (g.p.speedMult *= 1.08) },
  { id: "u_magnet", name: "Chakra Pull", nameAr: "جذب التشاكرا", desc: "+30% pickup range", icon: "MAG", color: "#a86af0", max: 5, apply: (g) => (g.p.magnet *= 1.3) },
  { id: "u_armor", name: "Thick Skin", nameAr: "جلد سميك", desc: "+1 armor (damage reduction)", icon: "DEF", color: "#9fb4c8", max: 5, apply: (g) => (g.p.armor += 1) },
  { id: "u_regen", name: "Second Wind", nameAr: "نَفَس ثانٍ", desc: "+0.5% max HP regen / sec", icon: "REG", color: "#7dffb0", max: 5, apply: (g) => (g.p.regen += 0.005) },
  { id: "u_cdr", name: "Deep Focus", nameAr: "تركيز عميق", desc: "-8% special cooldown", icon: "CDR", color: "#6fc0ff", max: 4, apply: (g) => (g.p.cdr += 0.08) },
  { id: "u_crit", name: "Keen Eye", nameAr: "عين حادة", desc: "+5% crit chance", icon: "CRT", color: "#ffb02e", max: 6, apply: (g) => (g.p.critChance += 0.05) },
  { id: "u_area", name: "Wide Reach", nameAr: "مدى واسع", desc: "+10% area & melee reach", icon: "AOE", color: "#ff9a2e", max: 5, apply: (g) => (g.p.area *= 1.1) },
];

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function rollUpgrades(g: Engine): UpgradeChoice[] {
  const pool: { c: UpgradeChoice; w: number }[] = [];
  for (const w of g.p.weapons) {
    if (w.level >= MAX_WEAPON_LEVEL) continue;
    const next = w.level + 1;
    pool.push({
      w: 3,
      c: {
        id: `w_up:${w.def.id}`,
        name: `${w.def.name} Lv.${next}`,
        nameAr: w.def.nameAr,
        desc: `+20% damage, faster${next % 3 === 1 && w.def.kind !== "melee" ? ", +1 projectile" : ""}`,
        icon: "UP",
        color: w.def.color,
      },
    });
  }
  if (g.p.weapons.length < MAX_WEAPON_SLOTS) {
    const owned = new Set(g.p.weapons.map((w) => w.def.id));
    const fresh = shuffle(WEAPONS.filter((w) => !owned.has(w.id))).slice(0, 2);
    for (const w of fresh) pool.push({ w: 2, c: { id: `w_new:${w.id}`, name: w.name, nameAr: w.nameAr, desc: `NEW JUTSU: ${w.desc}`, icon: "NEW", color: w.color } });
  }
  for (const s of STAT_UPS) {
    if ((g.upStacks[s.id] ?? 0) >= s.max) continue;
    pool.push({ w: 1, c: { id: s.id, name: s.name, nameAr: s.nameAr, desc: s.desc, icon: s.icon, color: s.color } });
  }
  const picks: UpgradeChoice[] = [];
  const bag = pool.slice();
  while (picks.length < 3 && bag.length) {
    const total = bag.reduce((t, x) => t + x.w, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < bag.length; i++) {
      r -= bag[i].w;
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    picks.push(bag[idx].c);
    bag.splice(idx, 1);
  }
  if (!picks.length) picks.push({ id: "u_heal", name: "Rice Ball", nameAr: "كرة أرز", desc: "Heal 30% HP", icon: "HP", color: "#ffffff" });
  return picks;
}

export function applyUpgrade(g: Engine, id: string): void {
  const p = g.p;
  if (id === "u_heal" || id === "skip") {
    g.healPlayer(p.maxHp * (id === "skip" ? 0.2 : 0.3), true);
    return;
  }
  if (id.startsWith("w_up:")) {
    const w = p.weapons.find((x) => x.def.id === id.slice(5));
    if (w) w.level = Math.min(MAX_WEAPON_LEVEL, w.level + 1);
    return;
  }
  if (id.startsWith("w_new:")) {
    const def = weaponById(id.slice(6));
    if (!p.weapons.some((w) => w.def.id === def.id) && p.weapons.length < MAX_WEAPON_SLOTS) {
      p.weapons.push({ def, level: 1, cd: 0.2, alt: 0 });
      p.wIdx = p.weapons.length - 1;
    }
    return;
  }
  const s = STAT_UPS.find((x) => x.id === id);
  if (s) {
    s.apply(g);
    g.upStacks[id] = (g.upStacks[id] ?? 0) + 1;
  }
}
