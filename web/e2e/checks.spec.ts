// The checks check themselves (phase 30), as the leak tests have planted leaks (D8): each kind of
// problem is put on a page on purpose and the check must find it. If a check goes quiet by mistake
// (axe not loading, a selector gone), THIS fails, not just a sweep that passes for the wrong reason.
import { findViolations } from "./support/a11y.ts";
import { findReflowProblems, walkFocus } from "./support/reflow.ts";
import { findCanaries } from "./support/spoilers.ts";
import { expect, test } from "./support/test.ts";

test("the hidden-value check finds a marker in every place the app could put one", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  expect(await findCanaries(page)).toEqual([]);

  await page.evaluate(async () => {
    const marker = "CANARY#" + "0";
    document.title = marker;
    document.body.append(Object.assign(document.createElement("p"), { textContent: marker }));
    document.body.setAttribute("data-planted", marker);
    const field = Object.assign(document.createElement("input"), { value: marker });
    document.body.append(field);
    window.localStorage.setItem("planted", marker);
    window.sessionStorage.setItem("planted", marker);
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("planted-leak", 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore("rows", { autoIncrement: true }).add({ marker });
      };
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
      open.onerror = () => {
        reject(open.error ?? new Error("indexedDB.open failed"));
      };
    });
    const cache = await caches.open("planted-leak");
    await cache.put(
      "/planted.json",
      new Response(JSON.stringify({ marker }), { headers: { "content-type": "application/json" } }),
    );
  });
  const places = await findCanaries(page);
  expect(places).toEqual(
    expect.arrayContaining([
      "the tab's title",
      "the visible text",
      "the page's markup (an attribute or hidden text)",
      "a field's value",
      "local storage",
      "session storage",
      "the device's database (planted-leak: rows)",
      "the service worker's cache (a file)",
    ]),
  );
  // The guard fails the test for what it found: this test is the one that knows, so it cleans up first.
  await page.evaluate(async () => {
    document.title = "Sign in";
    document.body.removeAttribute("data-planted");
    window.localStorage.clear();
    window.sessionStorage.clear();
    indexedDB.deleteDatabase("planted-leak");
    await caches.delete("planted-leak");
  });
  await page.reload();
  expect(await findCanaries(page)).toEqual([]);
});

test("the accessibility scan finds a violation put on a page on purpose", async ({
  page,
}, info) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  await page.evaluate(() => {
    // The app's own icon (the page's CSP allows only its own files), with no alternative text.
    const img = document.createElement("img");
    img.src = "/icons/icon-192.png";
    document.querySelector("main")?.append(img);
  });
  await expect(page.locator("main img")).toHaveJSProperty("complete", true);
  const { violations } = await findViolations(page, info.project.name);
  expect(violations.map((v) => v.rule)).toContain("image-alt");
});

test("the reflow check and the focus walk find a wide box, clipped text and a covered control", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in", level: 1 })).toBeVisible();
  // The page's CSP forbids a style attribute in markup, so the planted boxes get their style from the
  // CSS object model (which it allows), the way React does.
  await page.evaluate(() => {
    const main = document.querySelector("main");
    const wide = document.createElement("div");
    wide.id = "planted-wide";
    wide.style.width = "3000px";
    wide.style.height = "10px";
    const clip = document.createElement("div");
    clip.id = "planted-clip";
    clip.style.width = "40px";
    clip.style.overflow = "hidden";
    clip.style.whiteSpace = "nowrap";
    clip.textContent = "A long line of words that cannot fit";
    main?.append(wide, clip);
  });
  const problems = (await findReflowProblems(page)).join(" ");
  expect(problems).toContain("scrolls sideways");
  expect(problems).toContain("text clipped");

  await page.evaluate(() => {
    document.getElementById("planted-wide")?.remove();
    const cover = document.createElement("div");
    cover.id = "planted-cover";
    cover.style.position = "fixed";
    cover.style.inset = "0";
    cover.style.zIndex = "9999";
    cover.style.background = "transparent";
    document.body.append(cover);
  });
  const walk = (await walkFocus(page, 4)).join(" ");
  expect(walk).toContain("is covered by");
});
