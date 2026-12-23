// Safe localStorage helpers with corrupt-data fallback.
import type { ControlCfg, Score, Settings, TouchLayout } from "./types";

export const KEYS = {
  settings: "xyshinobi_settings_v1",
  scores: "xyshinobi_scores_v1",
  layout: "xyshinobi_touch_layout_v1",
  selection: "xyshinobi_selection_v1",
};

export function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable / quota — ignore */
  }
}

export function loadJSON<T>(key: string, fallback: T, sanitize: (raw: unknown) => T | null): T {
  const txt = safeGet(key);
  if (!txt) return fallback;
  try {
    const parsed: unknown = JSON.parse(txt);
    const clean = sanitize(parsed);
    return clean ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  safeSet(key, JSON.stringify(value));
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);

/* ---------------- settings ---------------- */
export const DEFAULT_SETTINGS: Settings = {
  volume: 0.7,
  muted: false,
  shake: true,
  damageNumbers: true,
  showFps: false,
  forceTouch: false,
};

export function loadSettings(): Settings {
  return loadJSON<Settings>(KEYS.settings, { ...DEFAULT_SETTINGS }, (raw) => {
    if (!isObj(raw)) return null;
    return {
      volume: num(raw.volume, DEFAULT_SETTINGS.volume, 0, 1),
      muted: bool(raw.muted, false),
      shake: bool(raw.shake, true),
      damageNumbers: bool(raw.damageNumbers, true),
      showFps: bool(raw.showFps, false),
      forceTouch: bool(raw.forceTouch, false),
    };
  });
}
export const saveSettings = (s: Settings) => saveJSON(KEYS.settings, s);

/* ---------------- touch layout ---------------- */
const ctl = (x: number, y: number, scale = 1, opacity = 0.85, visible = true): ControlCfg => ({
  x,
  y,
  scale,
  opacity,
  visible,
});

export function defaultLayout(): TouchLayout {
  return {
    move: ctl(0.14, 0.74),
    aim: ctl(0.86, 0.74),
    special: ctl(0.72, 0.84, 1),
    weapon: ctl(0.93, 0.4, 1),
    moveMode: "dynamic",
    snap: false,
    autoFire: false,
    haptics: true,
  };
}

export type PresetName = "default" | "compact" | "wide" | "left";

export function presetLayout(name: PresetName, keep?: TouchLayout): TouchLayout {
  const base = defaultLayout();
  const keepers = keep
    ? { moveMode: keep.moveMode, snap: keep.snap, autoFire: keep.autoFire, haptics: keep.haptics }
    : {};
  let l: TouchLayout = base;
  if (name === "compact") {
    l = {
      ...base,
      move: ctl(0.1, 0.78, 0.8),
      aim: ctl(0.9, 0.78, 0.8),
      special: ctl(0.79, 0.88, 0.8),
      weapon: ctl(0.94, 0.5, 0.8),
    };
  } else if (name === "wide") {
    l = {
      ...base,
      move: ctl(0.2, 0.7, 1.15),
      aim: ctl(0.8, 0.7, 1.15),
      special: ctl(0.64, 0.82, 1.1),
      weapon: ctl(0.94, 0.34, 1.05),
    };
  } else if (name === "left") {
    l = {
      ...base,
      move: ctl(0.86, 0.74),
      aim: ctl(0.14, 0.74),
      special: ctl(0.28, 0.84, 1),
      weapon: ctl(0.07, 0.4, 1),
    };
  }
  return { ...l, ...keepers };
}

function cleanCtl(raw: unknown, d: ControlCfg): ControlCfg {
  if (!isObj(raw)) return { ...d };
  return {
    x: num(raw.x, d.x, 0, 1),
    y: num(raw.y, d.y, 0, 1),
    scale: num(raw.scale, d.scale, 0.6, 1.5),
    opacity: num(raw.opacity, d.opacity, 0.25, 1),
    visible: bool(raw.visible, true),
  };
}

export function loadLayout(): TouchLayout {
  const d = defaultLayout();
  return loadJSON<TouchLayout>(KEYS.layout, d, (raw) => {
    if (!isObj(raw)) return null;
    return {
      move: cleanCtl(raw.move, d.move),
      aim: cleanCtl(raw.aim, d.aim),
      special: cleanCtl(raw.special, d.special),
      weapon: cleanCtl(raw.weapon, d.weapon),
      moveMode: raw.moveMode === "fixed" ? "fixed" : "dynamic",
      snap: bool(raw.snap, false),
      autoFire: bool(raw.autoFire, false),
      haptics: bool(raw.haptics, true),
    };
  });
}
export const saveLayout = (l: TouchLayout) => saveJSON(KEYS.layout, l);

/* ---------------- scores ---------------- */
export function loadScores(): Score[] {
  return loadJSON<Score[]>(KEYS.scores, [], (raw) => {
    if (!Array.isArray(raw)) return null;
    const out: Score[] = [];
    for (const r of raw) {
      if (!isObj(r)) continue;
      out.push({
        score: num(r.score, 0, 0, 1e9),
        wave: num(r.wave, 1, 1, 999),
        time: num(r.time, 0, 0, 1e6),
        kills: num(r.kills, 0, 0, 1e6),
        heroId: typeof r.heroId === "string" ? r.heroId : "kitsu",
        stageId: typeof r.stageId === "string" ? r.stageId : "cedar",
        victory: bool(r.victory, false),
        date: num(r.date, 0, 0, 1e15),
      });
    }
    return out.slice(0, 30);
  });
}

/** Adds a score, returns whether it is a new overall best. */
export function addScore(s: Score): { list: Score[]; newBest: boolean } {
  const list = loadScores();
  const best = list.reduce((m, x) => Math.max(m, x.score), 0);
  list.push(s);
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, 20);
  saveJSON(KEYS.scores, trimmed);
  return { list: trimmed, newBest: s.score > best && s.score > 0 };
}
export const clearScores = () => saveJSON(KEYS.scores, []);

/* ---------------- selection ---------------- */
export function loadSelection(): { hero: string; stage: string } {
  return loadJSON(KEYS.selection, { hero: "kitsu", stage: "cedar" }, (raw) => {
    if (!isObj(raw)) return null;
    return {
      hero: typeof raw.hero === "string" ? raw.hero : "kitsu",
      stage: typeof raw.stage === "string" ? raw.stage : "cedar",
    };
  });
}
export const saveSelection = (s: { hero: string; stage: string }) => saveJSON(KEYS.selection, s);
