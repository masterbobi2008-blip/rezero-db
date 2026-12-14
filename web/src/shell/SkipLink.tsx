/** Puts the keyboard's focus on the page's main part (and the screen reader's with it). */
export function focusMain(scroll: boolean): void {
  document.getElementById("main")?.focus({ preventScroll: !scroll });
}

/**
 * "Skip to main content" (NAV-10, WCAG 2.4.1): the first thing Tab reaches, out
 * of sight until it has focus.
 */
export function SkipLink() {
  return (
    <a
      href="#main"
      onClick={(event) => {
        event.preventDefault(); // the router would take a hash for a page change
        focusMain(true);
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:top-[calc(0.5rem+env(safe-area-inset-top,0px))] focus:left-[max(0.5rem,env(safe-area-inset-left,0px))] focus:z-50 focus:flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-edge focus:bg-raised focus:px-4 focus:text-body focus:text-text focus:outline-3 focus:outline-offset-2 focus:outline-focus"
    >
      Skip to main content
    </a>
  );
}
