import { useState } from "react";
import type { RubricVersionView } from "../../../api/calls";
import type { Schemas } from "../../../api/client";
import { Button } from "../../../components/Button";
import { cx } from "../../../components/cx";
import { ErrorState } from "../../../components/ErrorState";
import { Icon } from "../../../components/icons";
import { Loading, Skeleton } from "../../../components/Skeleton";
import { formatAsOf } from "../../../format/format";
import type { SceneKey } from "../../../scenes/scenes";
import { useInstalledApp } from "../../../shell/installed";
import { OfflineBanner } from "../../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../../shell/prefs";
import { useMediaQuery } from "../../../shell/useMediaQuery";
import { Band } from "../../log/Band";
import "../../log/log.css";
import { Dots } from "../../names/Menus";
import "../../names/names.css";
import { useOpening } from "../../names/useOpening";
import "../../side-content/side-content.css";
import { Change as ChangeButton } from "../../story/parts";
import { Plates } from "../Plates";
import type { Size } from "../RubricPage";
import "../rubric.css";
import { dotsOf } from "../Versions";
import { useAsked, VersionWindow, type Asked } from "../Windows";
import type { Change, VersionSearch } from "./address";
import { Changes } from "./Changes";
import "./version.css";

// The page of a version that isn't Current (phase 63, Bobi's picks in
// docs/design/rubric-version-picks.md): what it did to every score. An outlined score belongs to this
// version, a filled chip to the Current one. Every number, place and sentence is the server's.

/** How long the full opening lasts; after it (or at the first press) nothing is held back. */
const openingTime = 2100;

export interface VersionPageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: RubricVersionView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  search: VersionSearch;
  onChange: Change;
  /** To Rubric, on Versions. */
  onBack: () => void;
  onRetry: () => void;
  onRefresh: () => Promise<RubricVersionView | undefined>;
  /** Opens a story's rating with this Draft. */
  onRate: (story: string) => void;
  onSaved: (saved: Schemas["RubricSaved"], what: Asked["kind"] | "part") => Promise<void>;
}

export function VersionPage(props: VersionPageProps) {
  const { scene, status, view, offline, asOf, errorId, search } = props;
  const { onChange, onBack, onRetry, onRefresh, onRate, onSaved } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const narrow = useMediaQuery("(max-width: 1000px)");
  const size: Size = phone ? "phone" : narrow ? "tablet" : "laptop";
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const ready = status === "ready" && view !== undefined;
  // The long opening is for the page as it opens by itself.
  const [plain] = useState(
    () => search.show === undefined && search.story === undefined && search.formula === undefined,
  );
  const played = useOpening("rubric-version", ready, openingTime);
  const opening = played === "full" && !plain ? "quick" : played;
  const [asked, setAsked] = useAsked();

  const card = view?.card;
  const draft = card?.status === "draft";
  // Making a Draft Current is a button of its own; an Archived version has it in the menu.
  const dots = card !== undefined && (
    <Dots
      label={`More for ${card.code}`}
      items={dotsOf(card, offline).filter((item) => !draft || item.id !== "current")}
      onAction={(kind) => {
        setAsked({ code: card.code, kind: kind as Asked["kind"] });
      }}
    />
  );

  return (
    <div
      className={cx(
        "lg-page sl-page rb-page vs-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `vs-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap rb-wrap">
        <div className="vs-way">
          <Button variant="secondary" onPress={onBack}>
            <Icon name="arrow-left" />
            Rubric
          </Button>
          {phone && ready && dots}
        </div>
        {offline && (
          <OfflineBanner force className="rb-offline">
            You’re offline. This is the copy saved on this device. You can make changes when you’re
            back.
          </OfflineBanner>
        )}
        {status === "loading" && <Waiting />}
        {status === "failed" && (
          <>
            <h1 className="sr-only">Rubric version</h1>
            <div className="sl-state">
              <ErrorState
                title="Couldn't load this version"
                action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
              >
                Check your connection and try again.
                {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
              </ErrorState>
            </div>
          </>
        )}
        {ready && card !== undefined && (
          <>
            <header className="vs-head">
              <div className="sl-head-text rb-title">
                <h1>{view.title}</h1>
                <p>{view.line}</p>
              </div>
              {(draft || !phone) && (
                <div className="vs-do">
                  {draft && (
                    <ChangeButton
                      offline={offline}
                      reason="You can make changes when you’re back online"
                      onPress={() => {
                        setAsked({ code: card.code, kind: "current" });
                      }}
                    >
                      Make {card.code} Current
                    </ChangeButton>
                  )}
                  {!phone && dots}
                </div>
              )}
            </header>
            {asOf !== undefined && (
              <p className="sl-asof rb-asof">
                <Icon name="history" size={16} />
                {formatAsOf(asOf)}
              </p>
            )}
            <Changes
              view={view}
              search={search}
              size={size}
              offline={offline}
              smooth={motion === "full"}
              onChange={onChange}
              onRate={onRate}
            />
            <button
              type="button"
              className="vs-formula"
              aria-expanded={search.formula === "open"}
              onClick={() => {
                onChange({
                  formula: search.formula === "open" ? undefined : "open",
                  part: undefined,
                  edit: undefined,
                });
              }}
            >
              <span>{view.formula.line}</span>
              <Icon name={search.formula === "open" ? "chevron-up" : "chevron-down"} />
            </button>
            {search.formula === "open" && (
              <section aria-label="The parts" className="vs-parts">
                <Plates
                  parts={view.parts}
                  part={search.part}
                  phone={phone}
                  smooth={motion === "full"}
                  editing={
                    draft
                      ? {
                          code: card.code,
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
                        }
                      : undefined
                  }
                  onChange={onChange}
                />
              </section>
            )}
            {asked !== undefined && (
              <VersionWindow
                asked={asked}
                card={card}
                now={view.now ?? ""}
                phone={phone}
                offline={offline}
                onClose={() => {
                  setAsked(undefined);
                }}
                onRefresh={onRefresh}
                onSaved={async (saved) => {
                  setAsked(undefined);
                  await onSaved(saved, asked.kind);
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** What is coming, in its own shape. */
function Waiting() {
  return (
    <>
      <h1 className="sr-only">Rubric version</h1>
      <Loading>
        <div className="vs-waiting">
          <Skeleton className="rb-waiting-title" />
          <Skeleton className="rb-waiting-line" />
          <div className="vs-three">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="vs-waiting-tab" />
            ))}
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="vs-waiting-row" />
          ))}
        </div>
      </Loading>
    </>
  );
}
