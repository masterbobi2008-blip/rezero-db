import type { Schemas } from "../../api/client";
import { hundredths } from "./value";

// The form's shapes (phase 36), from the contract. The page only compares and lists what it is
// given: every rule, problem sentence and choice comes from the server.

export type Status = Schemas["StoryStatus"];
export type Person = Schemas["StoryFormPerson"];
export type Role = Person["role"];
/** A name that may already exist (it has an id) or be new (it has none). */
export type Ref = Schemas["StoryFormRef"];
export type Values = Schemas["StoryFormValues"];
export type FieldKey = Schemas["StoryFormField"];
export type Choice = Schemas["StoryFormChoice"];
export type Choices = Schemas["StoryFormChoices"];
export type Problem = Schemas["StoryFormProblem"];
/** What the server says about the form as it is now. */
export type Check = Schemas["StoryFormCheck"];
/** A field that differs between this device and the other one, in words. */
export type ConflictRow = Schemas["StoryFormConflictRow"];
export type Rubric = Schemas["StoryFormRubric"];
export type Component = Schemas["StoryFormComponent"];
export type Rating = Schemas["StoryFormRating"];
export type RatingValues = Schemas["StoryFormRatingValues"];
export type ScorePreview = Schemas["ScorePreview"];
export type Piece = Schemas["StoryFormPiece"];
/** A story of the library, offered under the name. */
export type Suggestion = Schemas["LibrarySuggestion"];

export type Side = "yours" | "theirs";

export const emptyValues: Values = {
  name: "",
  arc: null,
  status: "upcoming",
  placement: null,
  pages: "",
  source: null,
  period: null,
  book: null,
  camp: null,
  focusNote: "",
  people: [],
  places: [],
  notes: "",
};

/** The fields in page order, with the word the bar uses. */
export const fieldNames: readonly (readonly [FieldKey, string])[] = [
  ["name", "Name"],
  ["arc", "Arc"],
  ["status", "Status"],
  ["placement", "Placement"],
  ["pages", "Pages"],
  ["source", "Source"],
  ["book", "Book"],
  ["period", "When it happens"],
  ["camp", "Camp"],
  ["focusNote", "Focus note"],
  ["people", "People"],
  ["places", "Places"],
  ["rating", "Rating"],
  ["noteUnscored", "Note while it has no score"],
  ["noteRated", "Note about the rating"],
  ["drafts", "Drafts"],
  ["notes", "Notes"],
];

/** Which values a live line's answer is for. */
export const scoreKey = (values: RatingValues) => JSON.stringify(values);
/** The last answer of the live line for one rubric version, and the values it is about. */
export interface Scored {
  key: string;
  answer: ScorePreview;
}

export const noRating: Rating = { values: {}, ratedOn: null, datePicked: false };
export const ratingOf = (values: Values): Rating => values.rating ?? noRating;
export const draftValues = (values: Values, version: string): RatingValues =>
  values.drafts?.find((d) => d.version === version)?.values ?? {};

/** A value as it is compared: "2.4" and "2.40" are the same, and empty is left out. */
const same = (text: string) => String(hundredths(text) ?? text.trim());
const valuesKey = (values: RatingValues) =>
  JSON.stringify(
    Object.entries(values)
      .filter(([, text]) => text.trim() !== "")
      .map(([code, text]) => `${code}:${same(text)}`)
      .sort(),
  );

/** The same name, however it was typed. */
export const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("en") === b.trim().toLocaleLowerCase("en");

const comparable = (values: Values, field: FieldKey): string => {
  const value = values[field];
  if (field === "people") {
    return JSON.stringify(
      values.people.map((p) => `${p.role}:${p.name.toLocaleLowerCase("en")}`).sort(),
    );
  }
  if (field === "places") {
    return JSON.stringify(values.places.map((p) => p.name.toLocaleLowerCase("en")).sort());
  }
  if (field === "book" || field === "camp") return (value as Ref | null)?.name ?? "";
  if (field === "rating") {
    const rating = ratingOf(values);
    return `${valuesKey(rating.values)}${rating.datePicked ? String(rating.ratedOn) : ""}`;
  }
  if (field === "drafts") {
    return JSON.stringify(
      (values.drafts ?? [])
        .map((d) => `${d.version}:${valuesKey(d.values)}`)
        .filter((key) => !key.endsWith(":[]"))
        .sort(),
    );
  }
  if (value === undefined) return "";
  return typeof value === "string" ? value.trim() : JSON.stringify(value);
};

export function changedFields(start: Values, now: Values): FieldKey[] {
  return fieldNames
    .map(([field]) => field)
    .filter((field) => comparable(start, field) !== comparable(now, field));
}

/**
 * What changed, by name, for the bar and the leave question: each rating value counts by its
 * own name, and the date only when it is all that changed.
 */
export function changedNames(
  start: Values,
  now: Values,
  fields: readonly FieldKey[],
  choices: Choices,
): string[] {
  return fields.flatMap((field) => {
    const plain = fieldNames.find(([key]) => key === field)?.[1] ?? field;
    if (field === "rating") {
      const before = ratingOf(start).values;
      const after = ratingOf(now).values;
      const names = (choices.rating?.components ?? [])
        .filter((c) => same(before[c.code] ?? "") !== same(after[c.code] ?? ""))
        .map((c) => c.name);
      return names.length > 0 ? names : ["Rating date"];
    }
    if (field === "drafts") {
      return (choices.drafts ?? [])
        .filter(
          (d) =>
            valuesKey(draftValues(start, d.version)) !== valuesKey(draftValues(now, d.version)),
        )
        .map((d) => `${d.version} draft`);
    }
    return [plain];
  });
}

/** "Pages, Arc and 3 more", for the bar. */
export function changedWords(words: readonly string[]): string {
  if (words.length <= 3) return words.join(", ");
  return `${words.slice(0, 2).join(", ")} and ${words.length - 2} more`;
}
