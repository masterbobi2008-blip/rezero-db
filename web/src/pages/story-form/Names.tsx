import { useEffect, useRef, useState } from "react";
import { Autocomplete } from "react-aria-components/Autocomplete";
import { Button } from "react-aria-components/Button";
import { Input } from "react-aria-components/Input";
import { Label } from "react-aria-components/Label";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";
import { SearchField } from "react-aria-components/SearchField";
import { Icon } from "../../components/icons";
import { fieldId } from "./Fields";
import { sameName, type Choice, type Person, type Ref } from "./model";

// People, places and the book (phase 36, pick 3A): one box each. The suggestions open in the
// page under the box; the first is highlighted, and Enter or the plus takes it.

/** Case and apostrophes don't matter when typing a name. */
const plain = (text: string) =>
  text
    .toLocaleLowerCase("en")
    .replace(/['’‘ʼ]/g, "")
    .trim();

/** The known names that contain the typed letters, those that start with them first. */
export function suggestions(typed: string, known: readonly Choice[], most = 5): Choice[] {
  const wanted = plain(typed);
  if (wanted === "") return [];
  const names = (c: Choice) => [c.label, ...(c.also ?? [])].map(plain);
  const starts = known.filter((c) => names(c).some((n) => n.startsWith(wanted)));
  const has = known.filter((c) => !starts.includes(c) && names(c).some((n) => n.includes(wanted)));
  return [...starts, ...has].slice(0, most);
}

interface Row {
  key: string;
  words: string;
  ref: Ref;
}

export interface AddBoxProps {
  field: string;
  label: string;
  /** The names that can be offered. */
  known: readonly Choice[];
  /** The names already in the story. */
  here: readonly string[];
  /** "Add “Fe” as a new name". */
  what: string;
  onAdd: (ref: Ref) => void;
  autoFocus?: boolean;
}

export function AddBox({ field, label, known, here, what, onAdd, autoFocus }: AddBoxProps) {
  const [text, setText] = useState("");
  const typed = text.trim();
  const there = here.find((name) => sameName(name, typed));
  const isHere = (name: string) => here.some((n) => sameName(n, name));
  const found = suggestions(
    typed,
    known.filter((c) => !isHere(c.label)),
  );
  const exact = known.some(
    (c) => sameName(c.label, typed) || (c.also ?? []).some((a) => sameName(a, typed)),
  );
  const rows: Row[] =
    typed === "" || there !== undefined
      ? []
      : [
          ...found.map((c) => ({ key: c.id, words: c.label, ref: { id: c.id, name: c.label } })),
          ...(exact
            ? []
            : [{ key: " new", words: `Add “${typed}” ${what}`, ref: { name: typed } }]),
        ];
  // The suggestions open under the box: they are brought up from behind the bar at the bottom.
  const list = useRef<HTMLDivElement>(null);
  const open = rows.length > 0;
  useEffect(() => {
    if (!open) return;
    // A frame later: React Aria draws the rows after the list itself.
    const frame = requestAnimationFrame(() => list.current?.scrollIntoView({ block: "nearest" }));
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [open, rows.length]);
  const take = (row: Row | undefined) => {
    if (row === undefined) return;
    onAdd(row.ref);
    setText("");
  };

  return (
    <div className="sf-add">
      <Autocomplete inputValue={text} onInputChange={setText}>
        <SearchField
          value={text}
          onChange={setText}
          autoFocus={autoFocus}
          className="sf-add-field"
          aria-label={label}
        >
          <Label className="sf-label">{label}</Label>
          <div className="sf-box sf-searchbox">
            <Icon name="search" />
            <Input id={fieldId(field)} className="sf-input" />
            {typed !== "" && (
              <Button
                slot={null}
                className="sf-plus"
                aria-label={`Add ${typed}`}
                onPress={() => {
                  take(rows[0]);
                }}
              >
                <Icon name="plus" />
              </Button>
            )}
          </div>
        </SearchField>
        {there !== undefined && typed !== "" && (
          <p className="sf-already">{there} is already here.</p>
        )}
        {rows.length > 0 && (
          <ListBox<Row>
            ref={list}
            aria-label={`${label} suggestions`}
            items={rows}
            className="sf-sug"
            onAction={(key) => {
              take(rows.find((r) => r.key === key));
            }}
          >
            {(row) => (
              <ListBoxItem id={row.key} textValue={row.words} className="sf-option">
                <span className="sf-option-words">{row.words}</span>
              </ListBoxItem>
            )}
          </ListBox>
        )}
      </Autocomplete>
    </div>
  );
}

export function PersonChip({
  person,
  onSwap,
  onRemove,
}: {
  person: Person;
  onSwap: () => void;
  onRemove: () => void;
}) {
  const main = person.role === "main";
  return (
    <li className="sf-chip">
      <span>{person.name}</span>
      <Button
        className="sf-chip-button"
        aria-label={`Make ${person.name} ${main ? "Supporting" : "Main"}`}
        onPress={onSwap}
      >
        <Icon name={main ? "arrow-down" : "arrow-up"} />
      </Button>
      <Button className="sf-chip-button" aria-label={`Remove ${person.name}`} onPress={onRemove}>
        <Icon name="close" />
      </Button>
    </li>
  );
}

export function PlaceChip({ place, onRemove }: { place: Ref; onRemove: () => void }) {
  return (
    <li className="sf-chip">
      <Icon name="place" />
      <span>{place.name}</span>
      <Button className="sf-chip-button" aria-label={`Remove ${place.name}`} onPress={onRemove}>
        <Icon name="close" />
      </Button>
    </li>
  );
}
