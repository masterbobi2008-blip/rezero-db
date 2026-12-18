import { getRouteApi, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { domAnimation, LazyMotion, MotionConfig, MotionGlobalConfig } from "motion/react";
import { useEffect } from "react";
import { motionConfigValue, useEffectiveMotion } from "../../shell/prefs";
import "./scenes/loops.css";
import "./spirit.css";
import { defaultScene, sceneFrom, sceneKeys, sceneName, scenes, seasons } from "./scenes";

const api = getRouteApi("/concept/3");

/**
 * Design concept 3, "spirit lights through the year" (phase 16): the frame
 * both of its pages sit in. The header floats over the painted scene and holds
 * the scene picker: for this phase the scene is chosen by hand and kept in the
 * address (`?scene=`), not by the date or the time (that comes later).
 *
 * Motion (the module) is loaded here for the springy parts only. It follows the
 * motion switch (phase 19): at Full it follows the device's reduce-motion ("user");
 * at Reduced and Off it moves nothing, and Off also skips every animation.
 */
export function SpiritFrame() {
  const scene = sceneFrom(api.useSearch().scene);
  const navigate = useNavigate();
  const level = useEffectiveMotion();
  useEffect(() => {
    MotionGlobalConfig.skipAnimations = level === "off";
    return () => {
      MotionGlobalConfig.skipAnimations = false;
    };
  }, [level]);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion={motionConfigValue(level)}>
        <div className="spirit" data-scene={scene}>
          <header className="sp-header">
            <Link to="/" className="sp-chip">
              ← Re:Zero DB
            </Link>
            <p className="sp-chip sp-header-note">
              <span>
                Design concept 3 · <span className="sp-hide-sm">spirit lights</span>
              </span>
            </p>
            <label className="sp-chip sp-scene-picker">
              Scene
              <select
                className="sp-select"
                value={scene}
                onChange={(e) => {
                  const next = sceneFrom(e.target.value);
                  void navigate({
                    to: ".",
                    search: (prev) => ({
                      ...prev,
                      scene: next === defaultScene ? undefined : next,
                    }),
                    replace: true,
                  });
                }}
              >
                {seasons.map((season) => (
                  <optgroup key={season.key} label={season.label}>
                    {sceneKeys
                      .filter((key) => scenes[key].season === season.key)
                      .map((key) => (
                        <option key={key} value={key}>
                          {sceneName(key)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </header>
          <Outlet />
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
