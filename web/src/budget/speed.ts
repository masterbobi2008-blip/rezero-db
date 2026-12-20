// The speed budget (phase 29, PERF-5: "Home usable within 2 s on mobile data"). Plain functions
// over the build's manifest and the files' compressed sizes; `scripts/speed-budget.ts` reads
// `dist/` and uses them, and the tests run them on made-up numbers. Never part of the app.

/** One entry of Vite's `dist/.vite/manifest.json`. */
export interface ManifestEntry {
  file: string;
  css?: string[];
  imports?: string[];
  dynamicImports?: string[];
}

export type Manifest = Record<string, ManifestEntry>;

/**
 * Every file a manifest entry needs at once: its own, its CSS, and (recursively) what it
 * imports, in the order met. Dynamic imports are not followed: they load later.
 */
export function filesNeededBy(manifest: Manifest, key: string): string[] {
  const files: string[] = [];
  const seen = new Set<string>();
  const visit = (k: string): void => {
    if (seen.has(k)) return;
    seen.add(k);
    const entry = manifest[k];
    if (entry === undefined) throw new Error(`the manifest has no entry "${k}"`);
    for (const imported of entry.imports ?? []) visit(imported);
    for (const f of [entry.file, ...(entry.css ?? [])]) if (!files.includes(f)) files.push(f);
  };
  visit(key);
  return files;
}

/** The first manifest key containing `part` (a route's chunk is named after its source file). */
export function findKey(manifest: Manifest, part: string): string {
  const key = Object.keys(manifest).find((k) => k.includes(part));
  if (key === undefined) throw new Error(`the manifest has no entry for "${part}"`);
  return key;
}

/** What each step of opening Home carries, in compressed bytes. */
export interface Parts {
  /** The page itself (index.html). */
  document: number;
  /** The app's entry script and styles, and what they import at once. */
  app: number;
  /** Home's own chunk and styles, and what only it imports. */
  page: number;
  /** The default scene's painting. */
  scene: number;
}

/**
 * Lighthouse's mobile network model: 1.6 Mbit/s down (200 KB a second) and 150 ms for each
 * round trip. A phone on a good connection is faster; the budget is the safe side of it.
 */
export const network = { bytesPerSecond: 200_000, roundTripMs: 150 } as const;

const transfer = (bytes: number): number =>
  network.roundTripMs + (bytes / network.bytesPerSecond) * 1000;

export interface Estimate {
  /** The steps in the order they happen, in milliseconds (a step that overlaps another says so). */
  steps: { name: string; ms: number }[];
  /** Until Home's words and numbers are drawn. */
  totalMs: number;
}

/**
 * How long Home takes to be usable on the network above, step by step:
 * 1. the page; 2. the app's script and styles; 3. Home's own chunk, while the session is
 * checked (they overlap: the longer one counts); 4. Home's view, while the scene's painting
 * comes (they overlap). `apiMs` is the API's own time for one answer. The phone's own work
 * (parsing, drawing) is not in the sum; the sizes are limited too, which keeps it down.
 */
export function estimate(parts: Parts, apiMs: number): Estimate {
  const document = transfer(parts.document);
  const app = transfer(parts.app);
  const page = transfer(parts.page);
  const session = network.roundTripMs + apiMs;
  const view = network.roundTripMs + apiMs;
  const scene = transfer(parts.scene);
  const steps = [
    { name: "the page", ms: document },
    { name: "the app's script and styles", ms: app },
    { name: "Home's chunk, and the session check (together)", ms: Math.max(page, session) },
    { name: "Home's view, and the scene's painting (together)", ms: Math.max(view, scene) },
  ];
  return { steps, totalMs: steps.reduce((sum, s) => sum + s.ms, 0) };
}

/**
 * The limits, set from this phase's measured sizes with about 10% room (20 Dec 2026, phase 29:
 * the app 148.9 KB, Home 23.4 KB, the scene 4.3 KB, the fonts 106.1 KB, usable after 1.95 s).
 * The time is the binding one: it is Bobi's 2 s. A change that passes a limit needs a reason in
 * the phase's notes and a new number here.
 */
export const limits = {
  /** Brotli bytes. */
  appBytes: 164_000,
  pageBytes: 26_000,
  sceneBytes: 5_000,
  /** Home's five latin font files (woff2, already compressed); they swap in, so they are not in the sum. */
  fontBytes: 117_000,
  /** Until Home is usable, on the network above. */
  totalMs: 2000,
  /** The API's own time for `GET /views/home`, median of twenty (CI's contract job). */
  apiMs: 300,
} as const;
