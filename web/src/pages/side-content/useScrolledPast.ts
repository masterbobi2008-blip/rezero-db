import { useEffect, useState } from "react";

/**
 * Whether an element (the list's tools, a story's title buttons) has scrolled under the top bar:
 * the slim bar then shows. The element's `scroll-margin-top` says where the bar ends.
 */
export function useScrolledPast(el: HTMLElement | null): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (el === null) return;
    const look = () => {
      // The top bar's height, or the camera cut-out's in the installed app.
      const top = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      setPast(window.scrollY > 0 && el.getBoundingClientRect().bottom < top);
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, [el]);
  return past;
}
