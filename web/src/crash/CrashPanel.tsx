import { useEffect, useRef } from "react";
import type { CrashState } from "./useCrash";

const statusText: Record<CrashState["status"], string> = {
  sending: "Sending the report…",
  reported: "Reported: this ID is in the log.",
  held: "This ID will be reported once you sign in.",
  "not-reported": "Not reported: the server didn't take it. Note the ID if you need it.",
  "in-log": "This ID is in the log.",
};

/**
 * The crash panel (04, 07 "Crashes"; D11): gen 1's words, the error ID that
 * is in the log, and Reload. The page around it (the header) still works,
 * and going to another page clears it.
 */
export function CrashPanel({ crash }: { crash: CrashState }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus(); // screen readers and keyboards land on it
  }, []);
  return (
    <section
      role="alert"
      aria-labelledby="crash-heading"
      className="mx-auto max-w-xl rounded-lg border border-line bg-raised p-6"
    >
      <h1 id="crash-heading" ref={heading} tabIndex={-1} className="text-xl font-medium">
        Something went wrong on this page.
      </h1>
      <p className="mt-2">Your data is safe.</p>
      <p className="mt-4">
        Error ID:{" "}
        <code className="select-all rounded bg-ground px-2 py-1 font-mono text-lg">
          {crash.errorId}
        </code>
      </p>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        {statusText[crash.status]}
      </p>
      <button
        type="button"
        onClick={() => {
          window.location.reload();
        }}
        className="mt-6 min-h-11 rounded-md bg-action border border-action-edge px-5 font-medium text-on-action"
      >
        Reload
      </button>
    </section>
  );
}
