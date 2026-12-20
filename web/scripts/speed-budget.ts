// `npm run budget` (phase 29, PERF-5): after a build, finds what Home loads before it is usable,
// compresses each file the way the CDN does (brotli), and fails when a limit in
// src/budget/speed.ts is passed. Node runs this file as it is (it strips the types).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
import {
  estimate,
  filesNeededBy,
  findKey,
  limits,
  type Manifest,
  type Parts,
} from "../src/budget/speed.ts";

const dist = new URL("../dist/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", dist), "utf8")) as Manifest;

const compressed = new Map<string, number>();
function brotli(file: string): number {
  const known = compressed.get(file);
  if (known !== undefined) return known;
  const bytes = readFileSync(new URL(file, dist));
  const size = brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
  }).length;
  compressed.set(file, size);
  return size;
}
const sum = (files: string[]) => files.reduce((total, f) => total + brotli(f), 0);

// What is needed at each step, without counting a file twice.
const app = filesNeededBy(manifest, "index.html");
const page = filesNeededBy(manifest, findKey(manifest, "src/routes/index.tsx")).filter(
  (f) => !app.includes(f),
);
const scene = filesNeededBy(manifest, findKey(manifest, "paintings/SummerEvening")).filter(
  (f) => !app.includes(f) && !page.includes(f),
);
const parts: Parts = {
  document: brotli("index.html"),
  app: sum(app),
  page: sum(page),
  scene: sum(scene),
};

// The fonts Home draws with (latin only; the latin-ext files wait for a letter that needs them).
const fonts = readdirSync(new URL("assets/", dist)).filter(
  (f) => f.endsWith(".woff2") && f.includes("-latin-") && !f.includes("latin-ext"),
);
const fontBytes = fonts.reduce(
  (total, f) => total + statSync(new URL(`assets/${f}`, dist)).size,
  0,
);

// Intl writes the numbers: the web app does not round by hand (D7 R2).
const one = new Intl.NumberFormat("en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const kb = (n: number) => `${one.format(n / 1000)} KB`;
const result = estimate(parts, limits.apiMs);
console.log(
  "Home's speed budget (compressed with brotli; the network is 1.6 Mbit/s and 150 ms a trip)",
);
console.log(`  the page ........ ${kb(parts.document)}`);
console.log(`  the app ......... ${kb(parts.app)}   (limit ${kb(limits.appBytes)})`);
console.log(`  Home's chunk .... ${kb(parts.page)}   (limit ${kb(limits.pageBytes)})`);
console.log(`  the scene ....... ${kb(parts.scene)}   (limit ${kb(limits.sceneBytes)})`);
console.log(
  `  the fonts ....... ${kb(fontBytes)}   (limit ${kb(limits.fontBytes)}; they swap in, not in the sum)`,
);
for (const step of result.steps) console.log(`  ${step.name}: ${whole.format(step.ms)} ms`);
console.log(
  `  usable after about ${whole.format(result.totalMs)} ms, with the API at ${String(limits.apiMs)} ms (limit ${String(limits.totalMs)} ms)`,
);

const over: string[] = [];
if (parts.app > limits.appBytes) over.push("the app's script and styles");
if (parts.page > limits.pageBytes) over.push("Home's chunk");
if (parts.scene > limits.sceneBytes) over.push("the scene");
if (fontBytes > limits.fontBytes) over.push("the fonts");
if (result.totalMs > limits.totalMs) over.push("the time until Home is usable");
if (over.length > 0) {
  console.log(`OVER THE BUDGET: ${over.join("; ")}`);
  process.exitCode = 1;
}
