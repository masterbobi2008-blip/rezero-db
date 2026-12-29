import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { Schemas } from "../api/client";
import { InfoBubble } from "./InfoBubble";
import { sumLine } from "./sumLine";

/**
 * The info icon beside a page's main number (phase 66, `docs/design/how-its-calculated-picks.md`,
 * 5B): a circled i that answers in a small bubble, with the number's own line of maths, one
 * sentence and `Read more`.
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
    <InfoBubble label={info.label} name={info.name} className={className}>
      <p className="if-line">{sumLine(info.line)}</p>
      <p className="if-sentence">{info.sentence}</p>
      <ReadMore topic={info.topic} from={from} />
    </InfoBubble>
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
