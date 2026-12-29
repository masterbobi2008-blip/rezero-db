import type { ReactNode } from "react";
import { RadioButton, RadioField, RadioGroup } from "react-aria-components/RadioGroup";
import { SwitchButton, SwitchField } from "react-aria-components/Switch";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { InfoBubble } from "../../components/InfoBubble";
import type { Saved } from "./useSaved";

/** Why a setting can't be changed now. */
export type Off = "offline" | "loading" | undefined;

/**
 * One setting: its name with an info icon at the left, its control at the right (on the phone under
 * the name), and beside it whether it was saved.
 */
export function Row<T extends string | number | boolean>({
  id,
  name,
  info,
  device = false,
  saved,
  off,
  problem,
  say,
  below,
  children,
}: {
  id: string;
  name: string;
  info: string;
  /** Kept on this device only; the bubble says which. */
  device?: boolean;
  saved: Saved<T>;
  off?: Off;
  /** What is wrong with the typed value, before it was sent. */
  problem?: string;
  /** A value in words, for the question after a change on another device. */
  say: (value: T) => string;
  below?: ReactNode;
  children: ReactNode;
}) {
  const wrong = problem ?? saved.refused;
  return (
    <div className="se-row" data-off={off}>
      <div className="se-line">
        <div className="se-name">
          <span id={`${id}-name`}>{name}</span>
          <InfoBubble label={`What ${name} does`} name={name}>
            <p className="if-sentence se-info">
              {info} {device ? "Holds only on this device." : "Holds on all your devices."}
            </p>
          </InfoBubble>
        </div>
        <div className="se-control">
          <span role="status" className="se-saved">
            {saved.state === "saved" && (
              <span>
                <Icon name="check" size={16} />
                Saved
              </span>
            )}
          </span>
          {saved.state === "failed" && (
            <span role="alert" className="se-failed">
              <Icon name="alert" size={16} />
              Couldn’t save
              <Button variant="quiet" onPress={saved.again}>
                Try again
              </Button>
            </span>
          )}
          {children}
        </div>
      </div>
      {wrong !== undefined && (
        <p role="alert" id={`${id}-wrong`} className="se-wrong">
          <Icon name="alert" size={18} />
          {wrong}
        </p>
      )}
      {off === "offline" && <p className="sr-only">You can change this when you’re back online.</p>}
      {saved.there !== undefined && (
        <div role="alert" className="se-there">
          <p>This was changed on another device. It says {say(saved.there)} there.</p>
          <div>
            <Button variant="secondary" onPress={saved.takeTheirs}>
              Use {say(saved.there)}
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                saved.choose(saved.value);
              }}
            >
              Keep {say(saved.value)}
            </Button>
          </div>
        </div>
      )}
      {below}
    </div>
  );
}

/** One choice out of a few, side by side: a radio group, so the arrow keys move and choose. */
export function Choice<T extends string>({
  labelledBy,
  options,
  value,
  onChoose,
  isDisabled = false,
}: {
  labelledBy: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChoose: (value: T) => void;
  isDisabled?: boolean;
}) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      orientation="horizontal"
      value={value}
      isDisabled={isDisabled}
      onChange={(id) => {
        const chosen = options.find(([key]) => key === id);
        if (chosen !== undefined) onChoose(chosen[0]);
      }}
      className="se-choice"
    >
      {options.map(([key, label]) => (
        <RadioField key={key} value={key} className="se-option">
          <RadioButton className="se-pick">{label}</RadioButton>
        </RadioField>
      ))}
    </RadioGroup>
  );
}

/** An on/off switch whose name stands beside it. */
export function Toggle({
  labelledBy,
  isOn,
  onChange,
  isDisabled = false,
}: {
  labelledBy: string;
  isOn: boolean;
  onChange: (on: boolean) => void;
  isDisabled?: boolean;
}) {
  return (
    <SwitchField
      aria-labelledby={labelledBy}
      isSelected={isOn}
      onChange={onChange}
      isDisabled={isDisabled}
    >
      <SwitchButton className="se-switch">
        <span aria-hidden="true">
          <i />
        </span>
      </SwitchButton>
    </SwitchField>
  );
}

/** What isn't built yet: quiet, with a dashed tag. */
export function Later({ name, className }: { name: string; className?: string }) {
  return (
    <p className={cx("se-later", className)}>
      {name} <span className="se-tag">Later</span>
    </p>
  );
}
