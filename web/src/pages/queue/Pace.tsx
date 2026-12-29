import { useEffect, useId, useRef, useState } from "react";
import { Input } from "react-aria-components/Input";
import { tryQueuePace } from "../../api/calls";
import { type Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { controlClass } from "../../components/Field";
import { Change } from "../story/parts";
import type { Outcome } from "./actions";

type Tried = Schemas["QueuePaceTried"];

/** How long the typing rests before the server is asked (the picks). */
const rest = 200;

/**
 * The pace (picks 11A): one small field. While it is open the whole page shows the plan the typed
 * pace would make; nothing is saved until Save.
 */
export function Pace({
  now,
  onTried,
  onSave,
  onClose,
}: {
  now: Schemas["QueuePaceNow"];
  onTried: (tried: Tried | undefined) => void;
  onSave: (pace: string) => Promise<Outcome>;
  onClose: () => void;
}) {
  const [text, setText] = useState(now.value);
  const [answer, setAnswer] = useState<{ for: string; tried: Tried }>();
  const [refused, setRefused] = useState<string>();
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);

  const tell = useRef(onTried);
  useEffect(() => {
    tell.current = onTried;
  });
  useEffect(() => {
    let left = false;
    const timer = window.setTimeout(() => {
      tryQueuePace(text)
        .then((tried) => {
          if (left) return;
          setAnswer({ for: text, tried });
          // What was tried last stays on the page while a wrong one is typed.
          if (tried.queue !== undefined) tell.current(tried);
        })
        .catch(() => undefined); // the page stays as it is; Save says what went wrong
    }, rest);
    return () => {
      left = true;
      window.clearTimeout(timer);
    };
  }, [text]);

  const tried = answer?.tried;
  const problem = refused ?? (answer?.for === text ? tried?.problem : undefined);
  const saved = now.value === "" ? now.measured : now.value;
  const save = async () => {
    if (saving || problem !== undefined) return;
    setSaving(true);
    const outcome = await onSave(text);
    setSaving(false);
    if (outcome.kind === "refused") setRefused(outcome.words);
  };

  return (
    <form
      noValidate
      className="rq-pace"
      aria-label="Pages a day"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <label htmlFor={`${id}-pace`} className="rq-pace-label">
        Pages a day
        <Input
          ref={field}
          id={`${id}-pace`}
          inputMode="decimal"
          autoComplete="off"
          placeholder={now.measured}
          value={text}
          aria-invalid={problem === undefined ? undefined : "true"}
          aria-describedby={`${id}-line`}
          className={cx(controlClass, "rq-pace-field")}
          onChange={(e) => {
            setText(e.target.value);
            setRefused(undefined);
          }}
        />
      </label>
      <p
        id={`${id}-line`}
        role="status"
        className={cx("rq-pace-line", problem !== undefined && "rq-problem")}
      >
        {problem ?? tried?.line ?? ""}
      </p>
      <span className="rq-buttons">
        <Change offline={problem !== undefined} variant="primary" onPress={() => void save()}>
          {tried?.save ?? "Save"}
        </Change>
        <Button variant="quiet" onPress={onClose}>
          {saved === undefined ? "Cancel" : `Back to ${saved}`}
        </Button>
      </span>
    </form>
  );
}
