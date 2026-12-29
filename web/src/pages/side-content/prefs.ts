import type { ViewKey } from "./filter";

// The device's own choices for this list (phase 31, Bobi's picks): the view (Comfortable,
// Compact or Covers) and "Keep arcs together", kept in this browser only. How close the rows stand
// is the account's row density (phase 68): it comes with the list, and the button changes it there.
// The device holds a density only when the server couldn't be told.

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

export const storedView = (): ViewKey | undefined => viewFrom(read(viewKey));
export const storedTogether = (): boolean => read(togetherKey) !== "0";
export const storeView = (view: ViewKey) => {
  write(viewKey, view);
};
/** The row density was chosen for the account: this device follows it (unless it shows covers). */
export const followAccount = () => {
  if (storedView() !== "covers") write(viewKey, "");
};
export const storeTogether = (together: boolean) => {
  write(togetherKey, together ? "1" : "0");
};
