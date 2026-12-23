// Runtime entity shapes shared by Engine.ts and specials.ts
import type { WeaponDef } from "./types";
import type { EnemyKind } from "./sprites";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  kx: number;
  ky: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  dmg: number;
  elite: boolean;
  boss: boolean;
  flash: number;
  stun: number;
  freeze: number;
  slow: number;
  root: number;
  crush: boolean;
  burn: number;
  burnT: number;
  anim: number;
  t: number;
  shootT: number;
  ranged: boolean;
  face: 1 | -1;
  xp: number;
  score: number;
  gemTier: number;
  state: number;
  stT: number;
  dx: number;
  dy: number;
  hurtT: number;
  wob: number;
  dead: boolean;
  hx: number; // hit-cooldown vs player
}

export interface Proj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  pierce: number;
  life: number;
  t: number;
  sprite: string;
  ang: number;
  spin: number;
  knock: number;
  hit: number[];
  curve: number;
  sticky: boolean;
  stuck: Enemy | null;
  stuckT: number;
  slow: number;
  speed: number;
  trail: string | null;
  kind: "normal" | "wave";
  scale: number;
  crowT: number;
  aoe: number;
  color: string;
}

export interface EProj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  sprite: string;
  spin: number;
  ang: number;
}

export interface Gem {
  x: number;
  y: number;
  v: number;
  tier: number;
  t: number;
  pull: boolean;
  vx: number;
  vy: number;
}

export interface Pickup {
  x: number;
  y: number;
  t: number;
  pull: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  drag: number;
  grav: number;
  kind: number; // 0 px, 1 crow, 2 leaf-ish square
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  t: number;
  life: number;
  str: string;
  color: string;
  scale: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Fx {
  kind: string;
  x: number;
  y: number;
  t: number;
  dur: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [k: string]: any;
}

export interface Lock {
  kind: string;
  t: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [k: string]: any;
}

export interface WeaponInst {
  def: WeaponDef;
  level: number;
  cd: number;
  alt: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  face: 1 | -1;
  aim: number;
  aimT: number;
  anim: number;
  moving: boolean;
  invuln: number;
  flash: number;
  spCd: number;
  spMax: number;
  auraT: number;
  crit: number;
  lock: Lock | null;
  gate: number;
  dome: number;
  domeTick: number;
  gateKick: number;
  gateHurt: number;
  // stats
  baseSpeed: number;
  dmgMult: number;
  fireMult: number;
  speedMult: number;
  armor: number;
  regen: number;
  magnet: number;
  critChance: number;
  critMult: number;
  eliteDmg: number;
  cdr: number;
  xpMult: number;
  healMult: number;
  meleeSpeed: number;
  knock: number;
  dodge: number;
  projSpeed: number;
  area: number;
  weakpoint: number;
  weapons: WeaponInst[];
  wIdx: number;
  level: number;
  xp: number;
  xpNext: number;
  crowT: number;
  orbitA: number;
  burstQ: { t: number; ang: number; w: WeaponInst; n: number }[];
}

export interface DmgOpts {
  canCrit?: boolean;
  kx?: number;
  ky?: number;
  knock?: number;
  slow?: number;
  stun?: number;
  freeze?: number;
  root?: number;
  crush?: boolean;
  burn?: number;
  silent?: boolean;
  noFlash?: boolean;
}
