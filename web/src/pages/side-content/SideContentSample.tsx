import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Select } from "../../components/Select";
import { useOnline } from "../../outbox/connection";
import { sceneFrom, sceneKeys, defaultScene, type SceneKey } from "../../scenes/scenes";
import { emptyView, sampleView } from "./sample";
import { SideContentPage, type Preset } from "./SideContent";
import { sampleStateFrom, sampleStates, type SampleState, type SideSearch } from "./states";

// Phase 31: the Side content list with made-up stories and a small "Sample states" box, so
// every state in Bobi's picks can be looked at on the preview. Phase 32 replaces this file with
// one that asks the server, and deletes the sample.

const sceneName = (key: SceneKey) => key.replace("-", " ").replace(/^./, (c) => c.toUpperCase());

/** The scene sets the deck's colours, as on the Daily Log. */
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

export function SideContentSample({ search }: { search: SideSearch }) {
  const navigate = useNavigate();
  const online = useOnline();
  const [theme, setTheme] = useState("device");
  const scene = sceneFrom(search.scene);
  const state: SampleState = search.state ?? "normal";
  useSceneOnRoot(scene);

  useEffect(() => {
    if (theme === "device") return;
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  // The page's own navigation: the same page, so no page transition and no jump to the top.
  const go = (next: SideSearch, replace = false) => {
    void navigate({ to: "/side-content", search: next, replace, resetScroll: false });
  };
  const offline = state === "offline" || !online;
  const preset: Preset =
    state === "back" || state === "more" || state === "peek" || state === "scrolled"
      ? state
      : undefined;

  return (
    <>
      <SideContentPage
        // A preset opens things as the page arrives, so another state starts it afresh.
        key={state}
        scene={scene}
        status={state === "loading" ? "loading" : state === "error" ? "failed" : "ready"}
        view={
          state === "error" || state === "loading"
            ? undefined
            : state === "empty"
              ? emptyView
              : sampleView
        }
        offline={offline}
        errorId="E-4F9RTA"
        search={search}
        onSearch={(next, replace) => {
          go({ ...next, state: search.state, scene: search.scene }, replace);
        }}
        onRetry={() => {
          go({ scene: search.scene });
        }}
        preset={preset}
      />
      <details className="sl-states">
        <summary>Sample states</summary>
        <div className="sl-states-box">
          <Select
            label="State"
            options={sampleStates.map(([id, label]) => ({ id, label }))}
            value={state}
            onChange={(id) => {
              const found = sampleStates.find(([key]) => key === id);
              if (found === undefined) return;
              go({ ...found[2], state: sampleStateFrom(id), scene: search.scene });
            }}
          />
          <Select
            label="Scene"
            options={sceneKeys.map((key) => ({ id: key, label: sceneName(key) }))}
            value={scene}
            onChange={(id) => {
              const next = sceneFrom(id);
              go({ ...search, scene: next === defaultScene ? undefined : next }, true);
            }}
          />
          <Select
            label="Theme"
            options={[
              { id: "device", label: "As the device" },
              { id: "dark", label: "Dark" },
              { id: "light", label: "Light" },
              { id: "contrast", label: "High contrast" },
              { id: "mono", label: "Black and white" },
            ]}
            value={theme}
            onChange={setTheme}
          />
        </div>
      </details>
    </>
  );
}
