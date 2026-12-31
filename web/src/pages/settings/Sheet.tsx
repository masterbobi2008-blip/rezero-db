import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { linkSheet, pushSheet, setPushAfterSave, type SheetView } from "../../api/calls";
import { ApiProblem, type Schemas } from "../../api/client";
import { backupsQuery, sheetQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon, type IconName } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { TextField } from "../../components/TextField";
import { Form, Frame } from "../names/Frame";
import { useSaving } from "../names/saving";
import { Row, Toggle } from "./Row";
import { useSaved } from "./useSaved";

// The Google Sheet's room (phase 71, 9A of the picks): one sentence, the buttons, the rest below.
// Every sentence comes from the server; while a push runs the query asks again by itself.

const icons: Record<SheetView["state"], IconName> = {
  none: "table",
  linked: "check",
  good: "check",
  waiting: "clock",
  pushing: "spinner",
  behind: "alert",
  lost: "alert",
};

export function SheetRoom({ offline, phone }: { offline: boolean; phone: boolean }) {
  const query = useQuery(sheetQuery);
  if (query.data !== undefined) return <Room view={query.data} offline={offline} phone={phone} />;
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
        title="Couldn’t load your sheet"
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

function Room({ view, offline, phone }: { view: SheetView; offline: boolean; phone: boolean }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [linking, setLinking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentence = useRef<HTMLParagraphElement>(null);
  const { state } = view;
  const trouble = state === "behind" || state === "lost";
  const busy = state === "pushing" || starting;
  const keep = (now: SheetView) => {
    client.setQueryData(sheetQuery.queryKey, now);
  };

  const push = async () => {
    if (busy || offline) return;
    setFailed(false);
    setStarting(true);
    try {
      keep(await pushSheet());
    } catch {
      setFailed(true);
    } finally {
      setStarting(false);
    }
  };
  const open = () => {
    setLinking(true);
  };

  return (
    <>
      <div className={cx("se-sheet", trouble && "se-trouble")}>
        <Icon name={icons[state]} size={22} />
        <div role="status">
          <p ref={sentence} tabIndex={-1} className="se-sheet-title">
            {view.title}
          </p>
          <p>{view.text}</p>
          {view.errorId !== undefined && <p>Error ID: {view.errorId}</p>}
          {view.lastPull !== undefined && <p>{view.lastPull}</p>}
        </div>
      </div>
      <div className="se-sheet-acts">
        {state === "none" ? (
          <Button variant="primary" isDisabled={offline} onPress={open}>
            Link your sheet
          </Button>
        ) : (
          <>
            {/* It stays reachable while a push runs, so the focus isn't lost under his finger. */}
            <Button
              variant={state === "lost" ? "secondary" : "primary"}
              isDisabled={offline}
              aria-disabled={busy ? "true" : undefined}
              onPress={() => void push()}
            >
              Push now
            </Button>
            {state === "lost" && (
              <Button variant="primary" isDisabled={offline} onPress={open}>
                Change the link
              </Button>
            )}
            {state !== "lost" && (
              <Button
                variant="secondary"
                isDisabled={offline}
                aria-disabled={busy ? "true" : undefined}
                onPress={() => {
                  if (!busy) void navigate({ to: "/settings/pull", state: { fromSettings: true } });
                }}
              >
                Pull from the sheet
              </Button>
            )}
          </>
        )}
        {failed && (
          <p role="alert" className="se-failed">
            <Icon name="alert" size={16} />
            Couldn’t start it. Check your connection and try again.
          </p>
        )}
      </div>
      {state !== "none" && (
        <>
          <AfterSave view={view} offline={offline} onSaved={keep} />
          <button type="button" className="se-row se-open" disabled={offline} onClick={open}>
            <span>Your sheet</span>
            <span className="se-aside">{view.name}</span>
            <Icon name="chevron-right" />
          </button>
        </>
      )}
      {linking && (
        <LinkWindow
          name={view.name}
          shareWith={view.shareWith}
          phone={phone}
          offline={offline}
          onClose={() => {
            setLinking(false);
          }}
          onLinked={(now) => {
            keep(now);
            setLinking(false);
            // The button that opened the window may be gone now.
            if (state === "none") window.setTimeout(() => sentence.current?.focus(), 50);
          }}
        />
      )}
    </>
  );
}

/** With two values the last press counts, so another device never has to be asked about. */
function AfterSave({
  view,
  offline,
  onSaved,
}: {
  view: SheetView;
  offline: boolean;
  onSaved: (now: SheetView) => void;
}) {
  const saved = useSaved(view.pushAfterSave, async (to: boolean) => {
    onSaved(await setPushAfterSave(to));
    return { kind: "saved" };
  });
  return (
    <Row
      id="se-push"
      name="Push after each save"
      info="A few seconds after every change the app writes it into your sheet. Off: only when you press Push now."
      saved={saved}
      off={offline ? "offline" : undefined}
      say={(on) => (on ? "on" : "off")}
    >
      <Toggle
        labelledBy="se-push-name"
        isOn={saved.value}
        onChange={saved.choose}
        isDisabled={offline}
      />
    </Row>
  );
}

/** The address the sheet is shared with, and a button that copies it (phase 76). */
function ShareWith({ address }: { address: string }) {
  const [said, setSaid] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setSaid("Copied");
    } catch {
      setSaid("Couldn’t copy it. Select the address and copy it yourself.");
    }
  };
  return (
    <div className="se-share">
      <p id="se-share">Share the sheet with this address, as Editor:</p>
      <div>
        <code>{address}</code>
        <Button variant="secondary" aria-describedby="se-share" onPress={() => void copy()}>
          Copy
        </Button>
      </div>
      <p role="status">{said}</p>
    </div>
  );
}

function LinkWindow({
  name,
  shareWith,
  phone,
  offline,
  onClose,
  onLinked,
}: {
  /** The sheet linked now. */
  name?: string;
  shareWith?: string;
  phone: boolean;
  offline: boolean;
  onClose: () => void;
  onLinked: (now: SheetView) => void;
}) {
  const [link, setLink] = useState("");
  const saving = useSaving<SheetView>();
  const save = async () => {
    if (link.trim() === "") {
      saving.say({ link: "Paste the sheet’s address first." });
      return;
    }
    const now = await saving.send({ link }, (body) => linkSheet(body.link));
    if (now !== undefined) onLinked(now);
  };
  return (
    <Frame
      title={name === undefined ? "Link your sheet" : "Your sheet"}
      phone={phone}
      onClose={onClose}
    >
      <Form
        phone={phone}
        onClose={onClose}
        button={name === undefined ? "Link sheet" : "Save link"}
        saving={saving}
        offline={offline}
        onSubmit={() => void save()}
      >
        {shareWith !== undefined && <ShareWith address={shareWith} />}
        <TextField
          label="Link to the sheet"
          hint={
            name !== undefined
              ? `Now linked: ${name}`
              : shareWith === undefined
                ? "Share the sheet with the app first, as Editor."
                : undefined
          }
          placeholder="Paste it from the address bar"
          value={link}
          onChange={setLink}
          error={saving.problems.link}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={!phone}
        />
      </Form>
    </Frame>
  );
}

/**
 * The line at the top of Settings (3B): how everything is. It is there once a sheet is linked or a
 * backup can be made, and leads to the room of what is wrong, else to How the app is doing.
 */
export function SheetLine({ phone }: { phone: boolean }) {
  const line = useQuery(sheetQuery).data?.line;
  if (line === undefined) return null;
  return (
    <Link
      to="/settings/$room"
      params={{ room: line.room }}
      state={{ fromSettings: true }}
      resetScroll={phone}
      className={cx("se-topline", line.problem && "se-trouble")}
    >
      <Icon name={line.problem ? "alert" : "check"} size={22} />
      <span>
        <b>{line.title}</b>
        <span>{line.text}</span>
      </span>
      <Icon name="chevron-right" />
    </Link>
  );
}

/** How the three jobs are doing (12B): when each last went well, and what it did. */
export function Plates() {
  const query = useQuery(sheetQuery);
  const backups = useQuery(backupsQuery);
  return (
    <div className="se-plates">
      {!backups.isError && <Plate id="backup" name="Backup" plate={backups.data?.plate} />}
      {!query.isError && (
        <>
          <Plate id="push" name="Push" plate={query.data?.plate} />
          <Plate id="pull" name="Pull" plate={query.data?.pull} />
        </>
      )}
    </div>
  );
}

/** A failure of today stands under a line and leads to the log. */
function Plate({
  id,
  name,
  plate,
}: {
  id: string;
  name: string;
  plate: Schemas["JobPlate"] | undefined;
}) {
  return (
    <section aria-labelledby={`se-plate-${id}`} className="se-plate">
      <h3 id={`se-plate-${id}`}>{name}</h3>
      {plate === undefined ? (
        <Loading>
          <Skeleton className="h-7 w-40" />
        </Loading>
      ) : (
        <>
          {plate.when !== undefined && <p className="se-when">{plate.when}</p>}
          <p>{plate.text}</p>
          {plate.failed !== undefined && (
            <Link
              to="/settings/log"
              search={{ open: plate.errorId }}
              state={{ fromSettings: true }}
              className="se-plate-failed"
            >
              <Icon name="alert" size={18} />
              <span>
                {plate.failed}
                {plate.errorId !== undefined && `, ${plate.errorId}`}
              </span>
            </Link>
          )}
        </>
      )}
    </section>
  );
}
