import { useState, type ReactNode } from "react";
import { Button as RacButton } from "react-aria-components/Button";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { useKeyboardInset } from "../log/SaveBar";
import type { Problem } from "./model";

// The bar at the bottom (picks 7B and 10B): what changed, Cancel and the save buttons; after a
// refused save, the list of what to fix. On the phone it is the Save bar, and with the number
// keyboard open it rides on top of it with the button only.

export type SaveState = "idle" | "saving" | "failed";

export interface BarProps {
  adding: boolean;
  toConfirm: boolean;
  /** The score chip, or "Unscored". */
  score?: ReactNode;
  /** How many fields changed, and their names. */
  changes: number;
  changed: string;
  /** Add: whether a name and an arc are both in. */
  ready: boolean;
  offline: boolean;
  save: SaveState;
  /** The problems to list; empty when there is nothing to show. */
  problems: readonly Problem[];
  /** How many there were when Save was pressed. */
  found: number;
  folded: boolean;
  onShowProblems: () => void;
  onProblem: (problem: Problem) => void;
  onSave: (confirm: boolean) => void;
  /** Repeats the button that was pressed. */
  onTryAgain: () => void;
  onCancel: () => void;
}

export function Bar(props: BarProps) {
  const { adding, toConfirm, changes, offline, save, problems } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const inset = useKeyboardInset();
  const keyboard = phone && inset > 0;
  // The button that was pressed shows "Saving…".
  const [pressed, setPressed] = useState<"save" | "confirm">("save");
  const saving = save === "saving";
  const failed = save === "failed" && !offline;
  const listing = problems.length > 0 && !offline && !failed;

  const press = (confirm: boolean) => {
    setPressed(confirm ? "confirm" : "save");
    props.onSave(confirm);
  };

  const button = (words: string, primary: boolean, confirm: boolean, unavailable = false) => {
    const busy = saving && (pressed === "confirm") === confirm;
    const off = unavailable || offline || saving;
    return (
      <span className={cx("sf-save", off && "st-off sf-off")}>
        <Button
          variant={primary ? "primary" : "secondary"}
          aria-disabled={off ? "true" : undefined}
          onPress={
            off
              ? undefined
              : () => {
                  press(confirm);
                }
          }
        >
          {busy && <Icon name="spinner" className="motion-safe:animate-spin" />}
          {busy ? "Saving…" : words}
        </Button>
      </span>
    );
  };

  const buttons = () => {
    if (failed) {
      return (
        <span className="sf-save">
          <Button variant="primary" onPress={props.onTryAgain}>
            <Icon name="refresh" />
            Try again
          </Button>
        </span>
      );
    }
    if (adding) return button("Add entry", true, false);
    if (toConfirm && changes === 0) return button("Confirm entry", true, true);
    if (toConfirm) {
      return (
        <>
          {button("Save changes", false, false)}
          {button("Save and confirm", true, true)}
        </>
      );
    }
    return button("Save changes", true, false, changes === 0);
  };

  const words = (): [string, string | undefined] => {
    if (offline) return ["You can save when you’re back online", "What you typed stays here."];
    if (failed) {
      return [
        "Couldn’t save your changes",
        "Check your connection and try again. Nothing is lost.",
      ];
    }
    if (adding) return ["New story", props.ready ? undefined : "Needs a name and an arc"];
    if (changes === 0) return ["No changes yet", toConfirm ? "Not confirmed yet" : undefined];
    return [changes === 1 ? "1 change" : `${changes} changes`, props.changed];
  };
  const [first, second] = words();
  const left = problems.length;
  const headline =
    left < props.found || left === 1
      ? `${left} left to fix`
      : `${left} things to fix before saving`;

  return (
    <div
      className={cx("sf-bar", failed && "sf-bar-failed", listing && "sf-bar-problems")}
      data-keyboard={keyboard ? "" : undefined}
      style={keyboard ? { transform: `translateY(-${inset}px)` } : undefined}
    >
      <div className="sf-bar-in">
        <div className="sf-bar-top">
          {listing && !keyboard ? (
            <div className="sf-problems">
              <div role="alert">
                <p id="sf-problems" tabIndex={-1} className="sf-problems-head">
                  <Icon name="problem" />
                  {headline}
                </p>
              </div>
              {props.folded ? (
                <Button variant="quiet" onPress={props.onShowProblems}>
                  {left === 1 ? "Show it" : "Show them"}
                </Button>
              ) : (
                <ul>
                  {problems.map((p) => (
                    <li key={`${p.field} ${p.message}`}>
                      <RacButton
                        className="sf-problem"
                        onPress={() => {
                          props.onProblem(p);
                        }}
                      >
                        <Icon name="arrow-right" />
                        <span>{p.message.replace(/\.$/, "")}</span>
                      </RacButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="sf-bar-words" role={failed ? "alert" : undefined}>
              <p className="sf-bar-first">{first}</p>
              {second !== undefined && <p className="sf-bar-second">{second}</p>}
            </div>
          )}
          {props.score !== undefined && <div className="sf-bar-score">{props.score}</div>}
        </div>
        <div className="sf-bar-buttons">
          {!keyboard && (
            <span className="sf-cancel">
              <Button variant="quiet" onPress={props.onCancel} isDisabled={saving}>
                Cancel
              </Button>
            </span>
          )}
          {buttons()}
        </div>
      </div>
    </div>
  );
}
