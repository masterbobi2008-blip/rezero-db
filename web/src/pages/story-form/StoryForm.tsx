import { Link, useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Button as RacButton } from "react-aria-components/Button";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { Loading, Skeleton } from "../../components/Skeleton";
import { statusWords } from "../../components/StatusIcon";
import type { SceneKey } from "../../scenes/scenes";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useDocumentTitle } from "../../shell/title";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { useScrolledPast } from "../side-content/useScrolledPast";
import { Bar, type SaveState } from "./Bar";
import { ConflictDialog, LeaveDialog } from "./Dialogs";
import { ErrorLine, Field, fieldId, GrowingText, ListField, messageId } from "./Fields";
import {
  changedFields,
  changedWords,
  sameName,
  type Check,
  type Choice,
  type Choices,
  type ConflictRow,
  type FieldKey,
  type Problem,
  type Ref,
  type Side,
  type Values,
} from "./model";
import { AddBox, PersonChip, PlaceChip } from "./Names";
import "./story-form.css";

// Add entry and Edit story (phase 36, Bobi's picks in docs/design/add-edit-entry-picks.md). It
// works out no rules: the choices, the problems, the similar name and the warning are given to
// it, and it only holds what is typed, says what differs from what it was opened with, and hands
// the whole form back.

/** The longest name, and from where the letters left are counted. */
const longest = 200;
const counting = 180;
/** The fields that fold under More details. */
const inDetails: readonly FieldKey[] = ["source", "book", "period", "camp"];

export interface StoryFormProps {
  mode: "add" | "edit";
  scene: SceneKey;
  status: "ready" | "loading" | "failed" | "not-found";
  errorId?: string;
  /** The form as it was opened. */
  start: Values;
  /** What is typed when the form is first shown, if not what it was opened with. */
  typed?: Values;
  toConfirm: boolean;
  choices: Choices;
  check: Check;
  offline: boolean;
  save: SaveState;
  /** Set by whoever is leaving on purpose (after a save), so nothing is asked. */
  allowLeave: RefObject<boolean>;
  /** The form changed: ask the server about it. */
  onValues: (values: Values) => void;
  onSave: (values: Values, confirm: boolean) => void;
  conflict?: readonly ConflictRow[];
  onResolve: (picks: Partial<Record<FieldKey, Side>>) => void;
  onCloseConflict: () => void;
  /** To where the person came from. */
  onBack: () => void;
  onList: () => void;
  onRetry: () => void;
  /** Goes up each time the server refuses a save for the form's problems. */
  refused?: number;
}

const labelOf = (list: readonly Choice[], id: string | null) =>
  list.find((c) => c.id === id)?.label;

export function StoryForm(props: StoryFormProps) {
  const { mode, scene, status, start, choices, check, offline, toConfirm } = props;
  const adding = mode === "add";
  const phone = useMediaQuery("(max-width: 700px)");
  const wide = useMediaQuery("(min-width: 1001px)");
  const installed = useInstalledApp() && phone;
  const ready = status === "ready";

  const [values, setValues] = useState<Values>(props.typed ?? start);
  const [details, setDetails] = useState(false);
  const [found, setFound] = useState(0);
  const [folded, setFolded] = useState(false);
  const [typingCamp, setTypingCamp] = useState(false);
  const [pickingBook, setPickingBook] = useState(false);
  const [said, setSaid] = useState("");
  const [head, setHead] = useState<HTMLElement | null>(null);
  const past = useScrolledPast(head);
  const wanted = useRef<string>(undefined);
  const lastConfirm = useRef(false);

  const changes = changedFields(start, values);
  const dirty = changes.length > 0;
  const problems: readonly Problem[] = found > 0 ? check.problems : [];
  // The tab says which story is being edited.
  useDocumentTitle(adding ? "Add entry" : ready ? `Edit story: ${start.name}` : "Edit story");
  // All fixed: the usual bar, until Save is pressed again.
  if (found > 0 && check.problems.length === 0) setFound(0);
  // The server refused the save: its problems are listed, as if the page had found them.
  const [seen, setSeen] = useState(props.refused ?? 0);
  if ((props.refused ?? 0) !== seen) {
    setSeen(props.refused ?? 0);
    setFound(check.problems.length);
    setFolded(false);
    if (check.problems.some((p) => inDetails.includes(p.field))) setDetails(true);
  }
  useEffect(() => {
    if (seen > 0) document.getElementById("sf-problems")?.focus({ preventScroll: true });
  }, [seen]);

  const onValues = props.onValues;
  const set = (change: Partial<Values>) => {
    const next = { ...values, ...change };
    setValues(next);
    onValues(next);
  };

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty && !props.allowLeave.current && current.pathname !== next.pathname,
    enableBeforeUnload: () => dirty && !props.allowLeave.current,
    withResolver: true,
  });

  // A problem's link: its field gets the focus, after More details has opened when it is inside.
  const focusField = (field: string) => {
    const el = document.getElementById(fieldId(field));
    if (el === null) return false;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "center" });
    return true;
  };
  useEffect(() => {
    if (wanted.current !== undefined && focusField(wanted.current)) wanted.current = undefined;
  });
  const toProblem = (problem: Problem) => {
    if (phone) setFolded(true);
    if (inDetails.includes(problem.field)) setDetails(true);
    if (!focusField(problem.field)) wanted.current = problem.field;
  };

  const save = (confirm: boolean) => {
    lastConfirm.current = confirm;
    if (check.problems.length > 0) {
      setFound(check.problems.length);
      setFolded(false);
      if (check.problems.some((p) => inDetails.includes(p.field))) setDetails(true);
      requestAnimationFrame(() => {
        document.getElementById("sf-problems")?.focus({ preventScroll: true });
      });
      return;
    }
    props.onSave(values, confirm);
  };

  // --- What each field says ------------------------------------------------------------------

  const errorOf = (field: FieldKey): string | undefined => {
    const listed = problems.find((p) => p.field === field)?.message;
    // A name that is exactly another story's is said at once.
    return field === "name" ? (check.sameName ?? listed) : listed;
  };
  const wasOf = (field: FieldKey): string => {
    switch (field) {
      case "arc":
        return labelOf(choices.arcs, start.arc) ?? "";
      case "status":
        return statusWords[start.status];
      case "placement":
        return labelOf(choices.placements, start.placement) ?? "";
      case "source":
        return labelOf(choices.sources, start.source) ?? "";
      case "period":
        return labelOf(choices.periods, start.period) ?? "";
      case "book":
        return start.book?.name ?? "";
      case "camp":
        return start.camp?.name ?? "";
      case "name":
      case "pages":
        return start[field];
      default:
        return "";
    }
  };
  const fieldProps = (field: FieldKey) => ({
    field,
    error: errorOf(field),
    was: wasOf(field),
    onUndo:
      !adding && changes.includes(field)
        ? () => {
            if (field === "camp") setTypingCamp(false);
            if (field === "book") setPickingBook(false);
            set({ [field]: start[field] });
          }
        : undefined,
  });
  const invalid = (field: FieldKey) => errorOf(field) !== undefined;

  // --- People and places ---------------------------------------------------------------------

  const addPerson = (ref: Ref) => {
    set({ people: [...values.people, { ...ref, role: "supporting" }] });
    setSaid(`${ref.name} added as Supporting`);
  };
  const addPlace = (ref: Ref) => {
    set({ places: [...values.places, ref] });
    setSaid(`${ref.name} added`);
  };
  const people = (role: "main" | "supporting") => {
    const list = values.people.filter((p) => p.role === role);
    return (
      <div className="sf-group">
        <h3>{role === "main" ? "Main" : "Supporting"}</h3>
        {list.length === 0 ? (
          <p className="sf-muted">None yet</p>
        ) : (
          <ul className="sf-chips">
            {list.map((person) => (
              <PersonChip
                key={person.name}
                person={person}
                onSwap={() => {
                  const next = role === "main" ? "supporting" : "main";
                  set({
                    people: values.people.map((p) =>
                      sameName(p.name, person.name) ? { ...p, role: next } : p,
                    ),
                  });
                  setSaid(`${person.name} is now ${next === "main" ? "Main" : "Supporting"}`);
                }}
                onRemove={() => {
                  set({ people: values.people.filter((p) => !sameName(p.name, person.name)) });
                  setSaid(`${person.name} removed`);
                  document.getElementById(fieldId("people"))?.focus();
                }}
              />
            ))}
          </ul>
        )}
      </div>
    );
  };

  // --- The story -----------------------------------------------------------------------------

  const campOptions = [...choices.camps];
  if (values.camp !== null && !campOptions.some((c) => c.label === values.camp?.name)) {
    campOptions.push({ id: values.camp.id ?? " typed", label: values.camp.name });
  }
  const campId = campOptions.find((c) => c.label === values.camp?.name)?.id ?? null;

  const filled = [
    labelOf(choices.sources, values.source),
    values.book?.name,
    values.period === null
      ? undefined
      : `happens in ${labelOf(choices.periods, values.period) ?? ""}`,
    values.camp?.name,
  ].filter((word): word is string => word !== undefined);

  const story = (
    <section className="sf-part" aria-labelledby="sf-h-story">
      <h2 id="sf-h-story">The story</h2>
      <div className="sf-four">
        <Field {...fieldProps("arc")}>
          <ListField
            field="arc"
            label="Arc"
            options={choices.arcs}
            value={values.arc}
            placeholder="Pick an arc"
            invalid={invalid("arc")}
            onChange={(arc) => {
              set({ arc });
            }}
          />
        </Field>
        <Field {...fieldProps("status")}>
          <ListField
            field="status"
            label="Status"
            options={choices.statuses.map((s) => ({ ...s, icon: `status-${s.id}` as const }))}
            value={values.status}
            invalid={invalid("status")}
            onChange={(id) => {
              const next = choices.statuses.find((s) => s.id === id);
              if (next !== undefined) set({ status: next.id });
            }}
          />
        </Field>
        <Field {...fieldProps("placement")}>
          <ListField
            field="placement"
            label="Placement"
            options={choices.placements}
            value={values.placement}
            none="None"
            invalid={invalid("placement")}
            onChange={(placement) => {
              set({ placement });
            }}
          />
        </Field>
        <Field {...fieldProps("pages")} note={check.pagesWarning}>
          <label className="sf-label" htmlFor={fieldId("pages")}>
            Pages
          </label>
          <input
            id={fieldId("pages")}
            className="sf-box sf-text"
            inputMode="numeric"
            autoComplete="off"
            value={values.pages}
            aria-invalid={invalid("pages") || undefined}
            aria-describedby={cx(
              invalid("pages") && messageId("pages"),
              check.pagesWarning !== undefined && `${fieldId("pages")}-note`,
            )}
            onChange={(event) => {
              set({ pages: event.target.value });
            }}
          />
        </Field>
      </div>

      <RacButton
        className="sf-more"
        aria-expanded={details}
        onPress={() => {
          setDetails(!details);
        }}
      >
        <span className="sf-more-words">
          <span className="sf-more-name">More details</span>
          <span className="sf-muted">
            {details
              ? " · source, book, camp, when it happens"
              : filled.length === 0
                ? " · nothing yet"
                : ` · ${filled.join(" · ")}`}
          </span>
        </span>
        <Icon name={details ? "chevron-up" : "chevron-down"} />
      </RacButton>

      {details && (
        <div className="sf-two">
          <Field {...fieldProps("source")}>
            <ListField
              field="source"
              label="Source"
              options={choices.sources}
              value={values.source}
              none="Not set"
              invalid={invalid("source")}
              onChange={(source) => {
                set({ source });
              }}
            />
          </Field>
          <Field {...fieldProps("book")}>
            {values.book !== null && !pickingBook ? (
              <>
                <span className="sf-label" id="sf-book-label">
                  Book
                </span>
                <div className="sf-box sf-filled">
                  <RacButton
                    id={fieldId("book")}
                    className="sf-filled-name"
                    aria-label={`Change the book: ${values.book.name}`}
                    onPress={() => {
                      setPickingBook(true);
                    }}
                  >
                    {values.book.name}
                  </RacButton>
                  <RacButton
                    className="sf-chip-button"
                    aria-label="Remove the book"
                    onPress={() => {
                      set({ book: null });
                    }}
                  >
                    <Icon name="close" />
                  </RacButton>
                </div>
              </>
            ) : (
              <>
                <AddBox
                  field="book"
                  label="Book"
                  known={choices.books}
                  here={[]}
                  what="as a new book"
                  autoFocus={pickingBook}
                  onAdd={(book) => {
                    setPickingBook(false);
                    set({ book });
                  }}
                />
                {pickingBook && values.book !== null && (
                  <RacButton
                    className="sf-undo sf-keep"
                    onPress={() => {
                      setPickingBook(false);
                    }}
                  >
                    Keep {values.book.name}
                  </RacButton>
                )}
              </>
            )}
          </Field>
          <Field {...fieldProps("period")}>
            <ListField
              field="period"
              label="When it happens"
              options={choices.periods}
              value={values.period}
              none="Not set"
              invalid={invalid("period")}
              onChange={(period) => {
                set({ period });
              }}
            />
          </Field>
          <Field {...fieldProps("camp")}>
            {typingCamp ? (
              <>
                <label className="sf-label" htmlFor={fieldId("camp")}>
                  Camp
                </label>
                <div className="sf-box sf-filled">
                  <input
                    id={fieldId("camp")}
                    className="sf-input"
                    autoFocus
                    autoComplete="off"
                    maxLength={100}
                    value={values.camp?.name ?? ""}
                    aria-invalid={invalid("camp") || undefined}
                    onChange={(event) => {
                      const name = event.target.value;
                      set({ camp: name === "" ? null : { name } });
                    }}
                  />
                  <RacButton
                    className="sf-chip-button"
                    aria-label="Choose from the list instead"
                    onPress={() => {
                      setTypingCamp(false);
                      set({ camp: null });
                    }}
                  >
                    <Icon name="close" />
                  </RacButton>
                </div>
              </>
            ) : (
              <ListField
                field="camp"
                label="Camp"
                options={campOptions}
                value={campId}
                none="No camp"
                invalid={invalid("camp")}
                extra={{
                  label: "Type another camp",
                  onPress: () => {
                    setTypingCamp(true);
                    set({ camp: null });
                  },
                }}
                onChange={(id) => {
                  const camp = campOptions.find((c) => c.id === id);
                  set({
                    camp:
                      camp === undefined
                        ? null
                        : { id: camp.id === " typed" ? undefined : camp.id, name: camp.label },
                  });
                }}
              />
            )}
          </Field>
        </div>
      )}
    </section>
  );

  const peopleAndPlaces = (
    <section className="sf-part" aria-labelledby="sf-h-people">
      <h2 id="sf-h-people">People and places</h2>
      <div className="sf-two sf-names">
        <div className="sf-namecol">
          <Field {...fieldProps("people")} onUndo={undefined}>
            <AddBox
              field="people"
              label="Add a person"
              known={choices.people}
              here={values.people.map((p) => p.name)}
              what="as a new name"
              onAdd={addPerson}
            />
          </Field>
          {people("main")}
          {people("supporting")}
        </div>
        <div className="sf-namecol">
          <Field {...fieldProps("places")} onUndo={undefined}>
            <AddBox
              field="places"
              label="Add a place"
              known={choices.places}
              here={values.places.map((p) => p.name)}
              what="as a new name"
              onAdd={addPlace}
            />
          </Field>
          <div className="sf-group">
            <h3>Places</h3>
            {values.places.length === 0 ? (
              <p className="sf-muted">None yet</p>
            ) : (
              <ul className="sf-chips">
                {values.places.map((place) => (
                  <PlaceChip
                    key={place.name}
                    place={place}
                    onRemove={() => {
                      set({ places: values.places.filter((p) => !sameName(p.name, place.name)) });
                      setSaid(`${place.name} removed`);
                      document.getElementById(fieldId("places"))?.focus();
                    }}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <Field {...fieldProps("focusNote")} changedOnly>
        <label className="sf-label" htmlFor={fieldId("focusNote")}>
          Focus note
        </label>
        <GrowingText
          id={fieldId("focusNote")}
          className="sf-box sf-area"
          oneLine
          maxLength={2000}
          value={values.focusNote}
          aria-invalid={invalid("focusNote") || undefined}
          aria-describedby={invalid("focusNote") ? messageId("focusNote") : undefined}
          onChange={(focusNote) => {
            set({ focusNote });
          }}
        />
      </Field>
    </section>
  );

  const notes = (
    <section className="sf-part" aria-labelledby="sf-h-notes">
      <h2 id="sf-h-notes">Notes</h2>
      <Field {...fieldProps("notes")} changedOnly>
        <GrowingText
          id={fieldId("notes")}
          className="sf-box sf-area sf-notes"
          maxLength={20000}
          value={values.notes}
          aria-invalid={invalid("notes") || undefined}
          aria-labelledby="sf-h-notes"
          aria-describedby={invalid("notes") ? messageId("notes") : undefined}
          onChange={(text) => {
            set({ notes: text });
          }}
        />
      </Field>
    </section>
  );

  // --- The title ------------------------------------------------------------------------------

  const nameError = errorOf("name");
  const left = longest - values.name.length;
  const underName = (
    <>
      {nameError !== undefined && <ErrorLine id={messageId("name")}>{nameError}</ErrorLine>}
      {nameError === undefined && check.similar !== undefined && (
        <p className="sf-similar">
          <Icon name="info" size={16} />
          <span>
            You already have a story with a similar name:{" "}
            <Link to="/side-content/$id" params={{ id: check.similar.id }}>
              {check.similar.name}
            </Link>
          </span>
        </p>
      )}
      {values.name.length > counting && (
        <p className="sf-counter">
          {left} {left === 1 ? "character" : "characters"} left
        </p>
      )}
      {!adding && changes.includes("name") && (
        <p className="sf-was sf-was-name">
          <span>was {start.name}</span>
          <RacButton
            className="sf-undo"
            onPress={() => {
              set({ name: start.name });
            }}
          >
            Undo
          </RacButton>
        </p>
      )}
    </>
  );
  const nameBox = (
    <GrowingText
      id={fieldId("name")}
      className={cx("sf-name", nameError !== undefined && "sf-name-bad")}
      oneLine
      maxLength={longest}
      value={values.name}
      aria-invalid={nameError !== undefined || undefined}
      aria-describedby={nameError !== undefined ? messageId("name") : undefined}
      onChange={(name) => {
        set({ name });
      }}
    />
  );

  const message = status === "failed" || status === "not-found";
  return (
    <div
      className={cx(
        "lg-page sf-page",
        adding && "sf-adding",
        installed && "lg-installed sf-installed",
      )}
    >
      <div className="sf-head">
        <Band scene={scene} />
        <div className="sf-wrap">
          {!message && (
            <Button variant="secondary" onPress={props.onBack}>
              <Icon name="arrow-left" />
              Side content
            </Button>
          )}

          {status === "loading" && (
            <Loading>
              <h1 className="sr-only">{adding ? "Add entry" : "Edit story"}</h1>
              <div className="sf-title">
                <Skeleton className="sf-sk-line" />
                <Skeleton className="sf-sk-name" />
              </div>
              <div className="sf-columns">
                <div>
                  <Skeleton className="sf-sk-part" />
                  <Skeleton className="sf-sk-part" />
                </div>
                <div>
                  <Skeleton className="sf-sk-part" />
                </div>
              </div>
            </Loading>
          )}

          {status === "failed" && (
            <div className="sf-message" role="alert">
              <h1 className="font-serif text-title font-medium">
                {adding ? "Couldn’t load the form" : "Couldn’t load this story"}
              </h1>
              <p>Check your connection and try again.</p>
              {props.errorId !== undefined && <p className="sf-muted">Error ID: {props.errorId}</p>}
              <Button variant="secondary" onPress={props.onRetry}>
                Try again
              </Button>
            </div>
          )}
          {status === "not-found" && (
            <div className="sf-message">
              <h1 className="font-serif text-title font-medium">Story not found</h1>
              <p>
                It may have been deleted, or the address is wrong. Deleted stories stay in the Trash
                for 30 days.
              </p>
              <Button variant="secondary" onPress={props.onList}>
                Go to Side content
              </Button>
            </div>
          )}

          {ready && (
            <header className="sf-title" ref={setHead}>
              <h1 className="sf-h1">{adding ? "Add entry" : "Edit story"}</h1>
              <div className="sf-nameblock">
                <label className="sf-label" htmlFor={fieldId("name")}>
                  Name
                </label>
                {nameBox}
                {underName}
              </div>
              {toConfirm && <span className="sf-tag">to confirm</span>}
            </header>
          )}
        </div>
      </div>

      {ready && (
        <div className="sf-wrap sf-deck">
          {offline && (
            <OfflineBanner force className="sf-offline">
              You’re offline. What you typed stays here, and you can save when you’re back.
            </OfflineBanner>
          )}

          <div className="sf-columns">
            <div className="sf-col">
              {story}
              {peopleAndPlaces}
              {!wide && notes}
            </div>
            {wide && <div className="sf-col">{notes}</div>}
          </div>
        </div>
      )}

      {ready && past && (
        <div className="sf-slim">
          <div className="sf-slim-in">
            <Button
              variant="quiet"
              iconOnly
              aria-label="Back to Side content"
              onPress={props.onBack}
            >
              <Icon name="arrow-left" />
            </Button>
            <span className="sf-slim-title">{values.name.trim() || "Add entry"}</span>
          </div>
        </div>
      )}

      {ready && (
        <div className="sf-dock" style={{ "--sf-problems": problems.length } as CSSProperties}>
          <Bar
            adding={adding}
            toConfirm={toConfirm}
            changes={changes.length}
            changed={changedWords(changes)}
            ready={values.name.trim() !== "" && values.arc !== null}
            offline={offline}
            save={props.save}
            problems={problems}
            found={found}
            folded={folded}
            onShowProblems={() => {
              setFolded(false);
            }}
            onProblem={toProblem}
            onSave={save}
            onTryAgain={() => {
              save(lastConfirm.current);
            }}
            onCancel={props.onBack}
          />
        </div>
      )}

      <p role="status" className="sr-only">
        {props.save === "saving" ? "Saving…" : said}
      </p>

      {blocker.status === "blocked" && (
        <LeaveDialog
          words={
            adding
              ? "This story isn’t added yet. What you typed will be lost."
              : `You changed ${changedWords(changes).replace(/, ([^,]*)$/, " and $1")}. Those changes will be lost.`
          }
          onLeave={blocker.proceed}
          onStay={blocker.reset}
        />
      )}
      {props.conflict !== undefined && (
        <ConflictDialog
          rows={props.conflict}
          onSave={props.onResolve}
          onClose={props.onCloseConflict}
        />
      )}
    </div>
  );
}
