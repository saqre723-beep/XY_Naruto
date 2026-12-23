import { useEffect, useRef } from "react";
import { Engine, type EngineEvents } from "../game/Engine";

/** Hosts the crisp pixel canvas and owns the Engine lifetime. */
export function GameView({ events, onReady }: { events: EngineEvents; onReady: (e: Engine | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const engine = new Engine(canvas, events);
    onReady(engine);
    return () => {
      engine.destroy();
      onReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <canvas ref={ref} className="game-canvas" />;
}
