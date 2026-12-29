import { useBlocker } from "@tanstack/react-router";
import { useRef, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { Frame } from "../names/Frame";

/**
 * Asks before typed changes are lost: at another part, another button, Escape, Back and another
 * page. `leave` lets the next step through (after a save).
 */
export function useUnsaved(
  dirty: boolean,
  phone: boolean,
): { leave: () => void; window: ReactNode } {
  const saved = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty && !saved.current,
    enableBeforeUnload: () => dirty && !saved.current,
    withResolver: true,
  });
  return {
    leave: () => {
      saved.current = true;
    },
    window: blocker.status === "blocked" && (
      <Frame title="You have unsaved changes" phone={phone} onClose={blocker.reset}>
        <p className="rb-window-words">If you leave now, they’re gone.</p>
        <div className="nm-win-buttons">
          {phone ? (
            <>
              <Button variant="primary" onPress={blocker.reset}>
                Keep editing
              </Button>
              <Button variant="destructive" onPress={blocker.proceed}>
                Discard changes
              </Button>
            </>
          ) : (
            <>
              <Button variant="destructive" onPress={blocker.proceed}>
                Discard changes
              </Button>
              <Button variant="primary" onPress={blocker.reset}>
                Keep editing
              </Button>
            </>
          )}
        </div>
      </Frame>
    ),
  };
}
