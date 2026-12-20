import { Link, useRouterState } from "@tanstack/react-router";
import { menuSections, sectionIndex, sections } from "./sections";

/** The four sections in a row, in the top bar on a laptop or a wide window. */
export function SectionNav() {
  // A page can belong to a section without living under its address (the Daily Log is Reading's).
  const here = sectionIndex(useRouterState({ select: (s) => s.location.pathname }));
  return (
    <nav aria-label="Main">
      <ul className="flex items-center gap-1">
        {menuSections.map((section) => (
          <li key={section.key}>
            <Link
              to={section.to}
              activeOptions={{ exact: section.to === "/" }}
              data-current={sections.indexOf(section) === here ? "" : undefined}
              aria-current={sections.indexOf(section) === here ? "page" : undefined}
              className="flex min-h-11 items-center rounded-xl px-3 text-body text-text-2 underline-offset-8 outline-none hover:text-text focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus data-[status=active]:font-medium data-[status=active]:text-text data-[status=active]:underline data-[status=active]:decoration-2 data-[status=active]:decoration-action-edge data-current:font-medium data-current:text-text data-current:underline data-current:decoration-2 data-current:decoration-action-edge"
            >
              {section.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
