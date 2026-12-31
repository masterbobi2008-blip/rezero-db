import { Suspense, type CSSProperties } from "react";
import { scenes, type SceneKey } from "../../scenes/scenes";
import "../../shell/soft-shade.css";

/**
 * The scene band at the top of the page: the current painted scene (the twelve of
 * phase 16), cropped to a short strip around its focal point, fading into the deck.
 * Decoration only: hidden from screen readers. Its own loops stay inside it.
 */
export function Band({ scene }: { scene: SceneKey }) {
  const { Scene, focal, sky } = scenes[scene];
  return (
    <div className="lg-band" aria-hidden="true" style={{ "--lg-sky": sky } as CSSProperties}>
      <div className="lg-band-layer" style={{ "--focal": focal } as CSSProperties}>
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </div>
    </div>
  );
}
