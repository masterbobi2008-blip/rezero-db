import { Link, useNavigate } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import type { Change } from "./address";

type Scores = Schemas["StatsScores"];

/** The stories in their seven score groups, the best on top (10B). A group with stories opens. */
export function ScoresChart({
  scores,
  open,
  onChange,
}: {
  scores: Scores;
  open: Schemas["StatsGroup"] | undefined;
  onChange: Change;
}) {
  return (
    <>
      <div className={cx("st-chart st-scores", open !== undefined && "st-has-open")}>
        {scores.groups.map((g, i) => (
          <button
            key={g.key}
            type="button"
            data-group={g.key}
            disabled={g.count === 0}
            aria-pressed={g === open}
            className="st-score"
            style={{ "--st-i": i, "--st-share": g.share } as CSSProperties}
            onClick={() => {
              onChange({ group: g === open ? undefined : g.key });
            }}
          >
            {/* The name in words, "6 to 7.99: 6 stories"; the row shows it shortly. */}
            <span className="sr-only">{g.label}</span>
            <span aria-hidden="true" className="st-range">
              {g.range}
            </span>
            {g.count > 0 && (
              <i style={{ background: `var(--band-${String(g.band)})` }} className="st-score-bar" />
            )}
            <b aria-hidden="true">{g.count}</b>
          </button>
        ))}
      </div>
      {scores.unscored !== undefined && (
        <Link to="/side-content" search={{ score: "un" }} className="st-link">
          {scores.unscored}
        </Link>
      )}
    </>
  );
}

export function NoScores() {
  const navigate = useNavigate();
  return (
    <div className="st-empty">
      <h3>No scores yet</h3>
      <p>Score a side story and it shows up here.</p>
      <Button onPress={() => void navigate({ to: "/side-content" })}>Open Side content</Button>
    </div>
  );
}
