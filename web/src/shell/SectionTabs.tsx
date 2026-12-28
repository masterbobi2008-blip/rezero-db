import { Link, useRouterState } from "@tanstack/react-router";
import { getEffectiveMotion } from "./prefs";
import { door, isBuilt, type Door } from "./sections";
import "./section-tabs.css";

/**
 * The sister pages of a section, on the painting above the page's title (phase 52.1, Bobi's picks
 * in docs/design/section-pages-picks.md): a navigation of links, not an ARIA tab list. It needs no
 * data, so it is the same in every state of a page. It stands first in the page's column and
 * scrolls away with it.
 */
export function SectionTabs({ section }: { section: Door["key"] }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { label, pages } = door(section);
  return (
    <nav aria-label={label} className="section-tabs">
      <ul>
        {pages.filter(isBuilt).map((page) => {
          const current = pathname === page.to;
          return (
            <li key={page.key}>
              <Link
                to={page.to}
                aria-current={current ? "page" : undefined}
                onClick={(e) => {
                  // The page he is on: only back to its top.
                  if (!current || e.ctrlKey || e.metaKey || e.shiftKey) return;
                  e.preventDefault();
                  const full = getEffectiveMotion() === "full";
                  window.scrollTo({ top: 0, behavior: full ? "smooth" : "auto" });
                }}
              >
                {"short" in page ? (
                  <>
                    <span className="section-tab-long">{page.label}</span>
                    <span className="section-tab-short">{page.short}</span>
                  </>
                ) : (
                  page.label
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
