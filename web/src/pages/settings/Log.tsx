import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ApiProblem, type Schemas } from "../../api/client";
import { appLogQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { SearchField } from "../../components/SearchField";
import { Loading, Skeleton } from "../../components/Skeleton";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useDocumentTitle } from "../../shell/title";
import { Toggle } from "./Row";
import { SettingsFrame, useHeadingFocus, useWayBack, WayBack } from "./SettingsPage";

export interface LogSearch {
  q?: string;
  show?: "problems";
  /** The error ID of the line that is open. */
  open?: string;
  scene?: SceneKey;
}

/** How long after a letter the server is asked. */
const pause = 250;

/**
 * The log of the last 30 days (phase 68): what the server puts into words, newest first. It holds
 * no name and no title. A problem opens under its line. Never kept on the device.
 */
export function LogPage({ search, scene }: { search: LogSearch; scene: SceneKey }) {
  const navigate = useNavigate();
  const online = useOnline();
  const heading = useRef<HTMLHeadingElement>(null);
  const back = useWayBack("/settings/$room", "app");
  useHeadingFocus(heading, "log");
  useDocumentTitle("Log");
  const q = search.q ?? "";
  const problems = search.show === "problems";
  const [typed, setTyped] = useState(q);
  const [seen, setSeen] = useState(q);
  // The address moved by itself (Back, `Show everything`): the field follows.
  if (seen !== q) {
    setSeen(q);
    setTyped(q);
  }
  const { data, error, isError, refetch } = useQuery(appLogQuery(q, problems));

  const change = (next: LogSearch) => {
    void navigate({
      to: "/settings/log",
      search: { ...search, ...next },
      state: true,
      replace: true,
      resetScroll: false,
    });
  };
  const send = useRef(change);
  useEffect(() => {
    send.current = change;
  });
  useEffect(() => {
    if (typed === q) return;
    const timer = window.setTimeout(() => {
      setSeen(typed);
      send.current({ q: typed === "" ? undefined : typed });
    }, pause);
    return () => {
      window.clearTimeout(timer);
    };
  }, [typed, q]);

  return (
    <SettingsFrame scene={scene} className="se-log-page">
      <WayBack name="How the app is doing" onPress={back} />
      <div className="sl-head-text se-title">
        <h1 ref={heading} tabIndex={-1}>
          Log
        </h1>
        <p>The last 30 days</p>
      </div>
      <div className="se-tools">
        <SearchField
          label="Search the log"
          hideLabel
          placeholder="Search, or type an error ID"
          value={typed}
          onChange={(text) => {
            setTyped(text.slice(0, 100));
          }}
        />
        <div>
          <span id="se-only">Only problems</span>
          <Toggle
            labelledBy="se-only"
            isOn={problems}
            onChange={(on) => {
              change({ show: on ? "problems" : undefined });
            }}
          />
        </div>
      </div>
      {data !== undefined ? (
        <Lines
          log={data}
          q={q}
          open={search.open}
          onOpen={(id) => {
            change({ open: id });
          }}
          onAll={() => {
            change({ q: undefined, show: undefined, open: undefined });
          }}
        />
      ) : isError ? (
        <div className="se-lost">
          <ErrorState
            title="Couldn’t load the log"
            action={{ label: "Try again", onPress: () => void refetch(), icon: "refresh" }}
          >
            {online
              ? "Check your connection and try again."
              : "You’re offline. The log needs a connection."}
            {error instanceof ApiProblem && error.errorId !== undefined && (
              <span className="sl-errorid">Error ID: {error.errorId}</span>
            )}
          </ErrorState>
        </div>
      ) : (
        <Loading label="Loading the log">
          <div className="se-waiting">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-12 w-full" />
            ))}
          </div>
        </Loading>
      )}
    </SettingsFrame>
  );
}

function Lines({
  log,
  q,
  open,
  onOpen,
  onAll,
}: {
  log: Schemas["AppLog"];
  q: string;
  open: string | undefined;
  onOpen: (id: string | undefined) => void;
  onAll: () => void;
}) {
  if (log.days.length === 0) {
    return (
      <div className="se-nothing" role="status">
        <h2>Nothing found</h2>
        <p>
          {q === ""
            ? "No problems in the last 30 days."
            : `Nothing in the last 30 days has “${q}” in it.`}
        </p>
        <Button variant="secondary" onPress={onAll}>
          Show everything
        </Button>
      </div>
    );
  }
  return (
    <div className="se-days">
      {log.days.map((day) => (
        <section key={day.date} aria-label={day.name}>
          <h2>{day.name}</h2>
          <ul>
            {day.lines.map((line) => (
              <Line
                key={line.id}
                line={line}
                open={line.errorId !== undefined && line.errorId === open}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </section>
      ))}
      {log.more !== undefined && <p className="se-hint">{log.more}</p>}
    </div>
  );
}

function Line({
  line,
  open,
  onOpen,
}: {
  line: Schemas["AppLogLine"];
  open: boolean;
  onOpen: (id: string | undefined) => void;
}) {
  const inside = (
    <>
      <span className="se-time">{line.time}</span>
      <span className="se-what">
        <b>{line.what}</b> <span>{line.result}</span>
      </span>
      <Icon name={line.problem ? "alert" : "check"} size={18} />
      {line.errorId !== undefined && <span className="se-id"> {line.errorId}</span>}
    </>
  );
  if (!line.problem) return <li className="se-entry">{inside}</li>;
  const id = `se-line-${line.id}`;
  return (
    <li className={cx("se-problem", open && "se-openline")}>
      <button
        type="button"
        className="se-entry"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          onOpen(open ? undefined : line.errorId);
        }}
      >
        {inside}
        <Icon name="chevron-down" size={18} />
      </button>
      {open && (
        <dl id={id}>
          {line.details.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}
