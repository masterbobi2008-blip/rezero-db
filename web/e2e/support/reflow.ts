// The reflow and focus checks (phase 30, A11Y-5, WCAG 1.4.10 and 2.4.11): at 320 px wide and at a
// laptop window at 200 % zoom (640 x 400 CSS px), a page must not scroll sideways, lose text to a
// clipped box, or hide the control that has the keyboard's focus under a sticky bar or the Log
// button. A box may scroll INSIDE itself (a table, the calendar): 1.4.10 allows that.
import type { Page } from "@playwright/test";

/** Sideways scroll and clipped text on the page now (empty when it reflows). */
export async function findReflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    const width = root.clientWidth;
    const name = (el: Element): string => {
      const cls =
        typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2) : [];
      return (
        el.tagName.toLowerCase() +
        (el.id !== "" ? `#${el.id}` : "") +
        cls.map((c) => `.${c}`).join("")
      );
    };
    // A box that scrolls or clips on its own holds what is inside it: the page doesn't scroll for it.
    const contained = (el: Element): boolean => {
      for (let p = el.parentElement; p !== null && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== "visible") return true;
      }
      return false;
    };

    if (root.scrollWidth > width + 1) {
      const wide: string[] = [];
      for (const el of document.body.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || contained(el)) continue;
        if (getComputedStyle(el).position === "fixed") continue;
        if (r.right > width + 1 || r.left < -1) wide.push(name(el));
      }
      problems.push(
        `scrolls sideways (${String(root.scrollWidth)} px in ${String(width)} px): ${wide.slice(0, 4).join(", ")}`,
      );
    }

    // Text lost to a box that clips it: a box that hides its overflow, with a piece of TEXT whose own
    // clipping box it is lying partly outside of. (A page that clips a wide painted scene is no loss.
    // A box that ends its text with an ellipsis shortens it on purpose and is left to the type checks.)
    const hides = (v: string) => v === "hidden" || v === "clip";
    const clipper = (node: Node): Element | null => {
      for (let p = node.parentElement; p !== null; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX !== "visible" || cs.overflowY !== "visible") return p;
      }
      return null;
    };
    const clipped = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if ((node.textContent ?? "").trim() === "") continue;
      const owner = node.parentElement;
      const box = clipper(node);
      if (owner === null || box === null || box === document.documentElement) continue;
      const cs = getComputedStyle(box);
      if (box.clientWidth <= 1 || box.clientHeight <= 1) continue; // screen-reader-only text is 1 px
      if (getComputedStyle(owner).textOverflow === "ellipsis") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const edge = box.getBoundingClientRect();
      for (const r of range.getClientRects()) {
        if (r.width === 0 || r.height === 0) continue;
        const sideways =
          hides(cs.overflowX) && (r.right > edge.right + 1 || r.left < edge.left - 1);
        const downwards =
          hides(cs.overflowY) && (r.bottom > edge.bottom + 1 || r.top < edge.top - 1);
        if (sideways || downwards) {
          clipped.add(name(box));
          break;
        }
      }
    }
    if (clipped.size > 0) problems.push(`text clipped in: ${[...clipped].slice(0, 4).join(", ")}`);
    return problems;
  });
}

/** One stop of the keyboard's focus. */
interface Stop {
  id: string;
  problem: string | null;
}

/**
 * Presses Tab through the page (at most `limit` stops) and reports every focused control that is
 * off the screen, covered by something else (a sticky bar, the Log button, a bar's shadow) or shows
 * no sign of focus at all (A11Y-2, WCAG 2.4.7 and 2.4.11). Starts from the top of the page.
 */
export async function walkFocus(page: Page, limit = 60): Promise<string[]> {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    // An open menu or window locks the page's scrolling and keeps the focus: nobody can reach the
    // top then, and a menu beside a button further down would be judged where it can never stand.
    if (getComputedStyle(document.documentElement).overflowY !== "hidden") window.scrollTo(0, 0);
  });
  const problems: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate((index): Stop | null => {
      const el = document.activeElement;
      if (el === null || el === document.body || el === document.documentElement) return null;
      const tag = el.tagName.toLowerCase();
      const label = (el.getAttribute("aria-label") ?? el.textContent)
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 30);
      const id = `${tag} “${label}” (stop ${String(index + 1)})`;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (rect.width === 0 || rect.height === 0) return { id, problem: "has no size" };
      const left = Math.max(rect.left, 0);
      const right = Math.min(rect.right, vw);
      const top = Math.max(rect.top, 0);
      const bottom = Math.min(rect.bottom, vh);
      if (right <= left || bottom <= top) return { id, problem: "is off the screen" };
      // What is on top at the middle of the part that shows? It must be the control or part of it.
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      const wrapper = el.closest("label");
      if (
        hit !== null &&
        !el.contains(hit) &&
        !hit.contains(el) &&
        !(wrapper?.contains(hit) ?? false)
      ) {
        const named = hit.classList.item(0);
        const cover = named === null ? "" : `.${named}`;
        return {
          id,
          problem: `is covered by ${hit.tagName.toLowerCase()}${cover}`,
        };
      }
      // A sign of focus: an outline or a shadow on the control, or on the box right around it.
      const rings = (node: Element): boolean => {
        const cs = getComputedStyle(node);
        return (
          (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none"
        );
      };
      let ring = false;
      for (
        let n: Element | null = el, up = 0;
        n !== null && up < 3 && !ring;
        n = n.parentElement, up++
      ) {
        ring = rings(n);
      }
      if (!ring) return { id, problem: "shows no sign of focus (no outline or shadow)" };
      return { id, problem: null };
    }, i);
    if (stop === null) break;
    if (seen.has(stop.id)) break;
    seen.add(stop.id);
    if (stop.problem !== null) problems.push(`${stop.id} ${stop.problem}`);
  }
  return problems;
}
