/** How much of what opened must be in sight: enough for its heading and the days under it. */
const enough = 420;

/**
 * If what has just opened lies below the edge of the screen, the page glides down just enough to
 * show it (the quick round, 4). It never glides so far that the picture's own line is gone.
 */
export function glideTo(part: HTMLElement, smooth: boolean): void {
  const phone = window.innerWidth <= 700;
  const box = part.getBoundingClientRect();
  const foot = window.innerHeight - (phone ? 110 : 30);
  const below = box.top + Math.min(box.height, enough) - foot;
  if (below <= 0) return;
  const by = Math.min(below, box.top - (phone ? 250 : 300));
  if (by > 0) window.scrollBy({ top: by, behavior: smooth ? "smooth" : "auto" });
}
