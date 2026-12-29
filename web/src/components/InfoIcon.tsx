import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Button } from "react-aria-components/Button";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { OverlayArrow, Popover } from "react-aria-components/Popover";
import type { Schemas } from "../api/client";
import "./info-icon.css";

/**
 * The info icon beside a page's main number (phase 66, `docs/design/how-its-calculated-picks.md`,
 * 5B): a circled i that answers in a small bubble, with the number's own line of maths, one
 * sentence and `Read more`. Everything in it came with the page, so it opens at once, offline too.
 */
export function InfoIcon({
  info,
  from,
  className,
}: {
  info: Schemas["GuideInfo"];
  /** The page it stands on, for `Back to …`: a name `cameFrom` knows (`pages/guide/address.ts`). */
  from: string;
  className?: string;
}) {
  return (
    <DialogTrigger>
      <Button aria-label={info.label} className={["if-icon", className].join(" ").trim()}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      </Button>
      <Popover placement="bottom" offset={12} containerPadding={20} className="if-bubble">
        <OverlayArrow className="if-tip">
          <i aria-hidden="true" />
        </OverlayArrow>
        <Dialog aria-label={info.name} className="if-words">
          <p className="if-name">{info.name}</p>
          {/* The answer stays with its "=" where the line is too long for one. */}
          <p className="if-line">{info.line.replaceAll("= ", "=\u00a0")}</p>
          <p className="if-sentence">{info.sentence}</p>
          <ReadMore topic={info.topic} from={from} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** The one thing to press in the bubble: it opens with the focus on it. */
function ReadMore({ topic, from }: { topic: string; from: string }) {
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    link.current?.focus({ preventScroll: true });
  }, []);
  return (
    <Link ref={link} to="/guide" search={{ from }} hash={topic} className="if-more">
      Read more
    </Link>
  );
}
