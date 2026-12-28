import { useEffect, useRef, useState } from "react";

/** Says the count once it has stopped changing (debounced while typing), never on arrival. */
export function Announce({ text }: { text: string }) {
  const [said, setSaid] = useState("");
  const first = useRef(text);
  useEffect(() => {
    if (text === first.current) return;
    first.current = "";
    const timer = window.setTimeout(() => {
      setSaid(text);
    }, 500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text]);
  return (
    <div role="status" aria-live="polite" className="sr-only">
      {said}
    </div>
  );
}
