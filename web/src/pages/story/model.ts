import type { Schemas } from "../../api/client";

// What the Story page draws (Bobi's picks in docs/design/story-page-picks.md). Every word and
// number comes ready to show from the server (`StoryView.page`, phase 34): the page works
// nothing out. These are only the contract's shapes under shorter names.

export type Status = Schemas["StoryStatus"];
export type Score = Schemas["Score"];
export type Span = Schemas["PageSpan"];
export type ComponentRow = Schemas["PageComponent"];
export type OtherVersion = Schemas["PageOtherVersion"];
export type Rating = Schemas["PageRating"];
export type Part = Schemas["PagePart"];
export type Chapters = Schemas["PageChapters"];
export type RibbonPiece = Schemas["PagePiece"];
export type SessionEntry = Schemas["PageEntry"];
export type Reading = Schemas["PageReading"];
export type Person = Schemas["PagePerson"];
export type Cover = Schemas["PageCover"];
export type StoryFile = Schemas["PageFile"];
export type LibraryNotes = Schemas["PageLibraryNotes"];
export type Blocker = Schemas["PageBlocker"];

export type Story = Schemas["StoryPage"] &
  Pick<Schemas["StoryView"], "id" | "version" | "title" | "status" | "toConfirm">;

/** The view as the page draws it: the ready-made words, with the story's own facts beside them. */
export function storyOf(view: Schemas["StoryView"]): Story {
  const { id, version, title, status, toConfirm, page } = view;
  return { ...page, id, version, title, status, toConfirm };
}
