import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { Icon, type IconName } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { SearchField } from "../../components/SearchField";
import { Loading, Skeleton } from "../../components/Skeleton";
import { Switch } from "../../components/Switch";
import { ToggleButton } from "../../components/ToggleButton";
import { Tooltip } from "../../components/Tooltip";
import { formatAsOf, formatCount, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { comeBack, leaveFor } from "./comingBack";
import {
  filtersFrom,
  firstDir,
  isFiltered,
  matches,
  moreCount,
  noFilters,
  searchFrom,
  sortFrom,
  sortText,
  type Filters,
  type ListSearch,
  type SortDir,
  type SortKey,
  type ViewKey,
} from "./filter";
import { FilterGroups, StatusChips } from "./Filters";
import { Flip } from "./Flip";
import { groupsOf, type Group } from "./groups";
import type { SideView, Story } from "./model";
import { storedTogether, storedView, storeTogether, storeView, viewFrom } from "./prefs";
import { Card, CoverCard, TableRow } from "./Rows";
import { FilterSheet, PeekSheet, SortSheet } from "./Sheets";
import "./side-content.css";

// The Side content list (phase 31, Bobi's picks in docs/design/side-content-list-picks.md): a
// tall scene band behind the header and tools, then "Reading now" and the arcs as a table on the
// laptop and tablet, cards on the phone, or a covers grid. The search, filters, arc tab, sort,
// view and "Keep arcs together" live in the address. It only matches, counts and orders the rows
// it is given: every score and average comes ready.

/** Something to have open when the page arrives (a sample state of the preview). */
export type Preset = "back" | "more" | "peek" | "scrolled" | undefined;

export interface SideContentProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: SideView | undefined;
  offline: boolean;
  errorId?: string;
  search: ListSearch;
  onSearch: (next: ListSearch, replace?: boolean) => void;
  onRetry: () => void;
  preset?: Preset;
}

const offlineWords =
  "You’re offline. This is the copy saved on this device. You can add entries when you’re back.";

const columns: readonly [string, SortKey | undefined][] = [
  ["Name", "name"],
  ["Score", "score"],
  ["Status", "status"],
  ["Pages", "pages"],
  ["Placement", "placement"],
  ["Main characters", undefined],
  ["Camp", "camp"],
];

const views: readonly [ViewKey, string, IconName][] = [
  ["comfortable", "Comfortable", "rows-comfortable"],
  ["compact", "Compact", "rows-compact"],
  ["covers", "Covers", "grid"],
];

/** Whether the tools have scrolled under the top bar (the slim bar then shows). */
function useScrolledPast(el: HTMLElement | null): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (el === null) return;
    const look = () => {
      // The top bar's height, or the camera cut-out's in the installed app.
      const top = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      setPast(window.scrollY > 0 && el.getBoundingClientRect().bottom < top);
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, [el]);
  return past;
}

/** Says the count once it has stopped changing (debounced while typing), never on arrival. */
function Announce({ text }: { text: string }) {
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

function AddEntry({ offline, onPress }: { offline: boolean; onPress: () => void }) {
  const button = (
    <Button
      variant="secondary"
      aria-disabled={offline ? "true" : undefined}
      onPress={offline ? undefined : onPress}
    >
      <Icon name="plus" />
      Add entry
    </Button>
  );
  // Offline it stays where it is, unavailable, with its reason (the banner says it too).
  return (
    <span className={cx("sl-add", offline && "sl-add-off")}>
      {offline ? <Tooltip text={offlineWords}>{button}</Tooltip> : button}
    </span>
  );
}

function ViewToggle({ view, onView }: { view: ViewKey; onView: (view: ViewKey) => void }) {
  return (
    <div role="group" aria-label="View" className="sl-views">
      {views.map(([key, words, icon]) => (
        <Tooltip key={key} text={words}>
          <ToggleButton
            aria-label={words}
            isSelected={view === key}
            onChange={() => {
              onView(key);
            }}
          >
            <Icon name={icon} />
          </ToggleButton>
        </Tooltip>
      ))}
    </div>
  );
}

export function SideContentPage({
  scene,
  status,
  view,
  offline,
  errorId,
  search,
  onSearch,
  onRetry,
  preset,
}: SideContentProps) {
  const navigate = useNavigate();
  const phone = useMediaQuery("(max-width: 700px)");
  const tablet = useMediaQuery("(min-width: 701px) and (max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();

  const filters = filtersFrom(search);
  const sort = sortFrom(search.sort);
  const viewKey = viewFrom(search.view) ?? storedView();
  const together = search.together === undefined ? storedTogether() : search.together === 1;

  const [panel, setPanel] = useState(preset === "more" && !phone);
  const [sheet, setSheet] = useState<"filters" | "sort" | null>(
    preset === "more" && phone ? "filters" : null,
  );
  const [peekId, setPeekId] = useState(preset === "peek" && phone ? "sample-22" : undefined);
  const [searching, setSearching] = useState(filters.q !== "");
  const [glow, setGlow] = useState(preset === "back" ? "sample-8" : undefined);
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const [entered, setEntered] = useState(false);
  const past = useScrolledPast(tools);
  const searchBox = useRef<HTMLDivElement>(null);

  // The words in the search box: kept here so typing never jumps, and taken from the address
  // again when the address changes by itself (Back, a preset).
  const [typed, setTyped] = useState({ text: filters.q, from: filters.q });
  if (typed.from !== filters.q) {
    setTyped({ text: filters.q, from: filters.q });
    if (filters.q !== "") setSearching(true);
  }

  const setFilters = (next: Filters, replace = false) => {
    onSearch({ ...search, ...searchFrom(next) }, replace);
  };
  const setQuery = (text: string) => {
    setTyped({ text, from: text });
    setFilters({ ...filters, q: text }, true);
  };
  const clearAll = () => {
    setTyped({ text: "", from: "" });
    setSearching(false);
    setFilters(noFilters);
  };
  const setSort = (key: SortKey, dir: SortDir) => {
    onSearch({ ...search, sort: sortText(key, dir) });
  };
  const setView = (next: ViewKey) => {
    storeView(next);
    onSearch({ ...search, view: next === "comfortable" ? undefined : next }, true);
  };
  const setTogether = (next: boolean) => {
    storeTogether(next);
    onSearch({ ...search, together: next ? undefined : 0 }, true);
  };

  // A remembered view or "Keep arcs together" that isn't the default shows in the address.
  useEffect(() => {
    const next: ListSearch = { ...search };
    if (search.view === undefined && storedView() !== "comfortable") next.view = storedView();
    if (search.together === undefined && !storedTogether()) next.together = 0;
    if (next.view !== search.view || next.together !== search.together) onSearch(next, true);
    // Only when the page arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = status === "ready" && view !== undefined;
  const groups = ready ? groupsOf(view, filters, sort, together) : [];
  const visible = ready ? view.stories.filter((s) => matches(s, filters)).length : 0;
  const total = ready ? view.stories.length : 0;
  const firstDay = ready && total === 0;
  const filtered = isFiltered(filters);
  const showing = `Showing ${formatWhole(visible)} of ${formatCount(total, "story", "stories")}`;
  const showingPhone = `${formatWhole(visible)} of ${formatCount(total, "story", "stories")}`;
  const readingNow = ready ? view.stories.filter((s) => s.status === "reading").length : 0;
  const chosen = moreCount(filters);
  const flat = sort.key !== "arc" && !together;

  // Rows come in one after another only when the page opens.
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      setEntered(true);
    }, 1400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready]);

  // Back from a story (22A): the same scroll place, a brief glow, and the focus on its link.
  useEffect(() => {
    if (!ready) return;
    const was = comeBack();
    const id = was?.id ?? (preset === "back" ? "sample-8" : undefined);
    if (id === undefined) return;
    const timer = window.setTimeout(() => {
      setGlow(id);
      const row = [...document.querySelectorAll<HTMLElement>(`[data-story="${id}"]`)].at(-1);
      if (row === undefined) return;
      if (was !== null) window.scrollTo(0, was.y);
      else row.scrollIntoView({ block: "center" });
      const link = row.querySelector<HTMLElement>("a, button");
      link?.focus({ preventScroll: true });
    }, 120);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready, preset]);
  useEffect(() => {
    if (glow === undefined) return;
    const timer = window.setTimeout(() => {
      setGlow(undefined);
    }, 2300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [glow]);
  useEffect(() => {
    if (!ready || preset !== "scrolled") return;
    const timer = window.setTimeout(() => {
      document.getElementById("sl-group-arc-2")?.scrollIntoView({ block: "start" });
    }, 120);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready, preset]);

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: motion === "full" ? "smooth" : "auto" });
  };
  const focusSearch = () => {
    toTop();
    setSearching(true);
    window.setTimeout(() => {
      searchBox.current?.querySelector("input")?.focus({ preventScroll: true });
    }, 0);
  };
  const openFilters = () => {
    if (phone) setSheet("filters");
    else {
      setPanel(true);
      toTop();
    }
  };
  const open = (story: Story) => {
    leaveFor(story.id);
  };
  const openStory = (story: Story) => {
    setPeekId(undefined);
    leaveFor(story.id);
    void navigate({ to: "/side-content/$id", params: { id: story.id } });
  };
  const add = () => void navigate({ to: "/side-content/new" });

  const filterProps =
    view === undefined
      ? undefined
      : {
          view,
          filters,
          onChange: (f: Filters) => {
            setFilters(f);
          },
        };

  const searchField = (
    <div ref={searchBox} className="sl-search">
      <SearchField
        label="Search stories"
        hideLabel
        placeholder="Search stories"
        value={typed.text}
        onChange={setQuery}
        autoFocus={phone && searching && typed.text === ""}
      />
    </div>
  );

  const moreButton = (
    <Button
      variant="secondary"
      aria-expanded={phone ? undefined : panel}
      onPress={() => {
        if (phone) setSheet("filters");
        else setPanel((p) => !p);
      }}
    >
      <Icon name="filters" />
      More filters
      {chosen > 0 && <span className="sl-badge">{formatWhole(chosen)}</span>}
      {!phone && <Icon name={panel ? "chevron-up" : "chevron-down"} />}
    </Button>
  );

  const headingCells = columns.slice(0, tablet ? 4 : 7).map(([words, key]) => {
    const active = key !== undefined && sort.key === key;
    return (
      <div
        key={words}
        role="columnheader"
        aria-sort={
          key === undefined
            ? undefined
            : active
              ? sort.dir === "asc"
                ? "ascending"
                : "descending"
              : "none"
        }
        className="sl-th"
      >
        {key === undefined ? (
          words
        ) : (
          <Button
            variant="quiet"
            aria-label={
              active
                ? `Sorted by ${words}, ${directionWords(key, sort.dir)}. Change the order`
                : `Sort by ${words}`
            }
            onPress={() => {
              setSort(key, active ? (sort.dir === "asc" ? "desc" : "asc") : firstDir(key));
            }}
          >
            {words}
            <Icon
              name={active ? (sort.dir === "asc" ? "arrow-up" : "arrow-down") : "sort"}
              size={16}
            />
          </Button>
        )}
      </div>
    );
  });

  const head = (group: Group) => (
    <>
      {group.kind === "reading" && <span aria-hidden="true" className="sl-ember" />}
      <h2 className={group.kind === "flat" ? "sr-only" : "sl-group-title"}>{group.title}</h2>
      {group.kind !== "flat" && <span className="sl-group-count">{group.count}</span>}
      {group.average !== undefined && (
        <span className="sl-average">
          <span className="sl-group-count">average</span>
          <ScoreChip score={group.average} />
        </span>
      )}
    </>
  );

  /** A row's place in the whole list, for the opening's one-after-another. */
  const place = (group: Group, i: number) =>
    groups.slice(0, groups.indexOf(group)).reduce((n, g) => n + g.stories.length, i);

  const list = (): ReactNode => {
    if (viewKey === "covers") {
      return groups.map((group) => (
        <section
          key={group.key}
          id={`sl-group-${group.key}`}
          aria-label={group.title}
          className={cx("sl-group", `sl-group-${group.kind}`)}
        >
          <div className="sl-group-head">{head(group)}</div>
          <ul className="sl-covers">
            {group.stories.map((story, i) => (
              <CoverCard
                key={story.id}
                story={story}
                group={group}
                i={place(group, i)}
                glow={glow === story.id && group.kind !== "reading"}
                onOpen={open}
              />
            ))}
          </ul>
        </section>
      ));
    }
    if (phone) {
      return groups.map((group) => (
        <section
          key={group.key}
          id={`sl-group-${group.key}`}
          aria-label={group.title}
          className={cx("sl-group", `sl-group-${group.kind}`)}
        >
          <div className="sl-group-head">{head(group)}</div>
          <ul className="sl-cards">
            {group.stories.map((story, i) => (
              <Card
                key={story.id}
                story={story}
                group={group}
                i={place(group, i)}
                glow={glow === story.id && group.kind !== "reading"}
                onPeek={(s) => {
                  setPeekId(s.id);
                }}
              />
            ))}
          </ul>
        </section>
      ));
    }
    return (
      <div role="table" aria-label="Side stories" className="sl-table">
        <div role="rowgroup">
          <div role="row" className="sl-headrow">
            {headingCells}
          </div>
        </div>
        {groups.map((group) => (
          <div
            key={group.key}
            role="rowgroup"
            id={`sl-group-${group.key}`}
            className={cx("sl-group", `sl-group-${group.kind}`)}
          >
            <div role="row" className="sl-group-head">
              <div role="cell" aria-colspan={tablet ? 4 : 7}>
                {head(group)}
              </div>
            </div>
            {group.stories.map((story, i) => (
              <TableRow
                key={story.id}
                story={story}
                group={group}
                i={place(group, i)}
                tablet={tablet}
                glow={glow === story.id && group.kind !== "reading"}
                openCover={
                  preset === "peek" && story.id === "sample-22" && group.kind !== "reading"
                }
                onOpen={open}
              />
            ))}
          </div>
        ))}
      </div>
    );
  };

  const peek = view?.stories.find((s) => s.id === peekId);

  return (
    <div
      className={cx(
        "lg-page sl-page",
        installed && "sl-installed",
        viewKey === "compact" && "sl-compact",
        !entered && motion !== "off" && "sl-entering",
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap">
        {!phone && offline && (
          <OfflineBanner force className="relative mt-4">
            {offlineWords}
          </OfflineBanner>
        )}
        <header className="sl-head" data-offline={offline ? "" : undefined}>
          <div className="sl-head-text">
            <h1 className="font-serif text-title font-medium">Side content</h1>
            {status === "loading" && <Skeleton className="sl-sub-skeleton" />}
            {firstDay && <p className="sl-subtitle">No stories yet</p>}
            {ready && !firstDay && (
              <p className="sl-subtitle">
                {formatCount(total, "story", "stories")}
                {readingNow > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span aria-hidden="true" className="sl-ember" />
                    {formatWhole(readingNow)} reading now
                  </>
                )}
              </p>
            )}
            {offline && view !== undefined && (
              <p className="sl-asof">
                <Icon name="history" size={16} />
                {formatAsOf(view.madeAt)}
              </p>
            )}
          </div>
          {status !== "failed" && !firstDay && (
            <div className="sl-head-tools">
              {!phone && searchField}
              <AddEntry offline={offline} onPress={add} />
            </div>
          )}
        </header>
        {phone && offline && (
          <OfflineBanner force className="relative mt-4">
            {offlineWords}
          </OfflineBanner>
        )}

        {status === "loading" && (
          <Loading>
            <div className="sl-loading">
              <div className="sl-statuses">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="sl-chip-skeleton" />
                ))}
              </div>
              <Skeleton className="sl-showing-skeleton" />
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="sl-row-skeleton" />
              ))}
            </div>
          </Loading>
        )}

        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your side stories"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}

        {firstDay && (
          <div className="sl-state">
            <EmptyState title="No side stories yet" action={{ label: "Add entry", onPress: add }}>
              Add your first one to start the list.
            </EmptyState>
          </div>
        )}

        {ready && !firstDay && filterProps && (
          <>
            <div ref={setTools} className="sl-tools">
              {phone &&
                (searching ? (
                  <div className="sl-phone-search">
                    {searchField}
                    <Button
                      variant="secondary"
                      iconOnly
                      aria-label="Close the search"
                      onPress={() => {
                        setSearching(false);
                        setQuery("");
                      }}
                    >
                      <Icon name="close" />
                    </Button>
                  </div>
                ) : (
                  <div className="sl-phone-tools">
                    <Button
                      variant="secondary"
                      iconOnly
                      aria-label="Search"
                      onPress={() => {
                        setSearching(true);
                      }}
                    >
                      <Icon name="search" />
                    </Button>
                    {moreButton}
                    <Button
                      variant="secondary"
                      onPress={() => {
                        setSheet("sort");
                      }}
                    >
                      <Icon name="sort" />
                      Sort
                    </Button>
                  </div>
                ))}
              <div className="sl-tool-row">
                <StatusChips {...filterProps} />
                {!phone && moreButton}
              </div>
              {!phone && panel && (
                <div className="sl-panel">
                  <FilterGroups {...filterProps} idPrefix="sl-panel" />
                  <div className="sl-panel-foot">
                    <Button
                      variant="quiet"
                      onPress={() => {
                        setPanel(false);
                      }}
                    >
                      Hide filters
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="sl-showing">
              <p>
                {showing} · scores use rubric {view.rubric.code}
              </p>
              <Announce text={showing} />
              {filtered && (
                <Button variant="quiet" onPress={clearAll}>
                  Clear all
                </Button>
              )}
              {!phone && sort.key !== "arc" && (
                <Switch isSelected={together} onChange={setTogether}>
                  Keep arcs together
                </Switch>
              )}
              <ViewToggle view={viewKey} onView={setView} />
            </div>

            <div role="group" aria-label="Arcs" className="sl-arcs">
              {[0, ...view.arcs.filter((a) => a.stories > 0).map((a) => a.arc.number)].map(
                (arc) => (
                  <ToggleButton
                    key={arc}
                    isSelected={filters.arc === arc}
                    onChange={() => {
                      setFilters({ ...filters, arc });
                    }}
                  >
                    {arc === 0 ? "All" : view.arcs.find((a) => a.arc.number === arc)?.arc.label}
                    <span className="sl-n">
                      {formatWhole(
                        view.stories.filter(
                          (s) => (arc === 0 || s.arc.number === arc) && matches(s, filters, "arc"),
                        ).length,
                      )}
                    </span>
                  </ToggleButton>
                ),
              )}
            </div>

            {visible === 0 ? (
              <div className="sl-nomatch">
                <h2 className="font-serif text-section font-medium">No stories match</h2>
                <p>
                  {filters.q.trim() === ""
                    ? "Nothing matches these filters."
                    : `Nothing matches "${filters.q.trim()}" with these filters.`}
                </p>
                <Button variant="secondary" onPress={clearAll}>
                  <Icon name="filter-off" />
                  Clear all
                </Button>
              </div>
            ) : (
              <Flip
                className={cx("sl-list", flat && "sl-flat")}
                motion={motion}
                signature={`${JSON.stringify(searchFrom(filters))}|${sort.key}-${sort.dir}|${String(together)}|${viewKey}`}
              >
                {list()}
              </Flip>
            )}
          </>
        )}
      </div>

      {ready && !firstDay && past && (
        <div className="sl-slim">
          <div className="sl-slim-in">
            <Button variant="secondary" iconOnly aria-label="Search" onPress={focusSearch}>
              <Icon name="search" />
            </Button>
            <span className="sl-slim-count">{phone ? showingPhone : showing}</span>
            <span className="sl-slim-end">
              <Button variant="secondary" onPress={openFilters}>
                Filters
                {filters.statuses.length + chosen > 0 && (
                  <span className="sl-badge">{formatWhole(filters.statuses.length + chosen)}</span>
                )}
              </Button>
              {!phone && filtered && (
                <Button variant="quiet" onPress={clearAll}>
                  Clear all
                </Button>
              )}
            </span>
          </div>
        </div>
      )}

      {filterProps !== undefined && (
        <FilterSheet
          {...filterProps}
          isOpen={phone && sheet === "filters"}
          onClose={() => {
            setSheet(null);
          }}
          shown={visible}
          onClear={clearAll}
        />
      )}
      <SortSheet
        isOpen={phone && sheet === "sort"}
        onClose={() => {
          setSheet(null);
        }}
        sort={sort}
        onSort={setSort}
        together={together}
        onTogether={setTogether}
      />
      <PeekSheet
        story={phone ? peek : undefined}
        onClose={() => {
          setPeekId(undefined);
        }}
        onLog={() => void navigate({ to: "/log" })}
        onOpenStory={openStory}
      />
    </div>
  );
}

/** "high to low", "A to Z": the words for a sort's direction. */
function directionWords(key: SortKey, dir: SortDir): string {
  if (key === "score" || key === "pages" || key === "placement") {
    return dir === "desc" ? "high to low" : "low to high";
  }
  return dir === "asc" ? "A to Z" : "Z to A";
}
