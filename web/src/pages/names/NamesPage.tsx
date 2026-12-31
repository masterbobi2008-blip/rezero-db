import { useMemo, useRef, useState } from "react";
import type { NamesView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { SearchField } from "../../components/SearchField";
import { Loading, Skeleton } from "../../components/Skeleton";
import { snackbar } from "../../components/Snackbar";
import { formatAsOf, formatCount } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Announce } from "../side-content/Announce";
import { Flip } from "../side-content/Flip";
import "../side-content/side-content.css";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { inAddress, partOf, type Change, type NamesSearch, type Sort } from "./address";
import { NameSheet, Panel } from "./Beside";
import { find, inOrder, openingTimes, type Card } from "./find";
import { Dots, SortMenu, type DotsItem } from "./Menus";
import "./names.css";
import { Opened } from "./Opened";
import { Plates } from "./Plates";
import { useOpened } from "./useOpened";
import { useOpening } from "./useOpening";
import { Windows, type Window } from "./Windows";
import type { NamesWords } from "./words";

// A page of names (Bobi's picks in docs/design/characters-picks.md): one big number, the plates,
// and one opened name beside them. Characters (phase 54) and Locations (phase 56) are this page
// with words of their own. Every number, order and sentence comes ready from the server; the page
// only searches in the text it holds.

export interface NamesPageProps {
  words: NamesWords;
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: NamesView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  search: NamesSearch;
  onChange: Change;
  /** Leaves the step that opened a sheet, or takes the open one out of the address. */
  onClosed: (step: boolean) => void;
  onRetry: () => void;
  /** Asks for every view again after a save; answers this page's new one. */
  onRefresh: () => Promise<NamesView | undefined>;
  /** Hides one, or shows it again. */
  onHide: (id: string, stamp: string, hidden: boolean) => Promise<Schemas["NameSaved"] | string>;
}

export function NamesPage(props: NamesPageProps) {
  const { words, scene, status, view, offline, asOf, errorId, search, onRetry } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const narrow = useMediaQuery("(max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const ready = status === "ready" && view !== undefined;
  const opening = useOpening(words.kind, ready, words.opening.end);

  return (
    <div
      className={cx(
        "lg-page sl-page nm-page",
        words.places && "nm-places",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `nm-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap nm-wrap">
        <SectionTabs section="explore" />
        {offline && (
          <OfflineBanner force className="nm-offline">
            You’re offline. This is the copy saved on this device. You can tidy up when you’re back.
          </OfflineBanner>
        )}
        {status === "loading" && <Waiting page={words.page} places={words.places} />}
        {status === "failed" && (
          <>
            <h1 className="sr-only">{words.page}</h1>
            <div className="sl-state">
              <ErrorState
                title={words.failed}
                action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
              >
                Check your connection and try again.
                {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
              </ErrorState>
            </div>
          </>
        )}
        {ready && (
          <Ready
            {...props}
            view={view}
            asOf={asOf}
            search={search}
            size={phone ? "phone" : narrow ? "tablet" : "laptop"}
            arriving={opening === "full" && motion === "full"}
          />
        )}
      </div>
    </div>
  );
}

function Ready({
  words,
  view,
  offline,
  asOf,
  search,
  size,
  arriving,
  onChange,
  onClosed,
  onRefresh,
  onHide,
}: NamesPageProps & {
  view: NamesView;
  size: "laptop" | "tablet" | "phone";
  arriving: boolean;
}) {
  const motion = useEffectiveMotion();
  const tiny = useMediaQuery("(max-width: 340px)");
  const laptop = size === "laptop";
  const sort: Sort = search.sort ?? "stories";
  const [win, setWin] = useState<Window>();
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const past = useScrolledPast(tools);
  const searchBox = useRef<HTMLDivElement>(null);

  const { open, show, close, press } = useOpened({
    kind: words.kind,
    list: view.names,
    openId: search.open,
    laptop,
    busy: win !== undefined,
    onChange,
    onClosed,
    onFocus: (id) => {
      focusPlate(id, searchBox.current);
    },
  });

  const [typed, setTyped] = useState({ text: search.q ?? "", from: search.q ?? "" });
  if (typed.from !== (search.q ?? "")) setTyped({ text: search.q ?? "", from: search.q ?? "" });
  const setQuery = (text: string) => {
    const q = text.trim() === "" ? undefined : text;
    setTyped({ text, from: q ?? "" });
    onChange({ q });
  };

  const cards = useMemo(() => inOrder(view, sort), [view, sort]);
  const searching = typed.text.trim() !== "";
  const found = searching ? find(cards, typed.text) : undefined;
  const foundWords = formatCount(found?.length ?? 0, words.one, words.many);
  const times = useMemo(
    () => (arriving ? openingTimes(view.names, view.steps, words.opening) : undefined),
    [arriving, view, words.opening],
  );

  const saved = async (data: Schemas["NameSaved"], opens?: string) => {
    // Named first: after a merge the open sheet goes on to the one that stays, without closing.
    if (opens !== undefined) show(opens, false);
    await onRefresh();
    setWin(undefined);
    snackbar.success(data.message);
  };
  const hide = async (card: Card) => {
    const result = await onHide(card.id, card.stamp, true);
    if (typeof result === "string") {
      snackbar.error(result);
      return;
    }
    close();
    snackbar.success(
      result.message,
      {
        label: "Undo",
        onPress: () => {
          void onHide(result.id, result.stamp, false).then((back) => {
            if (typeof back === "string") snackbar.error(back);
            else snackbar.success(back.message);
          });
        },
      },
      10_000,
    );
  };

  const menu: DotsItem[] = [
    { id: "rename", label: "Rename", icon: "pencil", off: offline },
    { id: "others", label: "Other names", icon: "list", off: offline },
    { id: "who", label: words.merge, icon: "people", off: offline },
    { id: "hide", label: "Hide", icon: "eye-off", off: offline },
  ];
  const onMenu = (id: string) => {
    if (open === undefined) return;
    if (id === "hide") void hide(open);
    else setWin({ kind: id as "rename" | "others" | "who", id: open.id });
  };
  const opened = (card: Card, headingId?: string) => (
    <Opened
      card={card}
      stories={view.stories}
      pin={words.places}
      after={words.places}
      filter={words.filter}
      part={partOf(search.stories)}
      onPart={(part) => {
        onChange({
          open: card.id,
          stories: part === card.opened?.opensOn ? undefined : inAddress(part),
        });
      }}
      onClose={close}
      menu={menu}
      onMenu={onMenu}
      headingId={headingId}
    />
  );

  const sortMenu = (iconOnly: boolean) => (
    <SortMenu
      sorts={view.sorts}
      sort={sort}
      iconOnly={iconOnly}
      onSort={(next) => {
        onChange({ sort: next === "stories" ? undefined : next });
      }}
    />
  );
  const toSearch = () => {
    window.scrollTo({ top: 0, behavior: motion === "full" ? "smooth" : "auto" });
    searchBox.current?.querySelector("input")?.focus({ preventScroll: true });
  };
  const beside = laptop && open !== undefined;

  return (
    <>
      <header className="nm-top">
        <div className="soft-shade soft-shade-tabs nm-big">
          <h1>
            <span className="sr-only">{view.title}</span>
            <span aria-hidden="true" className="nm-number">
              {view.count}
            </span>
            <span aria-hidden="true" className="nm-number-words">
              <span>{view.noun}</span>
              <span>{view.tail}</span>
            </span>
          </h1>
          {asOf !== undefined && (
            <p className="sl-asof">
              <Icon name="history" size={16} />
              {formatAsOf(asOf)}
            </p>
          )}
        </div>
        <div ref={setTools} className="nm-tools">
          {view.names.length > 0 && (
            <>
              <div ref={searchBox} className="nm-search">
                <SearchField
                  label={words.search}
                  hideLabel
                  placeholder={tiny ? "Search" : words.search}
                  value={typed.text}
                  onChange={setQuery}
                />
              </div>
              {sortMenu(size === "phone")}
            </>
          )}
          <Dots
            label="Tidy up"
            items={[
              { id: "add", label: words.add, icon: "plus", off: offline },
              {
                id: "hidden",
                label: "Hidden by you",
                icon: "eye-off",
                end: String(view.hidden.length),
              },
            ]}
            onAction={(id) => {
              setWin({ kind: id as "add" | "hidden" });
            }}
          />
        </div>
      </header>

      {past && (
        <div className="sl-slim">
          <div className="sl-slim-in">
            <span className="sl-slim-count">{searching ? "Search results" : view.short}</span>
            <div className="sl-slim-end">
              <Button variant="secondary" iconOnly aria-label="Search" onPress={toSearch}>
                <Icon name="search" />
              </Button>
              {sortMenu(size === "phone")}
            </div>
          </div>
        </div>
      )}

      <Announce
        text={
          found === undefined
            ? ""
            : found.length === 0
              ? words.noMatch
              : `${foundWords} for “${typed.text.trim()}”`
        }
      />
      {laptop && <Announce text={open?.name ?? ""} />}

      <div className={cx("nm-columns", beside && "nm-beside")}>
        <Flip
          className="nm-plates"
          motion={motion}
          signature={`${sort} ${beside ? "beside" : "alone"} ${(found ?? cards.map((card) => ({ card }))).map(({ card }) => card.id).join(" ")} ${searching ? "found" : ""}`}
        >
          {view.names.length === 0 ? (
            <EmptyState title={words.nobody.title}>{words.nobody.words}</EmptyState>
          ) : found?.length === 0 ? (
            <div className="nm-nomatch">
              <h2>{words.noMatch}</h2>
              <p>Nothing matches “{typed.text.trim()}”.</p>
              <Button
                variant="secondary"
                onPress={() => {
                  setQuery("");
                  searchBox.current?.querySelector("input")?.focus();
                }}
              >
                Clear the search
              </Button>
            </div>
          ) : (
            <>
              {found !== undefined && (
                <div className="nm-group-head nm-found">
                  <h2>{foundWords}</h2>
                  <span>for “{typed.text.trim()}”</span>
                </div>
              )}
              <Plates
                view={view}
                sort={sort}
                places={words.places}
                found={found}
                size={size}
                open={open?.id}
                beside={beside}
                onOpen={press}
                times={times}
              />
            </>
          )}
        </Flip>
        {beside && <Panel key="panel">{opened(open, "nm-open-name")}</Panel>}
      </div>

      {!laptop && <NameSheet card={open} onClose={close} content={opened} />}
      {win !== undefined && (
        <Windows
          window={win}
          words={words}
          view={view}
          phone={size === "phone"}
          offline={offline}
          onClose={() => {
            setWin(undefined);
          }}
          onSaved={saved}
          onRefresh={onRefresh}
          onWindow={setWin}
        />
      )}
    </>
  );
}

/** Back to the plate of the one that was open; without one (searched away), the search. */
function focusPlate(id: string, box: HTMLElement | null) {
  requestAnimationFrame(() => {
    const plate = document.querySelector<HTMLElement>(`[data-name="${CSS.escape(id)}"]`);
    (plate ?? box?.querySelector("input"))?.focus({ preventScroll: true });
  });
}

/** What is coming, in its own shape. */
function Waiting({ page, places }: { page: string; places: boolean }) {
  const rows = places
    ? ([
        ["large", 1],
        ["medium", 12],
      ] as const)
    : ([
        ["large", 3],
        ["medium", 4],
        ["small", 12],
      ] as const);
  return (
    <>
      <h1 className="sr-only">{page}</h1>
      <Loading>
        <div className="nm-waiting">
          <div className="nm-top">
            <div className="nm-waiting-top">
              <Skeleton className="nm-waiting-number" />
              <Skeleton className="nm-waiting-words" />
            </div>
            <Skeleton className="nm-waiting-tools" />
          </div>
          {rows.map(([kind, length]) => (
            <div
              key={kind}
              className={cx(
                "nm-grid",
                `nm-grid-${kind}`,
                places && kind === "large" && "nm-grid-wide",
              )}
            >
              {Array.from({ length }, (_, i) => (
                <Skeleton key={i} className={`nm-waiting-${kind}`} />
              ))}
            </div>
          ))}
        </div>
      </Loading>
    </>
  );
}
