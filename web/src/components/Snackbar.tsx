import { Button } from "react-aria-components/Button";
import { Text } from "react-aria-components/Text";
import {
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from "react-aria-components/Toast";
import { Button as AppButton } from "./Button";
import { cx } from "./cx";
import { Icon } from "./icons";

// The snackbar (FBK-2, A11Y-4). React Aria's toast is still marked UNSTABLE_ in
// the version we pin (1.23.0), so every UNSTABLE_ name stays in this one file and
// an upgrade touches one place. The rules:
//  - one style, one message at a time (see `show`);
//  - a success is short and goes away by itself after 6 seconds;
//  - a note says why nothing changed ("Volume 7 is in your queue already.", or another device
//    was first and the page shows it): nothing is wrong and nothing is lost, so it looks like a
//    success and goes away like one (phase 78);
//  - an error stays until it is closed, and says what to do;
//  - announced politely to screen readers (the region is a labelled landmark;
//    F6 reaches it from the keyboard, and the timer waits while it is hovered
//    or focused);
//  - an optional action ("Undo", FBK-1, later) sits beside the words;
//  - on a phone it floats higher, leaving room for the round Log button (phase 19).

export interface SnackbarContent {
  kind: "success" | "note" | "error";
  message: string;
  action?: { label: string; onPress: () => void };
}

const icons = { success: "check", note: "info", error: "alert" } as const;

/** How long a success or a note stays, in milliseconds. */
export const successTime = 6000;

const queue = new ToastQueue<SnackbarContent>({ maxVisibleToasts: 1 });

/**
 * One at a time: the newest message shows. A success or a note it finds on screen is
 * replaced (it would be stale later); an error is
 * kept, waits behind it and comes back when the newer one is closed.
 */
function show(content: SnackbarContent, timeout?: number): string {
  for (const toast of [...queue.visibleToasts]) {
    if (toast.content.kind !== "error") queue.close(toast.key);
  }
  return queue.add(content, timeout === undefined ? undefined : { timeout });
}

export const snackbar = {
  /**
   * A short confirmation that goes away by itself. One that can be undone may stay longer
   * (the Daily Log's "Session deleted" with Undo stays 10 seconds, phase 27).
   */
  success(message: string, action?: SnackbarContent["action"], timeout = successTime) {
    return show({ kind: "success", message, action }, timeout);
  },
  /** Why nothing changed, where nothing is wrong. It goes away by itself. */
  note(message: string) {
    return show({ kind: "note", message }, successTime);
  },
  /** Something went wrong: say what to do. It stays until it is closed. */
  error(message: string, action?: SnackbarContent["action"]) {
    return show({ kind: "error", message, action });
  },
  /** Closes one (for example after the action it offered was taken). */
  close(key: string) {
    queue.close(key);
  },
  /** Closes everything and forgets the waiting ones. */
  clear() {
    for (const toast of [...queue.visibleToasts]) queue.close(toast.key);
  },
};

/** Put this once, near the root of the page that shows messages. */
export function SnackbarRegion() {
  return (
    <ToastRegion
      queue={queue}
      aria-label="Notifications"
      className="fixed inset-x-0 bottom-[calc(2rem+env(safe-area-inset-bottom,0px))] z-50 flex justify-start pr-[max(1rem,env(safe-area-inset-right,0px))] pl-[max(2rem,env(safe-area-inset-left,0px))] outline-none max-[700px]:bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] max-[700px]:justify-center max-[700px]:pl-[max(1rem,env(safe-area-inset-left,0px))]"
    >
      {({ toast }) => (
        <Toast
          toast={toast}
          className={cx(
            "flex w-full max-w-md items-center gap-3 rounded-xl border bg-raised py-2 pr-2 pl-4 text-body text-text shadow-lg transition-opacity duration-(--dur-enter) data-[animation=entering]:opacity-0 data-[animation=exiting]:opacity-0 data-[animation=queued]:opacity-0",
            toast.content.kind === "error" ? "border-danger" : "border-edge",
          )}
        >
          <Icon
            name={icons[toast.content.kind]}
            size={22}
            className={toast.content.kind === "error" ? "shrink-0 text-danger-ink" : "shrink-0"}
          />
          <ToastContent className="min-w-0 flex-1">
            <Text slot="title">{toast.content.message}</Text>
          </ToastContent>
          {toast.content.action !== undefined && (
            <AppButton
              variant="quiet"
              onPress={() => {
                toast.content.action?.onPress();
                queue.close(toast.key);
              }}
            >
              {toast.content.action.label}
            </AppButton>
          )}
          <Button
            slot="close"
            aria-label="Close"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted outline-none data-hovered:text-text data-focus-visible:outline-3 data-focus-visible:outline-offset-[-3px] data-focus-visible:outline-focus"
          >
            <Icon name="close" />
          </Button>
        </Toast>
      )}
    </ToastRegion>
  );
}
