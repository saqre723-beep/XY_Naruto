/* STAGE 3 — storage3.ts · localStorage key `xyshinobi_stage3_v1`
   { v, prefs:{diff,endless,lastStage}, records:{[stageId]:{bestWave,bestTime,bestScore,runs,bossKills,clears}}, last } */
import { useSyncExternalStore } from "react";
import type { Diff3 } from "./host3";

export const STAGE3_KEY = "xyshinobi_stage3_v1";

export interface Rec3 {
  bestWave: number; bestTime: number; bestScore: number; runs: number; bossKills: number;
  clears: Partial<Record<Diff3, number>>;
}
export interface Prefs3 { diff: Diff3; endless: boolean; lastStage: string }
export interface LastRun3 {
  stageId: string; wave: number; time: number; score: number; diff: Diff3; endless: boolean; victory: boolean;
  newWave: boolean; newTime: boolean; newScore: boolean; at: number;
}
export interface Data3 { v: 1; prefs: Prefs3; records: Record<string, Rec3>; last: LastRun3 | null }

const blankRec = (): Rec3 => ({ bestWave: 0, bestTime: 0, bestScore: 0, runs: 0, bossKills: 0, clears: {} });
const fresh = (): Data3 => ({ v: 1, prefs: { diff: "jonin", endless: true, lastStage: "cedar" }, records: {}, last: null });

let cache: Data3 | null = null;
const subs = new Set<() => void>();

function load(): Data3 {
  if (cache) return cache;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STAGE3_KEY) : null;
    if (raw) {
      const j = JSON.parse(raw) as Partial<Data3>;
      const d = fresh();
      cache = { ...d, ...j, prefs: { ...d.prefs, ...(j.prefs || {}) }, records: { ...(j.records || {}) } } as Data3;
      return cache;
    }
  } catch { /* corrupted → fresh */ }
  cache = fresh();
  return cache;
}
function save(next: Data3): void {
  cache = { ...next };                       // new identity → useSyncExternalStore re-renders
  try { localStorage.setItem(STAGE3_KEY, JSON.stringify(cache)); } catch { /* quota / private mode */ }
  subs.forEach((f) => f());
}

export const getData3 = (): Data3 => load();
export const getPrefs3 = (): Prefs3 => load().prefs;
export const getRec3 = (stageId: string): Rec3 => ({ ...blankRec(), ...(load().records[stageId] || {}) });
export const getLast3 = (): LastRun3 | null => load().last;
export function setPrefs3(patch: Partial<Prefs3>): void {
  const d = load();
  save({ ...d, prefs: { ...d.prefs, ...patch } });
}
export function subscribe3(fn: () => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}
export function useData3(): Data3 {
  return useSyncExternalStore(subscribe3, getData3, getData3);
}

export interface RunSnap { stageId: string; wave: number; time: number; score: number; diff: Diff3; endless: boolean; victory?: boolean; final?: boolean }

/** Idempotent checkpoint: call as often as you like during a run (records only ever go up). */
export function recordRun3(r: RunSnap): LastRun3 {
  const d = load();
  const rec = { ...blankRec(), ...(d.records[r.stageId] || {}) };
  let newWave = false, newTime = false, newScore = false;
  if (r.endless) {
    if (r.wave > rec.bestWave) { rec.bestWave = r.wave; newWave = true; }
    if (r.time > rec.bestTime) { rec.bestTime = Math.floor(r.time); newTime = true; }
    if (r.score > rec.bestScore) { rec.bestScore = Math.floor(r.score); newScore = true; }
  }
  if (r.final) {
    rec.runs += 1;
    if (r.victory && !r.endless) rec.clears = { ...rec.clears, [r.diff]: (rec.clears[r.diff] || 0) + 1 };
  }
  const prevLast = d.last && d.last.stageId === r.stageId && !d.last.victory && Date.now() - d.last.at < 6 * 3600e3 ? d.last : null;
  const last: LastRun3 = {
    stageId: r.stageId, wave: r.wave, time: Math.floor(r.time), score: Math.floor(r.score), diff: r.diff, endless: r.endless,
    victory: !!r.victory,
    newWave: newWave || (prevLast?.newWave ?? false), newTime: newTime || (prevLast?.newTime ?? false), newScore: newScore || (prevLast?.newScore ?? false),
    at: Date.now(),
  };
  save({ ...d, records: { ...d.records, [r.stageId]: rec }, last });
  return last;
}

/** A boss milestone was cleared (kept separately so it is not lost on crash). */
export function addBossKill3(stageId: string): void {
  const d = load();
  const rec = { ...blankRec(), ...(d.records[stageId] || {}) };
  rec.bossKills += 1;
  save({ ...d, records: { ...d.records, [stageId]: rec } });
}

/** "m:ss" or "h:mm:ss" — always ASCII digits. */
export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (n: number) => (n < 10 ? "0" : "") + n;
  return h > 0 ? `${h}:${p(m)}:${p(ss)}` : `${m}:${p(ss)}`;
}
/** Always en-US so digits never turn into Arabic-Indic on Arabic phone locales. */
export const fmtNum = (n: number): string => Math.round(n).toLocaleString("en-US");
