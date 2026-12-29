import { useSyncExternalStore } from "react";

// The device's own choices (phase 19, D10 G3 and G4), kept in this browser only:
// nothing here is saved to the account, so the laptop and the phone each keep
// their own (Settings, phase 68, says so in each one's explanation).
//  - the motion level: Full, Reduced or Off (LOOK-4);
//  - "Preview: installed app": shows the installed app's bottom bar in a browser
//    tab, until the installable app (phase 20) makes the real thing.
//  - the text size: a percent of the browser's own, on the page's root, so every word follows;
//  - the page the app opens on, once per visit and only at the plain address;
//  - which version's "What's new" was read last (the dot on the gear).
// The device's own reduce-motion setting always wins: it counts as Off.

export type MotionLevel = "full" | "reduced" | "off";

export const motionLevels: readonly MotionLevel[] = ["full", "reduced", "off"];

const motionKey = "rezero.motion";
const installedKey = "rezero.installed-preview";
const sizeKey = "rezero.text-size";
const startKey = "rezero.start";
const newsKey = "rezero.news";

const reduceQuery = "(prefers-reduced-motion: reduce)";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage blocked: the defaults apply
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

/** Whether the device asks for less motion (its own setting, not ours). */
export function deviceReducesMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(reduceQuery).matches;
}

/** The level the person chose here; Full until they choose. */
export function getMotionLevel(): MotionLevel {
  const stored = read(motionKey);
  return stored === "reduced" || stored === "off" ? stored : "full";
}

/** What really applies: the device's reduce-motion setting turns everything Off. */
export function effectiveMotion(level: MotionLevel, deviceReduces: boolean): MotionLevel {
  return deviceReduces ? "off" : level;
}

export function getEffectiveMotion(): MotionLevel {
  return effectiveMotion(getMotionLevel(), deviceReducesMotion());
}

/** The value Motion's `MotionConfig` takes: only Full follows the device by itself. */
export function motionConfigValue(level: MotionLevel): "user" | "always" {
  return level === "full" ? "user" : "always";
}

/** Writes the effective level on the page's root, where the CSS reads it. */
export function applyMotion(): void {
  document.documentElement.dataset.motion = getEffectiveMotion();
}

const listeners = new Set<() => void>();

function emit(): void {
  applyMotion();
  for (const listener of listeners) listener();
}

export function setMotionLevel(level: MotionLevel): void {
  write(motionKey, level);
  emit();
}

export function getInstalledPreview(): boolean {
  return read(installedKey) === "1";
}

export function setInstalledPreview(on: boolean): void {
  write(installedKey, on ? "1" : "0");
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type TextSize = "90" | "100" | "115" | "130";

/** The text size the person chose, in percent. */
export function getTextSize(): TextSize {
  const stored = read(sizeKey);
  return stored === "90" || stored === "115" || stored === "130" ? stored : "100";
}

/** Keeps it. The app follows when Display is left (`applyTextSize`). */
export function setTextSize(size: TextSize): void {
  write(sizeKey, size);
  emit();
}

export function applyTextSize(): void {
  const size = getTextSize();
  document.documentElement.style.fontSize = size === "100" ? "" : `${size}%`;
}

export type StartPage = "/" | "/daily-log" | "/side-content";

export function getStartPage(): StartPage {
  const stored = read(startKey);
  return stored === "/daily-log" || stored === "/side-content" ? stored : "/";
}

export function setStartPage(page: StartPage): void {
  write(startKey, page);
  emit();
}

/**
 * Where the app opens: only at the plain address (its icon, a new tab) and once per visit. A link
 * or a shortcut always wins, and so does Home when it is pressed or loaded again.
 */
function openStartPage(): void {
  try {
    const visited = window.sessionStorage.getItem(startKey) !== null;
    window.sessionStorage.setItem(startKey, "");
    const { pathname, search } = window.location;
    if (!visited && pathname + search === "/")
      window.history.replaceState(null, "", getStartPage());
  } catch {
    // storage blocked: the app opens on Home
  }
}

/** Whether this version's "What's new" hasn't been read on this device. */
const hasNews = () => read(newsKey) !== __APP_VERSION__;

export function newsWasRead(): void {
  if (!hasNews()) return;
  write(newsKey, __APP_VERSION__);
  emit();
}

/** Called once by the entry file, before the first render. */
export function startPrefs(): void {
  openStartPage();
  applyTextSize();
  applyMotion();
  if (typeof window.matchMedia === "function") {
    window.matchMedia(reduceQuery).addEventListener("change", emit);
  }
  // Another tab of this app changed a choice.
  window.addEventListener("storage", (event) => {
    if (event.key === sizeKey) applyTextSize();
    if (event.key?.startsWith("rezero.") === true) emit();
  });
}

/** The level the person chose (the radio group shows this one). */
export function useMotionLevel(): MotionLevel {
  return useSyncExternalStore(subscribe, getMotionLevel, () => "full");
}

/** The level that applies, after the device's reduce-motion setting. */
export function useEffectiveMotion(): MotionLevel {
  return useSyncExternalStore(subscribe, getEffectiveMotion, () => "full");
}

export function useInstalledPreview(): boolean {
  return useSyncExternalStore(subscribe, getInstalledPreview, () => false);
}

export const useTextSize = () => useSyncExternalStore(subscribe, getTextSize);
export const useStartPage = () => useSyncExternalStore(subscribe, getStartPage);
export const useNews = () => useSyncExternalStore(subscribe, hasNews);
