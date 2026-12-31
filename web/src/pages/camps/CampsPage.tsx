import type { CampsView } from "../../api/calls";
import { cx } from "../../components/cx";
import { EmptyState } from "../../components/EmptyState";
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
import { inAddress, partOf, type NamesSearch } from "../names/address";
import { NameSheet, Panel } from "../names/Beside";
import "../names/names.css";
import { Opened } from "../names/Opened";
import { useOpened } from "../names/useOpened";
import { useOpening } from "../names/useOpening";
import { Announce } from "../side-content/Announce";
import { Flip } from "../side-content/Flip";
import "../side-content/side-content.css";
import "./camps.css";
import { Shelves, type Shelf } from "./Shelves";

// The Camps page (phase 58, Bobi's picks in docs/design/camps-picks.md): every camp is a shelf,
// every story one book on it, and one opened camp beside them in the panel of Characters and
// Locations. Nothing is edited here; the camp is set on the story. Every number, order, height and
// sentence comes ready from the server; how many books fit on a plank is the page's own business.

/** What the address holds: which camp is open, and which part of its stories. */
export type CampsSearch = Pick<NamesSearch, "open" | "stories" | "scene">;

/** How long the first opening of a visit lasts. */
const openingTime = 1600;

export interface CampsPageProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  view: CampsView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  search: CampsSearch;
  /** Changes the address; `step` makes it a step for the Back button. */
  onChange: (next: CampsSearch, step?: boolean) => void;
  onClosed: (step: boolean) => void;
  onRetry: () => void;
  onSideContent: () => void;
}

export function CampsPage(props: CampsPageProps) {
  const { scene, status, view, offline, asOf, errorId, onRetry, onSideContent } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const narrow = useMediaQuery("(max-width: 1000px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const ready = status === "ready" && view !== undefined;
  const opening = useOpening("camp", ready, openingTime);

  return (
    <div
      className={cx(
        "lg-page sl-page nm-page cm-page",
        installed && "sl-installed",
        opening !== "done" && motion !== "off" && `nm-opening-${opening}`,
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap nm-wrap">
        <SectionTabs section="explore" />
        {offline && (
          <OfflineBanner force className="nm-offline">
            You’re offline. This is the copy saved on this device.
          </OfflineBanner>
        )}
        <header className="cm-head">
          <div className="soft-shade soft-shade-tabs cm-title">
            <h1>Camps</h1>
            {ready && view.line !== "" && <p>{view.line}</p>}
            {ready && asOf !== undefined && (
              <p className="sl-asof">
                <Icon name="history" size={16} />
                {formatAsOf(asOf)}
              </p>
            )}
          </div>
        </header>
        {status === "loading" && <Waiting />}
        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your camps"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}
        {ready &&
          (view.shelves.length === 0 ? (
            <div className="sl-state">
              <EmptyState
                title="No side stories yet"
                action={{ label: "Go to Side content", onPress: onSideContent }}
              >
                Add one, and it takes its place on a shelf.
              </EmptyState>
            </div>
          ) : (
            <Ready
              {...props}
              view={view}
              laptop={!narrow}
              arriving={opening === "full" && motion === "full"}
            />
          ))}
      </div>
    </div>
  );
}

function Ready({
  view,
  search,
  laptop,
  arriving,
  onChange,
  onClosed,
}: CampsPageProps & { view: CampsView; laptop: boolean; arriving: boolean }) {
  const motion = useEffectiveMotion();
  // An empty shelf can't be opened.
  const camps = [...view.shelves, ...(view.together?.shelves ?? [])].filter(
    (camp) => camp.opened !== undefined,
  );
  const { open, close, press } = useOpened<Shelf>({
    kind: "camp",
    list: camps,
    openId: search.open,
    laptop,
    busy: false,
    onChange,
    onClosed,
    onFocus: (id) => {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(`[data-camp="${CSS.escape(id)}"]`)
          ?.focus({ preventScroll: true });
      });
    },
  });
  const beside = laptop && open !== undefined;
  const opened = (camp: Shelf, headingId?: string) => (
    <Opened
      card={camp}
      stories={view.stories}
      after
      filter={(id) => ({ camp: id })}
      part={partOf(search.stories)}
      onPart={(part) => {
        onChange({
          open: camp.id,
          stories: part === camp.opened?.opensOn ? undefined : inAddress(part),
        });
      }}
      onClose={close}
      headingId={headingId}
    />
  );
  return (
    <>
      <ul className="cm-key" aria-label="What the books mean">
        <li>
          <i className="cm-book cm-read" />
          Read
        </li>
        <li>
          <i className="cm-book cm-to_read" />
          Still to read
        </li>
        <li>
          <i className="cm-book cm-left_out" />
          Bypassed or dropped
        </li>
      </ul>
      {laptop && <Announce text={open?.name ?? ""} />}
      <div className={cx("nm-columns", beside && "nm-beside")}>
        <Flip className="cm-shelves" motion={motion} signature={beside ? "beside" : "alone"}>
          <Shelves view={view} open={open?.id} onOpen={press} arriving={arriving} tips={laptop} />
          {view.note !== undefined && <p className="cm-note">{view.note}</p>}
        </Flip>
        {beside && <Panel key="panel">{opened(open, "nm-open-name")}</Panel>}
      </div>
      {!laptop && <NameSheet card={open} onClose={close} content={opened} />}
    </>
  );
}

/** What is coming, in its own shape. */
function Waiting() {
  return (
    <Loading>
      <div className="cm-waiting">
        <Skeleton className="cm-waiting-line" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="cm-waiting-shelf" />
        ))}
      </div>
    </Loading>
  );
}
