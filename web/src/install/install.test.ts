import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultScene, scenes } from "../design/tokens";

// The installable app (phase 20, PHONE-1, LOOK-5): the manifest, the icons it names,
// and the page's head. Files are read from disk, so a missing or wrong one fails here.

const web = `${import.meta.dirname}/../..`;
const publicDir = `${web}/public`;

interface Icon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}
interface Manifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: Icon[];
  shortcuts: { name: string; short_name: string; url: string; icons: Icon[] }[];
}

const manifest = JSON.parse(readFileSync(`${publicDir}/manifest.webmanifest`, "utf8")) as Manifest;
const html = readFileSync(`${web}/index.html`, "utf8");
const vercel = JSON.parse(readFileSync(`${web}/../vercel.json`, "utf8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const grounds = scenes.find((scene) => scene.name === defaultScene);

/** The width and height written in a PNG's header (bytes 16 to 23). */
function pngSize(path: string): string {
  const bytes = readFileSync(path);
  expect(bytes.subarray(1, 4).toString("ascii"), `${path} is a PNG`).toBe("PNG");
  return `${String(bytes.readUInt32BE(16))}x${String(bytes.readUInt32BE(20))}`;
}

describe("the manifest", () => {
  it("makes a standalone app that starts at the front page", () => {
    expect(manifest.name).toBe("Re:Zero DB");
    expect(manifest.short_name).toBe("Re:Zero DB");
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.lang).toBe("en");
    expect(manifest.description.length).toBeGreaterThan(10);
  });

  it("uses the Dark ground of the default scene as its colours (the manifest can't follow the theme)", () => {
    expect(manifest.theme_color).toBe(grounds?.dark.ground);
    expect(manifest.background_color).toBe(grounds?.dark.ground);
  });

  it("names a 192 and a 512 px icon, each for any use and as a maskable one, and every file is that size", () => {
    for (const purpose of ["any", "maskable"]) {
      const sizes = manifest.icons.filter((icon) => icon.purpose === purpose).map((i) => i.sizes);
      expect(sizes.sort(), purpose).toEqual(["192x192", "512x512"]);
    }
    for (const icon of manifest.icons) {
      expect(icon.type).toBe("image/png");
      expect(icon.src.startsWith("/icons/"), icon.src).toBe(true);
      expect(pngSize(`${publicDir}${icon.src}`), icon.src).toBe(icon.sizes);
    }
  });

  it("offers two long-press shortcuts, each with an icon file of the size it says and a page to open", () => {
    expect(manifest.shortcuts.map((s) => [s.name, s.url])).toEqual([
      ["Log reading", "/log"],
      ["Daily Log", "/daily-log"],
    ]);
    for (const shortcut of manifest.shortcuts) {
      expect(shortcut.short_name.length).toBeGreaterThan(0);
      expect(existsSync(`${web}/src/routes${shortcut.url}.tsx`), shortcut.url).toBe(true);
      for (const icon of shortcut.icons) {
        expect(icon.sizes).toBe("96x96");
        expect(pngSize(`${publicDir}${icon.src}`), icon.src).toBe(icon.sizes);
      }
    }
  });

  it("keeps to generic words (nothing from the story)", () => {
    const words = JSON.stringify(manifest);
    expect(words).not.toMatch(/volume|arc|chapter/i);
  });
});

describe("the page's head", () => {
  it("sets the status bar to the Dark or Light ground, whichever the device uses", () => {
    expect(html).toContain(
      `<meta name="theme-color" content="${grounds?.dark.ground ?? "?"}" media="(prefers-color-scheme: dark)" />`,
    );
    expect(html).toContain(
      `<meta name="theme-color" content="${grounds?.light.ground ?? "?"}" media="(prefers-color-scheme: light)" />`,
    );
  });

  it("links the manifest (fetched with the cookie, so protected previews can install) and the icons", () => {
    expect(html).toContain(
      '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />',
    );
    expect(html).toContain('<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" />');
    expect(html).toContain('href="/icons/favicon-32.png" sizes="32x32"');
    expect(html).toContain(
      '<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png" />',
    );
    expect(pngSize(`${publicDir}/icons/favicon-32.png`)).toBe("32x32");
    expect(pngSize(`${publicDir}/icons/apple-touch-icon-180.png`)).toBe("180x180");
    expect(readFileSync(`${publicDir}/icons/favicon.svg`, "utf8")).toContain("<svg");
  });

  it("runs edge to edge, so the safe areas matter (PHONE-3)", () => {
    expect(html).toContain("viewport-fit=cover");
  });
});

describe("the headers", () => {
  const rule = (source: string) => vercel.headers.find((h) => h.source === source)?.headers ?? [];

  it("never lets the browser keep the worker or the manifest for long", () => {
    expect(rule("/sw.js")).toContainEqual({ key: "Cache-Control", value: "no-cache" });
    expect(rule("/manifest.webmanifest")).toContainEqual({
      key: "Cache-Control",
      value: "no-cache",
    });
    expect(rule("/manifest.webmanifest")).toContainEqual({
      key: "Content-Type",
      value: "application/manifest+json",
    });
  });

  it("keeps the page's own-files-only policy: no worker or manifest source beyond the app itself", () => {
    const all = vercel.headers.find((h) => h.source.startsWith("/((?!api/"));
    const csp = all?.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    expect(csp).toContain("default-src 'self'");
    // One address outside the site: where a file is uploaded with its one-use token (phase 38).
    const rest = csp.replace("connect-src 'self' https://vercel.com/api/blob/;", "");
    expect(rest).not.toMatch(/worker-src|manifest-src|connect-src|\*|https?:/);
  });
});
