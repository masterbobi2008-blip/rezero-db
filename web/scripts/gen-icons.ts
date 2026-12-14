// `npm run gen:icons`: draws the app's icons (phase 20, LOOK-5) and writes them to
// public/icons/. Run by hand when the mark changes, then commit the files; a test
// checks that every icon the manifest names exists with the right size. Node runs
// this file as it is (it strips the types), and the PNGs come from headless Edge
// over the DevTools protocol, so nothing is installed. Every colour comes from
// src/design/tokens.ts (Dark theme, the default scene); no hex value is typed here.
//
// The mark is "spirit lights": seven small lights in a ring around a soft cyan
// glow. Plain shapes only: nothing from the story, nothing copied.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultScene, scenes, themes } from "../src/design/tokens.ts";

const dark = themes.dark;
const ground = scenes.find((s) => s.name === defaultScene)?.dark.ground;
if (ground === undefined) throw new Error(`no scene named ${defaultScene}`);
const cyan = dark.action;
const lightCore = dark.onActionDeep;
const deep = dark.actionDeep;

/** The icon's drawing area is 512 by 512; the maskable safe zone is a circle of radius 204.8 around the middle. */
const size = 512;
const mid = size / 2;

/** The seven spirit colours, as lights evenly spread round a ring, the first at the top. */
function lights(ringRadius: number, lightRadius: number): string {
  return dark.spirits
    .map((colour, i) => {
      const angle = (i / dark.spirits.length) * Math.PI * 2 - Math.PI / 2;
      const x = mid + ringRadius * Math.cos(angle);
      const y = mid + ringRadius * Math.sin(angle);
      return `<circle cx="${x}" cy="${y}" r="${lightRadius}" fill="${colour}"/>`;
    })
    .join("");
}

const defs = `<defs><radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${cyan}" stop-opacity="0.55"/><stop offset="0.6" stop-color="${cyan}" stop-opacity="0.14"/><stop offset="1" stop-color="${cyan}" stop-opacity="0"/></radialGradient></defs>`;

/** The full mark: a soft glow, a thin ring, seven lights and a bright core. Everything inside radius 176. */
const fullMark = `<circle cx="${mid}" cy="${mid}" r="150" fill="url(#glow)"/><circle cx="${mid}" cy="${mid}" r="150" fill="none" stroke="${cyan}" stroke-opacity="0.18" stroke-width="4"/>${lights(150, 26)}<circle cx="${mid}" cy="${mid}" r="30" fill="${cyan}"/><circle cx="${mid}" cy="${mid}" r="12" fill="${lightCore}"/>`;

/** The small mark for a tab: bigger lights and no fine lines, so it still reads at 16 to 32 px. */
const smallMark = `<circle cx="${mid}" cy="${mid}" r="170" fill="url(#glow)"/>${lights(158, 46)}<circle cx="${mid}" cy="${mid}" r="52" fill="${cyan}"/>`;

/** One square icon: the ground (rounded for "any", the whole square for maskable) and the mark on it. */
function iconSvg(mark: string, rounded: boolean): string {
  const radius = rounded ? 112 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${defs}<rect width="${size}" height="${size}" rx="${radius}" fill="${ground}"/>${mark}</svg>`;
}

/** A shortcut's icon: a Lucide shape (ISC) in cyan on a deep tile, well inside the safe zone. */
function glyphSvg(paths: string): string {
  const scale = 14; // the glyph is on a 24 grid: 24 x 14 = 336 of 512
  const shift = (size - 24 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${deep}"/><g transform="translate(${shift} ${shift}) scale(${scale})" fill="none" stroke="${cyan}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
}

// "Log reading" (Lucide's notebook-pen, the app's Log icon) and "Daily Log" (calendar-days).
const logGlyph = `<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>`;
const dailyGlyph = `<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01"/><path d="M12 13h.01"/><path d="M16 13h.01"/><path d="M8 17h.01"/><path d="M12 17h.01"/><path d="M16 17h.01"/>`;

interface Output {
  file: string;
  px: number;
  svg: string;
}

const outputs: Output[] = [
  // Tab icon: 32 px. The apple icon is the whole square (iOS rounds it itself).
  { file: "favicon-32.png", px: 32, svg: iconSvg(smallMark, true) },
  { file: "apple-touch-icon-180.png", px: 180, svg: iconSvg(fullMark, false) },
  { file: "icon-192.png", px: 192, svg: iconSvg(fullMark, true) },
  { file: "icon-512.png", px: 512, svg: iconSvg(fullMark, true) },
  { file: "maskable-192.png", px: 192, svg: iconSvg(fullMark, false) },
  { file: "maskable-512.png", px: 512, svg: iconSvg(fullMark, false) },
  { file: "shortcut-log-96.png", px: 96, svg: glyphSvg(logGlyph) },
  { file: "shortcut-daily-log-96.png", px: 96, svg: glyphSvg(dailyGlyph) },
];

const outDir = new URL("../public/icons/", import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL("favicon.svg", outDir), `${iconSvg(smallMark, true)}\n`);

// ---- headless Edge over the DevTools protocol ----
const edge = process.env["EDGE"] ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9333;
const profile = mkdtempSync(join(tmpdir(), "rezero-icons-"));
const browser = spawn(
  edge,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    `--remote-debugging-port=${String(port)}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

interface Target {
  type: string;
  webSocketDebuggerUrl: string;
}

async function pageSocketUrl(): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${String(port)}/json/list`);
      const targets = (await res.json()) as Target[];
      const page = targets.find((t) => t.type === "page");
      if (page !== undefined) return page.webSocketDebuggerUrl;
    } catch {
      // Edge is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Edge did not start (set EDGE to msedge.exe's path)");
}

interface Message {
  id?: number;
  method?: string;
  result?: unknown;
  error?: { message: string };
}

try {
  const ws = new WebSocket(await pageSocketUrl());
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 0;
  const replies = new Map<number, (message: Message) => void>();
  const loaded: (() => void)[] = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as Message;
    if (message.id !== undefined) replies.get(message.id)?.(message);
    if (message.method === "Page.loadEventFired") for (const fn of loaded.splice(0)) fn();
  });

  function send(method: string, params: object = {}): Promise<unknown> {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      replies.set(id, (message) => {
        replies.delete(id);
        if (message.error !== undefined) reject(new Error(`${method}: ${message.error.message}`));
        else resolve(message.result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send("Page.enable");
  // A transparent page, so the rounded corners of an "any" icon stay clear.
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });

  for (const { file, px, svg } of outputs) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: px,
      height: px,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const html = `<!doctype html><html><body style="margin:0;background:transparent"><img width="${String(px)}" height="${String(px)}" style="display:block" src="data:image/svg+xml;utf8,${encodeURIComponent(svg)}"></body></html>`;
    const done = new Promise<void>((resolve) => loaded.push(resolve));
    await send("Page.navigate", {
      url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
    });
    await done;
    const shot = (await send("Page.captureScreenshot", { format: "png" })) as { data: string };
    writeFileSync(new URL(file, outDir), Buffer.from(shot.data, "base64"));
    console.log(`  ${file} (${String(px)} px)`);
  }
  ws.close();
} finally {
  browser.kill();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log("public/icons/ written (favicon.svg and the PNGs).");
