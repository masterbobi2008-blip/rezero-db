import { Link, useRouterState } from "@tanstack/react-router";
import { Suspense, useRef } from "react";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";
import { SectionMenu, useSectionMenu } from "./doors";
import { door, isDoor, menuSections, sectionIndex, sections, type Door } from "./sections";

const look =
  "flex min-h-11 items-center rounded-xl px-3 text-body text-text-2 underline-offset-8 outline-none hover:text-text focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus data-current:font-medium data-current:text-text data-current:underline data-current:decoration-2 data-current:decoration-action-edge";

/**
 * The four sections in a row, in the top bar on a laptop or a wide window. Reading and Explore are
 * buttons that open a menu of their pages (phase 52.1); Home and Side content are links.
 */
export function SectionNav() {
  // A page can belong to a section without living under its address (the Daily Log is Reading's).
  const here = sectionIndex(useRouterState({ select: (s) => s.location.pathname }));
  const { open, toggle, close } = useSectionMenu();
  const pressed = useRef<HTMLElement | null>(null);
  return (
    <nav aria-label="Main">
      <ul className="flex items-center gap-1">
        {menuSections.map((section) => {
          const current = sections.indexOf(section) === here;
          return (
            <li key={section.key}>
              {isDoor(section) ? (
                <DoorButton
                  section={section}
                  current={current}
                  open={open === section.key}
                  onPress={(el) => {
                    pressed.current = el;
                    toggle(section.key);
                  }}
                />
              ) : (
                <Link
                  to={section.to}
                  data-current={current ? "" : undefined}
                  aria-current={current ? "page" : undefined}
                  className={look}
                >
                  {section.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {open !== null && (
        <Suspense fallback={null}>
          <SectionMenu section={door(open)} triggerRef={pressed} kind="drop" onClose={close} />
        </Suspense>
      )}
    </nav>
  );
}

function DoorButton({
  section,
  current,
  open,
  onPress,
}: {
  section: Door;
  current: boolean;
  open: boolean;
  onPress: (el: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      data-door=""
      aria-expanded={open}
      data-current={current ? "" : undefined}
      className={cx(look, "gap-[5px]", open && "text-text")}
      onClick={(e) => {
        onPress(e.currentTarget);
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" || open) return;
        e.preventDefault();
        onPress(e.currentTarget);
      }}
    >
      {section.label}
      {current && <span className="sr-only">, current section</span>}
      <Icon
        name="chevron-down"
        size={16}
        className={cx(
          "motion-safe:transition-[rotate] motion-safe:duration-(--dur-hover)",
          open && "rotate-180",
        )}
      />
    </button>
  );
}
