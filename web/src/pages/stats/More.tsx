import { Link } from "@tanstack/react-router";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { glideTo } from "../journey/glide";
import { CoverBox } from "../side-content/Rows";

type More = Schemas["StatsMore"];

/** Where each small panel leads: the list its number counts. */
const leadsTo = {
  toRead: { to: "/side-content", search: { status: "upcoming,reading" } },
  stories: { to: "/side-content", search: {} },
  volumes: { to: "/volumes", search: {} },
  completedRanked: { to: "/rankings", search: { status: "completed" } },
  toReadRanked: { to: "/rankings", search: { status: "upcoming,reading" } },
} as const satisfies Record<Schemas["StatsFact"]["to"], object>;

const nth = (i: number) => ({ "--sa-i": i }) as CSSProperties;

/** The smaller facts, behind a line you open (13A, 14B, 15B). */
export function MoreStats({
  more,
  open,
  smooth,
  onOpen,
}: {
  more: More;
  open: boolean;
  smooth: boolean;
  onOpen: (open: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!open || !pressed.current) return;
    pressed.current = false;
    if (box.current !== null) glideTo(box.current, smooth, { enough: 900, above: 76 });
  }, [open, smooth]);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        className={cx("sa-fold", open && "sa-fold-open")}
        onClick={() => {
          pressed.current = !open;
          onOpen(!open);
        }}
      >
        <span>More stats</span>
        <Icon name={open ? "chevron-up" : "chevron-down"} />
      </button>
      {open && (
        <div ref={box} className="sa-more">
          <ul className="sa-facts">
            {more.facts.map((fact, i) => (
              <li key={fact.label} style={nth(i)}>
                <Link {...leadsTo[fact.to]}>
                  <b>{fact.value}</b> {fact.label}
                  <Icon name="chevron-right" size={16} />
                </Link>
              </li>
            ))}
          </ul>
          <ul aria-label="By status" className="sa-statuses">
            {more.statuses.map(({ status, count }) => (
              <li key={status}>
                <Link to="/side-content" search={{ status }}>
                  <StatusIcon status={status} decorative />
                  <b>{count}</b> {statusWords[status]}
                </Link>
              </li>
            ))}
          </ul>
          {more.best.length > 0 && (
            <>
              <h3 className="sa-best-title">Best stories still to read</h3>
              <ul className="sa-best-three">
                {more.best.map((story, i) => (
                  <li key={story.id} style={nth(i + more.facts.length)}>
                    <Link to="/side-content/$id" params={{ id: story.id }}>
                      <span aria-hidden="true" className="sa-cover">
                        <CoverBox story={story} />
                      </span>
                      <span className="sa-best-words">
                        <strong>{story.title}</strong>
                        <ScoreChip score={story.score} size="compact" />
                        <span className="sa-best-status">{statusWords[story.status]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {more.bestLink !== undefined && (
                <Link {...leadsTo.toReadRanked} className="sa-link">
                  {more.bestLink}
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
