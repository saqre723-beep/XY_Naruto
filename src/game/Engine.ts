// X Y Shinobi engine: fixed-timestep loop, Spatial Hash Grid, twin-stick input, DPR-clamped
// pixel-perfect canvas rendering (integer world->screen scale, smoothing off).
import type { HeroDef, HudState, Settings, StageDef, UpgradeChoice } from "./types";
import { DEFAULT_SETTINGS } from "./storage";
import { heroById } from "./content/characters";
import { stageById } from "./content/stages";
import { ENEMY_DEFS } from "./content/enemies";
import { weaponById, weaponCd, weaponCount, weaponDmg } from "./content/weapons";
import type { DmgOpts, Enemy, EProj, FloatText, Fx, Gem, Particle, Pickup, Player, Proj, WeaponInst } from "./entities";
import { SpatialHash } from "./spatial";
import { sfx } from "./audio";
import { Stage2 } from "./stage2/Stage2";
import { jsfx } from "./jutsuAudio";
import { Stage3 } from "./stage3/Stage3";
import { S3_LIMITS } from "./stage3/host3";
import {
  buildFloor,
  crowSprite,
  drawRing,
  drawShadow,
  drawSpr,
  drawText,
  enemySprite,
  gemSprite,
  heroSprite,
  pxLine,
  projSprite,
  riceSprite,
  tinted,
  vignetteCanvas,
  type EnemyKind,
  type FloorInfo,
} from "./sprites";
import { castSpecial, crushBurst, drawFx, drawPlayerFx, drawScreenFx, updateBuffs, updateFx, updatePlayerLock } from "./specials";
import { applyUpgrade, rollUpgrades } from "./upgrades";

const STEP = 1 / 60;
const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function compact<T>(arr: T[], keep: (t: T) => boolean): void {
  let n = 0;
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (keep(o)) arr[n++] = o;
  }
  arr.length = n;
}

export interface EndInfo {
  victory: boolean;
  score: number;
  wave: number;
  time: number;
  kills: number;
  level: number;
}

export interface EngineEvents {
  onHud: (h: HudState) => void;
  onLevelUp: (c: UpgradeChoice[]) => void;
  onEnd: (r: EndInfo) => void;
  onHaptic: (ms: number) => void;
  onPauseKey: () => void;
}

type Mode = "idle" | "playing" | "paused" | "levelup" | "over";

export class Engine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  ev: EngineEvents;

  cw = 1;
  ch = 1;
  S = 3;
  viewW = 320;
  viewH = 180;
  camX = 0;
  camY = 0;
  camFX = 0;
  camFY = 0;

  mode: Mode = "idle";
  settings: Settings = { ...DEFAULT_SETTINGS };
  autoFire = false;

  hero: HeroDef = heroById("kitsu");
  stage: StageDef = stageById("cedar");
  floor: FloorInfo | null = null;
  bounds = { x0: 40, y0: 50, x1: 1000, y1: 650 };
  p!: Player;
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  eProjs: EProj[] = [];
  gems: Gem[] = [];
  pickups: Pickup[] = [];
  parts: Particle[] = [];
  texts: FloatText[] = [];
  fx: Fx[] = [];
  hash: SpatialHash<Enemy> = new SpatialHash<Enemy>(1200, 800, 32);
  tmp: Enemy[] = [];
  tmp2: Enemy[] = [];
  sortBuf: Enemy[] = [];

  time = 0;
  wave = 1;
  kills = 0;
  score = 0;
  spawnT = 1;
  nextId = 1;
  bossSpawned = false;
  bossRef: Enemy | null = null;
  winT = 0;
  maxEnemies = 140;
  shakeT = 0;
  shakeAmp = 0;
  moonT = 0;
  hurtFlash = 0;
  banner: { text: string; t: number; color: string } | null = null;
  pendingLevels = 0;
  upStacks: Record<string, number> = {};
  s2: Stage2;
  s3: Stage3;
  leaves: { x: number; y: number; vx: number; vy: number; c: string; ph: number }[] = [];
  frame = 0;

  input = {
    keys: new Set<string>(),
    tmx: 0,
    tmy: 0,
    aimx: 0,
    aimy: 0,
    aimActive: false,
    mouseDown: false,
    mouseSeen: false,
    mx: 0.5,
    my: 0.5,
    specialQ: false,
    switchQ: 0,
  };

  raf = 0;
  last = 0;
  acc = 0;
  hudT = 0;
  fps = 60;
  fpsAcc = 0;
  fpsN = 0;
  ro: ResizeObserver | null = null;
  alive = true;

  constructor(canvas: HTMLCanvasElement, ev: EngineEvents) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.ev = ev;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.visualViewport?.addEventListener("resize", this.onResize);
    window.addEventListener("orientationchange", this.onResize);
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("contextmenu", this.onCtx);
    this.s2 = new Stage2(this);
    this.s3 = new Stage3(this);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    this.s2.destroy();
    this.s3.destroy();
    window.removeEventListener("resize", this.onResize);
    window.visualViewport?.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onResize);
    this.ro?.disconnect();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("contextmenu", this.onCtx);
  }

  /* ---------------------------------------------------------------- */
  /* canvas sizing                                                     */
  /* ---------------------------------------------------------------- */
  onResize = () => this.resize();

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const vv = window.visualViewport;
    const cssW = Math.max(1, Math.round(rect.width || vv?.width || window.innerWidth));
    const cssH = Math.max(1, Math.round(rect.height || vv?.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(cssW * dpr));
    const ch = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.cw = cw;
    this.ch = ch;
    this.S = Math.max(2, Math.round(ch / 190));
    this.viewW = Math.ceil(cw / this.S);
    this.viewH = Math.ceil(ch / this.S);
    this.ctx.imageSmoothingEnabled = false;
  }

  /* ---------------------------------------------------------------- */
  /* input                                                             */
  /* ---------------------------------------------------------------- */
  onKeyDown = (e: KeyboardEvent) => {
    sfx.init();
    const c = e.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(c)) e.preventDefault();
    if (e.repeat) return;
    this.input.keys.add(c);
    if (c === "Space" || c === "KeyQ") this.input.specialQ = true;
    else if (c === "Tab") this.input.switchQ = 1;
    else if (c === "Digit1") this.selectWeapon(0);
    else if (c === "Digit2") this.selectWeapon(1);
    else if (c === "Digit3") this.selectWeapon(2);
    else if (c === "KeyF" && this.mode === "playing") {
      this.autoFire = !this.autoFire;
      this.addText(this.p.x, this.p.y - 24, this.autoFire ? "AUTO-FIRE ON" : "AUTO-FIRE OFF", "#ffd23a");
    } else if (c === "KeyP" || c === "Escape") this.ev.onPauseKey();
  };
  onKeyUp = (e: KeyboardEvent) => {
    this.input.keys.delete(e.code);
  };
  onBlur = () => {
    this.input.keys.clear();
    this.input.mouseDown = false;
  };
  onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = this.canvas.getBoundingClientRect();
    this.input.mx = (e.clientX - r.left) / Math.max(1, r.width);
    this.input.my = (e.clientY - r.top) / Math.max(1, r.height);
    this.input.mouseSeen = true;
  };
  onPointerDown = (e: PointerEvent) => {
    sfx.init();
    if (e.pointerType !== "mouse") return;
    this.onPointerMove(e);
    if (e.button === 0) this.input.mouseDown = true;
    else if (e.button === 2) this.input.specialQ = true;
  };
  onPointerUp = () => {
    this.input.mouseDown = false;
  };
  onCtx = (e: Event) => e.preventDefault();

  setMove(x: number, y: number): void {
    this.input.tmx = x;
    this.input.tmy = y;
  }
  setAim(x: number, y: number, active: boolean): void {
    this.input.aimx = x;
    this.input.aimy = y;
    this.input.aimActive = active;
    this.s2.setAim(x, y, active);
  }
  pressSpecial(): void {
    this.input.specialQ = true;
  }
  pressSwitch(): void {
    this.input.switchQ = 1;
  }
  setSettings(s: Settings): void {
    this.settings = s;
    sfx.configure(s.volume, s.muted);
    jsfx.configure(s.volume, s.muted);
  }

  /* ---------------------------------------------------------------- */
  /* run control                                                       */
  /* ---------------------------------------------------------------- */
  startRun(heroId: string, stageId: string): void {
    this.hero = heroById(heroId);
    this.stage = stageById(stageId);
    this.floor = buildFloor(this.stage);
    this.bounds = this.floor.bounds;
    this.hash = new SpatialHash<Enemy>(this.stage.arena.w, this.stage.arena.h, 32);
    this.enemies = [];
    this.projs = [];
    this.eProjs = [];
    this.gems = [];
    this.pickups = [];
    this.parts = [];
    this.texts = [];
    this.fx = [];
    this.time = 0;
    this.wave = 1;
    this.kills = 0;
    this.score = 0;
    this.spawnT = 0.8;
    this.nextId = 1;
    this.bossSpawned = false;
    this.bossRef = null;
    this.winT = 0;
    this.moonT = 0;
    this.shakeT = 0;
    this.hurtFlash = 0;
    this.pendingLevels = 0;
    this.upStacks = {};
    this.input.specialQ = false;
    this.input.switchQ = 0;
    this.banner = { text: "WAVE 1", t: 2.2, color: "#ffd23a" };
    const h = this.hero;
    const m = h.mods;
    const maxHp = Math.round(h.baseHp * m.hpMult);
    const cx = this.stage.arena.w / 2;
    const cy = this.stage.arena.h / 2;
    this.p = {
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      r: 5,
      hp: maxHp,
      maxHp,
      face: 1,
      aim: 0,
      aimT: 0,
      anim: 0,
      moving: false,
      invuln: 0.5,
      flash: 0,
      spCd: 3,
      spMax: h.special.cd,
      auraT: 0,
      crit: 0,
      lock: null,
      gate: 0,
      dome: 0,
      domeTick: 0,
      gateKick: 0,
      gateHurt: 0,
      baseSpeed: h.baseSpeed,
      dmgMult: 1,
      fireMult: 1,
      speedMult: m.speedMult,
      armor: m.armor,
      regen: m.regen,
      magnet: m.magnet,
      critChance: 0.05 + m.critChance,
      critMult: m.critMult,
      eliteDmg: m.eliteDmg,
      cdr: m.cdr,
      xpMult: m.xpMult,
      healMult: m.healMult,
      meleeSpeed: m.meleeSpeed,
      knock: m.knock,
      dodge: m.dodge,
      projSpeed: m.projSpeed,
      area: m.area,
      weakpoint: m.weakpoint,
      weapons: [{ def: weaponById(h.startWeapon), level: 1, cd: 0.3, alt: 0 }],
      wIdx: 0,
      level: 1,
      xp: 0,
      xpNext: this.xpFor(1),
      crowT: 2,
      orbitA: 0,
      burstQ: [],
    };
    this.leaves = [];
    const lc = this.stage.palette.leaf;
    for (let i = 0; i < 26; i++) this.leaves.push({ x: Math.random() * 600, y: Math.random() * 400, vx: rnd(-22, -8), vy: rnd(6, 16), c: lc[i % lc.length], ph: Math.random() * 6 });
    this.camFX = cx - this.viewW / 2;
    this.camFY = cy - this.viewH / 2;
    this.mode = "playing";
    this.acc = 0;
    this.last = performance.now();
    this.s2.reset();
    this.s3.reset(this.stage.id);
    sfx.wave();
  }

  pause(): void {
    if (this.mode === "playing") this.mode = "paused";
  }
  resume(): void {
    if (this.mode === "paused") {
      this.mode = "playing";
      this.acc = 0;
      this.last = performance.now();
    }
  }
  stop(): void {
    this.mode = "idle";
  }

  xpFor(level: number): number {
    return this.s2.xpFor(level);
  }

  chooseUpgrade(id: string): void {
    if (this.mode !== "levelup") return;
    if (!this.s2.applyCard(id)) applyUpgrade(this, id);
    this.pendingLevels = Math.max(0, this.pendingLevels - 1);
    if (this.pendingLevels > 0) {
      this.ev.onLevelUp(this.s2.rollCards(rollUpgrades(this)));
    } else {
      this.mode = "playing";
      this.acc = 0;
      this.last = performance.now();
    }
  }

  private finish(victory: boolean): void {
    if (this.mode === "over") return;
    this.mode = "over";
    if (victory) this.score += 1500;
    this.score += Math.floor(this.time);
    this.s3.onEnd(victory);
    if (victory) sfx.victory();
    else sfx.gameover();
    this.ev.onEnd({ victory, score: this.score, wave: this.wave, time: this.time, kills: this.kills, level: this.p.level });
  }

  /* ---------------------------------------------------------------- */
  /* helpers used by specials / upgrades                                */
  /* ---------------------------------------------------------------- */
  isRage(): boolean {
    return this.hero.mods.rage && this.p.hp / this.p.maxHp < 0.35;
  }
  dmgMultNow(): number {
    return this.p.dmgMult * (this.isRage() ? 1.25 : 1);
  }
  fireMultNow(melee: boolean): number {
    const p = this.p;
    return p.fireMult * (this.isRage() ? 1.2 : 1) * (p.gate > 0 ? 1.65 : 1) * (melee ? 1 + p.meleeSpeed : 1) * this.s2.fireMult();
  }
  speedNow(): number {
    const p = this.p;
    return p.baseSpeed * p.speedMult * (p.gate > 0 ? 1.35 : 1) * this.s2.speedMult();
  }

  inCircle(x: number, y: number, r: number): Enemy[] {
    const out: Enemy[] = [];
    this.hash.near(x, y, r + 16, this.tmp2);
    for (let i = 0; i < this.tmp2.length; i++) {
      const e = this.tmp2[i];
      if (!e.dead && Math.hypot(e.x - x, e.y - y) <= r + e.r) out.push(e);
    }
    return out;
  }

  nearest(x: number, y: number, maxD: number): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxD * maxD;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  clampPlayer(): void {
    const p = this.p;
    const b = this.bounds;
    p.x = Math.max(b.x0, Math.min(b.x1, p.x));
    p.y = Math.max(b.y0, Math.min(b.y1, p.y));
  }

  shake(n: number): void {
    this.shakeAmp = Math.max(this.shakeAmp * (this.shakeT > 0 ? 1 : 0), n);
    this.shakeT = 0.22;
  }

  burst(x: number, y: number, n: number, colors: string[], speed: number, life: number, size: number, grav = 0): void {
    n = this.s3.burstCount(n, this.parts.length);
    if (n <= 0) return;
    for (let i = 0; i < n; i++) {
      if (this.parts.length > S3_LIMITS.parts) return;
      const a = Math.random() * TAU;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: life * (0.6 + Math.random() * 0.4),
        max: life,
        size,
        color: colors[(Math.random() * colors.length) | 0],
        drag: 2.2,
        grav,
        kind: 0,
      });
    }
  }

  addText(x: number, y: number, str: string, color: string, scale = 1): void {
    const dx = this.s3.textGate(x, y, str, color, scale);
    if (dx === null) return;
    x += dx;
    if (this.texts.length >= S3_LIMITS.texts) this.texts.shift();
    this.texts.push({ x, y, vy: -22, t: 0, life: 0.85, str, color, scale });
  }

  healPlayer(amount: number, raw = false): void {
    const p = this.p;
    const v = Math.round(raw ? amount : amount * p.healMult);
    p.hp = Math.min(p.maxHp, p.hp + v);
    this.addText(p.x, p.y - 16, `+${v}`, "#7dffb0");
    this.burst(p.x, p.y, 8, ["#7dffb0", "#ffffff"], 50, 0.5, 1);
    sfx.heal();
  }

  damageEnemy(e: Enemy, base: number, o: DmgOpts = {}): number {
    if (e.dead) return 0;
    base = this.s3.guard(e, base, o);
    if (base <= 0) return 0;
    const p = this.p;
    let d = base * this.dmgMultNow();
    if ((e.elite || e.boss) && p.eliteDmg) d *= 1 + p.eliteDmg;
    if (p.weakpoint > 0 && (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y) < 90 * 90) d *= 1 + p.weakpoint;
    let crit = false;
    if (o.canCrit !== false && Math.random() < p.critChance) {
      crit = true;
      d *= 1.75 + p.critMult;
      p.crit = 0.4;
    }
    d = Math.max(1, Math.round(d));
    e.hp -= d;
    if (!o.noFlash) e.flash = 0.09;
    e.hurtT = 2.5;
    const res = e.boss ? 0.15 : 1;
    if (o.knock && (o.kx || o.ky)) {
      const l = Math.hypot(o.kx ?? 0, o.ky ?? 0) || 1;
      e.kx += ((o.kx ?? 0) / l) * o.knock * res * (e.kind === "bandit" ? 0.6 : 1);
      e.ky += ((o.ky ?? 0) / l) * o.knock * res * (e.kind === "bandit" ? 0.6 : 1);
    }
    if (o.slow) e.slow = Math.max(e.slow, o.slow);
    if (o.stun && !e.boss) e.stun = Math.max(e.stun, o.stun);
    if (o.freeze) e.freeze = Math.max(e.freeze, e.boss ? o.freeze * 0.4 : o.freeze);
    if (o.root && !e.boss) {
      e.root = Math.max(e.root, o.root);
      if (o.crush) e.crush = true;
    }
    if (o.burn) {
      e.burn = Math.max(e.burn, o.burn);
    }
    if (!o.silent && this.settings.damageNumbers) {
      this.addText(e.x + rnd(-4, 4), e.y - e.r - 8, crit ? `${d}!` : `${d}`, crit ? "#ffd23a" : "#ffffff", crit ? 2 : 1);
    }
    sfx.hit();
    if (e.hp <= 0) this.killEnemy(e);
    return d;
  }

  hurtPlayer(dmg: number): void {
    const p = this.p;
    if (p.invuln > 0 || this.mode !== "playing") return;
    if (p.dodge > 0 && Math.random() < p.dodge) {
      this.addText(p.x, p.y - 18, "DODGE!", "#ffe680", 1);
      p.invuln = 0.3;
      sfx.dodge();
      return;
    }
    const d = Math.max(1, Math.round(dmg - p.armor));
    p.hp -= d;
    p.invuln = 0.55;
    p.flash = 0.14;
    this.hurtFlash = 0.28;
    this.shake(3);
    sfx.hurt();
    this.ev.onHaptic(28);
    this.addText(p.x, p.y - 16, `-${d}`, "#ff6a6a");
    if (p.hp <= 0) {
      p.hp = 0;
      this.finish(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* main loop                                                         */
  /* ---------------------------------------------------------------- */
  loop = (now: number) => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.25) dt = 0.25;
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsN / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsN = 0;
    }
    if (this.mode === "playing") {
      this.acc += dt;
      let guard = 0;
      while (this.acc >= STEP && guard++ < 5) {
        this.step(STEP);
        this.acc -= STEP;
        if (this.mode !== "playing") break;
      }
      if (guard >= 5) this.acc = 0;
    }
    this.render();
    this.frame++;
    if (this.mode !== "idle") {
      this.hudT -= dt;
      if (this.hudT <= 0) {
        this.hudT = 0.066;
        this.ev.onHud(this.hudState());
      }
    }
  };

  hudState(): HudState {
    const p = this.p;
    const w = p.weapons[p.wIdx];
    const b = this.bossRef && !this.bossRef.dead ? this.bossRef : null;
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      level: p.level,
      xp: p.xp,
      xpNext: p.xpNext,
      wave: this.s3.active ? this.s3.wave : Math.min(this.wave, this.stage.bossWave),
      waveMax: this.stage.bossWave,
      score: this.score,
      time: this.time,
      kills: this.kills,
      spCd: p.spMax > 0 ? Math.max(0, p.spCd) / p.spMax : 0,
      spReady: p.spCd <= 0,
      weaponName: this.s2.weaponLabel(w),
      weaponIdx: p.wIdx,
      weaponCount: p.weapons.length,
      boss: b ? { hp: b.hp, max: b.maxHp, name: this.stage.boss.name } : null,
      rage: this.isRage(),
      fps: this.fps,
      s2: this.s2.hud(),
      s3: this.s3.hud(),
    };
  }

  private step(dt: number): void {
    this.time += dt;
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.moonT > 0) this.moonT -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.director(dt);
    this.hash.clear();
    for (const e of this.enemies) if (!e.dead) this.hash.insert(e);
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateProjs(dt);
    this.updateEProjs(dt);
    this.s2.update(dt);
    this.s3.update(dt);
    this.updateFxList(dt);
    this.updateItems(dt);
    this.updateParts(dt);
    compact(this.enemies, (e) => !e.dead);
    this.updateCamera(dt);
    if (this.winT > 0) {
      this.winT -= dt;
      if (this.winT <= 0) this.finish(true);
    }
    if (this.pendingLevels > 0 && this.mode === "playing") {
      this.mode = "levelup";
      this.ev.onLevelUp(this.s2.rollCards(rollUpgrades(this)));
    }
  }

  private updateCamera(dt: number): void {
    const p = this.p;
    const W = this.stage.arena.w;
    const H = this.stage.arena.h;
    const tx = p.x - this.viewW / 2;
    const ty = p.y - this.viewH / 2 - 4;
    const k = Math.min(1, dt * 7);
    this.camFX += (tx - this.camFX) * k;
    this.camFY += (ty - this.camFY) * k;
    const mx = Math.max(0, W - this.viewW);
    const my = Math.max(0, H - this.viewH);
    this.camFX = Math.max(0, Math.min(mx, this.camFX));
    this.camFY = Math.max(0, Math.min(my, this.camFY));
    if (this.viewW >= W) this.camFX = (W - this.viewW) / 2;
    if (this.viewH >= H) this.camFY = (H - this.viewH) / 2;
  }

  /* ---------------------------------------------------------------- */
  /* spawn director                                                    */
  /* ---------------------------------------------------------------- */
  private director(dt: number): void {
    if (this.s3.active) return;
    const st = this.stage;
    const nw = Math.floor(this.time / st.waveSeconds) + 1;
    if (nw > this.wave) {
      this.wave = nw;
      this.score += 50 * (nw - 1);
      if (nw <= st.bossWave) this.banner = { text: nw === st.bossWave ? "BOSS WAVE" : `WAVE ${nw}`, t: 2.2, color: nw === st.bossWave ? "#ff4d5a" : "#ffd23a" };
      sfx.wave();
      if (nw >= 5 && nw < st.bossWave && nw % 2 === 1) this.spawnEnemy(st.spawn(nw)[1]?.kind ?? "ninja", true);
    }
    if (this.wave >= st.bossWave && !this.bossSpawned) {
      this.bossSpawned = true;
      this.spawnBoss();
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      const w = this.wave;
      const rate = (0.9 + w * 0.3) * (this.bossSpawned ? 0.6 : 1);
      this.spawnT += 1 / rate;
      if (this.enemies.length < this.s3.enemyCap(this.wave)) {
        const table = st.spawn(w);
        const total = table.reduce((t, x) => t + x.w, 0);
        let r = Math.random() * total;
        let kind = table[0].kind;
        for (const t of table) {
          r -= t.w;
          if (r <= 0) {
            kind = t.kind;
            break;
          }
        }
        if (kind === "snake") {
          const n = 2 + Math.floor(Math.random() * 3);
          const pos = this.spawnPos();
          for (let i = 0; i < n; i++) this.spawnEnemy("snake", false, pos.x + rnd(-14, 14), pos.y + rnd(-14, 14));
        } else {
          const elite = w >= 3 && Math.random() < 0.02 + 0.004 * w;
          this.spawnEnemy(kind, elite);
        }
      }
    }
  }

  spawnPos(): { x: number; y: number } {
    const p = this.p;
    const b = this.bounds;
    const R = Math.hypot(this.viewW, this.viewH) / 2 + 26;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU;
      const x = Math.max(b.x0 - 8, Math.min(b.x1 + 8, p.x + Math.cos(a) * R));
      const y = Math.max(b.y0 - 8, Math.min(b.y1 + 8, p.y + Math.sin(a) * R));
      if (Math.hypot(x - p.x, y - p.y) > 150) return { x, y };
    }
    const q = this.s3.safeSpawn();
    return { x: q.x, y: q.y };
  }

  spawnEnemy(kind: string, elite = false, x?: number, y?: number): Enemy {
    const def = ENEMY_DEFS[kind] ?? ENEMY_DEFS.ninja;
    const pos = x === undefined || y === undefined ? this.spawnPos() : { x, y };
    const w = this.wave;
    const hpS = 1 + 0.14 * (w - 1);
    const dmgS = 1 + 0.05 * (w - 1);
    const mul = elite ? 4.5 : 1;
    const hp = Math.round(def.hp * hpS * mul);
    const e: Enemy = {
      id: this.nextId++,
      kind: def.kind,
      x: pos.x,
      y: pos.y,
      kx: 0,
      ky: 0,
      hp,
      maxHp: hp,
      r: def.r * (elite ? 1.15 : 1),
      speed: def.speed * (elite ? 1.08 : 1) * (1 + Math.min(0.25, w * 0.012)),
      dmg: Math.round(def.dmg * dmgS * (elite ? 1.4 : 1)),
      elite,
      boss: def.kind === "boss",
      flash: 0,
      stun: 0,
      freeze: 0,
      slow: 0,
      root: 0,
      crush: false,
      burn: 0,
      burnT: 0,
      anim: Math.random() * 3,
      t: 0,
      shootT: 1 + Math.random() * 2,
      ranged: def.kind === "ninja" && w >= 2 && Math.random() < Math.min(0.5, 0.15 + w * 0.04),
      face: 1,
      xp: def.xp * (elite ? 5 : 1),
      score: def.score * (elite ? 5 : 1),
      gemTier: elite ? Math.min(3, def.gemTier + 1) : def.gemTier,
      state: 0,
      stT: 2,
      dx: 0,
      dy: 0,
      hurtT: 0,
      wob: Math.random() * 6,
      dead: false,
      hx: 0,
    };
    this.enemies.push(e);
    return e;
  }

  private spawnBoss(): void {
    const e = this.spawnEnemy("boss", false);
    e.hp = e.maxHp = Math.round(ENEMY_DEFS.boss.hp * (1 + 0.04 * this.wave));
    e.wob = 0;
    this.bossRef = e;
    this.banner = { text: `BOSS: ${this.stage.boss.name}`, t: 3, color: "#ff4d5a" };
    sfx.boss();
    this.shake(5);
  }

  killEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    this.s3.onKill(e);
    this.kills++;
    this.score += e.score;
    sfx.kill();
    const cols = e.kind === "snake" ? ["#3f9a4a", "#2f7a3a", "#d8d070"] : e.kind === "bandit" ? ["#8a5a30", "#c8a874", "#c0302a"] : e.kind === "boss" ? ["#8a8f9c", "#ffb62e", "#ff2a2a"] : ["#3d3560", "#a8304e", "#ffe14a"];
    this.burst(e.x, e.y, e.boss ? 40 : 10, cols, 90, 0.5, 2);
    if (e.elite || e.boss || Math.random() < 0.025) this.pickups.push({ x: e.x, y: e.y, t: 0, pull: false });
    if (e.boss) {
      if (this.s3.onBossWin()) {
        this.winT = 1.6;
        this.banner = { text: "VICTORY!", t: 2, color: "#7dffb0" };
      }
      this.shake(10);
      for (const o of this.enemies) if (!o.dead && o !== e) this.killEnemy(o);
      this.eProjs.length = 0;
    }
    this.s2.onKill(e);
  }

  gainXp(v: number): void {
    const p = this.p;
    p.xp += v * p.xpMult;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = this.xpFor(p.level);
      this.pendingLevels++;
      sfx.levelUp();
      this.addText(p.x, p.y - 24, "LEVEL UP!", "#5be3c9", 1);
    }
  }

  selectWeapon(i: number): void {
    const p = this.p;
    if (!p || i >= p.weapons.length || i === p.wIdx) return;
    p.wIdx = i;
    this.addText(p.x, p.y - 22, p.weapons[i].def.name, p.weapons[i].def.color);
    sfx.click();
  }

  /* ---------------------------------------------------------------- */
  /* player                                                            */
  /* ---------------------------------------------------------------- */
  private updatePlayer(dt: number): void {
    const p = this.p;
    const inp = this.input;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt);
    p.auraT = Math.max(0, p.auraT - dt);
    p.crit = Math.max(0, p.crit - dt);
    p.aimT = Math.max(0, p.aimT - dt);
    p.spCd = Math.max(0, p.spCd - dt);
    p.orbitA += dt * 3.2;
    for (const w of p.weapons) {
      if (this.s2.handles(w)) continue;
      w.cd -= dt;
    }
    if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * p.regen * dt);

    if (inp.switchQ) {
      inp.switchQ = 0;
      if (p.weapons.length > 1) this.selectWeapon((p.wIdx + 1) % p.weapons.length);
    }
    if (inp.specialQ) {
      inp.specialQ = false;
      if (p.spCd <= 0 && !p.lock) castSpecial(this);
    }

    updateBuffs(this, dt);
    const locked = updatePlayerLock(this, dt);

    // Raven passive: crow feather burst
    if (this.hero.mods.crowAura) {
      p.crowT -= dt;
      if (p.crowT <= 0) {
        p.crowT = 3.2;
        for (const e of this.inCircle(p.x, p.y, 85)) e.slow = Math.max(e.slow, 1.5);
        this.fx.push({ kind: "shock", x: p.x, y: p.y, t: 0, dur: 0.5, r: 85, col: "#8a2aa0" });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          this.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.6, max: 0.6, size: 1, color: "#ff3050", drag: 1.5, grav: 0, kind: 1 });
        }
      }
    }

    // movement
    let mx = 0;
    let my = 0;
    if (inp.tmx || inp.tmy) {
      mx = inp.tmx;
      my = inp.tmy;
    } else {
      const k = inp.keys;
      if (k.has("KeyA") || k.has("ArrowLeft")) mx -= 1;
      if (k.has("KeyD") || k.has("ArrowRight")) mx += 1;
      if (k.has("KeyW") || k.has("ArrowUp")) my -= 1;
      if (k.has("KeyS") || k.has("ArrowDown")) my += 1;
    }
    const ml = Math.hypot(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    p.moving = ml > 0.12;
    if (!locked) {
      const sp = this.speedNow();
      p.x += mx * sp * dt;
      p.y += my * sp * dt;
      this.clampPlayer();
      if (p.moving) {
        p.anim += dt;
        if (mx > 0.15) p.face = 1;
        else if (mx < -0.15) p.face = -1;
        if (p.aimT <= 0) p.aim = Math.atan2(my, mx);
      }
    }

    // aim + fire
    let firing = false;
    if (inp.aimActive) {
      p.aim = Math.atan2(inp.aimy, inp.aimx);
      p.aimT = 1.2;
      firing = true;
    } else {
      if (inp.mouseSeen) {
        const wx = this.camX + inp.mx * (this.cw / this.S);
        const wy = this.camY + inp.my * (this.ch / this.S);
        p.aim = Math.atan2(wy - p.y, wx - p.x);
        p.aimT = 1.2;
        firing = inp.mouseDown;
      }
      if (!firing && this.autoFire) {
        const t = this.nearest(p.x, p.y, 230);
        if (t) {
          p.aim = Math.atan2(t.y - p.y, t.x - p.x);
          p.aimT = 1.2;
          firing = true;
        }
      }
    }
    if (firing || p.aimT > 0.6) p.face = Math.cos(p.aim) >= 0 ? 1 : -1;

    // queued burst volleys
    for (let i = p.burstQ.length - 1; i >= 0; i--) {
      const q = p.burstQ[i];
      q.t -= dt;
      if (q.t <= 0) {
        this.volley(q.w, q.ang);
        p.burstQ.splice(i, 1);
      }
    }

    if (!locked && firing) {
      const w = p.weapons[p.wIdx];
      if (!this.s2.handles(w) && w.cd <= 0) {
        this.fireWeapon(w, p.aim);
        w.cd = weaponCd(w.def, w.level) / this.fireMultNow(w.def.kind === "melee");
      }
    }

    // Raml: orbiting sand pebbles block shots and bump enemies
    if (this.hero.mods.orbit) {
      for (let i = 0; i < 5; i++) {
        const a = p.orbitA + (i * TAU) / 5;
        const ox = p.x + Math.cos(a) * 21;
        const oy = p.y + Math.sin(a) * 17;
        for (let j = this.eProjs.length - 1; j >= 0; j--) {
          const q = this.eProjs[j];
          if (Math.abs(q.x - ox) < 5 && Math.abs(q.y - oy) < 5) {
            this.burst(q.x, q.y, 4, ["#e8c25a", "#b4783a"], 40, 0.3, 1);
            this.eProjs.splice(j, 1);
          }
        }
        for (const e of this.inCircle(ox, oy, 4)) {
          if (e.hx > 0) continue;
          e.hx = 0.45;
          this.damageEnemy(e, 4, { kx: e.x - p.x, ky: e.y - p.y, knock: 70, silent: true, canCrit: false });
        }
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* weapons                                                           */
  /* ---------------------------------------------------------------- */
  private fireWeapon(w: WeaponInst, ang: number): void {
    const d = w.def;
    const p = this.p;
    switch (d.kind) {
      case "fan": {
        const n = weaponCount(d, w.level);
        const dmg = weaponDmg(d, w.level);
        for (let i = 0; i < n; i++) {
          let off = 0;
          if (n > 1) off = (i - (n - 1) / 2) * (d.spread / (n - 1));
          else if (d.spread) off = rnd(-d.spread / 2, d.spread / 2);
          this.addProj(w, ang + off, dmg, 0, 0);
        }
        sfx.shoot(d.id === "storm_kunai" ? 1 : 0);
        break;
      }
      case "burst":
        this.volley(w, ang);
        p.burstQ.push({ t: 0.09, ang, w, n: 1 });
        break;
      case "melee":
        this.melee(w, ang);
        break;
      case "curve": {
        const n = weaponCount(d, w.level);
        const dmg = weaponDmg(d, w.level);
        for (let i = 0; i < n; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          const pr = this.addProj(w, ang + (Math.floor(i / 2) * 0.35 + 0.15) * -dir * 0.6, dmg, 0, 0);
          pr.curve = dir * 3.1;
        }
        sfx.shoot(1);
        break;
      }
      case "sticky": {
        const n = weaponCount(d, w.level);
        const dmg = weaponDmg(d, w.level);
        for (let i = 0; i < n; i++) {
          const pr = this.addProj(w, ang + (n > 1 ? (i - (n - 1) / 2) * 0.22 : 0), dmg, 0, 0);
          pr.sticky = true;
          pr.aoe = 26;
        }
        sfx.shoot(1);
        break;
      }
      case "wave": {
        const n = weaponCount(d, w.level);
        const dmg = weaponDmg(d, w.level);
        for (let i = 0; i < n; i++) this.addProj(w, ang + (n > 1 ? (i - (n - 1) / 2) * 0.5 : 0), dmg, 0, 0);
        sfx.shoot(0);
        break;
      }
    }
  }

  private volley(w: WeaponInst, ang: number): void {
    const d = w.def;
    const n = weaponCount(d, w.level);
    const dmg = weaponDmg(d, w.level);
    const px = -Math.sin(ang);
    const py = Math.cos(ang);
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 5;
      this.addProj(w, ang, dmg, px * o, py * o);
    }
    sfx.shoot(0);
  }

  private addProj(w: WeaponInst, ang: number, dmg: number, ox: number, oy: number): Proj {
    const d = w.def;
    const p = this.p;
    const sp = d.speed * p.projSpeed;
    const wave = d.kind === "wave";
    const pr: Proj = {
      x: p.x + Math.cos(ang) * 8 + ox,
      y: p.y + Math.sin(ang) * 8 + oy,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      r: d.size * (wave ? p.area * (1 + (w.level - 1) * 0.05) : 1),
      dmg,
      pierce: d.pierce + (!wave && w.level >= 5 && d.pierce < 50 ? 1 : 0),
      life: d.life * (d.id === "sand_shards" || d.kind === "wave" ? p.area : 1),
      t: 0,
      sprite: d.sprite,
      ang,
      spin: d.sprite === "crow" ? 16 : 0,
      knock: d.knock * p.knock,
      hit: [],
      curve: 0,
      sticky: false,
      stuck: null,
      stuckT: 0,
      slow: 0,
      speed: sp,
      trail: d.id === "crow_shuriken" ? "crow" : null,
      kind: wave ? "wave" : "normal",
      scale: 1,
      crowT: 0,
      aoe: 0,
      color: d.color,
    };
    this.projs.push(pr);
    return pr;
  }

  private melee(w: WeaponInst, ang: number): void {
    const d = w.def;
    const p = this.p;
    const m = d.melee ?? { range: 30, arc: 2 };
    w.alt++;
    const spin = w.alt % 3 === 0;
    const range = m.range * p.area * (1 + 0.04 * (w.level - 1));
    const dmg = weaponDmg(d, w.level) * (spin ? 1.3 : 1);
    const rr = spin ? range * 0.9 : range;
    for (const e of this.inCircle(p.x, p.y, rr)) {
      if (!spin) {
        let df = Math.atan2(e.y - p.y, e.x - p.x) - ang;
        while (df > Math.PI) df -= TAU;
        while (df < -Math.PI) df += TAU;
        if (Math.abs(df) > m.arc / 2) continue;
      }
      this.damageEnemy(e, dmg, { kx: e.x - p.x, ky: e.y - p.y, knock: d.knock * p.knock });
    }
    this.fx.push({ kind: "slash", x: p.x, y: p.y, t: 0, dur: 0.2, a: ang, r: rr, arc: m.arc, spin });
    this.burst(p.x + Math.cos(ang) * rr * 0.8, p.y + Math.sin(ang) * rr * 0.8, 3, ["#ffd23a", "#ffffff"], 50, 0.25, 1);
    sfx.melee();
  }

  /* ---------------------------------------------------------------- */
  /* enemies                                                           */
  /* ---------------------------------------------------------------- */
  private updateEnemies(dt: number): void {
    const p = this.p;
    const b = this.bounds;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      if (this.s3.owns(e)) continue;
      e.t += dt;
      e.hurtT -= dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.hx > 0) e.hx -= dt;
      if (e.kx || e.ky) {
        e.x += e.kx * dt;
        e.y += e.ky * dt;
        const f = Math.exp(-8 * dt);
        e.kx *= f;
        e.ky *= f;
        if (Math.abs(e.kx) < 1) e.kx = 0;
        if (Math.abs(e.ky) < 1) e.ky = 0;
      }
      if (e.burn > 0) {
        e.burn -= dt;
        e.burnT -= dt;
        if (e.burnT <= 0) {
          e.burnT = 0.4;
          this.damageEnemy(e, 3, { canCrit: false, silent: true, noFlash: true });
          if (e.dead) continue;
          this.parts.push({ x: e.x + rnd(-3, 3), y: e.y - 4, vx: 0, vy: -30, life: 0.4, max: 0.4, size: 1, color: Math.random() > 0.5 ? "#ff7a1a" : "#ffd23a", drag: 0, grav: 0, kind: 0 });
        }
      }
      if (e.freeze > 0) {
        e.freeze -= dt;
        continue;
      }
      if (e.stun > 0) {
        e.stun -= dt;
        continue;
      }
      if (e.slow > 0) e.slow -= dt;
      let moveF = e.slow > 0 ? 0.45 : 1;
      if (e.root > 0) {
        e.root -= dt;
        moveF = 0;
        if (e.root <= 0 && e.crush) {
          e.crush = false;
          crushBurst(this, e);
          if (e.dead) continue;
        }
      }
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      let vx = 0;
      let vy = 0;
      e.anim += dt;
      switch (e.kind) {
        case "ninja": {
          if (e.ranged) {
            if (d > 120) {
              vx = nx;
              vy = ny;
            } else if (d < 78) {
              vx = -nx * 0.7;
              vy = -ny * 0.7;
            } else {
              vx = -ny * 0.55;
              vy = nx * 0.55;
            }
            e.shootT -= dt;
            if (e.shootT <= 0 && d < 180 && e.root <= 0) {
              e.shootT = 2.4 + Math.random();
              const a = Math.atan2(dy, dx);
              this.eProjs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, r: 3, dmg: Math.max(3, Math.round(e.dmg * 0.8)), life: 3, sprite: "eshuriken", spin: 14, ang: 0 });
            }
          } else {
            vx = nx;
            vy = ny;
          }
          break;
        }
        case "snake": {
          const s = Math.sin(e.t * 6 + e.wob) * 0.8;
          vx = nx - ny * s;
          vy = ny + nx * s;
          break;
        }
        case "boss": {
          const ph2 = e.hp < e.maxHp * 0.5;
          e.stT -= dt;
          if (e.state === 0) {
            vx = nx * (ph2 ? 1.25 : 1);
            vy = ny * (ph2 ? 1.25 : 1);
            if (e.stT <= 0) {
              e.state = 1;
              e.stT = 0.6;
            }
          } else if (e.state === 1) {
            e.dx = nx;
            e.dy = ny;
            if (e.stT <= 0) {
              e.state = 2;
              e.stT = 0.5;
              sfx.boss();
            }
          } else if (e.state === 2) {
            e.x += e.dx * 215 * dt * moveF;
            e.y += e.dy * 215 * dt * moveF;
            if (e.stT <= 0) {
              e.state = 3;
              e.stT = 0.9;
              this.bossRing(e, ph2);
              this.shake(5);
            }
          } else if (e.stT <= 0) {
            e.state = 0;
            e.stT = ph2 ? 2.2 : 3.2;
            e.wob++;
            if (e.wob % 2 === 0) for (let k = 0; k < 3; k++) this.spawnEnemy(k === 0 ? "ninja" : "snake", false, e.x + rnd(-24, 24), e.y + rnd(-24, 24));
          }
          break;
        }
        default:
          vx = nx;
          vy = ny;
      }
      e.x += vx * e.speed * moveF * dt;
      e.y += vy * e.speed * moveF * dt;
      if (vx > 0.1) e.face = 1;
      else if (vx < -0.1) e.face = -1;
      else if (dx !== 0) e.face = dx > 0 ? 1 : -1;

      // soft separation (every frame for legacy enemies)
      if (!e.boss) {
        this.hash.near(e.x, e.y, e.r * 2 + 2, this.tmp);
        for (let k = 0; k < this.tmp.length; k++) {
          const o = this.tmp[k];
          if (o === e || o.dead) continue;
          const ddx = e.x - o.x;
          const ddy = e.y - o.y;
          const dd = Math.hypot(ddx, ddy);
          const min = (e.r + o.r) * 0.85;
          if (dd < min && dd > 0.001) {
            const push = (min - dd) * 0.5;
            e.x += (ddx / dd) * push;
            e.y += (ddy / dd) * push;
          }
        }
      }
      e.x = Math.max(b.x0 - 16, Math.min(b.x1 + 16, e.x));
      e.y = Math.max(b.y0 - 16, Math.min(b.y1 + 16, e.y));

      // contact damage
      if (d < e.r + p.r - 1) this.hurtPlayer(e.dmg);
    }
  }

  private bossRing(e: Enemy, ph2: boolean): void {
    const n = ph2 ? 22 : 14;
    const off = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      this.eProjs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 85, vy: Math.sin(a) * 85, r: 3, dmg: 9, life: 4, sprite: "eshuriken", spin: 12, ang: 0 });
    }
    if (ph2) {
      for (let i = 0; i < n; i++) {
        const a = off + ((i + 0.5) / n) * TAU;
        this.eProjs.push({ x: e.x, y: e.y, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55, r: 3, dmg: 9, life: 4, sprite: "eshuriken", spin: -12, ang: 0 });
      }
    }
    sfx.boom();
  }

  /* ---------------------------------------------------------------- */
  /* projectiles                                                       */
  /* ---------------------------------------------------------------- */
  private popKunai(pr: Proj): void {
    const R = pr.aoe * this.p.area;
    this.fx.push({ kind: "pop", x: pr.x, y: pr.y, t: 0, dur: 0.3, r: R });
    for (const e of this.inCircle(pr.x, pr.y, R)) this.damageEnemy(e, pr.dmg * 1.2, { kx: e.x - pr.x, ky: e.y - pr.y, knock: 90 });
    this.burst(pr.x, pr.y, 10, ["#ffd23a", "#fff6c0", "#ffffff"], 100, 0.35, 2);
    sfx.boom();
  }

  private updateProjs(dt: number): void {
    const W = this.stage.arena.w;
    const H = this.stage.arena.h;
    for (let i = 0; i < this.projs.length; i++) {
      const pr = this.projs[i];
      pr.t += dt;
      if (pr.sticky && (pr.stuck || pr.speed === 0)) {
        if (pr.stuck) {
          if (pr.stuck.dead) pr.stuckT = 0;
          else {
            pr.x = pr.stuck.x;
            pr.y = pr.stuck.y;
          }
        }
        pr.stuckT -= dt;
        if (pr.stuckT <= 0) {
          this.popKunai(pr);
          pr.life = -1;
        }
        continue;
      }
      if (pr.curve) {
        const sgn = pr.t < pr.life * 0.45 ? 1 : -0.6;
        pr.ang += pr.curve * sgn * dt;
        pr.vx = Math.cos(pr.ang) * pr.speed;
        pr.vy = Math.sin(pr.ang) * pr.speed;
        pr.crowT -= dt;
        if (pr.crowT <= 0) {
          pr.crowT = 0.1;
          this.parts.push({ x: pr.x, y: pr.y, vx: rnd(-12, 12), vy: rnd(-12, 12), life: 0.5, max: 0.5, size: 1, color: "#8a2aa0", drag: 1, grav: 0, kind: 1 });
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0 || pr.x < 0 || pr.y < 0 || pr.x > W || pr.y > H) {
        if (pr.sticky && pr.life <= 0 && pr.x >= 0 && pr.y >= 0 && pr.x <= W && pr.y <= H) {
          pr.speed = 0;
          pr.vx = pr.vy = 0;
          pr.stuckT = 0.8;
          pr.life = 99;
        } else pr.life = -1;
        continue;
      }
      this.hash.near(pr.x, pr.y, pr.r + 16, this.tmp);
      for (let k = 0; k < this.tmp.length; k++) {
        const e = this.tmp[k];
        if (e.dead || pr.hit.includes(e.id)) continue;
        const d = Math.hypot(e.x - pr.x, e.y - pr.y);
        if (d < pr.r + e.r) {
          pr.hit.push(e.id);
          this.damageEnemy(e, pr.dmg, { kx: pr.vx, ky: pr.vy, knock: pr.knock });
          this.burst(pr.x, pr.y, 3, [pr.color, "#ffffff"], 50, 0.2, 1);
          if (pr.sticky) {
            pr.stuck = e;
            pr.stuckT = 1.0;
            pr.vx = pr.vy = 0;
            break;
          }
          if (pr.pierce <= 0) {
            pr.life = -1;
            break;
          }
          pr.pierce--;
        }
      }
    }
    compact(this.projs, (q) => q.life > 0);
  }

  private updateEProjs(dt: number): void {
    const p = this.p;
    const W = this.stage.arena.w;
    const H = this.stage.arena.h;
    for (const q of this.eProjs) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.life -= dt;
      q.ang += q.spin * dt;
      if (q.x < 0 || q.y < 0 || q.x > W || q.y > H) q.life = -1;
      if (q.life > 0 && Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r) {
        this.hurtPlayer(q.dmg);
        q.life = -1;
      }
    }
    compact(this.eProjs, (q) => q.life > 0);
  }

  private updateFxList(dt: number): void {
    for (let i = 0; i < this.fx.length; i++) {
      const f = this.fx[i];
      f.t += dt;
      const alive = updateFx(this, f, dt);
      if (!alive || f.t >= f.dur) f.dead = true;
    }
    compact(this.fx, (f) => !f.dead);
  }

  private updateItems(dt: number): void {
    const p = this.p;
    const mag = 42 * p.magnet;
    for (const g of this.gems) {
      g.t += dt;
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!g.pull && d < mag) g.pull = true;
      if (g.pull) {
        const sp = 130 + Math.max(0, 80 - d) * 3;
        g.x += (dx / d) * sp * dt;
        g.y += (dy / d) * sp * dt;
        if (d < 8) {
          g.v = -g.v;
          this.gainXp(-g.v);
          sfx.gem();
        }
      }
    }
    compact(this.gems, (g) => g.v > 0);
    for (const k of this.pickups) {
      k.t += dt;
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      const d = Math.hypot(dx, dy) || 1;
      if (!k.pull && d < mag * 0.8) k.pull = true;
      if (k.pull) {
        k.x += (dx / d) * 120 * dt;
        k.y += (dy / d) * 120 * dt;
      }
      if (d < 9) {
        k.t = -999;
        this.healPlayer(p.maxHp * 0.2);
      }
    }
    compact(this.pickups, (k) => k.t > -900);
  }

  private updateParts(dt: number): void {
    for (const q of this.parts) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += q.grav * dt;
      const f = Math.exp(-q.drag * dt);
      q.vx *= f;
      q.vy *= f;
    }
    compact(this.parts, (q) => q.life > 0);
    for (const t of this.texts) {
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
    compact(this.texts, (t) => t.t < t.life);
    const vw = this.viewW;
    const vh = this.viewH;
    for (const l of this.leaves) {
      l.ph += dt;
      l.x += (l.vx + Math.sin(l.ph * 2) * 8) * dt;
      l.y += l.vy * dt;
      if (l.x < -4) l.x = vw + 2;
      if (l.y > vh + 4) {
        l.y = -3;
        l.x = Math.random() * vw;
      }
      if (l.x > vw + 6) l.x = -2;
    }
  }

  /* ---------------------------------------------------------------- */
  /* rendering                                                         */
  /* ---------------------------------------------------------------- */
  private render(): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050b09";
    ctx.fillRect(0, 0, this.cw, this.ch);
    if (this.mode === "idle" || !this.floor || !this.p) return;

    const S = this.S;
    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0 && this.settings.shake) {
      sx = Math.round((Math.random() - 0.5) * 2 * this.shakeAmp);
      sy = Math.round((Math.random() - 0.5) * 2 * this.shakeAmp);
    }
    this.camX = Math.round(this.camFX) + sx;
    this.camY = Math.round(this.camFY) + sy;
    const camX = this.camX;
    const camY = this.camY;
    const vw = this.viewW;
    const vh = this.viewH;
    ctx.setTransform(S, 0, 0, S, -camX * S, -camY * S);

    // floor
    if (!this.s3.drawFloor(ctx)) {
      const fc = this.floor.canvas;
      const fx0 = Math.max(0, camX);
      const fy0 = Math.max(0, camY);
      const fw = Math.min(fc.width - fx0, vw + Math.min(0, camX));
      const fh = Math.min(fc.height - fy0, vh + Math.min(0, camY));
      if (fw > 0 && fh > 0) ctx.drawImage(fc, fx0, fy0, fw, fh, fx0, fy0, fw, fh);
    }

    // ground fx
    for (const f of this.fx) drawFx(this, ctx, f, "ground");
    this.s2.drawGround(ctx);
    this.s3.drawGround(ctx);

    // gems & pickups
    for (const g of this.gems) {
      if (g.x < camX - 8 || g.x > camX + vw + 8 || g.y < camY - 8 || g.y > camY + vh + 8) continue;
      drawSpr(ctx, gemSprite(g.tier), g.x, g.y + Math.round(Math.sin(g.t * 5)));
    }
    for (const k of this.pickups) {
      drawShadow(ctx, k.x, k.y + 5, 5);
      drawSpr(ctx, riceSprite(), k.x, k.y + Math.round(Math.sin(k.t * 4)));
    }

    // entities sorted by y
    const list = this.sortBuf;
    list.length = 0;
    for (const e of this.enemies) {
      if (e.x > camX - 44 && e.x < camX + vw + 44 && e.y > camY - 54 && e.y < camY + vh + 54) list.push(e);
    }
    list.sort((a, b) => a.y - b.y);
    let playerDrawn = false;
    for (const e of list) {
      if (!playerDrawn && e.y > this.p.y) {
        this.drawPlayer(ctx);
        playerDrawn = true;
      }
      this.drawEnemy(ctx, e);
    }
    if (!playerDrawn) this.drawPlayer(ctx);

    // projectiles
    for (const pr of this.projs) this.drawProj(ctx, pr);
    for (const q of this.eProjs) drawSpr(ctx, projSprite(q.sprite, q.ang), q.x, q.y);

    // top fx
    for (const f of this.fx) drawFx(this, ctx, f, "top");
    this.s2.drawTop(ctx);
    this.s3.drawTop(ctx);
    drawPlayerFx(this, ctx, "front");

    // particles
    for (const q of this.parts) {
      if (q.kind === 1) {
        drawSpr(ctx, crowSprite(Math.floor(q.life * 14)), q.x, q.y);
        continue;
      }
      const a = Math.min(1, (q.life / q.max) * 1.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      ctx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
    }
    ctx.globalAlpha = 1;

    // floating texts
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (t.life - t.t) * 4);
      drawText(ctx, t.str, t.x, t.y, t.color, t.scale);
    }
    ctx.globalAlpha = 1;

    // ---- screen space overlays ----
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.globalAlpha = 0.9;
    for (const l of this.leaves) {
      ctx.fillStyle = l.c;
      ctx.fillRect(Math.round(l.x), Math.round(l.y), 2, 1);
      ctx.fillRect(Math.round(l.x) + 1, Math.round(l.y) + 1, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(vignetteCanvas(), 0, 0, vw, vh);
    drawScreenFx(this, ctx, vw, vh);
    this.s2.drawScreen(ctx, vw, vh);
    this.s3.drawScreen(ctx, vw, vh);
    if (this.hurtFlash > 0) {
      ctx.globalAlpha = Math.min(0.5, this.hurtFlash * 1.8);
      ctx.fillStyle = "#ff1a2a";
      ctx.fillRect(0, 0, vw, 4);
      ctx.fillRect(0, vh - 4, vw, 4);
      ctx.fillRect(0, 0, 4, vh);
      ctx.fillRect(vw - 4, 0, 4, vh);
      ctx.globalAlpha = 1;
    }
    if (this.banner && this.mode !== "over") {
      const b = this.banner;
      ctx.globalAlpha = Math.min(1, b.t * 2, (2.2 - b.t) * 4 + 0.2);
      drawText(ctx, b.text, vw / 2, 52, b.color, 3);
      ctx.globalAlpha = 1;
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.p;
    drawPlayerFx(this, ctx, "back");
    drawShadow(ctx, p.x, p.y + 9, 7);
    const run = [0, 1, 0, 3];
    const fr = p.moving || p.lock ? run[Math.floor(p.anim * 10) % 4] : 0;
    let s = heroSprite(this.hero.id, this.hero.look, fr, p.face, this.hero.id === "kuro" && p.crit > 0);
    if (p.flash > 0) s = tinted(s, "#ffffff", 0.85);
    const blink = p.invuln > 0 && p.flash <= 0 && !p.lock && Math.floor(this.time * 20) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.5;
    drawSpr(ctx, s, p.x, p.y);
    ctx.globalAlpha = 1;
    // orbiting sand pebbles
    if (this.hero.mods.orbit) {
      for (let i = 0; i < 5; i++) {
        const a = p.orbitA + (i * TAU) / 5;
        const ox = Math.round(p.x + Math.cos(a) * 21);
        const oy = Math.round(p.y + Math.sin(a) * 17);
        ctx.fillStyle = "#4a3210";
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
        ctx.fillStyle = "#e8c25a";
        ctx.fillRect(ox - 1, oy - 1, 3, 3);
        ctx.fillStyle = "#fff0b0";
        ctx.fillRect(ox - 1, oy - 1, 1, 1);
      }
    }
    // aim marker
    if (p.aimT > 0 && !p.lock) {
      const a = p.aim;
      const x = Math.round(p.x + Math.cos(a) * 24);
      const y = Math.round(p.y + Math.sin(a) * 24);
      ctx.fillStyle = "#000000";
      ctx.fillRect(x - 1, y - 1, 4, 4);
      ctx.fillStyle = this.autoFire ? "#ffd23a" : "#ffffff";
      ctx.fillRect(x, y, 2, 2);
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    if (this.s3.drawEnemy(ctx, e)) return;
    const kind = e.kind as EnemyKind;
    const fr = e.freeze > 0 || e.stun > 0 ? 0 : Math.floor(e.anim * (kind === "snake" ? 8 : 6)) % 2;
    let s = enemySprite(kind, fr, e.face);
    if (e.flash > 0) s = tinted(s, "#ffffff", 0.9);
    else if (e.freeze > 0) s = tinted(s, this.moonT > 0 ? "#ff2a4a" : "#9fe8ff", 0.55);
    else if (e.stun > 0) s = tinted(s, "#ffe14a", 0.35);
    else if (e.root > 0) s = tinted(s, "#e8c25a", 0.45);
    else if (e.boss && e.state === 1 && Math.floor(e.t * 16) % 2 === 0) s = tinted(s, "#ff2a2a", 0.55);
    else if (e.elite) s = tinted(s, "#ffd23a", 0.2);
    const so = kind === "snake" ? 4 : kind === "bandit" ? 9 : kind === "boss" ? 14 : 7;
    drawShadow(ctx, e.x, e.y + so, e.r + 2, e.elite ? "#ffb62e" : "#000000", e.elite ? 0.55 : 0.38);
    if (e.boss && e.state === 1) {
      for (let k = 1; k < 8; k++) {
        ctx.fillStyle = k % 2 ? "#ff2a2a" : "#ffb02e";
        ctx.fillRect(Math.round(e.x + e.dx * k * 14), Math.round(e.y + e.dy * k * 14), 2, 2);
      }
    }
    drawSpr(ctx, s, e.x, e.y);
    if (e.burn > 0) {
      ctx.fillStyle = Math.floor(e.t * 12) % 2 ? "#ff7a1a" : "#ffd23a";
      ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - e.r - 2, 2, 3);
    }
    if (this.p.weakpoint > 0 && (e.x - this.p.x) ** 2 + (e.y - this.p.y) ** 2 < 8100 && !e.boss) {
      ctx.fillStyle = "#d8c8ff";
      ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 2, 2);
    }
    if (e.elite) {
      const cy = Math.round(e.y) - (kind === "bandit" ? 19 : 17);
      const cx = Math.round(e.x);
      ctx.fillStyle = "#000000";
      ctx.fillRect(cx - 3, cy - 1, 7, 4);
      ctx.fillStyle = "#ffd23a";
      ctx.fillRect(cx - 2, cy, 5, 2);
      ctx.fillRect(cx - 2, cy - 1, 1, 1);
      ctx.fillRect(cx, cy - 1, 1, 1);
      ctx.fillRect(cx + 2, cy - 1, 1, 1);
    }
    if (e.hurtT > 0 && !e.boss) {
      const w = Math.round(e.r * 2 + 2);
      const bx = Math.round(e.x - w / 2);
      const by = Math.round(e.y) - (kind === "bandit" ? 17 : kind === "snake" ? 9 : 15) - (e.elite ? 5 : 0);
      ctx.fillStyle = "#000000";
      ctx.fillRect(bx - 1, by - 1, w + 2, 4);
      ctx.fillStyle = "#4a1018";
      ctx.fillRect(bx, by, w, 2);
      ctx.fillStyle = e.elite ? "#ffd23a" : "#ff5a4d";
      ctx.fillRect(bx, by, Math.max(1, Math.round((w * Math.max(0, e.hp)) / e.maxHp)), 2);
    }
  }

  private drawProj(ctx: CanvasRenderingContext2D, pr: Proj): void {
    if (pr.kind === "wave") {
      ctx.globalAlpha = Math.min(1, pr.life * 6);
      drawSpr(ctx, projSprite("wave", pr.ang), pr.x, pr.y);
      ctx.globalAlpha = 1;
      return;
    }
    if (pr.sticky && (pr.stuck || pr.speed === 0)) {
      const blink = pr.stuckT < 0.4 ? Math.floor(pr.t * 24) % 2 === 0 : Math.floor(pr.t * 10) % 2 === 0;
      drawRing(ctx, pr.x, pr.y, 8 + (blink ? 1 : 0), "#ffd23a", 1, 0.8, true);
      drawSpr(ctx, projSprite(pr.sprite, pr.ang), pr.x, pr.y);
      return;
    }
    if (!pr.spin && pr.speed > 200) {
      ctx.globalAlpha = 0.4;
      pxLine(ctx, pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04, pr.x - pr.vx * 0.012, pr.y - pr.vy * 0.012, pr.color, 1);
      ctx.globalAlpha = 1;
    }
    const ang = pr.spin ? pr.t * pr.spin : pr.ang;
    drawSpr(ctx, projSprite(pr.sprite, ang), pr.x, pr.y);
  }
}
