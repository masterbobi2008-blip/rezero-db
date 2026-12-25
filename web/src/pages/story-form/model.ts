import type { Schemas } from "../../api/client";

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
  ["notes", "Notes"],
];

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
  return typeof value === "string" ? value.trim() : JSON.stringify(value);
};

export function changedFields(start: Values, now: Values): FieldKey[] {
  return fieldNames
    .map(([field]) => field)
    .filter((field) => comparable(start, field) !== comparable(now, field));
}

/** "Pages, Arc and 3 more": the names of what changed, for the bar. */
export function changedWords(fields: readonly FieldKey[]): string {
  const words = fields.map((f) => fieldNames.find(([key]) => key === f)?.[1] ?? f);
  if (words.length <= 3) return words.join(", ");
  return `${words.slice(0, 2).join(", ")} and ${words.length - 2} more`;
}
