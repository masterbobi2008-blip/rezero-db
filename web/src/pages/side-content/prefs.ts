import type { ViewKey } from "./filter";

// The device's own choices for this list (phase 31, Bobi's picks): the view (Comfortable,
// Compact or Covers) and "Keep arcs together", kept in this browser only.

const viewKey = "rezero.side.view";
const togetherKey = "rezero.side.together";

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

export function viewFrom(text: unknown): ViewKey | undefined {
  return text === "comfortable" || text === "compact" || text === "covers" ? text : undefined;
}

export const storedView = (): ViewKey => viewFrom(read(viewKey)) ?? "comfortable";
export const storedTogether = (): boolean => read(togetherKey) !== "0";
export const storeView = (view: ViewKey) => {
  write(viewKey, view);
};
export const storeTogether = (together: boolean) => {
  write(togetherKey, together ? "1" : "0");
};
