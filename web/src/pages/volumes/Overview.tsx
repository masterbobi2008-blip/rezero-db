import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { VolumesView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { SectionTabs } from "../../shell/SectionTabs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../side-content/side-content.css";
import { Dot, Fold, Progress, rise, VolumeCover } from "./parts";
import { Shelf, ShelfSkeleton } from "./Shelf";
import { hasOpened, leaveOverview, markOpened, overviewAt, type ArcKey } from "./visit";
import "./volumes.css";

// The Volumes overview (phase 45, Bobi's picks in docs/design/volumes-picks.md): every volume on
// one long shelf, and the list under it by arc. Every word, share and height comes ready.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 2200;

export const offlineWords =
  "You’re offline. This is the copy saved on this device. You can make changes when you’re back.";

export interface OverviewProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: VolumesView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  onRetry: () => void;
}

export function VolumesOverview({
  scene,
  status,
  view,
  offline,
  asOf,
  errorId,
  onRetry,
}: OverviewProps) {
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const step = useLocation({ select: (l) => l.state.__TSR_key });
  const [was] = useState(() => overviewAt(step));
  const [touched, setTouched] = useState<ReadonlyMap<ArcKey, boolean>>(
    () => new Map(was?.open.map((key) => [key, true])),
  );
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

  // Back from a volume: the same place on the page.
  useEffect(() => {
    if (!ready || was === null) return;
    const timer = window.setTimeout(() => {
      window.scrollTo(0, was.y);
    }, 60);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready, was]);

  // Your arc starts open, unless the page comes back as it was left.
  const isOpen = (key: ArcKey, first: boolean) => touched.get(key) ?? (was === null && first);
  const toggle = (key: ArcKey, first: boolean) => {
    const next = !isOpen(key, first);
    setTouched((t) => new Map(t).set(key, next));
  };
  const leave = () => {
    if (view === undefined) return;
    const open: ArcKey[] = view.arcs.filter((a) => isOpen(a.number, a.open)).map((a) => a.number);
    if (isOpen("ahead", false)) open.push("ahead");
    leaveOverview(step, open);
  };

  const banner = offline && (
    <OfflineBanner force className="vl-banner relative mt-4">
      {offlineWords}
    </OfflineBanner>
  );

  return (
    <div
      className={cx(
        "lg-page sl-page vl-page vl-overview",
        installed && "sl-installed",
        status === "failed" && "vl-short",
        opening !== "done" && motion !== "off" && `vl-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap vl-wrap">
        <SectionTabs section="reading" />
        {!phone && banner}
        <header className="vl-head">
          <div className="soft-shade soft-shade-tabs vl-head-text">
            <h1 className="font-serif text-title font-medium">{ready ? view.title : "Volumes"}</h1>
            {status === "loading" && <Skeleton className="sl-sub-skeleton" />}
            {ready && view.line !== "" && <p className="sl-subtitle vl-subtitle">{view.line}</p>}
            {ready && asOf !== undefined && (
              <p className="sl-asof">
                <Icon name="history" size={16} />
                {formatAsOf(asOf)}
              </p>
            )}
          </div>
        </header>
        {phone && banner}

        {status === "loading" && (
          <>
            <ShelfSkeleton />
            <Loading>
              <div className="vl-loading">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="sl-row-skeleton" />
                ))}
              </div>
            </Loading>
          </>
        )}

        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your volumes"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}

        {ready && (
          <>
            <Shelf arcs={view.shelf} at={view.at} motion={motion} onLeave={leave} />
            <div className="vl-list">
              {view.arcs.map((arc, i) => (
                <section key={arc.number} data-rise="" style={rise(i)}>
                  <Fold
                    id={`vl-arc-${String(arc.number)}`}
                    title={arc.label}
                    line={arc.line}
                    open={isOpen(arc.number, arc.open)}
                    onToggle={() => {
                      toggle(arc.number, arc.open);
                    }}
                  >
                    <ul className="vl-rows">
                      {arc.volumes.map((volume) => (
                        <Row key={volume.number} volume={volume} onLeave={leave} />
                      ))}
                    </ul>
                  </Fold>
                </section>
              ))}
              {view.ahead !== undefined && (
                <section data-rise="" style={rise(view.arcs.length)}>
                  <Fold
                    id="vl-ahead"
                    title={view.ahead.label}
                    line={view.ahead.line}
                    open={isOpen("ahead", false)}
                    onToggle={() => {
                      toggle("ahead", false);
                    }}
                  >
                    {view.ahead.arcs.map((arc) => (
                      <div key={arc.label} className="vl-ahead">
                        <h3>{arc.label}</h3>
                        <ul aria-label={arc.label}>
                          {arc.numbers.map((n) => (
                            <li key={n}>
                              <Link
                                to="/volumes/$number"
                                params={{ number: String(n) }}
                                aria-label={`Volume ${formatWhole(n)}`}
                                state={{ fromVolumes: true }}
                                onClick={leave}
                                className="vl-number"
                              >
                                {formatWhole(n)}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </Fold>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** One volume of an open arc: its cover, its name, and its state with its pages. */
function Row({ volume, onLeave }: { volume: Schemas["VolumeRow"]; onLeave: () => void }) {
  return (
    <li>
      <Link
        to="/volumes/$number"
        params={{ number: String(volume.number) }}
        state={{ fromVolumes: true }}
        onClick={onLeave}
        className="vl-row"
      >
        <VolumeCover volume={volume.number} state={volume.state} cover={volume.cover} />
        <span className="vl-row-text">
          <span className="vl-row-name">{volume.name}</span>
          <span className="vl-row-line">
            <Dot state={volume.state} />
            <span>
              {volume.status}
              {volume.line !== "" && ` · ${volume.line}`}
            </span>
          </span>
          {volume.fill !== undefined && <Progress fill={volume.fill} className="vl-row-track" />}
        </span>
      </Link>
    </li>
  );
}
