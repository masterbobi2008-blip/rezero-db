import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf, formatCount, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Sheet } from "../log/Sheet";
import { Announce } from "../side-content/Announce";
import { comeBack, leaveFor } from "../side-content/comingBack";
import { Flip } from "../side-content/Flip";
import "../side-content/side-content.css";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { Podium } from "./Podium";
import {
  chosenCount,
  groupsOf,
  isNarrowed,
  noRankFilters,
  passes,
  placed,
  rankFilters,
  rankSearch,
  slimWords,
  subtitleOf,
  unscoredSearch,
  type RankFilters,
  type RankingsView,
  type RankSearch,
} from "./rank";
import { ArcTabs, RankFilterGroups } from "./RankFilters";
import { RankList } from "./RankList";
import "./rankings.css";

// Rankings (phase 41, Bobi's picks in docs/design/rankings-picks.md): the top three on the scene,
// everyone else in score groups below. It filters and counts places in the list it is given;
// every score, word and overall rank comes ready.

const glowTime = 2300;
/** How long each opening lasts: three, two, one, then the rows; or the quick one. */
const openingTime = { full: 2700, quick: 1500 } as const;

/** The full opening plays once per visit to the app. */
let opened = false;

export interface RankingsProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: RankingsView | undefined;
  offline: boolean;
  /** When the kept copy being shown was made; unset for a fresh answer. */
  asOf?: string;
  errorId?: string;
  search: RankSearch;
  onSearch: (next: RankSearch) => void;
  onRetry: () => void;
}

export function RankingsPage({
  scene,
  status,
  view,
  offline,
  asOf,
  errorId,
  search,
  onSearch,
  onRetry,
}: RankingsProps) {
  const navigate = useNavigate();
  const phone = useMediaQuery("(max-width: 700px)");
  const tablet = useMediaQuery("(min-width: 701px) and (max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();

  const filters = rankFilters(search);
  const narrowed = isNarrowed(filters);
  const chosen = chosenCount(filters);

  const [panel, setPanel] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [glow, setGlow] = useState<string>();
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const [opening, setOpening] = useState<"full" | "quick" | "done">(() =>
    opened ? "quick" : "full",
  );
  const past = useScrolledPast(tools);
  const askedGroup = useRef(search.group);
  const moreButton = useRef<HTMLSpanElement>(null);

  const ready = status === "ready" && view !== undefined;
  const none = ready && view.stories.length === 0;
  const listed = ready && !none;
  const rows = ready ? placed(view, filters) : [];
  const groups = ready ? groupsOf(view, rows) : [];
  const filteredTotal = narrowed ? rows.length : undefined;
  const subtitle = listed ? subtitleOf(view, filters, rows.length) : "";
  const unscored = ready ? view.unscored.filter((s) => passes(s, filters)) : [];
  const atTen = rows.filter((r) => r.story.score.showUncapped).length;

  // The opening: over by itself, or at the first scroll, press or key.
  useEffect(() => {
    if (!listed || opening === "done") return;
    opened = true;
    const end = () => {
      setOpening("done");
    };
    const timer = window.setTimeout(end, openingTime[opening]);
    const ends = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const e of ends) window.addEventListener(e, end, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of ends) window.removeEventListener(e, end);
    };
  }, [listed, opening]);

  // Back from a story (22A of the list): the same place, a brief glow, the focus on its link.
  useEffect(() => {
    if (!listed) return;
    const was = comeBack("rankings");
    if (was === null && askedGroup.current === undefined) return;
    const timer = window.setTimeout(() => {
      setOpening("done");
      if (was === null) {
        // From Stats (phase 52): the page opens at that score group. One that stands whole on
        // the podium has no heading of its own, and the podium is where the page starts.
        const heading = document.getElementById(`rk-group-${askedGroup.current ?? ""}`);
        heading?.closest("section")?.scrollIntoView();
        heading?.focus({ preventScroll: true });
        return;
      }
      setGlow(was.id);
      const row = document.querySelector<HTMLElement>(`[data-story="${was.id}"]`);
      if (row === null) return;
      window.scrollTo(0, was.y);
      const link = row.matches("a") ? row : row.querySelector<HTMLElement>("a");
      link?.focus({ preventScroll: true });
    }, 120);
    return () => {
      window.clearTimeout(timer);
    };
  }, [listed]);
  useEffect(() => {
    if (glow === undefined) return;
    const timer = window.setTimeout(() => {
      setGlow(undefined);
    }, glowTime);
    return () => {
      window.clearTimeout(timer);
    };
  }, [glow]);

  const setFilters = (next: RankFilters) => {
    onSearch({ ...search, group: undefined, ...rankSearch(next) });
  };
  const clearAll = () => {
    setFilters(noRankFilters);
  };
  const focusMore = () => {
    moreButton.current?.querySelector("button")?.focus({ preventScroll: true });
  };
  const openFilters = () => {
    if (phone) {
      setSheet(true);
      return;
    }
    setPanel(true);
    window.scrollTo({ top: 0, behavior: motion === "full" ? "smooth" : "auto" });
    focusMore();
  };
  const open = (story: { id: string }) => {
    leaveFor(story.id, "rankings");
  };

  const badge = chosen > 0 && <span className="sl-badge">{formatWhole(chosen)}</span>;
  const clear = narrowed && (
    <Button variant="quiet" onPress={clearAll}>
      Clear all
    </Button>
  );
  const banner = offline && (
    <OfflineBanner force className="sl-banner">
      You’re offline. This is the copy saved on this device.
    </OfflineBanner>
  );
  const listProps = { filters, filteredTotal, glow, onOpen: open };
  const signature = JSON.stringify(rankSearch(filters));

  return (
    <div
      className={cx(
        "lg-page sl-page rk-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `rk-opening-${opening}`,
        (none || status === "failed" || (listed && rows.length === 0)) && "rk-short",
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap">
        <SectionTabs section="side-content" />
        {!phone && banner}
        <div className="rk-stage">
          <header className="rk-head">
            <div className="soft-shade">
              <h1 className="font-serif text-title font-medium">Rankings</h1>
              {status === "loading" && <Skeleton className="sl-sub-skeleton rk-sub-skeleton" />}
              {subtitle !== "" && <p className="sl-subtitle rk-subtitle">{subtitle}</p>}
              {asOf !== undefined && view !== undefined && (
                <p className="sl-asof">
                  <Icon name="history" size={16} />
                  {formatAsOf(asOf)}
                </p>
              )}
            </div>
            {phone && listed && (
              <Button variant="secondary" onPress={openFilters}>
                <Icon name="filters" />
                Filters
                {badge}
              </Button>
            )}
          </header>
          {phone && banner}

          {status === "loading" && (
            <div aria-hidden="true" className={phone ? "rk-cards" : "rk-podium"}>
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  data-level={i}
                  className={
                    phone ? `rk-card-${formatWhole(i)}` : `rk-step rk-step-${formatWhole(i)}`
                  }
                >
                  {!phone && <Skeleton className="rk-cover" />}
                  <Skeleton className={phone ? "rk-card-skeleton" : "rk-block-skeleton"} />
                </div>
              ))}
            </div>
          )}
          {rows.length > 0 && (
            <div key={signature} className={cx(opening === "done" && "rk-changed")}>
              <Podium
                rows={rows}
                filters={filters}
                filteredTotal={filteredTotal}
                glow={glow}
                onOpen={open}
                phone={phone}
              />
            </div>
          )}
        </div>

        {status === "loading" && (
          <Loading>
            <div className="rk-loading">
              <Skeleton className="rk-tools-skeleton" />
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="sl-row-skeleton" />
              ))}
            </div>
          </Loading>
        )}

        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your rankings"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}

        {none && (
          <div className="sl-state">
            <EmptyState
              title="No scored stories yet"
              action={{
                label: "Go to Side content",
                onPress: () => void navigate({ to: "/side-content" }),
              }}
            >
              Rate a side story, and it takes its place here.
            </EmptyState>
          </div>
        )}

        {listed && (
          <>
            <Announce text={subtitle} />
            <div
              ref={setTools}
              className="sl-tools rk-tools"
              onKeyDown={(e) => {
                if (e.key !== "Escape" || !panel) return;
                setPanel(false);
                focusMore();
              }}
            >
              <div className="rk-tool-row" data-rise="">
                <ArcTabs view={view} filters={filters} onChange={setFilters} />
                {!phone && clear}
                {!phone && (
                  <span ref={moreButton} className="contents">
                    <Button
                      variant="secondary"
                      aria-expanded={panel}
                      onPress={() => {
                        setPanel((p) => !p);
                      }}
                    >
                      <Icon name="filters" />
                      More filters
                      {badge}
                      <Icon name={panel ? "chevron-up" : "chevron-down"} />
                    </Button>
                  </span>
                )}
              </div>
              {!phone && panel && (
                <div className="sl-panel rk-panel">
                  <RankFilterGroups
                    view={view}
                    filters={filters}
                    onChange={setFilters}
                    idPrefix="rk-panel"
                  />
                </div>
              )}
            </div>

            {rows.length === 0 ? (
              <div className="sl-nomatch">
                <h2 className="font-serif text-section font-medium">No stories match</h2>
                <p>Nothing matches these filters.</p>
                <Button variant="secondary" onPress={clearAll}>
                  <Icon name="filter-off" />
                  Clear all
                </Button>
              </div>
            ) : (
              <Flip className="sl-list rk-list" motion={motion} signature={signature}>
                <RankList
                  groups={groups}
                  size={phone ? "phone" : tablet ? "tablet" : "laptop"}
                  {...listProps}
                />
              </Flip>
            )}

            {(atTen > 1 || unscored.length > 0) && (
              <div className="rk-foot">
                {atTen > 1 && (
                  <p>
                    {formatCount(atTen, "story", "stories")} show 10.00 because the scale stops at
                    10. Their uncapped value decides the order.
                  </p>
                )}
                <Unscored stories={unscored} filters={filters} onOpen={open} />
              </div>
            )}
          </>
        )}
      </div>

      {listed && past && (
        <div className="sl-slim rk-slim">
          <div className="sl-slim-in">
            <span className="sl-slim-count">{slimWords(view, filters, rows.length)}</span>
            <span className="sl-slim-end">
              {clear}
              <Button variant="secondary" onPress={openFilters}>
                Filters
                {badge}
              </Button>
            </span>
          </div>
        </div>
      )}

      {listed && (
        <Sheet
          isOpen={phone && sheet}
          onOpenChange={setSheet}
          title="Filters"
          short
          className="sl-sheet"
          closeLabel="Close the sheet"
        >
          <div className="sl-sheet-body">
            <RankFilterGroups
              view={view}
              filters={filters}
              onChange={setFilters}
              idPrefix="rk-sheet"
            />
          </div>
          <div className="sl-sheet-foot">
            <Button variant="quiet" onPress={clearAll}>
              Clear all
            </Button>
            <Button
              variant="primary"
              fullWidth
              onPress={() => {
                setSheet(false);
              }}
            >
              Show {formatCount(rows.length, "story", "stories")}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** The stories with no rank: one is named, more are a way to the list of them. */
function Unscored({
  stories,
  filters,
  onOpen,
}: {
  stories: RankingsView["unscored"];
  filters: RankFilters;
  onOpen: (story: { id: string }) => void;
}) {
  const [only] = stories;
  if (only === undefined) return null;
  if (stories.length === 1) {
    return (
      <p>
        1 story has no score, so it has no rank:{" "}
        <Link
          data-story={only.id}
          to="/side-content/$id"
          params={{ id: only.id }}
          onClick={() => {
            onOpen(only);
          }}
        >
          {only.title}
        </Link>
      </p>
    );
  }
  return (
    <p>
      {formatCount(stories.length, "story", "stories")} have no score, so they have no rank.{" "}
      <Link to="/side-content" search={unscoredSearch(filters)}>
        See them on Side content.
      </Link>
    </p>
  );
}
