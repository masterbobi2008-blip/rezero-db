import { useState, type CSSProperties, type KeyboardEvent } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../names/names.css";
import { useOpening } from "../names/useOpening";
import "../side-content/side-content.css";
import type { Change, RubricSearch, Show } from "./address";
import { Rules } from "./Rules";
import { Scoring } from "./Scoring";
import { Versions } from "./Versions";
import type { Asked } from "./Windows";
import "./rubric.css";

// Rubric (phase 60, Bobi's picks in docs/design/rubric-picks.md): the system's name at the top, and
// one stage with three buttons: the rules as one large formula, what was given, and the versions.
// Every number, place and sentence comes ready from the server.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 2300;

export type Size = "laptop" | "tablet" | "phone";

export interface RubricPageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: RubricView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  search: RubricSearch;
  onChange: Change;
  onRetry: () => void;
  onRefresh: () => Promise<RubricView | undefined>;
  /** A save went through: the views are asked for again and the page says so. */
  onSaved: (saved: Schemas["RubricSaved"], what: Asked["kind"] | "part") => Promise<void>;
}

export function RubricPage(props: RubricPageProps) {
  const {
    scene,
    status,
    view,
    offline,
    asOf,
    errorId,
    search,
    onChange,
    onRetry,
    onRefresh,
    onSaved,
  } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const narrow = useMediaQuery("(max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const ready = status === "ready" && view !== undefined;
  // The parts rise into the formula only where both are in sight: the page as it opens by itself.
  const [plain] = useState(
    () => search.show === undefined && search.story === undefined && search.part === undefined,
  );
  const played = useOpening("rubric", ready, openingTime);
  const opening = played === "full" && !plain ? "quick" : played;
  const size: Size = phone ? "phone" : narrow ? "tablet" : "laptop";
  const show = search.show ?? "rules";

  return (
    <div
      className={cx(
        "lg-page sl-page rb-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `rb-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap rb-wrap">
        <SectionTabs section="explore" />
        {offline && (
          <OfflineBanner force className="rb-offline">
            You’re offline. This is the copy saved on this device. You can make changes when you’re
            back.
          </OfflineBanner>
        )}
        {status === "loading" && <Waiting />}
        {status === "failed" && (
          <>
            <h1 className="sr-only">Rubric</h1>
            <div className="sl-state">
              <ErrorState
                title="Couldn't load your rubric"
                action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
              >
                Check your connection and try again.
                {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
              </ErrorState>
            </div>
          </>
        )}
        {ready && (
          <>
            <header className="rb-top">
              <div className="soft-shade soft-shade-tabs rb-title">
                <h1>
                  <span className="sr-only">Rubric: </span>
                  {view.title}
                </h1>
                <p>{view.line}</p>
              </div>
              {asOf !== undefined && (
                <p className="sl-asof rb-asof">
                  <Icon name="history" size={16} />
                  {formatAsOf(asOf)}
                </p>
              )}
            </header>
            <Three view={view} show={show} phone={phone} onChange={onChange} />
            <section
              key={show}
              id="rb-stage"
              role="tabpanel"
              aria-labelledby={`rb-tab-${show}`}
              className="rb-stage"
            >
              {show === "rules" && (
                <Rules
                  view={view}
                  search={search}
                  size={size}
                  smooth={motion === "full"}
                  arriving={opening === "full" && motion === "full"}
                  editing={{
                    code: view.code,
                    phone,
                    offline,
                    open: search.edit === "yes",
                    onOpen: () => {
                      onChange({ edit: "yes" }, true);
                    },
                    onCancel: () => {
                      onChange({ edit: undefined });
                    },
                    onSaved: async (saved) => {
                      await onSaved(saved, "part");
                      onChange({ edit: undefined });
                    },
                    onRefresh,
                  }}
                  onChange={onChange}
                />
              )}
              {show === "scoring" && (
                <Scoring
                  view={view}
                  more={search.more === "open"}
                  smooth={motion === "full"}
                  offline={offline}
                  onChange={onChange}
                  onRefresh={onRefresh}
                />
              )}
              {show === "versions" && (
                <Versions
                  view={view}
                  phone={phone}
                  offline={offline}
                  onChange={onChange}
                  onRefresh={onRefresh}
                  onSaved={async (saved, what) => {
                    await onSaved(saved, what);
                    // The plate whose menu asked may be gone or somewhere else: the focus stays near.
                    requestAnimationFrame(() => {
                      if (document.activeElement === document.body) {
                        document.getElementById("rb-tab-versions")?.focus({ preventScroll: true });
                      }
                    });
                  }}
                />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

const shows: readonly Show[] = ["rules", "scoring", "versions"];

/** The three buttons (1C), each with a small drawing without words. They are tabs. */
function Three({
  view,
  show,
  phone,
  onChange,
}: {
  view: RubricView;
  show: Show;
  phone: boolean;
  onChange: Change;
}) {
  const names: Record<Show, string> = phone
    ? { rules: "Rules", scoring: "Scoring", versions: "Versions" }
    : { rules: "The rules", scoring: "Your scoring", versions: "Versions" };
  const says: Record<Show, string> = {
    rules: view.tabs.parts,
    scoring: view.tabs.rated,
    versions: view.tabs.current,
  };
  const go = (to: Show) => {
    if (to === show) return;
    onChange(
      {
        show: to === "rules" ? undefined : to,
        story: undefined,
        part: undefined,
        edit: undefined,
        more: undefined,
      },
      true,
    );
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const here = shows.indexOf(show);
    const to = {
      ArrowLeft: shows[here - 1] ?? "versions",
      ArrowRight: shows[here + 1] ?? "rules",
      Home: "rules",
      End: "versions",
    }[e.key] as Show | undefined;
    if (to === undefined) return;
    e.preventDefault();
    go(to);
    e.currentTarget.querySelector<HTMLElement>(`#rb-tab-${to}`)?.focus({ preventScroll: true });
  };
  return (
    <div role="tablist" aria-label="Rubric" className="rb-three" onKeyDown={onKeyDown}>
      {shows.map((s, i) => (
        <button
          key={s}
          type="button"
          role="tab"
          id={`rb-tab-${s}`}
          aria-controls="rb-stage"
          aria-selected={s === show}
          tabIndex={s === show ? 0 : -1}
          style={{ "--rb-i": i } as CSSProperties}
          onClick={() => {
            go(s);
          }}
        >
          <span className="rb-three-words">
            <span>{names[s]}</span>
            {!phone && (
              <>
                {" "}
                <small>{says[s]}</small>
              </>
            )}
          </span>
          <Mini view={view} show={s} />
        </button>
      ))}
    </div>
  );
}

function Mini({ view, show }: { view: RubricView; show: Show }) {
  if (show === "rules") {
    return (
      <span aria-hidden="true" className="rb-mini">
        {view.formula.form === "fraction" ? (
          <svg viewBox="0 0 120 42" className="rb-mini-formula">
            <path d="M0 21H24M34 21H100" />
            <path d="M40 9H94M60 33H74" />
          </svg>
        ) : (
          <svg viewBox="0 0 120 42" className="rb-mini-formula">
            <path d="M0 21H24" />
            <path d="M36 21H60M70 21H94" />
          </svg>
        )}
      </span>
    );
  }
  if (show === "scoring") {
    return (
      <span aria-hidden="true" className="rb-mini rb-mini-spread">
        {view.parts.map((part) => (
          <span key={part.id}>
            <i className="rb-mini-track" style={span(part.track)} />
            {part.spread[0]?.bars.map((bar) => (
              <i
                key={String(bar.below)}
                className={cx("rb-mini-fill", bar.below && "rb-below")}
                style={span(bar)}
              />
            ))}
          </span>
        ))}
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="rb-mini rb-mini-versions">
      {[...view.versions]
        .sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }))
        .map((v) => (
          <i key={v.code} className={`rb-pill rb-pill-${v.status}`}>
            {v.code}
          </i>
        ))}
    </span>
  );
}

/** A stretch of the shared scale, as the server placed it. */
export const span = ({ start, length }: { start: string; length: string }): CSSProperties => ({
  left: `${start}%`,
  width: `${length}%`,
});

/** What is coming, in its own shape. */
function Waiting() {
  return (
    <>
      <h1 className="sr-only">Rubric</h1>
      <Loading>
        <div className="rb-waiting">
          <Skeleton className="rb-waiting-title" />
          <Skeleton className="rb-waiting-line" />
          <div className="rb-three">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="rb-waiting-tab" />
            ))}
          </div>
          <Skeleton className="rb-waiting-switch" />
          <Skeleton className="rb-waiting-formula" />
          <div className="rb-plates">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="rb-waiting-plate" />
            ))}
          </div>
        </div>
      </Loading>
    </>
  );
}
