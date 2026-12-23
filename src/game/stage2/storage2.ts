/**
 * STAGE 2 — persistent prefs (separate key, so Stage 1 storage.ts is untouched).
 *   localStorage key: xyshinobi_stage2_v1
 * Tiny external store + React hook so HUD, Settings and the engine all share one value.
 */
import { useSyncExternalStore } from "react";

export const STAGE2_KEY = "xyshinobi_stage2_v1";

export interface Stage2Prefs {
  autoCast: boolean;
  /** ids of jutsu ever equipped (Arsenal codex marks) */
  seen: string[];
}

const DEFAULTS: Stage2Prefs = { autoCast: true, seen: [] };

function load(): Stage2Prefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STAGE2_KEY) : null;
    if (!raw) return { ...DEFAULTS };
    const j = JSON.parse(raw) as Partial<Stage2Prefs>;
    return {
      autoCast: typeof j.autoCast === "boolean" ? j.autoCast : DEFAULTS.autoCast,
      seen: Array.isArray(j.seen) ? j.seen.filter((x): x is string => typeof x === "string").slice(0, 64) : [],
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let state: Stage2Prefs = load();
const subs = new Set<() => void>();

export const getPrefs = (): Stage2Prefs => state;

export function setPrefs(patch: Partial<Stage2Prefs>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(STAGE2_KEY, JSON.stringify(state));
  } catch {
    /* private mode / quota — ignore */
  }
  subs.forEach((f) => f());
}

export function subscribePrefs(cb: () => void): () => void {
  subs.add(cb);
  return () => subs.delete(cb);
}

export const usePrefs = (): Stage2Prefs => useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);

export const toggleAutoCast = () => setPrefs({ autoCast: !state.autoCast });

export function markSeen(id: string) {
  if (!state.seen.includes(id)) setPrefs({ seen: [...state.seen, id] });
}
