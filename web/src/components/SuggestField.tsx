import { useState } from "react";
import { Autocomplete } from "react-aria-components/Autocomplete";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";
import { formatWhole } from "../format/format";
import { SearchField } from "./SearchField";
import type { SelectOption } from "./Select";

export interface SuggestFieldProps {
  label: string;
  /** The label stays for screen readers only (the group around it already says it). */
  hideLabel?: boolean;
  placeholder?: string;
  /** What can still be picked. */
  options: readonly (SelectOption & {
    /** Other names that find it too. */
    also?: readonly string[];
  })[];
  onPick: (id: string) => void;
  /** What is typed so far, also when picking one empties the box. */
  onText?: (text: string) => void;
  autoFocus?: boolean;
  /** Said when nothing matches what is typed. */
  emptyText: string;
}

/** Case and apostrophes don't matter when typing a name. */
const plain = (text: string) => text.toLowerCase().replace(/['’‘ʼ]/g, "");

/** How many matches are listed: few enough that the list never scrolls inside the page. */
const shown = 6;

/**
 * A box you type in to find one of many: the matches are listed under it (in the page, not in a
 * pop-up, so nothing else is covered or hidden), the arrows and Enter work from the box, and
 * picking one hands it over and empties the box. What is already picked is shown by the caller.
 */
export function SuggestField({
  label,
  hideLabel = false,
  placeholder,
  options,
  onPick,
  onText,
  autoFocus,
  emptyText,
}: SuggestFieldProps) {
  const [text, setText] = useState("");
  const type = (next: string) => {
    setText(next);
    onText?.(next);
  };
  const typed = plain(text.trim());
  const found = options.filter((o) =>
    [o.label, ...(o.also ?? [])].some((name) => plain(name).includes(typed)),
  );
  return (
    <div
      className="flex w-full flex-col gap-1"
      // A short sheet (200% zoom) can leave the box scrolled out of sight when Tab comes back to it
      // (WCAG 2.4.11), so it asks to be shown.
      onFocus={(event) => {
        const box = event.target;
        if (!(box instanceof HTMLInputElement)) return;
        // A frame later: a focus "without scrolling" puts the scroll back right after the event.
        requestAnimationFrame(() => {
          box.scrollIntoView({ block: "nearest" });
        });
      }}
    >
      <Autocomplete inputValue={text} onInputChange={type}>
        <SearchField
          label={label}
          hideLabel={hideLabel}
          placeholder={placeholder}
          value={text}
          onChange={type}
          autoFocus={autoFocus}
        />
        {text.trim() !== "" && (
          <ListBox<SelectOption>
            aria-label={`${label} suggestions`}
            items={found.slice(0, shown)}
            onAction={(key) => {
              if (typeof key !== "string") return;
              type("");
              onPick(key);
            }}
            renderEmptyState={() => <div className="px-3 py-2 text-muted">{emptyText}</div>}
            className="rounded-xl border border-edge bg-raised p-1 outline-none"
          >
            {(option) => (
              <ListBoxItem
                textValue={option.label}
                className="flex min-h-11 cursor-default items-center rounded-lg px-3 text-body text-text outline-none data-focused:bg-ground data-hovered:bg-ground data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-focus"
              >
                {option.label}
              </ListBoxItem>
            )}
          </ListBox>
        )}
        {typed !== "" && found.length > shown && (
          <p className="px-3 text-muted">{formatWhole(found.length - shown)} more: keep typing</p>
        )}
      </Autocomplete>
    </div>
  );
}
