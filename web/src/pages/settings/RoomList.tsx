import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { useNews } from "../../shell/prefs";
import { Later } from "./Row";
import { groups, roomNames, type RoomKey } from "./rooms";

const order = groups.flatMap((group): readonly unknown[] => group.entries);

/**
 * The list of rooms (1A, 2B): beside the open one, or on the phone a page of its own. What isn't
 * built yet stands in it, quiet.
 */
export function RoomList({ current, phone }: { current: RoomKey | undefined; phone: boolean }) {
  const news = useNews();
  return (
    <nav aria-label="Settings" className="se-list">
      {groups.map((group) => (
        <div key={group.name}>
          <h2>{group.name}</h2>
          <ul>
            {group.entries.map((entry) => {
              const at = { "--se-n": order.indexOf(entry) } as CSSProperties;
              if (entry.kind === "later") {
                return (
                  <li key={entry.name} style={at}>
                    <Later name={entry.name} />
                  </li>
                );
              }
              if (entry.kind === "page") {
                const fresh = entry.to === "/whats-new" && news;
                return (
                  <li key={entry.name} style={at}>
                    <Link to={entry.to}>
                      <span>{entry.name}</span>
                      {fresh && (
                        <span className="se-new">
                          <i aria-hidden="true" /> New
                        </span>
                      )}
                      <Icon name="chevron-right" />
                    </Link>
                  </li>
                );
              }
              const open = entry.room === current;
              return (
                <li key={entry.room} style={at}>
                  <Link
                    to="/settings/$room"
                    params={{ room: entry.room }}
                    state={{ fromSettings: true }}
                    resetScroll={phone}
                    aria-current={open ? "page" : undefined}
                    className={cx(open && "se-here")}
                  >
                    <span>{roomNames[entry.room]}</span>
                    {phone && <Icon name="chevron-right" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
