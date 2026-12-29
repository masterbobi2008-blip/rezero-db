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
import { ScoreChip } from "../../components/ScoreChip";
import { Bar, type SaveState } from "./Bar";
import { ConflictDialog, LeaveDialog } from "./Dialogs";
import { ErrorLine, Field, fieldId, GrowingText, ListField, messageId } from "./Fields";
import { FocusButtons } from "./FocusNote";
import {
  filledFrom,
  FilledLine,
  isFilled,
  LibraryList,
  LibraryMark,
  useLibrary,
  type Picked,
  type Suggest,
} from "./Library";
import {
  changedFields,
  changedNames,
  changedWords,
  draftValues,
  ratingOf,
  sameName,
  scoreKey,
  type Check,
  type Choice,
  type Choices,
  type ConflictRow,
  type FieldKey,
  type Problem,
  type Rating,
  type RatingValues,
  type Ref,
  type Rubric,
  type Scored,
  type Side,
  type Values,
} from "./model";
import { AddBox, PersonChip, PlaceChip } from "./Names";
import { DateLine, DraftLine, Note, Rows, valueId, type Score } from "./Rating";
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
  /** The Draft whose block is open from the start, with the focus in its first field. */
  rate?: string | undefined;
  /** The check's answer is about older values: a save then asks the server itself. */
  stale?: boolean;
  /** Asks the story library about a name; absent on Edit and offline. */
  suggest?: Suggest;
  /** The live line's last answer for each rubric version. */
  scores?: Readonly<Record<string, Scored>>;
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
  const [focusText, setFocusText] = useState(false);
  const [openDrafts, setOpenDrafts] = useState<readonly string[]>(
    props.rate === undefined ? [] : [props.rate],
  );
  // The rating as it was before Clear rating, until the next change.
  const [cleared, setCleared] = useState<Rating>();
  const [said, setSaid] = useState("");
  // The library story the form was filled from, until Undo.
  const [picked, setPicked] = useState<Picked>();
  const [head, setHead] = useState<HTMLElement | null>(null);
  const past = useScrolledPast(head);
  const rated = choices.drafts?.find((d) => d.version === props.rate);
  const wanted = useRef(rated && valueId(rated.components[0]?.code ?? "", rated.version));
  const lastConfirm = useRef(false);

  const changes = changedFields(start, values);
  const dirty = changes.length > 0;
  const names = changedNames(start, values, changes, choices);
  const problems: readonly Problem[] = found > 0 ? check.problems : [];
  // A value out of range is said at its row at once, before Save.
  const rowProblems = check.problems.filter((p) => found > 0 || p.atOnce === true);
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
    setCleared(undefined);
    setValues(next);
    onValues(next);
  };

  const library = useLibrary(props.suggest, (from) => {
    const { name, arc, pages, library: before } = picked?.before ?? values;
    setPicked({ from, before: { name, arc, pages, library: before } });
    set(filledFrom(from, values));
    setSaid(`Filled in from your library: ${from.title}`);
    // A row that was tapped may have taken the focus: the name has it again.
    document.getElementById(fieldId("name"))?.focus({ preventScroll: true });
  });
  const filled = (field: FieldKey) => isFilled(picked, values, field);
  const estimate = filled("pages") && picked?.from.about === true;

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty && !props.allowLeave.current && current.pathname !== next.pathname,
    enableBeforeUnload: () => dirty && !props.allowLeave.current,
    withResolver: true,
  });

  // A problem's link: its field gets the focus, after More details has opened when it is inside.
  const controlOf = (problem: Problem) =>
    problem.component === undefined
      ? fieldId(problem.field)
      : valueId(problem.component, problem.version);
  const focusField = (control: string) => {
    const el = document.getElementById(control);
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
    const { version } = problem;
    if (version !== undefined && !openDrafts.includes(version)) {
      setOpenDrafts([...openDrafts, version]);
    }
    if (!focusField(controlOf(problem))) wanted.current = controlOf(problem);
  };

  const save = (confirm: boolean) => {
    lastConfirm.current = confirm;
    // An old answer could refuse a form that is fine now, and show nothing.
    if (props.stale !== true && check.problems.length > 0) {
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
    library: filled(field),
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

  const inside = [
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
          <span className="sf-pages">
            {estimate && (
              <span className="sf-about" aria-hidden="true">
                about
              </span>
            )}
            <input
              id={fieldId("pages")}
              className={cx("sf-box sf-text", estimate && "sf-text-about")}
              inputMode="numeric"
              autoComplete="off"
              value={values.pages}
              aria-invalid={invalid("pages") || undefined}
              aria-describedby={cx(
                invalid("pages") && messageId("pages"),
                check.pagesWarning !== undefined && `${fieldId("pages")}-note`,
                estimate && "sf-estimate",
              )}
              onFocus={(event) => {
                if (filled("pages")) event.target.select();
              }}
              onChange={(event) => {
                set({ pages: event.target.value });
              }}
            />
          </span>
          {estimate && (
            <p id="sf-estimate" className="sf-muted sf-small">
              An estimate
            </p>
          )}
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
              : inside.length === 0
                ? " · nothing yet"
                : ` · ${inside.join(" · ")}`}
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

  // The focus note leads its part on a story to confirm that has one (6C).
  const focusFirst = toConfirm && start.focusNote.trim() !== "";
  const focus = (
    <>
      {toConfirm && !focusText && values.focusNote.trim() !== "" ? (
        <FocusButtons
          pieces={check.focus ?? [{ text: values.focusNote }]}
          start={start}
          values={values}
          onAdd={(change, words) => {
            set(change);
            setSaid(words);
          }}
          onRemove={(change, words) => {
            set(change);
            setSaid(words);
          }}
          onText={() => {
            setFocusText(true);
          }}
        />
      ) : (
        <>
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
                setFocusText(toConfirm);
                set({ focusNote });
              }}
            />
          </Field>
          {toConfirm && focusText && (
            <RacButton
              className="sf-undo sf-keep"
              onPress={() => {
                setFocusText(false);
              }}
            >
              Done
            </RacButton>
          )}
        </>
      )}
    </>
  );

  const peopleAndPlaces = (
    <section className="sf-part" aria-labelledby="sf-h-people">
      <h2 id="sf-h-people">People and places</h2>
      {focusFirst && focus}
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
      {!focusFirst && focus}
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

  // --- The rating -----------------------------------------------------------------------------

  const current = choices.rating;
  const rating = ratingOf(values);
  const emptyOf = (rubric: Rubric, typed: RatingValues) =>
    rubric.components.every((c) => (typed[c.code] ?? "").trim() === "");
  const scoreOf = (version: string, typed: RatingValues): Score => {
    const scored = props.scores?.[version];
    return { answer: scored?.answer, fresh: scored?.key === scoreKey(typed) };
  };
  const main = current === undefined ? undefined : scoreOf(current.version, rating.values);
  const unrated = current === undefined || emptyOf(current, rating.values);
  const complete = !unrated && main?.answer?.complete === true;
  const line = complete && !(offline && !main.fresh) ? main.answer?.line : undefined;
  const lost = offline && !unrated && main?.fresh !== true;
  const setRating = (change: Partial<Rating>) => {
    set({ rating: { ...rating, ...change } });
  };
  const note = (field: "noteUnscored" | "noteRated", label: string, where: string) => (
    <Note
      field={field}
      label={label}
      where={where}
      shown={field === "noteRated" ? complete : !complete}
      value={values[field] ?? ""}
      start={start[field] ?? ""}
      error={errorOf(field)}
      onChange={(text) => {
        set({ [field]: text });
      }}
      onUndo={
        !adding && changes.includes(field)
          ? () => {
              set({ [field]: start[field] ?? "" });
            }
          : undefined
      }
    />
  );

  const ratingPart = current !== undefined && main !== undefined && (
    <section
      id={fieldId("rating")}
      tabIndex={-1}
      className="sf-part sf-rating"
      aria-labelledby="sf-h-rating"
    >
      <div className="sf-rhead">
        <h2 id="sf-h-rating">Rating</h2>
        <span className="sf-muted">{current.label}</span>
      </div>
      <div className="sf-rate">
        <div className="sf-rate-a">
          <Rows
            rubric={current}
            values={rating.values}
            score={main}
            offline={offline}
            plusMinus={!wide}
            problems={rowProblems.filter((p) => p.field === "rating")}
            onValues={(next) => {
              // Without a picked date the server says which one shows.
              setRating({
                values: next,
                ratedOn: rating.datePicked ? rating.ratedOn : ratingOf(start).ratedOn,
              });
            }}
          />
          <DateLine
            words={check.ratingDate?.words ?? "No rating date"}
            date={check.ratingDate?.date ?? ""}
            today={check.ratingDate?.today ?? ""}
            empty={unrated}
            cleared={cleared !== undefined}
            onDate={(date) => {
              setRating({ ratedOn: date === "" ? null : date, datePicked: true });
            }}
            onClear={() => {
              const before = rating;
              set({
                rating: {
                  values: Object.fromEntries(current.components.map((c) => [c.code, ""])),
                  ratedOn: null,
                  datePicked: false,
                },
              });
              setCleared(before);
              setSaid("Rating cleared");
            }}
            onUndoClear={() => {
              if (cleared !== undefined) set({ rating: cleared });
            }}
          />
        </div>
        <div className="sf-rate-b">
          {note(
            "noteUnscored",
            "Note while it has no score",
            "On the story, in place of the score",
          )}
          {note("noteRated", "Note about the rating", "On the story, under the rating")}
          {(choices.drafts ?? []).map((draft) => {
            const typed = draftValues(values, draft.version);
            return (
              <DraftLine
                key={draft.version}
                rubric={draft}
                version={draft.version}
                values={typed}
                score={scoreOf(draft.version, typed)}
                offline={offline}
                plusMinus={!wide}
                problems={rowProblems.filter(
                  (p) => p.field === "drafts" && p.version === draft.version,
                )}
                onValues={(next) => {
                  set({
                    drafts: [
                      ...(values.drafts ?? []).filter((d) => d.version !== draft.version),
                      { version: draft.version, values: next },
                    ],
                  });
                }}
                open={openDrafts.includes(draft.version)}
                onToggle={() => {
                  setOpenDrafts(
                    openDrafts.includes(draft.version)
                      ? openDrafts.filter((v) => v !== draft.version)
                      : [...openDrafts, draft.version],
                  );
                }}
              />
            );
          })}
        </div>
      </div>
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
      {picked !== undefined && (
        <FilledLine
          picked={picked}
          named={filled("name")}
          onUndo={() => {
            const { name, arc, pages, library: linked } = picked.before;
            // Only what still is the library's goes back: a value typed since stays.
            set({
              library: linked,
              ...(filled("name") && { name }),
              ...(filled("arc") && { arc }),
              ...(filled("pages") && { pages }),
            });
            setPicked(undefined);
            library.close();
            setSaid("The library’s values are taken out");
            document.getElementById(fieldId("name"))?.focus({ preventScroll: true });
          }}
        />
      )}
      {adding && (
        <LibraryList found={library.found} active={library.active} onPick={library.pick} />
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
      {...library.box}
      onKeyDown={library.onKeyDown}
      onChange={(name) => {
        library.typed(name);
        if (name.trim() === "" && picked !== undefined) {
          // An emptied name is a new start: the entry is no longer that library story.
          setPicked(undefined);
          set({ name, library: picked.before.library });
        } else set({ name });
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
                {filled("name") && <LibraryMark />}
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
              {!wide && ratingPart}
              {notes}
            </div>
            {wide && <div className="sf-col">{ratingPart}</div>}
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
            changes={names.length}
            changed={changedWords(names)}
            score={
              current === undefined ? undefined : line !== undefined ? (
                <ScoreChip score={line.score} />
              ) : (
                <span className="sf-muted">{lost ? "–" : "Unscored"}</span>
              )
            }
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
      <p role="status" className="sr-only">
        {changes.includes("rating") && line !== undefined && main?.fresh === true
          ? `Score ${line.score.shown}, Worth it: ${main.answer?.worthIt === "no" ? "No" : "Yes"}`
          : ""}
      </p>

      {blocker.status === "blocked" && (
        <LeaveDialog
          words={
            adding
              ? "This story isn’t added yet. What you typed will be lost."
              : `You changed ${changedWords(names).replace(/, ([^,]*)$/, " and $1")}. Those changes will be lost.`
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
