import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import type { SessionPreview } from "./model";
import { SaveButton } from "./ThisSession";

/**
 * How much of the bottom of the page the on-screen keyboard covers, in pixels, from the
 * browser's visual viewport (0 where it has none, and when no keyboard is open).
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null) return;
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      // A few pixels is the browser's own bar moving, not a keyboard.
      setInset(covered > 120 ? covered : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

export interface SaveBarProps {
  preview: SessionPreview;
  onSave: () => void;
  onCancel: () => void;
  /** "Show": scroll to what the alert line is about. */
  onShow: () => void;
}

/**
 * The phone's Save bar (Bobi's picks): fixed at the bottom, in the bottom bar's place
 * (in the installed app). An alert line shows when there is a problem or an overlap,
 * with Show; then Cancel and Save. With the number keyboard open it rides on top of it.
 */
export function SaveBar({ preview, onSave, onCancel, onShow }: SaveBarProps) {
  const inset = useKeyboardInset();
  const problem = preview.problemLine;
  const overlap = preview.warning !== undefined;
  const alert =
    problem !== undefined
      ? { text: problem, danger: true }
      : overlap
        ? { text: "Some of these pages are already logged today.", danger: false }
        : null;
  return (
    <div
      className="lg-savebar"
      data-keyboard={inset > 0 ? "" : undefined}
      style={inset > 0 ? { transform: `translateY(-${inset}px)` } : undefined}
    >
      {alert !== null && (
        <div className="mb-2 flex min-h-11 items-center gap-2 text-label">
          <Icon
            name="alert"
            size={16}
            className={alert.danger ? "shrink-0 text-danger-ink" : "shrink-0 text-reading"}
          />
          <span className={alert.danger ? "flex-1 text-danger-ink" : "flex-1 text-text-2"}>
            {alert.text}
          </span>
          <Button variant="quiet" onPress={onShow}>
            Show
          </Button>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button variant="quiet" onPress={onCancel}>
          Cancel
        </Button>
        <SaveButton preview={preview} onSave={onSave} fill={false} />
      </div>
    </div>
  );
}
