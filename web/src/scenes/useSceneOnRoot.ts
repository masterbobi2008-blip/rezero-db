import { useEffect } from "react";
import type { SceneKey } from "./scenes";

/** The scene sets the deck's colours, on every page with a scene band. */
export function useSceneOnRoot(scene: SceneKey): void {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-scene");
    root.setAttribute("data-scene", scene);
    return () => {
      if (before === null) root.removeAttribute("data-scene");
      else root.setAttribute("data-scene", before);
    };
  }, [scene]);
}
