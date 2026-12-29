import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { pullSheet } from "../../api/calls";
import { ApiProblem, type Schemas } from "../../api/client";
import { pullQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import { Loading, Skeleton } from "../../components/Skeleton";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useTextSize } from "../../shell/prefs";
import { useDocumentTitle } from "../../shell/title";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { useSaving } from "../names/saving";
import "./pull.css";
import { SettingsFrame, useHeadingFocus, useWayBack, WayBack } from "./SettingsPage";

// Pull from the sheet (phase 72, 10C of the picks): the app and the sheet side by side, everything
// ticked at first. The server reads the sheet, compares and words everything; looking changes
// nothing, and only what is ticked is taken.

type View = Schemas["PullView"];
type Offer = Schemas["PullOffer"];
type Side = Schemas["PullSide"];

/** How many rows that can't be pulled show before "Show all". */
const shownRefusals = 5;

export function PullPage({ scene }: { scene: SceneKey }) {
  const client = useQueryClient();
  const online = useOnline();
  const heading = useRef<HTMLHeadingElement>(null);
  const back = useWayBack("/settings/$room", "sheet");
  useHeadingFocus(heading, "pull");
  useDocumentTitle("Pull from the sheet");
  const { data, error, isError, isFetching, refetch } = useQuery(pullQuery);
  const look = () => {
    void refetch();
  };

  const taken = (done: Schemas["PullTaken"]) => {
    snackbar.success(done.words);
    // Scores, lists and new stories may show on every page.
    void client.invalidateQueries({ queryKey: ["views"] });
    if (done.again === 0) {
      back();
      return;
    }
    heading.current?.focus();
    look();
  };

  // An older answer is no answer: what it offers may be taken already.
  const view = isFetching || isError ? undefined : data;
  return (
    <SettingsFrame scene={scene} className="pf-page">
      <WayBack name="Google Sheet" onPress={back} />
      <div className="sl-head-text se-title">
        <h1 ref={heading} tabIndex={-1}>
          Pull from the sheet
        </h1>
        {view?.summary !== undefined && <p>{view.summary}</p>}
      </div>
      {view !== undefined ? (
        <Answer view={view} online={online} onAgain={look} onBack={back} onTaken={taken} />
      ) : isFetching ? (
        <Loading label="Reading your sheet">
          <div className="se-waiting">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-12 w-full" />
            ))}
          </div>
        </Loading>
      ) : (
        <Failed
          title="Couldn’t look at your sheet"
          text={
            online
              ? "Check your connection and try again."
              : "You’re offline. Pull needs a connection."
          }
          errorId={error instanceof ApiProblem ? error.errorId : undefined}
          onAgain={look}
        />
      )}
    </SettingsFrame>
  );
}

function Failed({
  title,
  text,
  errorId,
  onAgain,
}: {
  title: string;
  text: string | undefined;
  errorId: string | undefined;
  onAgain: () => void;
}) {
  return (
    <div className="se-lost pf-lost">
      <ErrorState title={title} action={{ label: "Try again", onPress: onAgain, icon: "refresh" }}>
        {text}
        {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
      </ErrorState>
    </div>
  );
}

function Answer({
  view,
  online,
  onAgain,
  onBack,
  onTaken,
}: {
  view: View;
  online: boolean;
  onAgain: () => void;
  onBack: () => void;
  onTaken: (done: Schemas["PullTaken"]) => void;
}) {
  if (view.state === "offers") {
    return <Offers view={view} online={online} onBack={onBack} onTaken={onTaken} />;
  }
  if (view.state === "failed") {
    return (
      <Failed title={view.title ?? ""} text={view.text} errorId={view.errorId} onAgain={onAgain} />
    );
  }
  return (
    <>
      <div className="se-nothing">
        <div role="status">
          <h2>{view.title}</h2>
          <p>{view.text}</p>
        </div>
        <Button variant="secondary" onPress={onBack}>
          Back to Google Sheet
        </Button>
      </div>
      <NotPulled rows={view.notPulled} />
    </>
  );
}

function Offers({
  view,
  online,
  onBack,
  onTaken,
}: {
  view: View;
  online: boolean;
  onBack: () => void;
  onTaken: (done: Schemas["PullTaken"]) => void;
}) {
  const { offers, parts } = view;
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const saving = useSaving<Schemas["PullTaken"], { kind: "refused"; words: string }>();
  // Two times five numbers need room: without it each story stands by itself.
  const phone = useMediaQuery("(max-width: 700px)");
  const tight = useMediaQuery("(max-width: 1000px)");
  const large = Number(useTextSize()) > 100 || parts.length > 4;
  const stacked = phone || (tight && large);

  const cells = [...parts.map((p) => p.name), "Score"];
  const take = offers.filter((o) => !left.has(o.stamp)).map((o) => o.stamp);
  const all = {
    isSelected: take.length === offers.length,
    isIndeterminate: take.length > 0 && take.length < offers.length,
    onChange: () => {
      setLeft(take.length === offers.length ? new Set(offers.map((o) => o.stamp)) : new Set());
    },
  };
  const tick = (offer: Offer) => ({
    isSelected: !left.has(offer.stamp),
    onChange: (on: boolean) => {
      const next = new Set(left);
      if (on) next.delete(offer.stamp);
      else next.add(offer.stamp);
      setLeft(next);
    },
  });

  // A try that didn't get through makes the app count as offline; it may be made again at once.
  const offline = !online && !saving.failed;
  const off = take.length === 0 || offline;
  const accept = async () => {
    if (off || saving.busy) return;
    const leave = offers.filter((o) => left.has(o.stamp)).map((o) => o.stamp);
    const done = await saving.send({ take, leave }, pullSheet);
    if (done !== undefined) onTaken(done);
  };
  const trouble =
    saving.refused?.words ??
    Object.values(saving.problems)[0] ??
    (saving.failed ? "Couldn’t take them. Check your connection and try again." : undefined);

  return (
    <>
      {stacked ? (
        <div className="pf-stack">
          <Checkbox {...all}>All</Checkbox>
          <ul>
            {offers.map((offer) => (
              <Stacked key={offer.stamp} offer={offer} parts={parts} tick={tick(offer)} />
            ))}
          </ul>
        </div>
      ) : (
        <table className="pf-table">
          <caption className="sr-only">What your sheet says differently</caption>
          <colgroup>
            <col />
            {cells.map((name) => (
              <col key={name} />
            ))}
            {cells.map((name, i) => (
              <col key={name} className={i === 0 ? "pf-sheet" : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td rowSpan={2}>
                <Checkbox {...all}>All</Checkbox>
              </td>
              <th scope="colgroup" colSpan={parts.length + 1}>
                The app
              </th>
              <th scope="colgroup" colSpan={parts.length + 1} className="pf-sheet">
                Your sheet
              </th>
            </tr>
            <tr>
              {["app", "sheet"].map((side) =>
                cells.map((name, i) => (
                  <th
                    key={`${side} ${name}`}
                    scope="col"
                    className={side === "sheet" && i === 0 ? "pf-sheet" : undefined}
                  >
                    {name}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {offers.map((offer) => (
              <tr key={offer.stamp} data-left={left.has(offer.stamp) ? "" : undefined}>
                <th scope="row">
                  <Tick offer={offer} tick={tick(offer)} />
                </th>
                <Numbers side={offer.app} columns={parts.length + 1} />
                <Numbers side={offer.sheet} columns={parts.length + 1} edge="pf-sheet" />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <NotPulled rows={view.notPulled} />
      <div className="pf-foot">
        {(trouble !== undefined || offline) && (
          <p role={trouble === undefined ? undefined : "alert"} className="se-wrong">
            <Icon name="alert" size={18} />
            {trouble ?? "You’re offline. The changes can be taken when you’re back."}
          </p>
        )}
        <Button
          variant="secondary"
          aria-disabled={saving.busy ? "true" : undefined}
          onPress={() => {
            if (!saving.busy) onBack();
          }}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          isPending={saving.busy}
          pendingLabel="Taking them…"
          aria-disabled={off ? "true" : undefined}
          onPress={() => void accept()}
        >
          {take.length === 0
            ? "Tick a change first"
            : `Accept ${String(take.length)} ${take.length === 1 ? "change" : "changes"}`}
        </Button>
      </div>
    </>
  );
}

type Ticked = { isSelected: boolean; onChange: (on: boolean) => void };

function Tick({ offer, tick }: { offer: Offer; tick: Ticked }) {
  return (
    <Checkbox {...tick}>
      <span className="pf-name">{offer.name}</span>{" "}
      {offer.note !== undefined && <span className="pf-note">{offer.note}</span>}
    </Checkbox>
  );
}

/** One side's cells: its numbers and its score, or the words instead of them. */
function Numbers({ side, columns, edge }: { side: Side; columns: number; edge?: string }) {
  if (side.words !== undefined) {
    return (
      <td colSpan={columns} className={cx("pf-words", edge)}>
        {side.words}
      </td>
    );
  }
  return (
    <>
      {side.parts.map((n, i) => (
        <td key={i} className={i === 0 ? edge : undefined}>
          {n.changed === undefined ? (
            n.shown
          ) : (
            <span className="pf-changed">
              <span aria-hidden="true">{n.shown}</span>
              <span className="sr-only">{n.changed}</span>
            </span>
          )}
        </td>
      ))}
      <td>{side.score !== undefined && <ScoreChip score={side.score} size="compact" />}</td>
    </>
  );
}

/** Without room for both sides: a story with its own little table, the app over the sheet. */
function Stacked({ offer, parts, tick }: { offer: Offer; parts: View["parts"]; tick: Ticked }) {
  const numbers = offer.app.words === undefined || offer.sheet.words === undefined;
  return (
    <li data-left={tick.isSelected ? undefined : ""}>
      <Tick offer={offer} tick={tick} />
      <table>
        <caption className="sr-only">{offer.name}</caption>
        <thead className={cx(!numbers && "sr-only")}>
          <tr>
            <td />
            {[...parts, { name: "Score", short: "Score" }].map(({ name, short }) => (
              <th key={name} scope="col" abbr={name}>
                {short === name ? (
                  name
                ) : (
                  <>
                    <span aria-hidden="true">{short}</span>
                    <span className="sr-only">{name}</span>
                  </>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">App</th>
            <Numbers side={offer.app} columns={parts.length + 1} />
          </tr>
          <tr>
            <th scope="row">Sheet</th>
            <Numbers side={offer.sheet} columns={parts.length + 1} />
          </tr>
        </tbody>
      </table>
    </li>
  );
}

/** What can't be pulled, and why (06, "Not pulled"): quiet, and never taken. */
function NotPulled({ rows }: { rows: View["notPulled"] }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  if (rows.length === 0) return null;
  const shown = open ? rows : rows.slice(0, shownRefusals);
  return (
    <section aria-labelledby="pf-not" className="pf-not">
      <h2 id="pf-not">Not pulled</h2>
      <ul ref={list} tabIndex={-1}>
        {shown.map((r) => (
          <li key={r.row}>
            <span className="pf-name">{r.name === "" ? "No name" : r.name}</span>
            <span>
              Row {r.row}. {r.why}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > shown.length && (
        <Button
          variant="quiet"
          onPress={() => {
            setOpen(true);
            list.current?.focus();
          }}
        >
          Show all {rows.length}
        </Button>
      )}
    </section>
  );
}
