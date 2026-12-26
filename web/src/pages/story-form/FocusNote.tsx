import { Button as RacButton } from "react-aria-components/Button";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { fieldId } from "./Fields";
import { sameName, type Piece, type Values } from "./model";

// The focus note with its names as buttons (phase 37, pick 6C), on a story still to confirm:
// tap one to add it, or add them all. The server cuts the note into pieces and says which are
// met names; a name not met is plain text, like any other word.

type Named = Piece & { kind: NonNullable<Piece["kind"]>; name: string };
const named = (piece: Piece): piece is Named =>
  piece.kind !== undefined && piece.name !== undefined;

/** Whether these values hold the piece's person, place or camp. */
function holds(values: Values, piece: Named): boolean {
  if (piece.kind === "camp") return sameName(values.camp?.name ?? "", piece.name);
  const list = piece.kind === "person" ? values.people : values.places;
  return list.some((x) => sameName(x.name, piece.name));
}

/** The changes that add these pieces; a camp only while there is none. */
function adding(values: Values, pieces: readonly Named[]): Partial<Values> {
  let { people, places, camp } = values;
  for (const piece of pieces) {
    const ref = { id: piece.id, name: piece.name };
    if (piece.kind === "camp") camp ??= ref;
    else if (piece.kind === "place") {
      if (!places.some((x) => sameName(x.name, piece.name))) places = [...places, ref];
    } else if (!people.some((x) => sameName(x.name, piece.name))) {
      people = [...people, { ...ref, role: "supporting" }];
    }
  }
  return { people, places, camp };
}

export function FocusButtons({
  pieces,
  start,
  values,
  onAdd,
  onRemove,
  onText,
}: {
  pieces: readonly Piece[];
  start: Values;
  values: Values;
  onAdd: (changes: Partial<Values>, said: string) => void;
  onRemove: (changes: Partial<Values>, said: string) => void;
  /** The pencil: the note's own words. */
  onText: () => void;
}) {
  // A camp is a button only while the story was opened without one.
  const isButton = (piece: Named) =>
    !holds(start, piece) && (piece.kind !== "camp" || start.camp === null);
  const waiting = pieces
    .filter(named)
    .filter(
      (p) => !holds(values, p) && (p.kind !== "camp" || (isButton(p) && values.camp === null)),
    )
    .filter((p, i, all) => all.findIndex((q) => q.kind === p.kind && q.name === p.name) === i);
  const any = pieces.some(named);

  return (
    <>
      <div className="sf-field">
        <span className="sf-label" id="sf-focus-label">
          Focus note · tap a name to add it
        </span>
        <div
          id={fieldId("focusNote")}
          className="sf-box sf-pieces"
          role="group"
          aria-labelledby="sf-focus-label"
          tabIndex={-1}
        >
          <div className="sf-pieces-in">
            {pieces.map((piece, i) => {
              const key = `${String(i)} ${piece.text}`;
              if (piece.text === "|") {
                return <span key={key} className="sf-rule" aria-hidden="true" />;
              }
              if (
                !named(piece) ||
                (piece.kind === "camp" && !holds(values, piece) && !isButton(piece))
              ) {
                return (
                  <span key={key} className="sf-word">
                    {piece.text}
                  </span>
                );
              }
              const has = holds(values, piece);
              if (has && holds(start, piece)) {
                return (
                  <span key={key} className="sf-had">
                    <Icon name="check" />
                    {piece.text}
                    <span className="sr-only">, already there</span>
                  </span>
                );
              }
              return (
                <RacButton
                  key={key}
                  className={cx("sf-pick", has && "sf-picked")}
                  aria-pressed={has}
                  isDisabled={!has && piece.kind === "camp" && values.camp !== null}
                  onPress={() => {
                    if (!has) {
                      onAdd(adding(values, [piece]), `${piece.name} added`);
                      return;
                    }
                    onRemove(
                      piece.kind === "camp"
                        ? { camp: null }
                        : piece.kind === "place"
                          ? { places: values.places.filter((x) => !sameName(x.name, piece.name)) }
                          : { people: values.people.filter((x) => !sameName(x.name, piece.name)) },
                      `${piece.name} removed`,
                    );
                  }}
                >
                  <Icon name={has ? "check" : "plus"} />
                  {piece.text}
                </RacButton>
              );
            })}
          </div>
          <RacButton className="sf-chip-button" aria-label="Edit the focus note" onPress={onText}>
            <Icon name="pencil" />
          </RacButton>
        </div>
      </div>
      <div className="sf-addall">
        {waiting.length > 0 ? (
          <Button
            variant="secondary"
            onPress={() => {
              onAdd(adding(values, waiting), `${waiting.map((p) => p.name).join(", ")} added`);
            }}
          >
            Add all {waiting.length}
          </Button>
        ) : (
          any && <span className="sf-text2">Everything in the note is added</span>
        )}
      </div>
    </>
  );
}
