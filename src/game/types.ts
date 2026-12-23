// Shared types for X Y Shinobi.

export type HairStyle = "spikyUp" | "spikyBack" | "bob" | "bowl" | "ponytail" | "wild" | "fringe" | "slick";
export type OutfitKind = "jumpsuit" | "shirt" | "vest" | "cloak" | "robe" | "coat" | "jacket";

export interface HeroLook {
  skin: string;
  hair: string;
  hairHi: string;
  hairStyle: HairStyle;
  eyes: string;
  eyeGlow?: string; // pale / glowing eyes
  band: string; // headband cloth colour
  bandPlate: string; // metal plate colour
  bandStyle: "center" | "tilt" | "gem" | "none";
  outfit: OutfitKind;
  top: string;
  topDark: string;
  accent: string;
  pants: string;
  shoes: string;
  mask?: string;
  back?: "jar" | "scroll" | "none";
  backColor?: string;
  cape?: string;
  capeTrim?: string;
  legwarm?: string;
  wraps?: string;
  aura: string; // chakra aura colour
  aura2: string;
}

export interface HeroMods {
  hpMult: number;
  speedMult: number;
  armor: number;
  critChance: number;
  critMult: number;
  eliteDmg: number;
  cdr: number;
  xpMult: number;
  regen: number; // fraction of max HP per second
  healMult: number;
  meleeSpeed: number;
  knock: number;
  dodge: number;
  projSpeed: number;
  magnet: number;
  area: number;
  weakpoint: number;
  rage: boolean;
  orbit: boolean;
  crowAura: boolean;
}

export interface HeroDef {
  id: string;
  name: string;
  nameAr: string;
  title: string;
  titleAr: string;
  baseHp: number;
  baseSpeed: number;
  mods: HeroMods;
  passive: { name: string; nameAr: string; desc: string };
  startWeapon: string;
  special: { name: string; nameAr: string; cd: number; desc: string };
  look: HeroLook;
}

export type WeaponKind = "fan" | "burst" | "melee" | "curve" | "sticky" | "wave";

export interface WeaponDef {
  id: string;
  name: string;
  nameAr: string;
  desc: string;
  kind: WeaponKind;
  dmg: number;
  cd: number; // seconds between shots
  speed: number; // projectile speed (px/s)
  count: number;
  spread: number; // radians for the full fan
  pierce: number;
  life: number; // seconds
  size: number; // hit radius
  knock: number;
  sprite: string; // projectile sprite key
  color: string;
  heroId?: string;
  melee?: { range: number; arc: number };
}

export interface StageDef {
  id: string;
  name: string;
  nameAr: string;
  subtitle: string;
  playable: boolean;
  arena: { w: number; h: number };
  waveSeconds: number;
  bossWave: number;
  boss: { name: string; nameAr: string };
  palette: { floors: string[]; moss: string; dirt: string; leaf: string[]; tint: string; tree: string[] };
  /** weights per enemy kind for a wave (1-based) */
  spawn: (wave: number) => { kind: string; w: number }[];
}

export interface Settings {
  volume: number; // 0..1
  muted: boolean;
  shake: boolean;
  damageNumbers: boolean;
  showFps: boolean;
  forceTouch: boolean; // show on-screen touch controls even without a touchscreen
}

export interface ControlCfg {
  x: number; // normalised centre inside safe area (0..1)
  y: number;
  scale: number; // 0.6 .. 1.5
  opacity: number; // 0.25 .. 1
  visible: boolean;
}

export type ControlId = "move" | "aim" | "special" | "weapon";

export interface TouchLayout {
  move: ControlCfg;
  aim: ControlCfg;
  special: ControlCfg;
  weapon: ControlCfg;
  moveMode: "fixed" | "dynamic";
  snap: boolean;
  autoFire: boolean;
  haptics: boolean;
}

export interface Score {
  score: number;
  wave: number;
  time: number;
  kills: number;
  heroId: string;
  stageId: string;
  victory: boolean;
  date: number;
}

export interface RunResult extends Score {
  level: number;
  newBest: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNext: number;
  wave: number;
  waveMax: number;
  score: number;
  time: number;
  kills: number;
  spCd: number; // 0 = ready, 1 = just used
  spReady: boolean;
  weaponName: string;
  weaponIdx: number;
  weaponCount: number;
  boss: { hp: number; max: number; name: string } | null;
  rage: boolean;
  fps: number;
  s2?: import("./stage2/model").Stage2HudState;
  s3?: import("./stage3/host3").Stage3HudState;
}

export interface UpgradeChoice {
  id: string;
  name: string;
  nameAr: string;
  desc: string;
  icon: string; // short glyph shown on card
  color: string;
}
