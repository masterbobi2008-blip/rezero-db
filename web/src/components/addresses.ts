// The pictures this device already has (phase 78, Part 3). A cover's address carries a pass that
// changes every ten minutes, and the browser keeps a picture under its whole address, so the same
// cover would be fetched again under each new one. The address a picture loaded from is remembered
// here and used again: the browser then has it at once, and asks for nothing.
//
// Only a picture the server sent an address for is ever looked up, so one that is hidden again is
// not shown. If the browser has thrown its copy away, the old address still works: its pass is too
// old to count, so the server decides anew.

const key = "rezero.pictures";
/** More than the app has; past it the list starts over. */
const atMost = 600;

let known: Map<string, string> | undefined;

function list(): Map<string, string> {
  if (known === undefined) {
    known = new Map();
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
      if (typeof kept === "object" && kept !== null) {
        for (const [path, pass] of Object.entries(kept)) {
          if (typeof pass === "string") known.set(path, pass);
        }
      }
    } catch {
      // Nothing readable is kept: every picture is fetched once more.
    }
  }
  return known;
}

/** The address to ask for: the one this picture loaded from before, or the one just sent. */
export function knownAddress(src: string | undefined): string | undefined {
  const [path, pass] = src?.split("?") ?? [];
  if (path === undefined || pass === undefined) return src;
  return `${path}?${list().get(path) ?? pass}`;
}

/** Called when a picture has loaded. */
export function rememberAddress(src: string): void {
  const [path, pass] = src.split("?");
  const all = list();
  if (path === undefined || pass === undefined || all.get(path) === pass) return;
  if (all.size >= atMost) all.clear();
  all.set(path, pass);
  try {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(all)));
  } catch {
    // The device keeps nothing: this visit still remembers.
  }
}

/** The passes belong to a session: they go when it ends. */
export function forgetAddresses(): void {
  known = new Map();
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was kept either.
  }
}
