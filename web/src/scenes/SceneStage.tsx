import { Suspense, useEffect, useState, type CSSProperties } from "react";
import { scenes, type SceneKey } from "./scenes";
import "./stage.css";

/**
 * The painted scene at the top of Home (design concept 3, phase 16; Home since phase 29). Only
 * the shown scene's module is loaded. Choosing another one (`?scene=`) fades it in over the
 * old one, which is taken away once it is covered. The scene is decoration: hidden from screen
 * readers. Its bottom edge melts into the page's ground.
 */
export function SceneStage({ scene }: { scene: SceneKey }) {
  const [state, setState] = useState<{ now: SceneKey; before: SceneKey | null }>({
    now: scene,
    before: null,
  });
  if (state.now !== scene) setState({ now: scene, before: state.now });

  const { before } = state;
  useEffect(() => {
    if (before === null) return;
    const timer = window.setTimeout(() => {
      setState((s) => ({ ...s, before: null }));
    }, 1300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [before]);

  return (
    <div
      className="st-stage"
      style={{ "--st-sky": scenes[scene].sky } as CSSProperties}
      aria-hidden="true"
    >
      {before !== null && before !== scene && <Layer scene={before} />}
      <Layer scene={scene} />
    </div>
  );
}

function Layer({ scene }: { scene: SceneKey }) {
  const { Scene, focal } = scenes[scene];
  return (
    <div className="st-layer" data-scene={scene} style={{ "--focal": focal } as CSSProperties}>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </div>
  );
}
