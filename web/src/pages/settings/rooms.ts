// The rooms of Settings (phase 68, Bobi's picks in docs/design/settings-picks.md): their order,
// their names, and what comes later.
export type RoomKey =
  "display" | "reading" | "rubric" | "covers" | "sheet" | "backups" | "app" | "about";

export const roomNames: Record<RoomKey, string> = {
  display: "Display",
  reading: "Reading",
  rubric: "Rubric",
  covers: "Covers and spines",
  sheet: "Google Sheet",
  backups: "Backups",
  app: "How the app is doing",
  about: "About and credits",
};

export function roomFrom(text: string): RoomKey | undefined {
  return Object.keys(roomNames).find((key): key is RoomKey => key === text);
}

export type Entry =
  | { kind: "room"; room: RoomKey }
  | { kind: "page"; name: string; to: "/account" | "/whats-new" }
  | { kind: "later"; name: string };

const room = (key: RoomKey): Entry => ({ kind: "room", room: key });

export const groups: readonly { name: string; entries: readonly Entry[] }[] = [
  { name: "The app", entries: [room("display"), room("reading"), room("rubric"), room("covers")] },
  {
    name: "Your data",
    entries: [room("sheet"), room("backups"), room("app")],
  },
  {
    name: "More",
    entries: [
      { kind: "page", name: "Account", to: "/account" },
      { kind: "page", name: "What’s new", to: "/whats-new" },
      room("about"),
    ],
  },
];

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Opened from the list of Settings: the heading takes the focus, and the way back is a step back. */
    fromSettings?: boolean;
  }
}
