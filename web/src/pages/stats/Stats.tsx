import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { StatsView } from "../../api/calls";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { InfoIcon } from "../../components/InfoIcon";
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
import "../side-content/side-content.css";
import type { Change, StatsSearch } from "./address";
import { hasOpened, markOpened } from "./device";
import { MoreStats } from "./More";
import { Stage } from "./Stage";
import "./stats.css";

// Stats (phase 52, Bobi's picks in docs/design/stats-picks.md): the total at the top, one stage
// with three charts, four figures under it and the smaller facts behind a line. Every number,
// word and height comes ready from the server; the page only decides what fits.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 1500;

export interface StatsProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: StatsView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  search: StatsSearch;
  onChange: Change;
  onRetry: () => void;
}

export function StatsPage(props: StatsProps) {
  const { scene, status, view, offline, asOf, errorId, search, onChange, onRetry } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const narrow = useMediaQuery("(max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [opening, setOpening] = useState<"full" | "quick" | "done">(() =>
    hasOpened() ? "quick" : "full",
  );
  const ready = status === "ready" && view !== undefined;

  useEffect(() => {
    if (!ready || opening === "done") return;
    markOpened();
    const end = () => {
      setOpening("done");
    };
    const timer = window.setTimeout(end, openingTime);
    const ends = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const e of ends) window.addEventListener(e, end, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of ends) window.removeEventListener(e, end);
    };
  }, [ready, opening]);

  return (
    <div
      className={cx(
        "lg-page sl-page sa-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `sa-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap sa-wrap">
        <SectionTabs section="reading" />
        {offline && (
          <OfflineBanner force className="sa-offline">
            You’re offline. This is the copy saved on this device.
          </OfflineBanner>
        )}
        {status === "loading" && <Waiting />}
        {status === "failed" && (
          <>
            <h1 className="sr-only">Stats</h1>
            <div className="sl-state">
              <ErrorState
                title="Couldn't load your stats"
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
            <Top view={view} asOf={asOf} />
            <Stage
              view={view}
              search={search}
              size={phone ? "phone" : narrow ? "tablet" : "laptop"}
              smooth={motion === "full"}
              arriving={opening === "full"}
              onChange={onChange}
            />
            <dl className="sa-figures">
              {view.figures.map((figure, i) => (
                <div key={figure.label}>
                  <dt>
                    {figure.label}
                    {/* The second one is the reading days. */}
                    {i === 1 && view.daysInfo !== undefined && (
                      <InfoIcon info={view.daysInfo} from="stats" />
                    )}
                  </dt>
                  <dd>{figure.value}</dd>
                </div>
              ))}
            </dl>
            {view.more !== undefined && (
              <MoreStats
                more={view.more}
                open={search.more === "open"}
                smooth={motion === "full"}
                onOpen={(open) => {
                  onChange({ more: open ? "open" : undefined });
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The pages read, big, with their two lines and the pace. */
function Top({ view, asOf }: { view: StatsView; asOf: string | undefined }) {
  const navigate = useNavigate();
  return (
    <header className="sa-top">
      <div className="soft-shade soft-shade-tabs sa-big">
        <h1>
          <span className="sr-only">{view.title}</span>
          <span aria-hidden="true" className="sa-number">
            {view.pages}
          </span>
          <span aria-hidden="true" className="sa-number-words">
            {view.words.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        </h1>
        <p>
          {view.line}
          {view.paceInfo !== undefined && <InfoIcon info={view.paceInfo} from="stats" />}
        </p>
      </div>
      {asOf !== undefined && (
        <p className="sl-asof sa-asof">
          <Icon name="history" size={16} />
          {formatAsOf(asOf)}
        </p>
      )}
      {!view.started && (
        <div className="sa-start">
          <Button variant="primary" onPress={() => void navigate({ to: "/log" })}>
            <Icon name="plus" />
            Log reading
          </Button>
        </div>
      )}
    </header>
  );
}

/** What is coming, in its own shape. */
function Waiting() {
  return (
    <>
      <h1 className="sr-only">Stats</h1>
      <Loading>
        <div className="sa-waiting">
          <div className="sa-waiting-top">
            <Skeleton className="sa-waiting-number" />
            <Skeleton className="sa-waiting-words" />
          </div>
          <Skeleton className="sa-waiting-line" />
          <div className="sa-tabs">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="sa-waiting-tab" />
            ))}
          </div>
          <Skeleton className="sa-waiting-title" />
          <Skeleton className="sa-waiting-chart" />
          <div className="sa-figures">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="sa-waiting-figure" />
            ))}
          </div>
        </div>
      </Loading>
    </>
  );
}
