import { Link, useRouterState } from "@tanstack/react-router";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { Popover } from "react-aria-components/Popover";
import { createPortal } from "react-dom";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";
import { useMark } from "./mark";
import { isBuilt, type Door, type SectionPage } from "./sections";
import "./section-menu.css";

/** A button that opens a menu carries this, so pressing it never counts as pressing outside. */
export const doorMark = "data-door";

/** Pulled down further than this, the sheet closes; less, and it springs back. */
const farEnough = 60;

export interface SectionMenuProps {
  section: Door;
  /** The button that opened it: it gets the focus back. */
  triggerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /**
   * `drop`: under its button in the top bar (a laptop, a tablet).
   * `sheet`: over the foot of the screen, `above` px from it (the bottom bar's own height).
   */
  kind: "drop" | "sheet";
  above?: number;
}

/**
 * The pages of a section, behind its button (phase 52.1, Bobi's picks in
 * docs/design/section-pages-picks.md): a small menu under the button, or a sheet that stands on
 * the phone's bottom bar, which goes on working. The lines are links in a list; the arrow keys
 * move along them, Tab leaves, Escape closes and gives the focus back to the button. React Aria's
 * pop-up does the focus and the closing. (Loaded on its own, just after the page: `doors.ts`.)
 */
export default function SectionMenu({
  section,
  triggerRef,
  onClose,
  kind,
  above = 0,
}: SectionMenuProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const list = useRef<HTMLUListElement>(null);
  const sheet = kind === "sheet";
  // The installed app has no gear on most pages (its top bar is gone there), so Explore's sheet
  // ends with the way to Settings (phase 68).
  const settings = sheet && above > 0 && section.key === "explore";
  const mark = useMark();

  // Pressing anywhere else closes it. The scrim closes on the click instead, so the press that
  // closed the sheet can't land on what was behind it.
  useEffect(() => {
    const outside = (e: globalThis.PointerEvent) => {
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest(`[${doorMark}], .sm-menu, .sm-scrim`) == null) onClose();
    };
    // Escape inside the menu is React Aria's; here it is for the button that has the focus.
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose]);

  // Behind the sheet's scrim nothing can be reached; the bottom bar stays as it is.
  useLayoutEffect(() => {
    if (!sheet) return;
    const behind = document.querySelectorAll<HTMLElement>("#main, .shell-top, .shell-log");
    for (const el of behind) el.inert = true;
    return () => {
      for (const el of behind) el.inert = false;
    };
  }, [sheet]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const links = [...(list.current?.querySelectorAll<HTMLElement>("a") ?? [])];
    const here = links.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: links[here + 1] ?? links[0],
      ArrowUp: links[here - 1] ?? links.at(-1),
      Home: links[0],
      End: links.at(-1),
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    to.focus();
  };

  // The first line takes the focus as the menu opens (never scrolling the page behind).
  useEffect(() => {
    list.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  }, [section.key]);

  const pull = usePull(sheet, onClose);

  return (
    <>
      {/* Out of the top bar: its blur would keep a fixed box inside itself. */}
      {sheet &&
        createPortal(
          <div
            className="sm-scrim"
            style={{ bottom: above }}
            data-testid="menu-scrim"
            onClick={onClose}
          />,
          document.body,
        )}
      <Popover
        // A new section is a new menu: it opens at its first line.
        key={section.key}
        isOpen
        isNonModal
        triggerRef={triggerRef}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        shouldCloseOnInteractOutside={(el) => el.closest(`[${doorMark}]`) === null}
        placement="bottom start"
        offset={11}
        crossOffset={-4}
        containerPadding={32}
        className={cx("sm-menu", sheet ? "sm-sheet" : "sm-drop")}
        data-foot={sheet && above === 0 ? "" : undefined}
        data-pulled={pull.by > 0 ? "" : undefined}
        style={
          {
            zIndex: undefined,
            "--sm-above": `${String(above)}px`,
            translate: pull.by === 0 ? undefined : `0 ${String(pull.by)}px`,
          } as CSSProperties
        }
      >
        <div {...pull.on} onKeyDown={onKeyDown}>
          {sheet && <div className="sm-handle" data-testid="menu-handle" />}
          <ul ref={list} aria-label={section.label}>
            {(section.pages as readonly SectionPage[]).map((page) => (
              <li key={page.key}>
                {isBuilt(page) ? (
                  <Link
                    to={page.to}
                    draggable={false}
                    aria-current={pathname === page.to ? "page" : undefined}
                    className="sm-line"
                    onClick={onClose}
                  >
                    <Icon name={page.icon} size={22} />
                    <span className="sm-name">{page.label}</span>
                    {pathname === page.to && <Icon name="check" className="sm-tick" />}
                  </Link>
                ) : (
                  <span className="sm-line sm-later">
                    <Icon name={page.icon} size={22} />
                    <span className="sm-name">{page.label}</span>
                    <span className="sm-note">Comes later</span>
                  </span>
                )}
              </li>
            ))}
            {settings && (
              <li>
                <Link
                  to="/settings"
                  draggable={false}
                  aria-describedby={mark && "sm-news"}
                  aria-current={pathname.startsWith("/settings") ? "page" : undefined}
                  className="sm-line"
                  onClick={onClose}
                >
                  <Icon name="settings" size={22} />
                  <span className="sm-name">Settings</span>
                  {mark && (
                    <span className={cx("sm-news", mark.red && "sm-red")}>
                      <i aria-hidden="true" />
                      <span id="sm-news" className="sr-only">
                        {mark.words}
                      </span>
                    </span>
                  )}
                </Link>
              </li>
            )}
          </ul>
        </div>
      </Popover>
    </>
  );
}

/** Pulling the sheet down closes it; a short pull springs back. A pull never presses a line. */
function usePull(on: boolean, onClose: () => void) {
  const [by, setBy] = useState(0);
  const from = useRef<number | null>(null);
  const pulled = useRef(false);
  if (!on) return { by: 0, on: {} };
  const done = () => {
    from.current = null;
    setBy(0);
  };
  return {
    by,
    on: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        from.current = e.clientY;
        pulled.current = false;
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (from.current === null) return;
        const down = Math.max(0, e.clientY - from.current);
        if (down > 6 && !pulled.current) {
          pulled.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        if (pulled.current) setBy(down);
      },
      onPointerUp: () => {
        if (by > farEnough) onClose();
        done();
      },
      onPointerCancel: done,
      onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
        if (!pulled.current) return;
        pulled.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}
