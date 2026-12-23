// Enemy archetypes (Stage 1). Later stages register more here.
export interface EnemyDef {
  kind: "ninja" | "bandit" | "snake" | "boss";
  name: string;
  nameAr: string;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  score: number;
  gemTier: number;
}

export const ENEMY_DEFS: Record<string, EnemyDef> = {
  ninja: { kind: "ninja", name: "Shadow Ninja", nameAr: "نينجا الظل", hp: 16, speed: 46, dmg: 6, r: 6, xp: 2, score: 10, gemTier: 1 },
  bandit: { kind: "bandit", name: "Rogue Bandit", nameAr: "قاطع طريق", hp: 44, speed: 30, dmg: 11, r: 8, xp: 4, score: 20, gemTier: 2 },
  snake: { kind: "snake", name: "Forest Snake", nameAr: "أفعى الغابة", hp: 7, speed: 60, dmg: 4, r: 5, xp: 1, score: 5, gemTier: 0 },
  boss: { kind: "boss", name: "Warlord Brakk", nameAr: "الجنرال براك", hp: 1700, speed: 34, dmg: 18, r: 14, xp: 90, score: 2000, gemTier: 3 },
};
