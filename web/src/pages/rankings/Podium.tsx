import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import { formatDecimal, formatWhole } from "../../format/format";
import { CoverBox } from "../side-content/Rows";
import {
  detailOf,
  overallWords,
  rankWords,
  stepLevel,
  type Placed,
  type RankedStory,
  type RankFilters,
} from "./rank";

// The top three (phase 41, picks 1A and 6B): joined steps on the painting on the laptop and the
// tablet, cards on the phone. The list is in the order 1, 2, 3; the 2, 1, 3 places are only
// visual (CSS `order`).

export interface PodiumProps {
  rows: readonly Placed[];
  filters: RankFilters;
  /** How many stories the filtered list has; undefined when nothing is filtered. */
  filteredTotal: number | undefined;
  glow: string | undefined;
  onOpen: (story: RankedStory) => void;
}

export function Uncapped({ story, short = false }: { story: RankedStory; short?: boolean }) {
  if (!story.score.showUncapped) return null;
  return (
    <span className="rk-uncapped">
      {formatDecimal(story.score.uncapped.shown)}
      <span className={short ? "sr-only" : undefined}> uncapped</span>
    </span>
  );
}

/** The rank as read out, and the number on screen (hidden from readers, who have the words). */
export function RankNumber({
  row,
  filteredTotal,
  className,
  hidden = false,
}: {
  row: Placed;
  filteredTotal: number | undefined;
  className: string;
  /** In a joined block the single number stands beside the rows. */
  hidden?: boolean;
}) {
  return (
    <span className={className}>
      <span className="sr-only">{rankWords(row, filteredTotal)}</span>
      {!hidden && <span aria-hidden="true">{formatWhole(row.place)}</span>}
    </span>
  );
}

export function Overall({ row, show }: { row: Placed; show: boolean }) {
  if (!show) return null;
  return (
    <span aria-hidden="true" className="rk-overall">
      {overallWords(row)}
    </span>
  );
}

export function Podium(props: PodiumProps & { phone: boolean }) {
  const { rows, phone, glow, onOpen, filters, filteredTotal } = props;
  const top = rows.slice(0, 3);
  return (
    <ol
      aria-label="The podium"
      className={cx(phone ? "rk-cards" : "rk-podium", `rk-podium-${formatWhole(top.length)}`)}
    >
      {top.map((row, i) => {
        const { story } = row;
        const detail = detailOf(story, filters);
        const cover = (
          <span aria-hidden="true" className="rk-cover">
            <CoverBox story={story} />
          </span>
        );
        const number = (
          <RankNumber
            row={row}
            filteredTotal={filteredTotal}
            className={i === 0 ? "rk-big" : "rk-num"}
          />
        );
        const overall = <Overall row={row} show={filteredTotal !== undefined} />;
        const style = { "--rk-step": top.length - 1 - i } as CSSProperties;
        const link = {
          to: "/side-content/$id",
          params: { id: story.id },
          onClick: () => {
            onOpen(story);
          },
        } as const;
        if (phone) {
          return (
            <li key={story.id} data-story={story.id} className={`rk-card-${formatWhole(i + 1)}`}>
              <Link
                {...link}
                className={cx("rk-card", glow === story.id && "sl-glow")}
                style={style}
              >
                {cover}
                <span className="rk-card-words">
                  <span className="rk-card-top">
                    {number}
                    {i > 0 && <ScoreChip score={story.score.score} />}
                    {i === 0 && overall}
                  </span>
                  <span className="rk-card-name">{story.title}</span>
                  {i === 0 && detail !== undefined && <span className="rk-detail">{detail}</span>}
                  {i === 0 ? (
                    <span className="rk-card-score">
                      <ScoreChip score={story.score.score} />
                      <Uncapped story={story} />
                    </span>
                  ) : (
                    <>
                      <Uncapped story={story} />
                      {overall}
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        }
        return (
          <li
            key={story.id}
            data-story={story.id}
            data-level={stepLevel(top, i)}
            className={`rk-step rk-step-${formatWhole(i + 1)}`}
            style={style}
          >
            {cover}
            <div className={cx("rk-block", glow === story.id && "sl-glow")}>
              {number}
              {overall}
              <Link {...link} className="rk-name">
                <span>{story.title}</span>
              </Link>
              {detail !== undefined && <span className="rk-detail">{detail}</span>}
              <ScoreChip score={story.score.score} />
              <Uncapped story={story} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
