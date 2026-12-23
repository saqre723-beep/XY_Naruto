/** STAGE 2 — shared runtime types + tuning constants (no logic). */
import type { LvStats } from "../content/weapons20";
import type { UpgradeChoice } from "../types";
import type { S2Enemy } from "./host";

export const DASH_CD = 4; // Kawarimi cooldown (s)
export const DASH_TIME = 0.2; // dash travel (s)
export const DASH_SPEED = 240; // px/s while dashing
export const DASH_IFRAMES = 0.32; // invincibility (s)
export const TAUNT_TIME = 1.8; // log taunts enemies (s)
export const OD_TIME = 6; // Chakra Overdrive duration (s)
export const OD_FIRE = 1.55; // +55% attack speed
export const OD_SPEED = 1.25; // +25% move speed
export const OD_MAGNET = 0.25; // +25% pickup radius
export const CHAKRA_MAX = 100;
export const START_REROLLS = 3;
export const START_SKIPS = 3;

export interface Shot {
  k: string; x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; t: number; ang: number;
  spr: string; st: LvStats; pierce: number; hit: Set<object>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  d: any;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Fx2 { k: string; x: number; y: number; t: number; dur: number; d: any }
export interface Flame { x: number; y: number; r: number; dps: number; t: number; dur: number; black: boolean; tick: number }
export interface Clone { slot: number; n: number; x: number; y: number; t: number; dur: number; cd: number; st: LvStats }
export interface Status { burn: number; dps: number; black: boolean; depth: number; tick: number }

export type ItemKind = "ramen" | "onigiri" | "scroll" | "ryo" | "bomb" | "hourglass";
export interface Item { k: ItemKind; x: number; y: number; vx: number; vy: number; z: number; vz: number; t: number; v: number; pull: boolean; bounces: number }
export interface Orb { x: number; y: number; vx: number; vy: number; z: number; vz: number; v: number; tier: number; t: number; pull: boolean; ps: number; bounces: number }

export type BrkKind = "crate" | "dummy" | "barrel";
export interface Brk { k: BrkKind; x: number; y: number; r: number; hp: number; maxHp: number; flash: number; dead: boolean }
export interface Log { x: number; y: number; t: number; dur: number }

export type LimitKind = "area" | "amount" | "damage" | "cooldown";
export const LIMIT_KINDS: LimitKind[] = ["area", "amount", "damage", "cooldown"];

/** Level-up card. Extends Stage 1's UpgradeChoice so it flows through the existing onLevelUp event. */
export interface Card extends UpgradeChoice {
  badge: string; // +1 KUNAI · +30% AREA · PIERCE +2 · EVO MATCH! · NEW JUTSU · LIMIT BREAK …
  gold: boolean; // golden border (evolution pairing)
  kind: "weapon" | "scroll" | "element" | "limit" | "stat";
  iconKey: string; // key for jutsuIconURL()
  iconLv: number;
  lvText: string; // "LV 3", "NEW", "LB 4"
  rarity?: string;
}

export interface Stage2HudState {
  chakra: number; chakraMax: number;
  od: number; odMax: number; odReady: boolean;
  dashCd: number; dashMax: number;
  autoCast: boolean; ryo: number; rerolls: number; skips: number; curse: number;
}

export type { S2Enemy };
