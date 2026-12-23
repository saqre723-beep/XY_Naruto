import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameView } from "./components/GameView";
import { HUD } from "./components/HUD";
import { TouchControls } from "./components/TouchControls";
import { LayoutEditor } from "./components/LayoutEditor";
import { EndScreen, HeroesScreen, PauseScreen, RotateOverlay, SettingsScreen, StartScreen } from "./components/Menus";
import { ArsenalOverlay } from "./components/ArsenalOverlay";
import { LevelUpCards } from "./components/LevelUpCards";
import { Stage3Select } from "./components/Stage3Select";
import { isPortraitNarrow, useSafeInsets, useViewport } from "./components/useViewport";
import type { Engine, EngineEvents, EndInfo } from "./game/Engine";
import { heroById } from "./game/content/characters";
import { sfx } from "./game/audio";
import { addScore, clearScores, loadLayout, loadScores, loadSelection, loadSettings, saveLayout, saveSelection, saveSettings } from "./game/storage";
import type { HudState, RunResult, Score, Settings, TouchLayout, UpgradeChoice } from "./game/types";

type Screen = "start" | "heroes" | "stages" | "arsenal" | "settings" | "editor" | "playing" | "paused" | "levelup" | "end";

const hasTouch = () => (typeof window !== "undefined" ? window.matchMedia?.("(pointer: coarse)").matches || navigator.maxTouchPoints > 0 : false);

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [layout, setLayout] = useState<TouchLayout>(loadLayout);
  const [sel, setSel] = useState(loadSelection);
  const [scores, setScores] = useState<Score[]>(loadScores);
  const [screen, setScreen] = useState<Screen>("start");
  const [hud, setHud] = useState<HudState | null>(null);
  const [choices, setChoices] = useState<UpgradeChoice[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [touchSeen, setTouchSeen] = useState(hasTouch);
  const stack = useRef<Screen[]>([]);
  const vp = useViewport();
  const insets = useSafeInsets();
  const portrait = isPortraitNarrow(vp.w, vp.h);
  const hero = heroById(sel.hero);

  /* ---------------- refs for engine callbacks ---------------- */
  const latest = useRef({ screen, layout, sel, settings, engine });
  latest.current = { screen, layout, sel, settings, engine };

  const pauseGame = useCallback(() => {
    const eng = latest.current.engine;
    if (eng && latest.current.screen === "playing") {
      eng.pause();
      setScreen("paused");
    }
  }, []);
  const resumeGame = useCallback(() => {
    latest.current.engine?.resume();
    setScreen("playing");
  }, []);

  const events = useMemo<EngineEvents>(
    () => ({
      onHud: (h) => setHud(h),
      onLevelUp: (c) => {
        setChoices(c);
        setScreen("levelup");
      },
      onEnd: (info: EndInfo) => {
        const { sel: s } = latest.current;
        const entry: Score = {
          score: info.score,
          wave: info.wave,
          time: info.time,
          kills: info.kills,
          heroId: s.hero,
          stageId: s.stage,
          victory: info.victory,
          date: Date.now(),
        };
        const { list, newBest } = addScore(entry);
        setScores(list);
        setResult({ ...entry, level: info.level, newBest });
        setScreen("end");
      },
      onHaptic: (ms) => {
        if (latest.current.layout.haptics) navigator.vibrate?.(ms);
      },
      onPauseKey: () => {
        if (latest.current.screen === "playing") pauseGame();
        else if (latest.current.screen === "paused") resumeGame();
      },
    }),
    [pauseGame, resumeGame]
  );

  /* ---------------- engine <-> settings ---------------- */
  useEffect(() => {
    engine?.setSettings(settings);
    sfx.configure(settings.volume, settings.muted);
    saveSettings(settings);
  }, [engine, settings]);

  useEffect(() => {
    if (engine) engine.autoFire = layout.autoFire;
  }, [engine, layout.autoFire]);

  /* first gesture unlocks WebAudio, touch detection */
  useEffect(() => {
    const on = (e: PointerEvent) => {
      sfx.init();
      if (e.pointerType === "touch") setTouchSeen(true);
    };
    window.addEventListener("pointerdown", on, { passive: true });
    return () => window.removeEventListener("pointerdown", on);
  }, []);

  /* auto-pause: portrait phone, hidden tab */
  useEffect(() => {
    if (portrait && screen === "playing") pauseGame();
  }, [portrait, screen, pauseGame]);
  useEffect(() => {
    const on = () => {
      if (document.hidden) pauseGame();
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [pauseGame]);

  /* ---------------- navigation ---------------- */
  const nav = (to: Screen) => {
    stack.current.push(screen);
    setScreen(to);
  };
  const back = () => {
    const prev = stack.current.pop() ?? "start";
    setScreen(prev);
  };

  const startGame = () => {
    const eng = latest.current.engine;
    if (!eng) return;
    sfx.init();
    const { settings: st, layout: ly, sel: s } = latest.current;
    eng.setSettings(st);
    eng.autoFire = ly.autoFire;
    eng.startRun(s.hero, s.stage);
    stack.current = [];
    setHud(null);
    setScreen("playing");
  };

  const toMenu = () => {
    latest.current.engine?.stop();
    stack.current = [];
    setHud(null);
    setScreen("start");
  };

  const selectHero = (id: string) => {
    const n = { ...sel, hero: id };
    setSel(n);
    saveSelection(n);
    back();
  };
  const selectStage = (id: string) => {
    const n = { ...sel, stage: id };
    setSel(n);
    saveSelection(n);
    back();
  };

  const haptic = (ms: number) => {
    if (layout.haptics) navigator.vibrate?.(ms);
  };
  const toggleMute = () => setSettings((s) => ({ ...s, muted: !s.muted }));

  const showTouch = (touchSeen || settings.forceTouch) && !portrait;
  const playing = screen === "playing";

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#050b09" }}>
      <GameView events={events} onReady={setEngine} />

      {playing && hud && (
        <HUD hud={hud} hero={hero} muted={settings.muted} showFps={settings.showFps} onPause={pauseGame} onMute={toggleMute} onSpecial={() => engine?.pressSpecial()} />
      )}
      {playing && showTouch && <TouchControls engine={engine} layout={layout} hud={hud} hero={hero} vw={vp.w} vh={vp.h} insets={insets} haptic={haptic} />}

      {screen === "start" && (
        <StartScreen
          heroId={sel.hero}
          stageId={sel.stage}
          scores={scores}
          muted={settings.muted}
          onMute={toggleMute}
          go={(s) => nav(s)}
          onPlay={startGame}
        />
      )}
      {screen === "heroes" && <HeroesScreen current={sel.hero} onSelect={selectHero} onBack={back} />}
      {screen === "stages" && (
        <Stage3Select
          onBack={back}
          onSelect={(p) => {
            selectStage(p.id);
          }}
        />
      )}
      {screen === "arsenal" && <ArsenalOverlay onClose={back} />}
      {screen === "settings" && (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          onBack={back}
          onEditControls={() => nav("editor")}
          onResetScores={() => {
            clearScores();
            setScores([]);
          }}
        />
      )}
      {screen === "editor" && (
        <LayoutEditor
          initial={layout}
          hero={hero}
          vw={vp.w}
          vh={vp.h}
          insets={insets}
          onCancel={back}
          onSave={(l) => {
            setLayout(l);
            saveLayout(l);
            back();
          }}
        />
      )}
      {screen === "paused" && (
        <PauseScreen
          hud={hud}
          heroId={sel.hero}
          stageId={sel.stage}
          onResume={resumeGame}
          onRestart={startGame}
          onQuit={toMenu}
          onSettings={() => nav("settings")}
          onEditControls={() => nav("editor")}
        />
      )}
      {screen === "levelup" && engine && (
        <LevelUpCards
          choices={choices}
          level={hud?.level ?? 1}
          rerolls={engine.s2.rerolls}
          skips={engine.s2.skips}
          onPick={(id) => {
            const eng = latest.current.engine;
            if (!eng) return;
            eng.chooseUpgrade(id);
            if (eng.mode === "playing") setScreen("playing");
          }}
          onReroll={() => {
            const c = latest.current.engine?.s2.reroll();
            if (c) setChoices(c);
          }}
          onSkip={() => {
            const eng = latest.current.engine;
            if (!eng) return;
            eng.chooseUpgrade("s2:skip");
            if (eng.mode === "playing") setScreen("playing");
          }}
        />
      )}
      {screen === "end" && result && <EndScreen result={result} scores={scores} onAgain={startGame} onMenu={toMenu} />}

      {portrait && <RotateOverlay />}
    </div>
  );
}
