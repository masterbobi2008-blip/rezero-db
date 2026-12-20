import { Link, useRouterState } from "@tanstack/react-router";
import { Icon } from "../components/icons";
import { LogButton } from "./LogButton";
import { sectionIndex, sections } from "./sections";

/**
 * The installed app's bottom bar (D10 G4): Home, Reading, Log in the middle (round
 * and raised), Side content, Explore. It leaves the phone's gesture bar clear
 * (`env(safe-area-inset-bottom)`) and the cut-out at either side in landscape (phase 20).
 */
export function BottomBar() {
  const here = sectionIndex(useRouterState({ select: (s) => s.location.pathname }));
  return (
    <nav
      aria-label="Sections"
      className="shell-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ground pr-[env(safe-area-inset-right,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5 items-end px-2">
        {sections.map((section) =>
          section.key === "log" ? (
            <li key={section.key} className="flex justify-center">
              <LogButton placement="bar" />
            </li>
          ) : (
            <li key={section.key}>
              <Link
                to={section.to}
                activeOptions={{ exact: section.to === "/" }}
                data-current={sections.indexOf(section) === here ? "" : undefined}
                aria-current={sections.indexOf(section) === here ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-label leading-tight text-text-2 outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus data-[status=active]:font-medium data-[status=active]:text-text data-current:font-medium data-current:text-text"
              >
                <Icon name={section.icon} />
                <span>{section.label}</span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
