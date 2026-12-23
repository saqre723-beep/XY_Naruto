// Stage 1 is fully playable. Stages 2–6 are placeholder definitions (Stage 2–4 plug in here).
import type { StageDef } from "../types";
import { applyStages3 } from "../stage3/stages6";

const placeholderSpawn = () => [
  { kind: "snake", w: 40 },
  { kind: "ninja", w: 40 },
  { kind: "bandit", w: 20 },
];

const placeholder = (
  id: string,
  name: string,
  nameAr: string,
  subtitle: string,
  boss: { name: string; nameAr: string },
  floors: string[],
  tint: string
): StageDef => ({
  id,
  name,
  nameAr,
  subtitle,
  playable: false,
  arena: { w: 1120, h: 720 },
  waveSeconds: 25,
  bossWave: 10,
  boss,
  palette: { floors, moss: floors[1], dirt: floors[2], leaf: ["#caa24a"], tint, tree: ["#1a2a22", "#223a2c", "#2c4a38"] },
  spawn: placeholderSpawn,
});

export const STAGES: StageDef[] = [
  {
    id: "cedar",
    name: "Moonlit Cedar Forest",
    nameAr: "غابة الأرز المقمرة",
    subtitle: "Survive 10 waves and defeat Warlord Brakk.",
    playable: true,
    arena: { w: 1120, h: 720 },
    waveSeconds: 25,
    bossWave: 10,
    boss: { name: "Warlord Brakk", nameAr: "الجنرال براك" },
    palette: {
      floors: ["#0f2a22", "#123329", "#10301f", "#0d251d"],
      moss: "#1d4a31",
      dirt: "#3a2a1e",
      leaf: ["#e0a030", "#c8702a", "#8fbf3a"],
      tint: "#061a22",
      tree: ["#0a1f18", "#103426", "#18503a", "#2a7a4c"],
    },
    spawn: (wave) => {
      const l = [
        { kind: "snake", w: Math.max(22, 62 - wave * 3) },
        { kind: "ninja", w: 30 + wave * 3 },
      ];
      if (wave >= 3) l.push({ kind: "bandit", w: 8 + wave * 2 });
      return l;
    },
  },
  placeholder(
    "dunes",
    "Scorched Dunes",
    "الكثبان المحروقة",
    "Coming in Stage 2",
    { name: "The Hollow Puppeteer", nameAr: "محرك الدمى الأجوف" },
    ["#3a2f1a", "#44371e", "#2e2514"],
    "#2a1a06"
  ),
  placeholder(
    "thunder",
    "Thunder Peaks",
    "قمم الرعد",
    "Coming in Stage 2",
    { name: "Stormcaller Vex", nameAr: "نذير العاصفة فيكس" },
    ["#222a3a", "#2a3347", "#1c2230"],
    "#0a1230"
  ),
  placeholder(
    "marsh",
    "Ashen Marsh",
    "مستنقع الرماد",
    "Coming in Stage 3",
    { name: "Twin Blades of Ash", nameAr: "نصلا الرماد" },
    ["#2a2a26", "#33332e", "#22221e"],
    "#14140c"
  ),
  placeholder(
    "temple",
    "Sunken Temple",
    "المعبد الغارق",
    "Coming in Stage 3",
    { name: "Iron Monk Taru", nameAr: "الراهب الحديدي تارو" },
    ["#1a2f33", "#203a3f", "#162529"],
    "#04161a"
  ),
  placeholder(
    "citadel",
    "Shadow Citadel",
    "قلعة الظل",
    "Coming in Stage 4",
    { name: "The Crimson Sovereign", nameAr: "السيّد القرمزي" },
    ["#2a1620", "#341a28", "#220f18"],
    "#20060e"
  ),
];

applyStages3(STAGES);

export const stageById = (id: string): StageDef => STAGES.find((s) => s.id === id) ?? STAGES[0];
