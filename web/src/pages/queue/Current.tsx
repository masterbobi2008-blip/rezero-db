import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Popover } from "react-aria-components/Popover";
import type { QueueView, Schemas } from "../../api/client";
import { CoverPicture } from "../../components/CoverPicture";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { Sheet } from "../log/Sheet";
import { Change } from "../story/parts";
import { MenuButton, Progress } from "../volumes/parts";
import type { Outcome } from "./actions";
import { Books } from "./Books";
import type { Marks } from "./hooks";
import type { Item } from "./model";
import { backOnline, Mark, Pages, Waiting } from "./parts";

export function LogButton({
  offline,
  primary = false,
  onLog,
}: {
  offline: boolean;
  primary?: boolean;
  onLog: () => void;
}) {
  return (
    <Change
      offline={offline}
      reason={`You can log reading ${backOnline}`}
      icon="plus"
      variant={primary ? "primary" : "secondary"}
      onPress={onLog}
    >
      Log reading
    </Change>
  );
}

/** The item being read, or the next one: a card with its cover and one button (picks 3A). */
export function Current({
  view,
  current,
  marks,
  offline,
  phone,
  waiting,
  editing,
  landed,
  onEdit,
  onPages,
  onLog,
  onMove,
  onRemove,
}: {
  view: QueueView;
  current: Schemas["QueueCurrent"];
  marks: Marks;
  offline: boolean;
  phone: boolean;
  waiting: boolean;
  editing: boolean;
  landed: boolean;
  onEdit: (on: boolean) => void;
  onPages: (item: Item, typed: string) => Promise<Outcome>;
  onLog: () => void;
  onMove: (item: Item, after: string) => void;
  onRemove: (item: Item) => void;
}) {
  const { item } = current;
  const navigate = useNavigate();
  const [menu, setMenu] = useState<"closed" | "open" | "books">("closed");
  const more = useRef<HTMLButtonElement>(null);
  const close = () => {
    setMenu("closed");
  };
  const open =
    item.work !== undefined
      ? () => void navigate({ to: "/side-content/$id", params: { id: item.work ?? "" } })
      : item.volume !== undefined
        ? () => void navigate({ to: "/volumes/$number", params: { number: String(item.volume) } })
        : undefined;
  const body =
    menu === "books" ? (
      <div className="rq-menu-books">
        {!phone && <p className="rq-strong">Move it to…</p>}
        <Books
          view={view}
          item={item}
          offline={offline}
          autoFocus
          onPick={(after) => {
            close();
            onMove(item, after);
          }}
        />
      </div>
    ) : (
      <ul className="vl-menu">
        {open !== undefined && (
          <li>
            <MenuButton icon="reading" onPress={open} autoFocus>
              {item.kind === "volume" ? "Open volume" : "Open story"}
            </MenuButton>
          </li>
        )}
        <li>
          <MenuButton
            icon="sort"
            autoFocus={open === undefined}
            onPress={() => {
              setMenu("books");
            }}
          >
            Move to…
          </MenuButton>
        </li>
        <li>
          <MenuButton
            icon="bin"
            off={offline}
            why={offline ? backOnline : undefined}
            onPress={() => {
              close();
              onRemove(item);
            }}
          >
            Remove
          </MenuButton>
        </li>
      </ul>
    );
  const cover = item.cover;
  return (
    <section
      aria-labelledby="rq-current"
      className={cx("rq-card", landed && "rq-landed")}
      data-rise=""
    >
      <span aria-hidden="true" className="rq-cover rq-cover-current">
        <CoverPicture
          src={cover?.shown === true ? cover.image : undefined}
          fallback={<span className="rq-cover-band" />}
        />
      </span>
      <div className="rq-card-words">
        <p className="rq-state">
          <span
            aria-hidden="true"
            className={cx("vl-dot", current.reading ? "vl-dot-reading" : "vl-dot-next")}
          />
          {current.state}
          {waiting && <Waiting />}
        </p>
        <h2 id="rq-current" tabIndex={-1} data-name={item.id}>
          {item.work !== undefined ? (
            <Link to="/side-content/$id" params={{ id: item.work }}>
              {item.name}
            </Link>
          ) : item.volume !== undefined ? (
            <Link to="/volumes/$number" params={{ number: String(item.volume) }}>
              {item.name}
            </Link>
          ) : (
            item.name
          )}
        </h2>
        {item.pages === undefined || editing ? (
          <span className="rq-card-pages">
            <Pages
              item={item}
              editing={editing}
              offline={offline}
              onEdit={onEdit}
              onSave={(typed) => onPages(item, typed)}
            />
          </span>
        ) : (
          <>
            {current.fill !== undefined && <Progress fill={current.fill} className="rq-ribbon" />}
            <p className="rq-card-line">{current.line}</p>
          </>
        )}
        <Mark of={item.id} marks={marks} />
      </div>
      <div className="rq-card-do">
        <LogButton primary offline={offline} onLog={onLog} />
        <button
          ref={more}
          type="button"
          aria-label={`More for ${item.name}`}
          aria-haspopup="dialog"
          aria-expanded={menu !== "closed"}
          className="vl-more rq-more"
          onClick={() => {
            setMenu((m) => (m === "closed" ? "open" : "closed"));
          }}
        >
          <Icon name="more" />
        </button>
      </div>
      {phone ? (
        <Sheet
          isOpen={menu !== "closed"}
          onOpenChange={(o) => {
            if (!o) close();
          }}
          title={menu === "books" ? `Move ${item.name}` : item.name}
          short
          className="sl-sheet"
          closeLabel="Close the sheet"
        >
          <div className="sl-sheet-body">{body}</div>
        </Sheet>
      ) : (
        <Popover
          isOpen={menu !== "closed"}
          onOpenChange={(o) => {
            if (!o) close();
          }}
          triggerRef={more}
          placement="bottom end"
          offset={4}
          className={cx("lg-popover vl-popover", menu === "books" && "rq-popover-books")}
        >
          <Dialog aria-label={`More for ${item.name}`} className="outline-none">
            {body}
          </Dialog>
        </Popover>
      )}
    </section>
  );
}
