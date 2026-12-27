import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { Label } from "react-aria-components/Label";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";
import { Popover } from "react-aria-components/Popover";
import { Select, SelectValue } from "react-aria-components/Select";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Sheet } from "../log/Sheet";
import { LibraryMark } from "./Library";

// The form's fields (phase 36): a label above, the control, then "was …" with Undo on a changed
// field and the problem under it.

/** The id of a field's control, so a problem's link can move the focus there. */
export const fieldId = (field: string) => `sf-${field}`;
export const messageId = (field: string) => `sf-${field}-message`;

export function ErrorLine({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="sf-error">
      <Icon name="problem" size={16} />
      <span>{children}</span>
    </p>
  );
}

export interface FieldProps {
  field: string;
  error?: string;
  /** What it was before the change, in words; empty when it was empty. */
  was?: string;
  /** A long text says only that it changed. */
  changedOnly?: boolean;
  onUndo?: () => void;
  note?: string;
  /** It still holds what the library filled in. */
  library?: boolean;
  children: ReactNode;
}

export function Field(props: FieldProps) {
  const { field, error, was, changedOnly, onUndo, note, library, children } = props;
  return (
    <div className={cx("sf-field", error !== undefined && "sf-bad")}>
      {library === true && <LibraryMark />}
      {children}
      {onUndo !== undefined && (
        <p className="sf-was">
          <span>{changedOnly === true ? "Changed" : was === "" ? "was empty" : `was ${was}`}</span>
          <Button className="sf-undo" onPress={onUndo}>
            Undo
          </Button>
        </p>
      )}
      {note !== undefined && (
        <p id={`${fieldId(field)}-note`} className="sf-note">
          <Icon name="info" size={16} />
          <span>{note}</span>
        </p>
      )}
      {error !== undefined && <ErrorLine id={messageId(field)}>{error}</ErrorLine>}
    </div>
  );
}

export interface ListOption {
  id: string;
  label: string;
  icon?: IconName;
}

export interface ListFieldProps {
  field: string;
  label: string;
  options: readonly ListOption[];
  value: string | null;
  /** null is the "None" line. */
  onChange: (id: string | null) => void;
  /** What an empty choice reads ("None", "Not set"); absent: it can't be emptied. */
  none?: string;
  placeholder?: string;
  invalid?: boolean;
  /** A last line that does something else ("Type another camp"). */
  extra?: { label: string; onPress: () => void };
}

const noneKey = " none";
const extraKey = " extra";

/** A choice from a list: a popover on a wide screen, a sheet on the phone. */
export function ListField({
  field,
  label,
  options,
  value,
  onChange,
  none,
  placeholder,
  invalid,
  extra,
}: ListFieldProps) {
  const phone = useMediaQuery("(max-width: 700px)");
  const [open, setOpen] = useState(false);
  const all: ListOption[] = [
    ...(none === undefined ? [] : [{ id: noneKey, label: none }]),
    ...options,
    ...(extra === undefined ? [] : [{ id: extraKey, label: extra.label, icon: "pencil" as const }]),
  ];
  const chosen = options.find((o) => o.id === value);
  const pick = (key: string) => {
    if (key === extraKey) extra?.onPress();
    else onChange(key === noneKey ? null : key);
  };
  const described = invalid === true ? messageId(field) : undefined;
  const shown = chosen?.label ?? none ?? placeholder ?? "Choose";
  const muted = chosen === undefined ? "sf-muted" : undefined;

  const items = (
    <>
      {all.map((option) => (
        <ListBoxItem key={option.id} id={option.id} textValue={option.label} className="sf-option">
          {({ isSelected }) => (
            <>
              {option.icon !== undefined && <Icon name={option.icon} />}
              <span className="sf-option-words">{option.label}</span>
              {isSelected && <Icon name="check" className="sf-tick" />}
            </>
          )}
        </ListBoxItem>
      ))}
    </>
  );
  const selected = value ?? (none === undefined ? null : noneKey);

  if (phone) {
    return (
      <>
        <span id={`${fieldId(field)}-label`} className="sf-label">
          {label}
        </span>
        <Button
          id={fieldId(field)}
          className="sf-box sf-choose"
          aria-labelledby={`${fieldId(field)}-label ${fieldId(field)}-value`}
          aria-haspopup="listbox"
          aria-describedby={described}
          onPress={() => {
            setOpen(true);
          }}
        >
          <span id={`${fieldId(field)}-value`} className={cx("sf-value", muted)}>
            {shown}
          </span>
          <Icon name="chevron-down" />
        </Button>
        <Sheet isOpen={open} onOpenChange={setOpen} title={label} short>
          <ListBox
            aria-label={label}
            selectionMode="single"
            selectedKeys={selected === null ? [] : [selected]}
            // Not onAction: React Aria stops calling it once something is selected. An empty
            // set is the chosen line pressed again, which only closes the sheet.
            onSelectionChange={(keys) => {
              setOpen(false);
              if (keys === "all") return;
              const [key] = keys;
              if (typeof key === "string") pick(key);
            }}
            autoFocus
            className="sf-list"
          >
            {items}
          </ListBox>
        </Sheet>
      </>
    );
  }
  return (
    <Select
      value={selected}
      onChange={(key) => {
        if (typeof key === "string") pick(key);
      }}
      isInvalid={invalid}
      validationBehavior="aria"
      className="sf-select"
    >
      <Label className="sf-label">{label}</Label>
      <Button id={fieldId(field)} className="sf-box sf-choose" aria-describedby={described}>
        <SelectValue className={cx("sf-value", muted)}>{() => shown}</SelectValue>
        <Icon name="chevron-down" />
      </Button>
      <Popover className="sf-pop" offset={6}>
        <ListBox className="sf-list">{items}</ListBox>
      </Popover>
    </Select>
  );
}

/** A text box that grows with what is in it. */
export function GrowingText({
  value,
  onChange,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
  className: string;
  rows?: number;
  maxLength?: number;
  "aria-invalid"?: boolean;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-autocomplete"?: "list";
  "aria-controls"?: string;
  "aria-activedescendant"?: string;
  /** Keys the caller answers first. */
  onKeyDown?: (event: KeyboardEvent) => void;
  /** Enter adds nothing and saves nothing (the name). */
  oneLine?: boolean;
  placeholder?: string;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const { oneLine = false, rows = 1, onKeyDown, ...attributes } = rest;
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    // Once the fonts are in, the height may differ (the tests have no font set).
    if ("fonts" in document) void document.fonts.ready.then(fit);
    return () => {
      window.removeEventListener("resize", fit);
    };
  }, [value]);
  return (
    <textarea
      {...attributes}
      ref={box}
      rows={rows}
      value={value}
      onChange={(event) => {
        onChange(oneLine ? event.target.value.replace(/\n/g, " ") : event.target.value);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (oneLine && event.key === "Enter") event.preventDefault();
      }}
    />
  );
}
