import { useSyncExternalStore } from "react";

// The device's own choices (phase 19, D10 G3 and G4), kept in this browser only:
// nothing here is saved to the account, so the laptop and the phone each keep
// their own until the real Settings page (phase 68) decides otherwise.
//  - the motion level: Full, Reduced or Off (LOOK-4);
//  - "Preview: installed app": shows the installed app's bottom bar in a browser
//    tab, until the installable app (phase 20) makes the real thing.
// The device's own reduce-motion setting always wins: it counts as Off.

export type MotionLevel = "full" | "reduced" | "off";

export const motionLevels: readonly MotionLevel[] = ["full", "reduced", "off"];

const motionKey = "rezero.motion";
const installedKey = "rezero.installed-preview";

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

/** Called once by the entry file, before the first render. */
export function startPrefs(): void {
  applyMotion();
  if (typeof window.matchMedia === "function") {
    window.matchMedia(reduceQuery).addEventListener("change", emit);
  }
  // Another tab of this app changed a choice.
  window.addEventListener("storage", (event) => {
    if (event.key === motionKey || event.key === installedKey) emit();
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
