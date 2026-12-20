import { useState } from "react";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import type { DeviceRow, TrashItem } from "./model";

// Two groups around the diary (Bobi's picks 16 and 17): "On this device", the sessions saved
// here and not sent yet (from the outbox, never from the server), at the top; and the Trash
// behind "Recently deleted (N)" at the end, where a deleted session stays 30 days.

export function OnThisDevice({
  rows,
  onFix,
  onDiscard,
}: {
  rows: readonly DeviceRow[];
  onFix: (key: string) => void;
  onDiscard: (key: string) => void;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <section aria-labelledby="dl-device" className="dl-device">
      <h3 id="dl-device" className="dl-h3">
        On this device
      </h3>
      <p className="dl-sub">Not in your numbers yet.</p>
      <ul className="dl-device-rows">
        {rows.map((row) => (
          <li key={row.key} className="dl-device-row" data-status={row.status}>
            <div className="dl-row-top">
              <span className="dl-row-title">{row.title}</span>
              <span className="dl-row-range">
                {row.range} · <span className="dl-row-pages">{row.pages}</span>
              </span>
            </div>
            <p className="dl-device-state">
              <span className="text-muted">{row.day}</span>
              {row.status === "waiting" ? (
                <span className="dl-mark">
                  <Icon name="clock" size={16} />
                  Waiting to send
                </span>
              ) : (
                <span className="dl-refused">
                  <Icon name="alert" size={16} />
                  Couldn’t send
                </span>
              )}
            </p>
            {row.status === "refused" && (
              <>
                {row.reason !== undefined && <p className="dl-reason">{row.reason}</p>}
                {asking === row.key ? (
                  <div role="group" aria-label="Discard this session" className="mt-3 space-y-3">
                    <p>This session won’t be saved. Discard it?</p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        variant="destructive"
                        onPress={() => {
                          setAsking(null);
                          onDiscard(row.key);
                        }}
                      >
                        Yes, discard it
                      </Button>
                      <Button
                        onPress={() => {
                          setAsking(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-3">
                    <Button
                      onPress={() => {
                        onFix(row.key);
                      }}
                    >
                      Fix it
                    </Button>
                    <button
                      type="button"
                      className="dl-quiet dl-quiet-danger"
                      onClick={() => {
                        setAsking(row.key);
                      }}
                    >
                      Discard
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Trash({
  label,
  items,
  open,
  offline,
  onToggle,
  onRestore,
}: {
  label: string;
  items: readonly TrashItem[];
  open: boolean;
  offline: boolean;
  onToggle: () => void;
  onRestore: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="dl-trash">
      <button
        type="button"
        className="dl-quiet dl-trash-link"
        aria-expanded={open}
        aria-controls={open ? "dl-trash-panel" : undefined}
        onClick={onToggle}
      >
        <Icon name="bin" size={20} />
        {label}
      </button>
      {open && (
        <section id="dl-trash-panel" aria-labelledby="dl-trash-title" className="dl-trash-panel">
          <h3 id="dl-trash-title" className="dl-h3">
            Recently deleted
          </h3>
          <p className="dl-sub">
            Deleted sessions stay here for 30 days, then they’re gone for good.
          </p>
          <ul>
            {items.map((item) => (
              <li key={item.id} className="dl-trash-row">
                <div className="min-w-0">
                  <p className="dl-trash-title">{item.title}</p>
                  <p className="dl-sub">{item.line}</p>
                </div>
                <button
                  type="button"
                  className="dl-secondary"
                  aria-disabled={offline}
                  aria-label={`Restore ${item.title}, ${item.line}`}
                  onClick={
                    offline
                      ? undefined
                      : () => {
                          onRestore(item.id);
                        }
                  }
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
          {offline && (
            <p className="dl-offline-line">
              <Icon name="wifi-off" size={16} className="shrink-0" />
              You can restore sessions when you’re back online.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
