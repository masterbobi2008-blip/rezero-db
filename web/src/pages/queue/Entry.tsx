import { useNavigate } from "@tanstack/react-router";
import type { PointerEvent } from "react";
import type { QueueView } from "../../api/client";
import { cx } from "../../components/cx";
import { ScoreChip } from "../../components/ScoreChip";
import { Button } from "../../components/Button";
import { Change } from "../story/parts";
import type { Outcome } from "./actions";
import { Books } from "./Books";
import type { Marks } from "./hooks";
import { flat, stepTo, type Item } from "./model";
import { backOnline, Mark, Pages, Waiting } from "./parts";

/** What every row and heading of the list needs from the page. */
export interface ListProps {
  view: QueueView;
  marks: Marks;
  offline: boolean;
  phone: boolean;
  /** The opened item, and whether its books show. */
  open: string | undefined;
  books: boolean;
  /** The item whose pages are being typed. */
  editing: string | undefined;
  /** Lifted by the phone's move mode, and just put somewhere. */
  lifted: string | undefined;
  landed: string | undefined;
  /** Items with a move that waits for the connection. */
  waiting: ReadonlySet<string>;
  busy: string | undefined;
  onOpen: (id: string | undefined) => void;
  onBooks: (show: boolean) => void;
  onEdit: (id: string | undefined) => void;
  onPages: (item: Item, typed: string) => Promise<Outcome>;
  onStep: (item: Item, by: "up" | "down") => void;
  onMove: (item: Item, after: string) => void;
  onMoveMode: (item: Item) => void;
  onRemove: (item: Item) => void;
  onLift: (e: PointerEvent<HTMLElement>, item: Item) => void;
}

/**
 * One planned item: its name, score, pages and the day it is done (picks 4C). A press opens the
 * rest and its buttons. A volume is the heading of its group, and works the same way (5B).
 */
export function Entry({ item, ...list }: ListProps & { item: Item }) {
  const { view, marks, offline, phone, editing, waiting } = list;
  const open = list.open === item.id;
  const heading = item.kind === "volume";
  const inId = `rq-in-${item.id}`;
  const lifted = list.lifted === item.id;
  const name = (
    <button
      type="button"
      data-name={item.id}
      aria-expanded={open}
      aria-controls={inId}
      className="rq-name"
      onClick={() => {
        list.onOpen(open ? undefined : item.id);
      }}
    >
      {item.name}
    </button>
  );
  const pages = (
    <Pages
      item={item}
      editing={editing === item.id}
      offline={offline}
      onEdit={(on) => {
        list.onEdit(on ? item.id : undefined);
      }}
      onSave={(typed) => list.onPages(item, typed)}
    />
  );
  // A date that would change waits for the server; an item without pages has none.
  const dated = item.pages !== undefined;
  const waits = waiting.has(item.id) && <Waiting />;
  const grip = !phone && (
    <span
      aria-hidden="true"
      className="rq-grip"
      onPointerDown={(e) => {
        list.onLift(e, item);
      }}
    />
  );
  const isEditing = item.pages === undefined || editing === item.id;
  return (
    <div
      data-flip={item.id}
      data-place={item.id}
      className={cx(
        heading ? "rq-volume" : "rq-item",
        open && "rq-open",
        lifted && "rq-lifted",
        list.landed === item.id && "rq-landed",
        list.busy === item.id && "rq-busy",
      )}
    >
      {heading ? (
        <div className="rq-head">
          {grip}
          <h2 id={`rq-group-${item.id}`}>{name}</h2>
          {waits}
          {pages}
          {dated && (
            <span className="rq-note rq-dates">
              {item.dates ?? "–"}
              <Mark of={item.id} marks={marks} />
            </span>
          )}
        </div>
      ) : (
        <div className={cx("rq-row", isEditing && "rq-row-editing")}>
          {grip}
          <span className="rq-row-name">
            {name}
            {waits}
          </span>
          {!phone && (
            <span className="rq-chip">
              {item.score !== undefined && <ScoreChip score={item.score} size="compact" />}
            </span>
          )}
          <span className="rq-row-pages">{pages}</span>
          {dated && !isEditing && (
            <span className="rq-date">
              {item.date ?? "–"}
              <Mark of={item.id} marks={marks} />
            </span>
          )}
        </div>
      )}
      <div id={inId} hidden={!open}>
        {open && <Opened item={item} {...list} view={view} />}
      </div>
    </div>
  );
}

function Opened({ item, ...list }: ListProps & { item: Item }) {
  const { view, offline, phone, books } = list;
  const navigate = useNavigate();
  const all = flat(view);
  const step = (by: "up" | "down", label: string) => {
    const off = stepTo(all, item.id, by) === undefined;
    return (
      <span className={off ? "st-off" : undefined}>
        <Button
          data-step={`${by}-${item.id}`}
          aria-label={`Move ${item.name} ${by}`}
          aria-disabled={off ? "true" : undefined}
          onPress={
            off
              ? undefined
              : () => {
                  list.onStep(item, by);
                }
          }
        >
          {label}
        </Button>
      </span>
    );
  };
  const link =
    item.work !== undefined
      ? () => void navigate({ to: "/side-content/$id", params: { id: item.work ?? "" } })
      : item.volume !== undefined
        ? () => void navigate({ to: "/volumes/$number", params: { number: String(item.volume) } })
        : undefined;
  const kind = item.kind === "volume" ? "Open volume" : "Open story";
  return (
    <div className="rq-in">
      <p className="rq-in-line">
        {phone && item.score !== undefined && <ScoreChip score={item.score} size="compact" />}
        <span>{item.line}</span>
      </p>
      <div className="rq-buttons">
        {phone ? (
          <Button
            data-step={`move-${item.id}`}
            aria-label={`Move ${item.name}`}
            onPress={() => {
              list.onMoveMode(item);
            }}
          >
            Move
          </Button>
        ) : (
          <>
            {step("up", "Up")}
            {step("down", "Down")}
            <Button
              data-step={`to-${item.id}`}
              aria-label={`Move to…, ${item.name}`}
              aria-expanded={books}
              onPress={() => {
                list.onBooks(!books);
              }}
            >
              Move to…
            </Button>
          </>
        )}
        {link !== undefined && (
          <Button aria-label={phone ? `${kind}: ${item.name}` : undefined} onPress={link}>
            {phone ? "Open" : kind}
          </Button>
        )}
        <Change
          offline={offline}
          reason={`You can remove it ${backOnline}`}
          onPress={() => {
            list.onRemove(item);
          }}
        >
          Remove
        </Change>
      </div>
      {!phone && books && (
        <Books
          view={view}
          item={item}
          offline={offline}
          autoFocus
          onPick={(after) => {
            list.onMove(item, after);
          }}
        />
      )}
    </div>
  );
}
