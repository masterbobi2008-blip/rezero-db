import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { Menu, MenuItem, MenuTrigger } from "react-aria-components/Menu";
import { Popover } from "react-aria-components/Popover";
import { Button } from "../components/Button";
import { Icon } from "../components/icons";
import SectionMenu from "./SectionMenu";
import { door, isDoor, menuSections, sectionIndex, sections, type Door } from "./sections";

/**
 * The menu in a browser tab on a phone (D10 G4): a button that opens React Aria's
 * menu of the four sections. Arrow keys move, Enter opens a page, Escape closes
 * it and the focus goes back to the button. An item goes through the router, so a
 * page change is a transition and never a reload. Reading, Side content and Explore open the sheet of their
 * pages at the foot of the screen (phase 52.1). (Loaded only on a phone: the
 * menu and its pop-up are about 40 KB that a laptop never needs.)
 */
export default function MenuButton() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const here = sectionIndex(pathname);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<Door["key"] | null>(null);
  const close = useCallback(() => {
    setOpen(null);
  }, []);
  return (
    <>
      <MenuTrigger>
        <Button ref={button} variant="secondary" aria-label="Menu">
          <Icon name="menu" />
          <span>Menu</span>
        </Button>
        <Popover
          placement="bottom end"
          offset={6}
          className="min-w-52 overflow-auto rounded-xl border border-edge bg-raised p-1 transition-opacity duration-(--dur-hover) data-entering:opacity-0 data-exiting:opacity-0"
        >
          <Menu aria-label="Sections" className="outline-none">
            {menuSections.map((section) => {
              const current = sections.indexOf(section) === here;
              return (
                <MenuItem
                  key={section.key}
                  id={section.key}
                  textValue={section.label}
                  onAction={() => {
                    if (isDoor(section)) setOpen(section.key);
                    else void navigate({ to: section.to });
                  }}
                  className="flex min-h-11 cursor-default items-center gap-3 rounded-lg px-3 text-body text-text outline-none data-focused:bg-ground data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-focus"
                >
                  <Icon name={section.icon} />
                  <span className="flex-1">{section.label}</span>
                  {current && (
                    <>
                      <Icon name="check" />
                      <span className="sr-only">
                        {isDoor(section) ? ", current section" : "(current page)"}
                      </span>
                    </>
                  )}
                  {isDoor(section) && (
                    <>
                      <Icon name="chevron-down" size={16} />
                      <span className="sr-only">, opens a list</span>
                    </>
                  )}
                </MenuItem>
              );
            })}
          </Menu>
        </Popover>
      </MenuTrigger>
      {open !== null && (
        <SectionMenu section={door(open)} triggerRef={button} kind="sheet" onClose={close} />
      )}
    </>
  );
}
