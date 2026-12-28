import { useEffect } from "react";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { Tooltip } from "../../components/Tooltip";
import { useKeyboardInset } from "../log/SaveBar";
import { saveId, type SaveState } from "./model";

/**
 * The bar at the bottom: what is in the way of saving, Cancel and Save. On the phone it takes the
 * bottom bar's place, and with the number keyboard open it stands on top of it.
 */
export function Bar({
  toFix,
  offline,
  save,
  phone,
  onSave,
  onCancel,
}: {
  /** "Fix 2 problems to save"; Save is unavailable while it shows, and goes to the first one. */
  toFix: string | undefined;
  offline: boolean;
  save: SaveState;
  phone: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const inset = useKeyboardInset();
  const keyboard = phone && inset > 0;
  const saving = save === "saving";
  const failed = save === "failed";
  const off = offline || saving || toFix !== undefined;

  // The snackbar stands above the bar, wherever that is.
  useEffect(() => {
    document.documentElement.style.setProperty("--ch-keyboard", `${String(inset)}px`);
    return () => {
      document.documentElement.style.removeProperty("--ch-keyboard");
    };
  }, [inset]);

  const button = (
    <Button
      id={saveId}
      variant="primary"
      aria-disabled={off ? "true" : undefined}
      aria-describedby={toFix !== undefined ? "ch-why" : undefined}
      onPress={offline || saving ? undefined : onSave}
    >
      {saving && <Icon name="spinner" className="motion-safe:animate-spin" />}
      {saving ? "Saving…" : failed ? "Try again" : "Save pages"}
    </Button>
  );

  return (
    <div
      className={cx("ch-bar", failed && "ch-bar-failed")}
      data-keyboard={keyboard ? "" : undefined}
      style={keyboard ? { transform: `translateY(-${String(inset)}px)` } : undefined}
    >
      <div className="ch-bar-in">
        {failed ? (
          <p role="alert" className="ch-bar-words">
            <Icon name="alert" size={18} />
            <span>
              <span className="ch-strong">Couldn’t save your changes.</span> Check your connection
              and try again. Nothing is lost.
            </span>
          </p>
        ) : (
          toFix !== undefined && (
            <p id="ch-why" className="ch-bar-words">
              <Icon name="alert" size={18} />
              <span>{toFix}</span>
            </p>
          )
        )}
        <span className="ch-cancel">
          <Button
            variant="quiet"
            aria-disabled={saving ? "true" : undefined}
            onPress={saving ? undefined : onCancel}
          >
            Cancel
          </Button>
        </span>
        <span className={cx("ch-save", off && "st-off")}>
          {offline ? (
            <Tooltip text="You can save when you’re back online">{button}</Tooltip>
          ) : (
            button
          )}
        </span>
        <span role="status" className="sr-only">
          {saving ? "Saving…" : ""}
        </span>
      </div>
    </div>
  );
}
