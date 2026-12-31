import { Link, useRouterState } from "@tanstack/react-router";
import { Suspense, useRef, useState } from "react";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";
import { LogButton } from "./LogButton";
import { SectionMenu, useSectionMenu } from "./doors";
import { Dot, useMark } from "./mark";
import { door, isDoor, sectionIndex, sections } from "./sections";

const look =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-label leading-tight text-text-2 outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus data-lit:font-medium data-lit:text-text data-lit:[&>svg]:text-action-ink";

/**
 * The installed app's bottom bar (D10 G4): Home, Reading, Log in the middle (round
 * and raised), Side content, Explore. It leaves the phone's gesture bar clear
 * (`env(safe-area-inset-bottom)`) and the cut-out at either side in landscape (phase 20).
 * Reading, Side content and Explore open a sheet of their pages that stands on the bar (phase
 * 52.1; Side content since 78); the bar
 * stays bright and goes on working, so the other section swaps the sheet. While one is open its
 * button is lit and the current section is plain.
 */
export default function BottomBar() {
  const here = sectionIndex(useRouterState({ select: (s) => s.location.pathname }));
  const mark = useMark();
  const { open, toggle, close } = useSectionMenu();
  const bar = useRef<HTMLElement>(null);
  const pressed = useRef<HTMLElement | null>(null);
  // The bar's own height (it grows with the gesture bar and with a second line of words).
  const [above, setAbove] = useState(0);
  return (
    <>
      <nav
        ref={bar}
        aria-label="Sections"
        className="shell-bottom fixed inset-x-0 bottom-0 z-42 border-t border-line bg-ground pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5 items-end px-2">
          {sections.map((section) => {
            const current = sections.indexOf(section) === here;
            const lit = open === null ? current : open === section.key;
            if (section.key === "log") {
              return (
                <li key={section.key} className="flex justify-center">
                  <LogButton placement="bar" />
                </li>
              );
            }
            const inside = (
              <>
                <Icon name={section.icon} />
                <span>{section.label}</span>
                {/* Settings is in here, and most pages of the installed app have no gear. */}
                {section.key === "explore" && mark?.red === true && (
                  <Dot red words={`Settings: ${mark.words}`} />
                )}
              </>
            );
            return (
              <li key={section.key}>
                {isDoor(section) ? (
                  <button
                    type="button"
                    data-door=""
                    aria-expanded={open === section.key}
                    data-lit={lit ? "" : undefined}
                    className={cx(look, "relative cursor-pointer")}
                    onClick={(e) => {
                      pressed.current = e.currentTarget;
                      setAbove(bar.current?.offsetHeight ?? 0);
                      toggle(section.key);
                    }}
                  >
                    {inside}
                    {current && <span className="sr-only">current section</span>}
                  </button>
                ) : (
                  <Link
                    to={section.to}
                    data-lit={lit ? "" : undefined}
                    aria-current={current ? "page" : undefined}
                    className={look}
                  >
                    {inside}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      {open !== null && (
        <Suspense fallback={null}>
          <SectionMenu
            section={door(open)}
            triggerRef={pressed}
            kind="sheet"
            above={above}
            onClose={close}
          />
        </Suspense>
      )}
    </>
  );
}
