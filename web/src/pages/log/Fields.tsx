import type { ReactNode } from "react";
import { Input } from "react-aria-components/Input";
import { Label } from "react-aria-components/Label";
import { TextArea } from "react-aria-components/TextArea";
import { TextField as RacTextField } from "react-aria-components/TextField";
import { ToggleButton } from "react-aria-components/ToggleButton";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { cx } from "../../components/cx";
import { FilterChip } from "../../components/FilterChip";
import { Icon } from "../../components/icons";
import { formatLongDate } from "../../format/format";
import type { DateMode, LogForm, QuickButton, SessionPreview } from "./model";

// The page's fields. React Aria's text field gives the label, the invalid state and
// the keyboard; the look is this page's (`log.css`: a deeper inset, a 3:1 outline,
// a danger edge). A problem is an icon and words under the field, never colour alone.

export interface LogFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What is wrong; it marks the field invalid and names the message that describes it. */
  error?: string;
  /** The id of the message the page shows for this field (it may sit under a whole row). */
  errorId?: string;
  inputMode?: "text" | "numeric";
  type?: "text" | "date";
  min?: string;
  max?: string;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
  /** The message is shown elsewhere (under the row); don't repeat it here. */
  messageBelow?: boolean;
}

export function LogField({
  label,
  value,
  onChange,
  error,
  errorId,
  inputMode,
  type = "text",
  min,
  max,
  placeholder,
  multiline = false,
  className,
  messageBelow = false,
}: LogFieldProps) {
  return (
    <RacTextField
      value={value}
      onChange={onChange}
      type={type}
      inputMode={inputMode}
      isInvalid={error !== undefined}
      validationBehavior="aria"
      aria-describedby={error !== undefined ? errorId : undefined}
      autoComplete="off"
      className={cx("flex flex-col gap-[0.4375rem]", className)}
    >
      <Label className="text-label font-medium text-text-2">{label}</Label>
      {multiline ? (
        <TextArea className="lg-field" rows={3} placeholder={placeholder} />
      ) : (
        <Input className="lg-field" placeholder={placeholder} min={min} max={max} />
      )}
      {error !== undefined && !messageBelow && <Problem id={errorId}>{error}</Problem>}
    </RacTextField>
  );
}

/** A problem: the alert icon and the words, in the danger text colour. */
export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-start gap-2 text-[0.9375rem] text-danger-ink">
      <Icon name="alert" size={16} className="mt-[3px] shrink-0" />
      <span>{children}</span>
    </p>
  );
}

// --- The date ------------------------------------------------------------------------

const dateChips: readonly { mode: DateMode; label: string }[] = [
  { mode: "today", label: "Today" },
  { mode: "yesterday", label: "Yesterday" },
  { mode: "other", label: "Other date" },
];

export interface DateChipsProps {
  form: LogForm;
  preview: SessionPreview;
  today: string;
  firstDay: string;
  onChange: (change: Partial<LogForm>) => void;
}

/** Today, Yesterday or another day (a date field, from day 1 to today). */
export function DateChips({ form, preview, today, firstDay, onChange }: DateChipsProps) {
  return (
    <div role="group" aria-labelledby="lg-date-label">
      <span id="lg-date-label" className="mb-[0.4375rem] block text-label font-medium text-text-2">
        Date
      </span>
      <div className="flex flex-wrap gap-2.5">
        {dateChips.map((chip) => (
          <FilterChip
            key={chip.mode}
            accent
            isSelected={form.dateMode === chip.mode}
            onChange={() => {
              onChange({ dateMode: chip.mode });
            }}
          >
            {chip.label}
          </FilterChip>
        ))}
      </div>
      {form.dateMode === "other" && (
        <LogField
          label="Other date"
          type="date"
          value={form.otherDate}
          onChange={(otherDate) => {
            onChange({ otherDate });
          }}
          min={firstDay}
          max={today}
          error={preview.errors.date}
          errorId="lg-date-error"
          className="mt-3.5 max-w-[16.25rem]"
        />
      )}
      {form.dateMode !== "today" && preview.sessionDate !== undefined && (
        <p className="mt-2.5 text-muted">{formatLongDate(preview.sessionDate)}</p>
      )}
    </div>
  );
}

// --- The pages -------------------------------------------------------------------------

export interface PagesFieldsProps {
  form: LogForm;
  preview: SessionPreview;
  phone: boolean;
  /** −1 and +1 on the phone: where each settles (the server's answer). */
  steps: { back: number; forward: number } | null;
  onChange: (change: Partial<LogForm>) => void;
}

/** "Pages from" and "Pages to", with "of 258" beside them and their problems under the row. */
export function PagesFields({ form, preview, phone, steps, onChange }: PagesFieldsProps) {
  const { errors } = preview;
  return (
    <div>
      <div className="flex flex-wrap items-end gap-4 max-[700px]:gap-2.5">
        <LogField
          label="Pages from"
          inputMode="numeric"
          value={form.from}
          onChange={(from) => {
            onChange({ from });
          }}
          error={errors.from}
          errorId="lg-from-error"
          messageBelow
          className="w-[8.75rem] max-[700px]:w-[5.75rem]"
        />
        <LogField
          label="Pages to"
          inputMode="numeric"
          value={form.to}
          onChange={(to) => {
            onChange({ to });
          }}
          error={errors.to}
          errorId="lg-to-error"
          messageBelow
          className="w-[8.75rem] max-[700px]:w-[5.75rem]"
        />
        {phone && steps !== null && (
          <>
            <Button
              variant="secondary"
              iconOnly
              aria-label="One page less"
              onPress={() => {
                onChange({ to: String(steps.back) });
              }}
            >
              −1
            </Button>
            <Button
              variant="secondary"
              iconOnly
              aria-label="One page more"
              onPress={() => {
                onChange({ to: String(steps.forward) });
              }}
            >
              +1
            </Button>
          </>
        )}
        {preview.ofLast !== "" && <span className="pb-2.5 text-muted">{preview.ofLast}</span>}
      </div>
      <div className="mt-2 space-y-1.5">
        {errors.from !== undefined && <Problem id="lg-from-error">{errors.from}</Problem>}
        {errors.to !== undefined && <Problem id="lg-to-error">{errors.to}</Problem>}
      </div>
    </div>
  );
}

// --- Quick buttons -------------------------------------------------------------------------

export function QuickButtons({
  buttons,
  endReason,
  onPick,
}: {
  buttons: readonly QuickButton[];
  endReason: string;
  onPick: (page: number) => void;
}) {
  return (
    <div>
      <div role="group" aria-label="Set pages to" className="flex flex-wrap gap-2.5">
        {buttons.map((b) => (
          <ToggleButton
            key={b.label}
            className="lg-quick"
            isSelected={b.on}
            isDisabled={b.to === undefined}
            onChange={() => {
              if (b.to !== undefined) onPick(b.to);
            }}
          >
            {b.on && <Icon name="check" size={16} className="text-action-ink" />}
            {b.label}
          </ToggleButton>
        ))}
      </div>
      {endReason !== "" && <p className="mt-2.5 text-label text-muted">{endReason}</p>}
    </div>
  );
}

// --- More options ----------------------------------------------------------------------------

export interface MoreOptionsProps {
  open: boolean;
  onToggle: () => void;
  form: LogForm;
  onReread: (on: boolean) => void;
  onChange: (change: Partial<LogForm>) => void;
}

/** Re-read, Estimated and Notes, folded until asked for. */
export function MoreOptions({ open, onToggle, form, onReread, onChange }: MoreOptionsProps) {
  return (
    <div className="border-t border-line/70 pt-3">
      <Button variant="quiet" aria-expanded={open} aria-controls="lg-more" onPress={onToggle}>
        More options
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </Button>
      {open && (
        <div id="lg-more" className="flex flex-col gap-3 px-1.5 pt-3.5">
          <Checkbox
            hint="Progress and status stay as they are."
            isSelected={form.reread}
            onChange={onReread}
          >
            Re-read
          </Checkbox>
          <Checkbox
            hint="The pages are a guess."
            isSelected={form.estimated}
            onChange={(estimated) => {
              onChange({ estimated });
            }}
          >
            Estimated
          </Checkbox>
          <LogField
            label="Notes"
            multiline
            value={form.notes}
            onChange={(notes) => {
              onChange({ notes });
            }}
          />
        </div>
      )}
    </div>
  );
}
