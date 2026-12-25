import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Select } from "../../components/Select";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import { sceneFrom, sceneKeys, defaultScene, type SceneKey } from "../../scenes/scenes";
import { cameFromList } from "../side-content/comingBack";
import { sampleStates, sampleStateFrom, type SampleState, type StorySearch } from "./search";
import { storyFor } from "./states";
import { StoryPage, type ConfirmState } from "./StoryPage";

// Phase 33: the Story page with made-up stories and a small "Sample states" box, so every state
// in Bobi's picks can be looked at on the preview. Phase 34 replaces this file with one that asks
// the server, and deletes the sample.

const sceneName = (key: SceneKey) => key.replace("-", " ").replace(/^./, (c) => c.toUpperCase());

const stateName = (state: SampleState) =>
  state.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

/** When the sample's kept copy was made: 17 Dec 2026, 21:40 in Sofia. */
const copied = "2026-12-17T19:40:00Z";

export function StorySample({ id, search }: { id: string; search: StorySearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const online = useOnline();
  const [theme, setTheme] = useState("device");
  const scene = sceneFrom(search.scene);
  const state: SampleState = search.state ?? "reading";

  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-scene");
    root.setAttribute("data-scene", scene);
    return () => {
      if (before === null) root.removeAttribute("data-scene");
      else root.setAttribute("data-scene", before);
    };
  }, [scene]);
  useEffect(() => {
    if (theme === "device") return;
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  // The sample's stand-in for the server's answer to "Confirm entry".
  const [confirm, setConfirm] = useState<{ for: SampleState; is: ConfirmState; tries: number }>({
    for: state,
    is: "idle",
    tries: 0,
  });
  if (confirm.for !== state) setConfirm({ for: state, is: "idle", tries: 0 });
  useEffect(() => {
    if (confirm.is === "saving") {
      const timer = window.setTimeout(() => {
        setConfirm((c) => ({
          ...c,
          is: c.for === "confirm-fails" && c.tries === 1 ? "failed" : "done",
        }));
      }, 900);
      return () => {
        window.clearTimeout(timer);
      };
    }
    if (confirm.is === "done") {
      const timer = window.setTimeout(() => {
        setConfirm((c) => ({ ...c, is: "gone" }));
      }, 2000);
      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [confirm.is]);

  const go = (next: StorySearch) => {
    void navigate({
      to: "/side-content/$id",
      params: { id },
      search: next,
      replace: true,
      resetScroll: false,
    });
  };
  const toList = () => void navigate({ to: "/side-content" });

  const offline = state === "offline" || !online;
  const status =
    state === "loading" || state === "failed" || state === "not-found" || state === "no-copy"
      ? state
      : "ready";

  return (
    <>
      <StoryPage
        key={state}
        scene={scene}
        status={status}
        story={status === "ready" ? storyFor(state) : undefined}
        offline={offline}
        asOf={state === "offline" ? copied : undefined}
        errorId="E-4F9RTA"
        tab={search.tab ?? "reading"}
        onTab={(tab) => {
          go({ ...search, tab: tab === "reading" ? undefined : tab });
        }}
        confirm={confirm.is}
        onConfirm={() => {
          setConfirm((c) => ({ ...c, is: "saving", tries: c.tries + 1 }));
        }}
        onDelete={() => {
          toList();
          snackbar.success(
            "Story deleted",
            {
              label: "Undo",
              onPress: () => {
                snackbar.success("Story restored");
                void navigate({ to: "/side-content/$id", params: { id }, search });
              },
            },
            10_000,
          );
        }}
        onRetry={() => {
          go({ scene: search.scene });
        }}
        onBack={() => {
          // From the list, "back" is the list as it was left; else it is the list from the top.
          if (cameFromList() && router.history.canGoBack()) router.history.back();
          else toList();
        }}
        onList={toList}
        // The sample's story doesn't exist on the server, so Log reading opens without it.
        onLog={() => void navigate({ to: "/log", search: { from: `/side-content/${id}` } })}
        onEdit={() => void navigate({ to: "/side-content/$id/edit", params: { id } })}
      />
      <details className="st-states">
        <summary>Sample states</summary>
        <div className="st-states-box">
          <Select
            label="State"
            options={sampleStates.map((s) => ({ id: s, label: stateName(s) }))}
            value={state}
            onChange={(next) => {
              const to = sampleStateFrom(next);
              go({ state: to === "reading" ? undefined : to, scene: search.scene });
            }}
          />
          <Select
            label="Scene"
            options={sceneKeys.map((k) => ({ id: k, label: sceneName(k) }))}
            value={scene}
            onChange={(next) => {
              const key = sceneFrom(next);
              go({ ...search, scene: key === defaultScene ? undefined : key });
            }}
          />
          <Select
            label="Theme"
            options={[
              { id: "device", label: "The device’s" },
              { id: "dark", label: "Dark" },
              { id: "light", label: "Light" },
            ]}
            value={theme}
            onChange={(next) => {
              setTheme(next);
            }}
          />
        </div>
      </details>
    </>
  );
}
