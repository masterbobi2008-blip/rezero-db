import { useEffect, useSyncExternalStore } from "react";
import { Select } from "../components/Select";
import {
  sceneLabel,
  themeChoices,
  themeLabels,
  type ThemeChoice,
  type TokensSearch,
} from "./search";
import { sceneThemes, scenes, themes, type ThemeName, type Theme } from "./tokens";

// What the design pages share (phase 17, 18): `/dev/tokens` and `/dev/components`
// both let you try a theme and a scene, keep them in the address, and put them on
// the page's root exactly as Settings will later.

/** True when the device prefers a light colour scheme (what Automatic follows). */
function useDevicePrefersLight(): boolean {
  const query = "(prefers-color-scheme: light)";
  const list = () =>
    typeof window.matchMedia === "function" ? window.matchMedia(query) : undefined;
  return useSyncExternalStore(
    (notify) => {
      const l = list();
      l?.addEventListener("change", notify);
      return () => l?.removeEventListener("change", notify);
    },
    () => list()?.matches ?? false,
    () => false,
  );
}

/** Puts the chosen theme and scene on the page's root, as Settings will later, and restores them on leaving. */
function useRootAttributes(theme: ThemeChoice, scene: string) {
  useEffect(() => {
    const root = document.documentElement;
    const before = {
      theme: root.getAttribute("data-theme"),
      scene: root.getAttribute("data-scene"),
    };
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    root.setAttribute("data-scene", scene);
    return () => {
      for (const [name, value] of [
        ["data-theme", before.theme],
        ["data-scene", before.scene],
      ] as const) {
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
    };
  }, [theme, scene]);
}

export interface Preview {
  /** The theme in use: Automatic resolved to Dark or Light. */
  resolved: ThemeName;
  /** Whether the scene changes anything in this theme. */
  usesScene: boolean;
  theme: Theme;
}

/** Applies a page's `theme` and `scene` to the root and says what they came to. */
export function usePreview(search: TokensSearch): Preview {
  const prefersLight = useDevicePrefersLight();
  useRootAttributes(search.theme, search.scene);
  const resolved: ThemeName =
    search.theme === "auto" ? (prefersLight ? "light" : "dark") : search.theme;
  return { resolved, usesScene: sceneThemes.includes(resolved), theme: themes[resolved] };
}

/** The two drop-downs, built from our own `Select`. */
export function PreviewPickers({
  search,
  onSearch,
  preview,
}: {
  search: TokensSearch;
  onSearch: (next: TokensSearch) => void;
  preview: Preview;
}) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="w-60">
        <Select
          label="Theme"
          options={themeChoices.map((t) => ({ id: t, label: themeLabels[t] }))}
          value={search.theme}
          onChange={(id) => {
            const next = themeChoices.find((t) => t === id);
            if (next !== undefined) onSearch({ ...search, theme: next });
          }}
        />
      </div>
      <div className="w-60">
        <Select
          label="Scene"
          isDisabled={!preview.usesScene}
          options={scenes.map((s) => ({ id: s.name, label: sceneLabel(s.name) }))}
          value={search.scene}
          onChange={(id) => {
            onSearch({ ...search, scene: id });
          }}
        />
      </div>
      {!preview.usesScene && (
        <p className="max-w-xs self-center text-label text-muted">
          {themeLabels[preview.resolved]} ignores the scene: its surfaces are fixed.
        </p>
      )}
    </div>
  );
}
