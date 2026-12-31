import { useEffect, useRef, useState, type ReactNode } from "react";
import { Input } from "react-aria-components/Input";
import type { VolumeView } from "../../api/calls";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { controlClass } from "../../components/Field";
import { Icon } from "../../components/icons";
import { InfoIcon } from "../../components/InfoIcon";
import { Loading, Skeleton } from "../../components/Skeleton";
import { formatAsOf, formatWhole } from "../../format/format";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../side-content/side-content.css";
import { useReturnToChapters } from "../chapters/visit";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { Change } from "../story/parts";
import type { Outcome, VolumeValues } from "./actions";
import { AfterVolume, type AfterProps } from "./After";
import { VolumeChapters } from "./Chapters";
import { CoverMenu, type CoverChanges } from "./CoverMenu";
import { EditVolume } from "./EditVolume";
import { offlineWords } from "./Overview";
import { Dot, Fold, Progress, rise, VolumeCover } from "./parts";
import { Shelf, ShelfSkeleton } from "./Shelf";
import "./volumes.css";

// One volume, under the shelf (phase 45, Bobi's picks in docs/design/volumes-picks.md): read or
// being read it is a fact sheet with its chapters and what came after it; the next one is an
// invitation; one not reached says only its number, its pages and its place in the queue.

export interface VolumePageProps {
  scene: SceneKey;
  number: number;
  status: "ready" | "loading" | "failed" | "no-copy";
  view: VolumeView | undefined;
  offline: boolean;
  asOf?: string;
  errorId?: string;
  onRetry: () => void;
  onAll: () => void;
  /** Another volume from this one: the address step is replaced. */
  onVolume: (number: number) => void;
  onLog: () => void;
  onQueue: () => Promise<Outcome>;
  /** Opens the chapter map editor (phase 47). */
  onChapters: () => void;
  /** Opened to change the book's own pages: the edit form is open at once. */
  editNow?: boolean;
  onSave: (start: VolumeValues, values: VolumeValues) => Promise<Outcome>;
  onMove: AfterProps["onMove"];
  cover: CoverChanges;
}

export function VolumePage(props: VolumePageProps) {
  const { scene, number, status, view, offline, asOf, errorId } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  const motion = useEffectiveMotion();
  const [top, setTop] = useState<HTMLDivElement | null>(null);
  const past = useScrolledPast(top);
  const ready = status === "ready" && view !== undefined;
  const name = `Volume ${formatWhole(number)}`;
  const begun = ready && (view.state === "finished" || view.state === "reading");

  const step = (to: number | undefined, icon: "chevron-left" | "chevron-right") =>
    to !== undefined && (
      <Button
        variant="secondary"
        aria-label={`Volume ${formatWhole(to)}`}
        onPress={() => {
          props.onVolume(to);
        }}
      >
        {icon === "chevron-left" && <Icon name="chevron-right" className="vl-back" />}
        {phone ? formatWhole(to) : `Volume ${formatWhole(to)}`}
        {icon === "chevron-right" && <Icon name="chevron-right" />}
      </Button>
    );

  return (
    <div
      className={cx(
        "lg-page sl-page vl-page vl-volume",
        installed && "sl-installed",
        motion !== "off" && "vl-arriving",
      )}
    >
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap vl-wrap">
        {offline && (ready || status === "loading") && (
          <OfflineBanner force className="vl-banner">
            {offlineWords}
          </OfflineBanner>
        )}
        <div className="vl-nav">
          <Button variant="secondary" aria-label="All volumes" onPress={props.onAll}>
            <Icon name="arrow-left" />
            {phone ? "All" : "All volumes"}
          </Button>
          <span className="vl-nav-end">
            {step(view?.before, "chevron-left")}
            {step(view?.after, "chevron-right")}
          </span>
        </div>

        {status === "loading" && (
          <>
            <ShelfSkeleton />
            <h1 className="vl-title">{name}</h1>
            <Loading>
              <div className="vl-loading">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="sl-row-skeleton" />
                ))}
              </div>
            </Loading>
          </>
        )}

        {(status === "failed" || status === "no-copy") && (
          <>
            <h1 className="vl-title">{name}</h1>
            <div className="sl-state">
              {status === "failed" ? (
                <ErrorState
                  title="Couldn't load this volume"
                  action={{ label: "Try again", onPress: props.onRetry, icon: "refresh" }}
                >
                  Check your connection and try again.
                  {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
                </ErrorState>
              ) : (
                <ErrorState
                  title="This volume isn’t saved on this device"
                  action={{ label: "Try again", onPress: props.onRetry, icon: "refresh" }}
                >
                  Connect to the internet to open it. Volumes you’ve opened before also work
                  offline.
                </ErrorState>
              )}
            </div>
          </>
        )}

        {ready && (
          <>
            <Shelf arcs={view.shelf} at={number} open={number} motion={motion} />
            <div key={number}>
              {begun ? (
                <Begun {...props} view={view} phone={phone} motion={motion} setTop={setTop} />
              ) : (
                <Invitation {...props} view={view} phone={phone} motion={motion} setTop={setTop} />
              )}
            </div>
          </>
        )}
      </div>

      {ready && past && (
        <div className="sl-slim vl-slim">
          <div className="sl-slim-in">
            <Button variant="quiet" iconOnly aria-label="All volumes" onPress={props.onAll}>
              <Icon name="arrow-left" />
            </Button>
            <span className="vl-slim-name">{view.name}</span>
            <span className="vl-slim-state">
              {phone && view.state === "reading" ? "Reading now" : view.status}
            </span>
            {!phone && view.state === "reading" && (
              <span className="sl-slim-end">
                <LogButton offline={offline} onLog={props.onLog} />
              </span>
            )}
          </div>
        </div>
      )}
      <span className="sr-only" role="status">
        {asOf !== undefined && ready ? formatAsOf(asOf) : ""}
      </span>
    </div>
  );
}

type ReadyProps = Omit<VolumePageProps, "view"> & {
  view: VolumeView;
  phone: boolean;
  motion: AfterProps["motion"];
  setTop: (el: HTMLDivElement | null) => void;
};

function LogButton({
  offline,
  onLog,
  primary = false,
}: {
  offline: boolean;
  onLog: () => void;
  primary?: boolean;
}) {
  return (
    <Change
      offline={offline}
      reason="You can log reading when you’re back online"
      icon="plus"
      variant={primary ? "primary" : "secondary"}
      onPress={onLog}
    >
      Log reading
    </Change>
  );
}

function AsOf({ asOf }: { asOf: string | undefined }) {
  return (
    asOf !== undefined && (
      <p className="sl-asof vl-asof">
        <Icon name="history" size={16} />
        {formatAsOf(asOf)}
      </p>
    )
  );
}

/** The title with its ⋮; without one while the cover rule hides the cover. */
function Title({ view, offline, phone, cover }: ReadyProps) {
  return (
    <div className="vl-title-row">
      <h1 className="vl-title">{view.title}</h1>
      {view.cover.placeholder === undefined && (
        <CoverMenu
          name={view.name}
          has={view.cover.image !== undefined}
          offline={offline}
          phone={phone}
          cover={cover}
        />
      )}
    </div>
  );
}

/** A volume read or being read (picks 9A): the fact sheet, then its chapters and what came after. */
function Begun(props: ReadyProps) {
  const { view, offline, asOf, phone, motion, setTop, onLog, onMove, onSave } = props;
  const [details, setDetails] = useState(false);
  const [editing, setEditing] = useState(props.editNow === true && !offline);
  useReturnToChapters(view.chapters !== undefined, "vl-chapters");
  const reading = view.state === "reading";
  // On the phone the state stands beside the cover already.
  const facts = phone && !reading ? view.facts.filter((f) => f.label !== "State") : view.facts;
  const sheet = (
    <dl className="vl-facts">
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt>{fact.label}</dt>
          <dd>
            {fact.value}
            {fact.label === "Days read" && view.daysInfo !== undefined && (
              <InfoIcon info={view.daysInfo} from={`volume-${view.number}`} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
  const part = (i: number, children: ReactNode) => (
    <div data-rise="" style={rise(i)}>
      {children}
    </div>
  );
  return (
    <>
      <div ref={setTop} className="vl-top" data-rise="" style={rise(0)}>
        <VolumeCover volume={view.number} state={view.state} cover={view.cover} />
        <div className="vl-top-words">
          <Title {...props} />
          {(reading || phone) && (
            <p className="vl-state">
              <Dot state={view.state} />
              {view.status}
            </p>
          )}
          {reading && view.fill !== undefined && (
            <Progress fill={view.fill} className="vl-top-track" />
          )}
          {view.canLog && <LogButton offline={offline} onLog={onLog} />}
          <AsOf asOf={asOf} />
          {!phone && sheet}
        </div>
      </div>
      {phone && part(1, sheet)}
      <div className="vl-columns">
        {part(
          1,
          view.chapters !== undefined && (
            <VolumeChapters chapters={view.chapters} onEdit={props.onChapters} />
          ),
        )}
        {part(
          2,
          view.stories !== undefined && (
            <AfterVolume
              volume={view.number}
              stories={view.stories}
              addable={view.addable}
              offline={offline}
              phone={phone}
              motion={motion}
              onMove={onMove}
            />
          ),
        )}
      </div>
      {part(
        3,
        <section className="vl-details">
          <Fold
            id="vl-details"
            title="More details"
            line="edition, first page, notes"
            open={details}
            onToggle={() => {
              setDetails((d) => !d);
            }}
          >
            <dl className="vl-detail-list">
              {view.details.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
            <Change
              offline={offline}
              reason="You can edit when you’re back online"
              icon="pencil"
              onPress={() => {
                setEditing(true);
              }}
            >
              Edit
            </Change>
          </Fold>
        </section>,
      )}
      <EditVolume
        volume={view}
        isOpen={editing}
        phone={phone}
        onClose={() => {
          setEditing(false);
        }}
        onSave={onSave}
      />
    </>
  );
}

/** The next volume (picks 11C), and one not reached: one line, one button, one small field. */
function Invitation(props: ReadyProps) {
  const { view, offline, asOf, phone, motion, setTop, onLog, onQueue, onSave, onMove } = props;
  const next = view.state === "next";
  const [asking, setAsking] = useState(false);
  const { queue } = view;
  const line = [queue?.words ?? (next ? undefined : view.status), queue?.planned]
    .filter((words) => words !== undefined)
    .join(" · ");
  const add = queue === undefined && (
    <Change
      offline={offline}
      reason="You can add it when you’re back online"
      variant={next ? "quiet" : "secondary"}
      icon="queue-add"
      onPress={() => {
        if (asking) return;
        setAsking(true);
        void onQueue().then(() => {
          setAsking(false);
        });
      }}
    >
      Add to queue
    </Change>
  );
  return (
    <>
      <div ref={setTop} className="vl-invite" data-rise="" style={rise(0)}>
        <Title {...props} />
        {line !== "" && <p className="vl-invite-line">{line}</p>}
        {next && add}
        {next && view.canLog && <LogButton primary offline={offline} onLog={onLog} />}
        {!next && add}
        <PagesField view={view} offline={offline} onSave={onSave} />
        <AsOf asOf={asOf} />
      </div>
      {view.stories !== undefined && (
        <div data-rise="" style={rise(1)}>
          <AfterVolume
            volume={view.number}
            stories={view.stories}
            addable={view.addable}
            offline={offline}
            phone={phone}
            motion={motion}
            onMove={onMove}
          />
        </div>
      )}
    </>
  );
}

/** The volume's page count, typed once it is known. */
function PagesField({ view, offline, onSave }: Pick<ReadyProps, "view" | "offline" | "onSave">) {
  const [changing, setChanging] = useState(false);
  const [text, setText] = useState(view.edit.pages);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const saved = view.pages !== undefined && !changing;

  useEffect(() => {
    if (changing) field.current?.select();
  }, [changing]);

  const save = async () => {
    if (saving || offline) return;
    if (text === view.edit.pages) {
      setChanging(false);
      return;
    }
    setSaving(true);
    const outcome = await onSave(view.edit, { ...view.edit, pages: text });
    setSaving(false);
    if (outcome.kind === "saved") setChanging(false);
    setProblem(
      outcome.kind === "invalid"
        ? outcome.problems.pages
        : outcome.kind === "meanwhile"
          ? outcome.words
          : undefined,
    );
  };

  if (saved) {
    return (
      <p className="vl-pages">
        <span>{view.pages}</span>
        <Change
          offline={offline}
          variant="quiet"
          onPress={() => {
            setText(view.edit.pages);
            setChanging(true);
          }}
        >
          Change
        </Change>
      </p>
    );
  }
  return (
    <form
      className="vl-pages"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label htmlFor="vl-pages">Pages</label>
      <Input
        ref={field}
        id="vl-pages"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        readOnly={offline}
        aria-disabled={offline ? "true" : undefined}
        aria-invalid={problem === undefined ? undefined : "true"}
        aria-describedby={problem === undefined ? undefined : "vl-pages-problem"}
        className={cx(controlClass, "vl-pages-input", offline && "vl-off")}
        onChange={(e) => {
          setText(e.target.value);
          setProblem(undefined);
        }}
      />
      <span>if you know them</span>
      <Change offline={offline} variant="quiet" onPress={() => void save()}>
        Save
      </Change>
      {problem !== undefined && (
        <span id="vl-pages-problem" role="alert" className="vl-problem">
          {problem}
        </span>
      )}
    </form>
  );
}
