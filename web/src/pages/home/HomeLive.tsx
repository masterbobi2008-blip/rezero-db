import { useQuery } from "@tanstack/react-query";
import { LazyMotion, MotionConfig, MotionGlobalConfig } from "motion/react";
import { useEffect } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { homeQuery, versionQuery } from "../../api/queries";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { motionConfigValue, useEffectiveMotion } from "../../shell/prefs";
import { HomePage } from "./HomePage";

const features = () => import("./motionFeatures").then((m) => m.default);

/**
 * Home on the server's answer (phase 29): `GET /views/home`. It works nothing out. Offline, the
 * last copy kept on the device shows with "As of …" (phase 26, D15 N5); the outbox's waiting
 * chip is the outbox's own. Home is asked again each time it opens and when the tab returns, and
 * a save, a delete or a restore asks every view again (`["views"]` is invalidated), so its
 * numbers follow.
 *
 * Motion (the module) is loaded here for the springy parts only. It follows the motion switch
 * (phase 19): at Full it follows the device's reduce-motion ("user"); at Reduced and Off it moves
 * nothing, and Off also skips every animation.
 */
export function HomeLive({ scene }: { scene: SceneKey }) {
  useSceneOnRoot(scene);
  const query = useQuery(homeQuery);
  const version = useQuery(versionQuery);
  const asOf = useAsOf(homeQuery.queryKey);
  const online = useOnline();
  const level = useEffectiveMotion();
  useEffect(() => {
    MotionGlobalConfig.skipAnimations = level === "off";
    return () => {
      MotionGlobalConfig.skipAnimations = false;
    };
  }, [level]);

  const view = query.data;
  const status = view !== undefined ? "ready" : query.isError ? "failed" : "loading";
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion={motionConfigValue(level)}>
        <HomePage
          scene={scene}
          status={status}
          view={view}
          offline={!online || asOf !== undefined}
          asOf={asOf}
          errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
          version={version.data}
          onRetry={() => void query.refetch()}
        />
      </MotionConfig>
    </LazyMotion>
  );
}

/** The scene's palette colours the whole page, as on Log reading and the Daily Log. */
function useSceneOnRoot(scene: SceneKey) {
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
