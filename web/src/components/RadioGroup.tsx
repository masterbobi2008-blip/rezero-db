import { Label } from "react-aria-components/Label";
import {
  RadioButton,
  RadioField,
  RadioGroup as RacRadioGroup,
} from "react-aria-components/RadioGroup";
import { Hint, labelClass } from "./Field";

export interface RadioOption {
  /** What the program keeps. */
  id: string;
  /** What the person reads. */
  label: string;
  /** One line under the label that says what the choice does. */
  description?: string;
}

export interface RadioGroupProps {
  label: string;
  hint?: string;
  options: readonly RadioOption[];
  value: string;
  onChange: (id: string) => void;
}

/**
 * One choice out of a few that applies at once (the motion level). Arrow keys move
 * and choose, Tab leaves the group. Each row is 44 px or more; the chosen one has
 * the deep fill, the cyan edge and a dot, so it is told apart by shape, not by colour alone.
 */
export function RadioGroup({ label, hint, options, value, onChange }: RadioGroupProps) {
  return (
    <RacRadioGroup value={value} onChange={onChange} className="flex flex-col gap-1">
      <Label className={labelClass}>{label}</Label>
      {hint !== undefined && <Hint>{hint}</Hint>}
      <div className="mt-1 flex flex-col gap-1">
        {options.map((option) => (
          <RadioField key={option.id} value={option.id}>
            <RadioButton className="group flex min-h-11 cursor-default items-start gap-3 rounded-xl py-2 text-body text-text outline-none">
              <span
                aria-hidden="true"
                className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full border border-edge bg-raised transition-[background-color,border-color] duration-(--dur-hover) group-data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] group-data-focus-visible:outline-3 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-action-edge group-data-selected:bg-action-deep"
              >
                <span className="size-2.5 rounded-full bg-transparent group-data-selected:bg-on-action-deep" />
              </span>
              <span className="flex flex-col">
                <span className="group-data-selected:font-medium">{option.label}</span>
                {option.description !== undefined && (
                  <span className="text-label text-muted">{option.description}</span>
                )}
              </span>
            </RadioButton>
          </RadioField>
        ))}
      </div>
    </RacRadioGroup>
  );
}
