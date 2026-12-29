import { Menu, MenuItem, MenuTrigger } from "react-aria-components/Menu";
import { Popover } from "react-aria-components/Popover";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import type { Sort } from "./address";

// The menus of a page of names (phase 54, picks 9A and 12A): the order, and what tidies up.

const itemClass =
  "nm-menu-item outline-none data-focused:bg-ground data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-focus data-disabled:opacity-50";

export interface DotsItem {
  id: string;
  label: string;
  icon: IconName;
  /** What stands at the end of the row: a number. */
  end?: string;
  /** Offline: it stays where it is, unavailable. */
  off?: boolean;
  /** It takes something away for good. */
  danger?: boolean;
}

export function Dots({
  label,
  items,
  onAction,
  quiet = false,
}: {
  label: string;
  items: readonly DotsItem[];
  onAction: (id: string) => void;
  quiet?: boolean;
}) {
  return (
    <MenuTrigger>
      <Button variant={quiet ? "quiet" : "secondary"} iconOnly aria-label={label}>
        <Icon name="more" />
      </Button>
      <Popover placement="bottom end" offset={6} className="nm-menu">
        <Menu
          aria-label={label}
          className="outline-none"
          onAction={(key) => {
            onAction(String(key));
          }}
        >
          {items.map((item) => (
            <MenuItem
              key={item.id}
              id={item.id}
              textValue={item.label}
              isDisabled={item.off}
              className={cx(itemClass, item.danger && "nm-menu-danger")}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.end !== undefined && <span className="nm-menu-end">{item.end}</span>}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

export function SortMenu({
  sorts,
  sort,
  onSort,
  iconOnly,
}: {
  sorts: readonly Schemas["NameSort"][];
  sort: Sort;
  onSort: (sort: Sort) => void;
  iconOnly: boolean;
}) {
  const label = sorts.find((s) => s.key === sort)?.label ?? "";
  return (
    <MenuTrigger>
      <Button variant="secondary" iconOnly={iconOnly} aria-label={`Sorted by: ${label}`}>
        <Icon name="sort" />
        {!iconOnly && label}
      </Button>
      <Popover placement="bottom end" offset={6} className="nm-menu">
        <Menu
          aria-label="Sort"
          className="outline-none"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[sort]}
          onAction={(key) => {
            const chosen = sorts.find((s) => s.key === key);
            if (chosen !== undefined) onSort(chosen.key);
          }}
        >
          {sorts.map((s) => (
            <MenuItem key={s.key} id={s.key} textValue={s.label} className={itemClass}>
              <span>{s.label}</span>
              {s.key === sort && <Icon name="check" className="nm-menu-end" />}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
