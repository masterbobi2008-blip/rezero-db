// Covers and spines (phase 45.1): one that failed to load comes back by itself, one that isn't
// there is asked for once, and thirty real spines of different shapes stand whole on the shelf.
// The made-up data has no pictures, so the answer and the pictures are stood in for.
import type { Page } from "@playwright/test";
import { expect, test } from "../support/test.ts";
import { made, volumesView } from "../support/volumes.ts";

const pictures = /\/api\/v1\/media\/files\/[^/]+\/thumb(\?|$)/;
const address = (name: string) => `/api/v1/media/files/${name}/thumb`;

/** A plain made-up picture, `tall` times as tall as it is wide. */
const drawing = (tall: number) => ({
  contentType: "image/svg+xml",
  headers: { "cache-control": "private, no-cache" },
  body: `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="${String(tall * 100)}"><rect width="100%" height="100%" fill="#476"/><rect x="5" y="5" width="90" height="${String(tall * 100 - 10)}" fill="#9cb"/></svg>`,
});

/** The overview with these many volumes finished, each spine's picture named by `name`. */
async function answer(page: Page, finished: number, name: (volume: number) => string) {
  const shelf = made.shelfOf(finished, "next").map((arc) => ({
    ...arc,
    books: arc.books.map((book) =>
      book.state === "finished" ? { ...book, image: address(name(book.number)) } : book,
    ),
  }));
  const arcs = made.sampleVolumes.arcs.map((arc) => ({
    ...arc,
    volumes: arc.volumes.map((row) =>
      row.number === 6 ? { ...row, cover: { shown: true, image: address("cover") } } : row,
    ),
  }));
  await page.route(volumesView, (route) =>
    route.fulfill({ json: { ...made.sampleVolumes, shelf, arcs } }),
  );
}

test("a cover and a spine that failed come back by themselves; one not there is asked for once", async ({
  page,
  guard,
}) => {
  guard.allowOffline(); // the first answers are cut on purpose
  guard.allowConsole(/status of 404/);
  await answer(page, 6, (n) => (n === 2 ? "gone" : `spine-${String(n)}`));
  const asked = new Map<string, number>();
  await page.route(pictures, async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-2) ?? "";
    const times = (asked.get(name) ?? 0) + 1;
    asked.set(name, times);
    if (name === "gone") await route.fulfill({ status: 404, json: {} });
    else if (times <= (name === "spine-6" ? 2 : 1)) await route.abort("connectionreset");
    else await route.fulfill(drawing(name === "cover" ? 1.5 : 12));
  });
  await page.goto("/volumes");
  const spine = (n: number) => page.locator(`[data-volume="${String(n)}"] .vl-spine`);
  for (const n of [1, 2, 6]) await expect(spine(n)).toHaveClass(/vl-spine-made/); // the stand-ins
  await expect(page.locator(".vl-row img")).toHaveCount(1);
  for (const n of [1, 3, 4, 5]) await expect(spine(n)).toHaveAttribute("src", /spine-/);
  await expect(spine(6)).toHaveAttribute("src", /spine-6/, { timeout: 15_000 });
  await expect(spine(2)).toHaveClass(/vl-spine-made/);
  expect(asked.get("gone")).toBe(1);
});

test("thirty spines of different shapes stand whole on the shelf, with their gaps", async ({
  page,
}, info) => {
  await answer(page, 30, (n) => `spine-${String(n)}`);
  // 1:11 to 1:16, and never two alike side by side.
  const tall = (n: number) => 11 + ((n * 7) % 11) / 2;
  await page.route(pictures, (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-2) ?? "";
    return route.fulfill(drawing(name === "cover" ? 1.5 : tall(Number(name.split("-")[1]))));
  });
  await page.goto("/volumes");
  const spines = page.locator("img.vl-spine");
  await expect(spines).toHaveCount(30);
  await expect
    .poll(() => spines.evaluateAll((all) => all.every((i) => (i as HTMLImageElement).complete)))
    .toBe(true);
  const { boxes, plank, room, wide } = await page.locator(".vl-shelf").evaluate((shelf) => {
    const scroller = shelf.querySelector(".vl-scroll");
    return {
      boxes: [...shelf.querySelectorAll<HTMLImageElement>("img.vl-spine")].map((image) => {
        const box = image.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          bottom: box.bottom,
          shape: box.height / box.width,
          own: image.naturalHeight / image.naturalWidth,
        };
      }),
      plank: shelf.querySelector(".vl-plank")?.getBoundingClientRect().top ?? 0,
      room: scroller?.clientWidth ?? 0,
      wide: scroller?.scrollWidth ?? 0,
    };
  });
  for (const [i, box] of boxes.entries()) {
    expect(
      Math.abs(box.shape / box.own - 1),
      `spine ${String(i + 1)} keeps its shape`,
    ).toBeLessThan(0.01);
    expect(Math.abs(box.bottom - plank), `spine ${String(i + 1)} stands`).toBeLessThan(1);
    const next = boxes[i + 1];
    if (next !== undefined) expect(next.left - box.right).toBeGreaterThanOrEqual(1.9);
  }
  if (info.project.name === "phone") {
    expect(wide).toBeGreaterThan(room); // it swipes
    await page.locator('[data-volume="30"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-volume="30"]')).toBeInViewport({ ratio: 1 });
  } else {
    expect(wide).toBeLessThanOrEqual(room); // all of them fit
  }
});

test("a picture this device has is not asked for again, though its address has a new pass", async ({
  page,
}) => {
  let pass = "until=1&pass=first";
  const asked: string[] = [];
  await page.route(pictures, async (route) => {
    asked.push(new URL(route.request().url()).search);
    await route.fulfill({
      ...drawing(1.5),
      headers: { "cache-control": "private, max-age=31536000, immutable" },
    });
  });
  await page.route(volumesView, async (route) => {
    const arcs = made.sampleVolumes.arcs.map((arc) => ({
      ...arc,
      volumes: arc.volumes.map((row) =>
        row.number === 6
          ? { ...row, cover: { shown: true, image: `${address("cover")}?${pass}` } }
          : row,
      ),
    }));
    await route.fulfill({ json: { ...made.sampleVolumes, arcs } });
  });
  const cover = page.locator(".vl-row img");
  const loaded = () =>
    expect
      .poll(() => cover.evaluate((i) => (i as HTMLImageElement).naturalWidth), { timeout: 10_000 })
      .toBeGreaterThan(0);
  await page.goto("/volumes");
  await loaded();
  pass = "until=2&pass=second";
  await page.reload();
  await loaded();
  await expect(cover).toHaveAttribute("src", /pass=first$/);
  expect(asked.every((search) => search === "?until=1&pass=first")).toBe(true);
});
