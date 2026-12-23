/**
 * STAGE 2 — CONTROLLER. The Engine owns exactly one instance:  `this.s2 = new Stage2(this)`.
 * Every integration point is a method on this class (see STAGE2_PATCHES.md).
 *
 *  Units: world space, 1 unit = 1 art pixel (ctx already scaled by Engine.S), exactly like specials.ts drawFx().
 *  Call order each fixed step (while mode==="playing"):  s2.update(dt)
 */
import type { S2Enemy, S2Host, S2WeaponInst } from "./host";
import { areaMult } from "./host";
import type { Brk, Card, Clone, Flame, Fx2, Item, Log, LimitKind, Orb, Shot, Stage2HudState, Status } from "./model";
import { CHAKRA_MAX, OD_FIRE, OD_SPEED, OD_TIME, DASH_CD, START_REROLLS, START_SKIPS } from "./model";
import { fireWeapon, ignite, RANGE, updateJutsu } from "./jutsu";
import { drawJutsuGround, drawJutsuTop } from "./jutsuDraw";
import {
  dropOrbs, drawAura, drawScreen, drawWorld, gainChakra, hurtBrk, initBreakables, odMagnet, pressDash, pressOverdrive, rollEnemyDrops,
  updateBreakables, updateDash, updateItems, updateOrbs, updateOverdrive,
} from "./systems";
import { applyCard, reroll, resetApplied, rollCards, xpFor } from "./progression";
import { getPrefs, markSeen } from "./storage2";
import { levelStats, specOf, type LvStats, type Spec } from "../content/weapons20";
import { ZERO_DELTAS, type Deltas, type ElementId, type ScrollId } from "../content/scrolls20";
import type { UpgradeChoice } from "../types";

export type { Card, Stage2HudState } from "./model";

export class Stage2 {
  g: S2Host;
  t = 0;
  // jutsu runtime
  shots: Shot[] = [];
  fx: Fx2[] = [];
  flames: Flame[] = [];
  clones: Clone[] = [];
  timers: { t: number; fn: () => void }[] = [];
  burning: S2Enemy[] = [];
  status = new WeakMap<S2Enemy, Status>();
  cursed = new WeakSet<S2Enemy>();
  killed = new WeakSet<S2Enemy>();
  projHit = new WeakMap<object, Set<Brk>>();
  // systems
  orbs: Orb[] = [];
  items: Item[] = [];
  brk: Brk[] = [];
  log: Log | null = null;
  chakra = 0;
  od = 0;
  dashCd = 0;
  dash: { t: number; dx: number; dy: number } | null = null;
  flash = 0;
  frozenT = 0;
  brkTimer = 5;
  curseAcc = 0;
  ryo = 0;
  // progression
  scrolls: Record<ScrollId, number> = { band: 0, brace: 0, sandals: 0, vest: 0, magnet: 0, curse: 0 };
  elements: Record<ElementId, boolean> = { wind: false, lightning: false, oil: false, shadow: false };
  lb: Record<LimitKind, number> = { area: 0, amount: 0, damage: 0, cooldown: 0 };
  applied: Deltas = { ...ZERO_DELTAS };
  rerolls = START_REROLLS;
  skips = START_SKIPS;
  cards: Card[] = [];
  lastBase: UpgradeChoice[] = [];
  // input
  aimActive = false;
  aimX = 1;
  aimY = 0;
  mvx = 1;
  mvy = 0;

  constructor(g: S2Host) {
    this.g = g;
    if (typeof window !== "undefined") window.addEventListener("keydown", this.onKey);
  }

  destroy() {
    if (typeof window !== "undefined") window.removeEventListener("keydown", this.onKey);
  }

  /** Call as the LAST line of Engine.startRun() (player + bounds must already exist). */
  reset() {
    this.t = 0;
    this.shots = []; this.fx = []; this.flames = []; this.clones = []; this.timers = []; this.burning = [];
    this.status = new WeakMap(); this.cursed = new WeakSet(); this.killed = new WeakSet(); this.projHit = new WeakMap();
    this.orbs = []; this.items = []; this.log = null;
    this.chakra = 0; this.od = 0; this.dashCd = 0; this.dash = null; this.flash = 0; this.frozenT = 0; this.brkTimer = 5; this.curseAcc = 0; this.ryo = 0;
    this.scrolls = { band: 0, brace: 0, sandals: 0, vest: 0, magnet: 0, curse: 0 };
    this.elements = { wind: false, lightning: false, oil: false, shadow: false };
    this.lb = { area: 0, amount: 0, damage: 0, cooldown: 0 };
    resetApplied(this);
    this.rerolls = START_REROLLS; this.skips = START_SKIPS; this.cards = []; this.lastBase = [];
    this.aimActive = false; this.mvx = 1; this.mvy = 0;
    initBreakables(this);
    for (const w of this.g.p.weapons) if (specOf(w.def.id)) markSeen(w.def.id);
  }

  private onKey = (ev: KeyboardEvent) => {
    if (ev.repeat || this.g.mode !== "playing") return;
    if (ev.code === "ShiftLeft" || ev.code === "ShiftRight") pressDash(this);
    else if (ev.code === "KeyE") pressOverdrive(this);
  };

  // ───────────────────────────────────────── inputs
  setAim(x: number, y: number, active: boolean) {
    const l = Math.hypot(x, y);
    if (active && l > 0.01) { this.aimX = x / l; this.aimY = y / l; this.aimActive = true; } else this.aimActive = false;
  }
  pressDash() { pressDash(this); }
  pressOverdrive() { pressOverdrive(this); }
  autoCast() { return getPrefs().autoCast; }

  // ───────────────────────────────────────── engine multipliers
  fireMult() { return this.od > 0 ? OD_FIRE : 1; }
  speedMult() { return this.od > 0 ? OD_SPEED : 1; }
  magnetMul() { return (1 + this.applied.magnet) * (1 + odMagnet(this)); }
  xpFor(level: number) { return xpFor(level); }

  // ───────────────────────────────────────── stat composition for Stage 2 jutsu
  areaMul() { return areaMult(this.g) * (1 + this.applied.area) * (1 + 0.1 * this.lb.area); }
  amountBonus() { return this.applied.amount + Math.min(8, this.lb.amount); }
  cdMul() { return Math.max(0.35, Math.min(1, 1 - this.g.p.cdr)) * Math.pow(0.97, this.lb.cooldown); }
  statsFor(w: S2WeaponInst, sp: Spec): LvStats {
    const b = levelStats(sp, w.level);
    return { ...b, size: b.size * this.areaMul(), count: b.count + this.amountBonus(), dmg: b.dmg * (1 + 0.08 * this.lb.damage), cd: b.cd * this.cdMul() };
  }

  handles(w: S2WeaponInst): boolean { return !!specOf(w.def.id); }
  weaponLabel(w: S2WeaponInst): string { return specOf(w.def.id) ? `${w.def.name} Lv${w.level}` : w.def.name; }

  aimAngle(): number | null {
    const p = this.g.p;
    if (this.aimActive) return Math.atan2(this.aimY, this.aimX);
    if (!this.autoCast()) return null;
    const e = this.g.nearest(p.x, p.y, 240);
    return e ? Math.atan2(e.y - p.y, e.x - p.x) : null;
  }

  later(sec: number, fn: () => void) { this.timers.push({ t: sec, fn }); }

  // ───────────────────────────────────────── breakable helpers (used by jutsu)
  hurtBrk(b: Brk, dmg: number) { hurtBrk(this, b, dmg); }
  hurtBrkAt(x: number, y: number, R: number, dmg: number) {
    for (const b of this.brk) if (!b.dead && (b.x - x) ** 2 + (b.y - y) ** 2 <= (R + b.r) ** 2) hurtBrk(this, b, dmg);
  }
  hurtBrkLine(x: number, y: number, a: number, L: number, hw: number, dmg: number) {
    const ca = Math.cos(a), sa = Math.sin(a);
    for (const b of this.brk) {
      if (b.dead) continue;
      const dx = b.x - x, dy = b.y - y, f = dx * ca + dy * sa, pd = Math.abs(-dx * sa + dy * ca);
      if (f > 0 && f < L && pd < hw + b.r) hurtBrk(this, b, dmg);
    }
  }

  // ───────────────────────────────────────── per-step update
  update(dt: number) {
    const g = this.g, p = g.p;
    if (g.mode !== "playing") return;
    this.t += dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 5) { this.mvx = p.vx / sp; this.mvy = p.vy / sp; }
    if (this.flash > 0) this.flash -= dt;
    if (this.frozenT > 0) this.frozenT -= dt;
    this.scanEnemies(dt);
    this.updateWeapons(dt);
    updateJutsu(this, dt);
    updateDash(this, dt);
    updateOverdrive(this, dt);
    updateBreakables(this, dt);
    updateItems(this, dt);
    updateOrbs(this, dt);
  }

  private canFire(w: S2WeaponInst) {
    if (this.autoCast()) return true;
    const p = this.g.p;
    return this.aimActive && p.weapons[p.wIdx] === w;
  }

  private updateWeapons(dt: number) {
    const fm = this.fireMult();
    for (const w of this.g.p.weapons) {
      const sp = specOf(w.def.id);
      if (!sp) continue;
      w.cd -= dt * fm;
      if (w.cd > 0) continue;
      if (!this.canFire(w)) { w.cd = 0; continue; }
      const a = this.aimAngle();
      if (a === null) { w.cd = 0; continue; }
      // auto-cast only starts when something is in this jutsu's range (or the player is manually aiming)
      if (!this.aimActive) {
        const p = this.g.p, e = this.g.nearest(p.x, p.y, RANGE[sp.b] ?? 200);
        if (!e) { w.cd = 0; continue; }
      }
      const st = this.statsFor(w, sp);
      fireWeapon(this, sp, st, a);
      w.cd = st.cd;
    }
  }

  private scanEnemies(dt: number) {
    const g = this.g, c = this.applied.curse;
    for (const e of g.enemies) {
      if (this.cursed.has(e)) continue;
      this.cursed.add(e);
      if (c > 0 && !e.boss) { e.hp *= 1 + 0.1 * c; e.maxHp *= 1 + 0.1 * c; e.speed *= 1 + 0.03 * c; }
    }
    if (c > 0) {
      this.curseAcc += dt * 0.3 * c;
      while (this.curseAcc >= 1) {
        this.curseAcc -= 1;
        const src = g.enemies.filter((e) => !e.dead && !e.boss && !e.elite);
        if (src.length && g.enemies.length < 260) (g.spawnEnemy as (k: string, el?: boolean) => unknown).call(g, src[(Math.random() * src.length) | 0].kind, false);
      }
    }
  }

  /** Engine.killEnemy(e) must call this once per kill (end of the method). */
  onKill(e: S2Enemy) {
    if (this.killed.has(e)) return;
    this.killed.add(e);
    gainChakra(this, e.boss ? 25 : e.elite ? 5 : 1.3);
    dropOrbs(this, e);
    rollEnemyDrops(this, e);
    const st = this.status.get(e);
    if (st && st.black && st.burn > 0 && st.depth < 2) {
      let best: S2Enemy | null = null, bd = 54 * 54;
      for (const o of this.g.enemies) {
        if (o.dead || o === e) continue;
        const os = this.status.get(o);
        if (os && os.burn > 0) continue;
        const d = (o.x - e.x) ** 2 + (o.y - e.y) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        ignite(this, best, st.dps, 3, true, st.depth + 1);
        this.fx.push({ k: "bolt", x: e.x, y: e.y, t: 0, dur: 0.2, d: { pts: [[e.x, e.y], [best.x, best.y]], col: "#7a5cff", w: 1 } });
      }
    }
  }

  // ───────────────────────────────────────── level-up API
  rollCards(base: UpgradeChoice[]): Card[] { return rollCards(this, base); }
  reroll(): Card[] | null { return reroll(this); }
  /** true ⇒ Stage 2 handled it (skip Stage 1's applyUpgrade). */
  applyCard(id: string): boolean { return applyCard(this, id); }

  // ───────────────────────────────────────── drawing (call from Engine.draw)
  drawGround(ctx: CanvasRenderingContext2D) { drawWorld(this, ctx); drawJutsuGround(this, ctx); }
  drawTop(ctx: CanvasRenderingContext2D) { drawJutsuTop(this, ctx); drawAura(this, ctx, "front"); }
  drawScreen(ctx: CanvasRenderingContext2D, vw: number, vh: number) { drawScreen(this, ctx, vw, vh); }

  // ───────────────────────────────────────── HUD
  hud(): Stage2HudState {
    return {
      chakra: this.chakra, chakraMax: CHAKRA_MAX, od: this.od, odMax: OD_TIME, odReady: this.od <= 0 && this.chakra >= CHAKRA_MAX,
      dashCd: this.dashCd, dashMax: DASH_CD, autoCast: this.autoCast(), ryo: Math.round(this.ryo), rerolls: this.rerolls, skips: this.skips, curse: this.applied.curse,
    };
  }
}
