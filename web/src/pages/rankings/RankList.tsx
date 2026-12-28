import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { formatWhole } from "../../format/format";
import { CoverBox, TitleLink } from "../side-content/Rows";
import { Overall, RankNumber, Uncapped } from "./Podium";
import {
  detailOf,
  groupKey,
  overallWords,
  type Entry,
  type Placed,
  type RankedStory,
  type RankFilters,
  type ScoreGroup,
} from "./rank";

// Everyone below the podium (phase 41, picks 2C, 3B, 4C, 5C, 7A): score headings that stay at the
// top, raised rows with a small cover down to place 10, slim ones after that, and stories that
// share a rank joined in one block with one number.

export interface ListProps {
  groups: readonly ScoreGroup[];
  filters: RankFilters;
  filteredTotal: number | undefined;
  size: "laptop" | "tablet" | "phone";
  glow: string | undefined;
  onOpen: (story: RankedStory) => void;
}

/** The first dozen come in one after another when the page opens. */
const rise = (i: number) => ({
  "data-rise": i < 14 ? "" : undefined,
  style: { "--rk-i": i } as CSSProperties,
});

function Row({
  row,
  joined,
  ...props
}: Omit<ListProps, "groups"> & { row: Placed; joined: boolean }) {
  const { filters, filteredTotal, size, glow, onOpen } = props;
  const { story } = row;
  const top = row.place <= 10;
  const detail = detailOf(story, filters);
  const glowing = glow === story.id;
  const className = cx("rk-row", top && "rk-row-top", glowing && "sl-glow");
  const cover = top && (
    <span aria-hidden="true" className="rk-cover">
      <CoverBox story={story} />
    </span>
  );
  const start = (
    <>
      <RankNumber row={row} filteredTotal={filteredTotal} className="rk-rank" hidden={joined} />
      <span className="rk-score">
        <ScoreChip score={story.score.score} />
        <Uncapped story={story} short={size === "phone"} />
      </span>
      {cover}
    </>
  );
  if (size === "phone") {
    return (
      <Link
        to="/side-content/$id"
        params={{ id: story.id }}
        className={className}
        data-story={story.id}
        onClick={() => {
          onOpen(story);
        }}
      >
        {start}
        <span className="rk-words">
          <span className="rk-title">{story.title}</span>
          <span className="rk-line">
            <StatusIcon status={story.status} decorative />
            <span className="sr-only">{statusWords[story.status]}</span>
            <span>
              {detail}
              {filteredTotal !== undefined && (
                <span aria-hidden="true">
                  {detail !== undefined && " · "}
                  {overallWords(row)}
                </span>
              )}
            </span>
          </span>
        </span>
      </Link>
    );
  }
  const status = (
    <span className="rk-status">
      <StatusIcon status={story.status} decorative />
      {statusWords[story.status]}
    </span>
  );
  const overall = <Overall row={row} show={filteredTotal !== undefined} />;
  return (
    <div className={className} data-story={story.id}>
      {start}
      <span className="rk-words">
        {!top && size === "laptop" ? (
          <TitleLink story={story} quiet={glowing} onOpen={onOpen} />
        ) : (
          <Link
            to="/side-content/$id"
            params={{ id: story.id }}
            className="sl-title"
            onClick={() => {
              onOpen(story);
            }}
          >
            {story.title}
          </Link>
        )}
        {detail !== undefined && <span className="rk-line">{detail}</span>}
      </span>
      {size === "laptop" ? (
        <>
          <span>{overall}</span>
          {status}
        </>
      ) : (
        <span className="rk-end">
          {status}
          {overall}
        </span>
      )}
    </div>
  );
}

export function RankList({ groups, ...props }: ListProps) {
  let n = 0;
  const next = () => {
    n += 1;
    return rise(n);
  };
  const entryOf = (entry: Entry) => {
    const [first] = entry.rows;
    if (first === undefined) return null;
    if (entry.rows.length === 1) {
      return (
        <li key={first.story.id} data-flip={first.story.id} {...next()}>
          <Row row={first} joined={false} {...props} />
        </li>
      );
    }
    const key = entry.rows.map((r) => r.story.id).join("+");
    return (
      <li
        key={key}
        data-flip={key}
        className={cx("rk-joined", entry.place <= 10 && "rk-joined-top")}
        {...next()}
      >
        <span aria-hidden="true" className="rk-one">
          {formatWhole(entry.place)}
        </span>
        <ol>
          {entry.rows.map((row) => (
            <li key={row.story.id}>
              <Row row={row} joined {...props} />
            </li>
          ))}
        </ol>
      </li>
    );
  };
  return groups.map((group) => (
    <section key={group.band} aria-label={group.heading} className="rk-group">
      <div className="rk-heading" data-flip={`band-${formatWhole(group.band)}`} {...next()}>
        <h2 id={`rk-group-${groupKey(group.heading)}`} tabIndex={-1}>
          {group.heading}
        </h2>
        <span>{group.count}</span>
      </div>
      <ol>{group.entries.map(entryOf)}</ol>
    </section>
  ));
}
