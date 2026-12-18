// Log reading (phase 24, built from the API in phase 25): the shapes of what the page
// shows. Every one of them comes from the contract; the page works nothing out, it shows
// what `GET /views/log`, `POST /previews/log` and the saves send (the picks' "What the
// server sends ready-made") and sends the person's typing back.
import type { Schemas } from "../../api/client";

export type DateMode = Schemas["DateMode"];

/** The opening view: today, the item list, the item to open on, and its answer. */
export type LogViewData = Schemas["LogView"];
export type LogDay = Schemas["LogDay"];
export type ListGroup = Schemas["LogGroup"];
export type ListEntry = Schemas["LogEntry"];

/** The server's answer to the form as it stands. */
export type SessionPreview = Schemas["LogPreview"];
export type ItemLines = Schemas["LogItemLines"];
export type Thread = Schemas["LogThread"];
export type Note = Schemas["LogNote"];
export type QuickButton = Schemas["LogQuick"];

/** A saved session with its answer (the edit page). */
export type SessionData = Schemas["ReadingSessionView"];
/** What a save answers: the snackbar's words, and whether to ask Set Completed?. */
export type SessionSaved = Schemas["ReadingSessionSaved"];

/** What the person has typed or chosen so far. Pages stay text until the API reads them. */
export interface LogForm {
  /** A work's ID, or "other" for something typed ("Something else"). */
  work: string;
  from: string;
  to: string;
  dateMode: DateMode;
  otherDate: string;
  reread: boolean;
  estimated: boolean;
  notes: string;
  /** "Something else": the title and the page count it was typed with. */
  otherTitle: string;
  otherPages: string;
}
