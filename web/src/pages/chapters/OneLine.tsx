import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";

/**
 * All in one line (picks 2C): one field for the whole row of start pages. The server splits it;
 * what it says when the numbers don't fit stands under the hint, and nothing changes then.
 */
export function OneLine({
  text: start,
  onFill,
  onClose,
}: {
  text: string;
  /** Fills the pages in; answers with what is wrong with the line, or nothing. */
  onFill: (line: string) => Promise<string | undefined>;
  onClose: () => void;
}) {
  const [text, setText] = useState(start);
  const [problem, setProblem] = useState<string>();
  const [filling, setFilling] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);

  return (
    <form
      className="ch-line"
      onSubmit={(e) => {
        e.preventDefault();
        if (filling) return;
        setFilling(true);
        void onFill(text).then((wrong) => {
          setFilling(false);
          setProblem(wrong);
          if (wrong !== undefined) field.current?.focus({ preventScroll: true });
        });
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <label htmlFor={id}>Start pages in order</label>
      <input
        ref={field}
        id={id}
        className="ch-field ch-line-field"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={2000}
        aria-invalid={problem !== undefined ? "true" : undefined}
        aria-describedby={`${id}-hint${problem !== undefined ? ` ${id}-problem` : ""}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setProblem(undefined);
        }}
        onPaste={(e) => {
          // A one-line field drops new lines, which would run two pages together.
          const pasted = e.clipboardData.getData("text");
          if (!/[\r\n]/.test(pasted)) return;
          e.preventDefault();
          const { selectionStart, selectionEnd } = e.currentTarget;
          setText(
            text.slice(0, selectionStart ?? undefined) +
              pasted.replace(/[\r\n]+/g, " ") +
              text.slice(selectionEnd ?? text.length),
          );
          setProblem(undefined);
        }}
      />
      <p id={`${id}-hint`} className="ch-hint">
        Any separator: a space, a comma or a new line
      </p>
      {problem !== undefined && (
        <p id={`${id}-problem`} role="alert" className="ch-problem">
          <Icon name="alert" size={18} />
          <span>{problem}</span>
        </p>
      )}
      <div className="ch-line-buttons">
        <Button type="submit" variant="secondary">
          Fill in the pages
        </Button>
        <Button variant="quiet" onPress={onClose}>
          Close
        </Button>
      </div>
    </form>
  );
}
