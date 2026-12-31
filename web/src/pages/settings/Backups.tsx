import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Menu, MenuItem, MenuTrigger } from "react-aria-components/Menu";
import { Popover } from "react-aria-components/Popover";
import {
  checkBackup,
  downloadExport,
  makeBackup,
  type BackupsView,
  type ExportFormat,
} from "../../api/calls";
import { ApiProblem } from "../../api/client";
import { backupsQuery, sheetQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon, type IconName } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { Dots } from "../names/Menus";

// The Backups room (phase 73, 11A of the picks): one sentence, the buttons, the list. Every sentence
// comes from the server; while a backup or a check of one (phase 74) runs the query asks again by
// itself. Restoring isn't done here.

const icons: Record<BackupsView["state"], IconName> = {
  none: "clock",
  empty: "clock",
  good: "check",
  old: "alert",
  running: "spinner",
  failed: "alert",
};

/** How many backups show before "Show all". */
const shownFirst = 4;

export function BackupsRoom({ offline }: { offline: boolean }) {
  const query = useQuery(backupsQuery);
  if (query.data !== undefined) return <Room view={query.data} offline={offline} />;
  if (!query.isError) {
    return (
      <Loading>
        <div className="se-sheet">
          <Skeleton className="h-8 w-8" />
          <div className="grid gap-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-5 w-44" />
          </div>
        </div>
      </Loading>
    );
  }
  return (
    <div className="se-lost">
      <ErrorState
        title="Couldn’t load your backups"
        action={{ label: "Try again", onPress: () => void query.refetch(), icon: "refresh" }}
      >
        Check your connection and try again.
        {query.error instanceof ApiProblem && query.error.errorId !== undefined && (
          <span className="sl-errorid">Error ID: {query.error.errorId}</span>
        )}
      </ErrorState>
    </div>
  );
}

function Room({ view, offline }: { view: BackupsView; offline: boolean }) {
  const client = useQueryClient();
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState("");
  const [all, setAll] = useState(false);
  const { state, backups } = view;
  const trouble = state === "old" || state === "failed";
  const running = state === "running";
  const busy = running || starting;

  // The line at the top of Settings speaks of the backup too, and comes with the sheet's state.
  const ran = useRef(running);
  useEffect(() => {
    if (ran.current && !running) void client.invalidateQueries({ queryKey: sheetQuery.queryKey });
    ran.current = running;
  }, [client, running]);

  const backUp = async () => {
    if (busy || offline) return;
    setFailed("");
    setStarting(true);
    try {
      client.setQueryData(backupsQuery.queryKey, await makeBackup());
      void client.invalidateQueries({ queryKey: sheetQuery.queryKey });
    } catch {
      setFailed("Couldn’t start it. Check your connection and try again.");
    } finally {
      setStarting(false);
    }
  };

  const check = async (id: string) => {
    setFailed("");
    try {
      client.setQueryData(backupsQuery.queryKey, await checkBackup(id));
    } catch {
      setFailed("Couldn’t start the check. Check your connection and try again.");
    }
  };

  const shown = all ? backups : backups.slice(0, shownFirst);
  return (
    <>
      <div className={cx("se-sheet", trouble && "se-trouble")}>
        <Icon name={icons[state]} size={22} />
        <div role="status">
          <p className="se-sheet-title">{view.title}</p>
          <p>{view.text}</p>
          {view.errorId !== undefined && <p>Error ID: {view.errorId}</p>}
        </div>
      </div>
      <div className="se-sheet-acts">
        {view.canBackUp && (
          // It stays reachable while a backup runs, so the focus isn't lost under his finger.
          <Button
            variant={trouble || state === "empty" ? "primary" : "secondary"}
            isDisabled={offline}
            aria-disabled={busy ? "true" : undefined}
            onPress={() => void backUp()}
          >
            {state === "failed" ? "Try again" : "Back up now"}
          </Button>
        )}
        <Download offline={offline} />
        {failed !== "" && (
          <p role="alert" className="se-failed">
            <Icon name="alert" size={16} />
            {failed}
          </p>
        )}
      </div>
      {view.laptop !== undefined && <p className="se-laptop">{view.laptop}</p>}
      {backups.length > 0 && (
        <ul aria-label="Your backups" className="se-backups">
          {shown.map((one) => (
            <li key={one.id}>
              <div className="se-backup">
                <span>{one.when}</span>
                <span
                  role="status"
                  className={cx("se-check", one.check?.state === "bad" && "se-bad")}
                >
                  {one.check?.state === "bad" && <Icon name="alert" size={16} />}
                  {one.check?.text}
                </span>
              </div>
              <span className="se-aside">{one.size}</span>
              {view.canBackUp && (
                <Dots
                  quiet
                  label={`Backup of ${one.when}`}
                  items={[{ id: "check", label: "Check this backup", icon: "check", off: offline }]}
                  onAction={() => void check(one.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {backups.length > shownFirst && (
        <div className="se-all">
          <Button
            variant="quiet"
            aria-expanded={all}
            onPress={() => {
              setAll(!all);
            }}
          >
            {all ? "Show fewer" : `Show all ${String(backups.length)}`}
          </Button>
        </div>
      )}
    </>
  );
}

const formats: readonly { id: ExportFormat; name: string; ending: string }[] = [
  { id: "excel", name: "Excel", ending: "xlsx" },
  { id: "json", name: "JSON", ending: "json" },
];

/** Everything the app shows him, as one file to read. */
function Download({ offline }: { offline: boolean }) {
  const [making, setMaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async (format: (typeof formats)[number]) => {
    setFailed(false);
    setMaking(true);
    try {
      const file = URL.createObjectURL(await downloadExport(format.id));
      const link = document.createElement("a");
      link.href = file;
      // The day on this device's clock, "2026-12-30".
      link.download = `rezero-db-${new Date().toLocaleDateString("en-CA")}.${format.ending}`;
      link.click();
      // The browser has taken the file by then.
      window.setTimeout(() => {
        URL.revokeObjectURL(file);
      }, 60_000);
    } catch {
      setFailed(true);
    } finally {
      setMaking(false);
    }
  };
  return (
    <>
      <MenuTrigger>
        <Button
          variant="secondary"
          isDisabled={offline}
          isPending={making}
          pendingLabel="Making it…"
        >
          Download everything
          <Icon name="chevron-down" />
        </Button>
        <Popover placement="bottom start" offset={6} className="nm-menu">
          <Menu
            aria-label="Download everything"
            className="outline-none"
            onAction={(key) => {
              const format = formats.find((one) => one.id === key);
              if (format !== undefined) void save(format);
            }}
          >
            {formats.map((one) => (
              <MenuItem
                key={one.id}
                id={one.id}
                className="nm-menu-item outline-none data-focused:bg-ground data-focus-visible:outline-3 data-focus-visible:-outline-offset-3 data-focus-visible:outline-focus"
              >
                {one.name}
              </MenuItem>
            ))}
          </Menu>
        </Popover>
      </MenuTrigger>
      {failed && (
        <p role="alert" className="se-failed">
          <Icon name="alert" size={16} />
          Couldn’t make the file. Check your connection and try again.
        </p>
      )}
    </>
  );
}
