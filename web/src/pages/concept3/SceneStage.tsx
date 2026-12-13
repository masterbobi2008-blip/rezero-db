import { Suspense, useEffect, useState, type CSSProperties } from "react";
import { scenes, type SceneKey } from "./scenes";

/**
 * The painted scene at the top of a page (design concept 3, phase 16). Only
 * the shown scene's module is loaded. Choosing another one fades it in over the
 * old one, which is taken away once it is covered. The scene is decoration:
 * hidden from screen readers.
 */
export function SceneStage({ scene, short = false }: { scene: SceneKey; short?: boolean }) {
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
      className={short ? "sp-stage sp-stage--short" : "sp-stage"}
      style={{ "--sp-sky": scenes[scene].sky } as CSSProperties}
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
    <div className="sp-layer" data-scene={scene} style={{ "--focal": focal } as CSSProperties}>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </div>
  );
}
