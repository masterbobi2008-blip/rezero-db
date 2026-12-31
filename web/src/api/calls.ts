// The requests only one page or window makes, over the client in client.ts. They are kept apart
// because client.ts is in the first load (Home's speed budget, PERF-5): a new page's requests go
// here, and in client.ts only what the shell, Home or the outbox needs.
import {
  api,
  ApiProblem,
  problemFrom,
  queueItem,
  savedOrWhy,
  type Answer,
  type QueueResult,
  type SaveResult,
  type Schemas,
} from "./client";

export type WhatsNew = Schemas["WhatsNew"];
export type WhatsNewPhase = Schemas["WhatsNewPhase"];
export type WhatsNewItem = Schemas["WhatsNewItem"];

/** The side content list with everything its filters offer (phase 32). */
export async function fetchSideContent(): Promise<Schemas["SideContentView"]> {
  const { data, error, response } = await api.GET("/views/side-content");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Every scored story in rank order (phase 41). */
export async function fetchRankings(): Promise<Schemas["RankingsView"]> {
  const { data, error, response } = await api.GET("/views/rankings");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Which volumes have a spine picture, for Settings (phase 39.1). */
export async function fetchSpines(): Promise<Schemas["SpinesView"]> {
  const { data, error, response } = await api.GET("/views/spines");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What each finished phase built, newest first (phase 13). Locked like Home. */
export async function fetchWhatsNew(): Promise<WhatsNew> {
  const { data, error, response } = await api.GET("/whats-new");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What became of a sign-in try; the words are the page's. */
export type SignInResult =
  { ok: true } | { ok: false; why: "wrong" | "slow" | "fill" | "offline"; wait?: string };

/** Signs in (D8 A3): the cookie arrives with the answer; the page never sees it. */
export async function signIn(name: string, passphrase: string): Promise<SignInResult> {
  try {
    const { response, error } = await api.POST("/session", { body: { name, passphrase } });
    if (response.ok) return { ok: true };
    if (response.status === 401) return { ok: false, why: "wrong" };
    if (response.status === 429) {
      // Go says the wait in words ("2 minutes"): React never rounds.
      const detail =
        typeof error === "object" && "detail" in error && typeof error.detail === "string"
          ? error.detail
          : undefined;
      return { ok: false, why: "slow", wait: detail };
    }
    if (response.status === 422) return { ok: false, why: "fill" };
    throw problemFrom(response.status, error);
  } catch (e) {
    if (e instanceof ApiProblem) throw e;
    return { ok: false, why: "offline" };
  }
}

/** Ends this device's session. */
export async function signOut(): Promise<void> {
  const { response, error } = await api.DELETE("/session");
  if (!response.ok && response.status !== 401) throw problemFrom(response.status, error);
}

/** Ends every session, this one included. */
export async function signOutEverywhere(): Promise<void> {
  const { response, error } = await api.DELETE("/sessions");
  if (!response.ok && response.status !== 401) throw problemFrom(response.status, error);
}

// --- The settings (phase 39) -----------------------------------------------------------------

export type Settings = Schemas["Settings"];

export async function fetchSettings(): Promise<Settings> {
  const { data, error, response } = await api.GET("/settings");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Saves a changed setting; a conflict brings the settings as they are now, a refusal its words. */
export async function changeSettings(
  body: Schemas["SettingsChange"],
): Promise<
  { kind: "saved" | "conflict"; settings: Settings } | { kind: "invalid"; words: string }
> {
  const { data, error, response } = await api.PATCH("/settings", { body });
  if (data !== undefined) return { kind: "saved", settings: data };
  if (response.status === 409 && typeof error === "object" && "current" in error) {
    return { kind: "conflict", settings: error.current };
  }
  if (response.status === 422 && typeof error === "object" && "errors" in error) {
    return { kind: "invalid", words: error.errors?.[0]?.message ?? "" };
  }
  throw problemFrom(response.status, error);
}

/** What the Settings page shows of the account (phase 68). */
export async function fetchSettingsView(): Promise<Schemas["SettingsView"]> {
  const { data, error, response } = await api.GET("/views/settings");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** How the Google Sheet is doing (phase 71); every answer about it has this shape. */
export type SheetView = Schemas["SheetView"];

const sheetOr = ({ data, error, response }: Answer<SheetView>): SheetView => {
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
};

export async function fetchSheet(): Promise<SheetView> {
  return sheetOr(await api.GET("/sheet"));
}

/** Push now; it answers at once, and the push goes on without the page. */
export async function pushSheet(): Promise<SheetView> {
  return sheetOr(await api.POST("/sheet/push"));
}

export async function setPushAfterSave(pushAfterSave: boolean): Promise<SheetView> {
  return sheetOr(await api.PATCH("/sheet", { body: { pushAfterSave } }));
}

/** Links a sheet by its address; the server says in words why one can't be. */
export async function linkSheet(link: string) {
  const result = savedOrWhy<SheetView>(await api.PUT("/sheet/link", { body: { link } }));
  if (result.kind === "meanwhile") throw new ApiProblem(409);
  return result;
}

/** How the backups are doing (phase 73). */
export type BackupsView = Schemas["BackupsView"];

const backupsOr = ({ data, error, response }: Answer<BackupsView>): BackupsView => {
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
};

export async function fetchBackups(): Promise<BackupsView> {
  return backupsOr(await api.GET("/backups"));
}

/** Back up now; it answers at once, and the backup goes on without the page. */
export async function makeBackup(): Promise<BackupsView> {
  return backupsOr(await api.POST("/backups"));
}

/** Check this backup (phase 74); it answers at once, and the backup's row says how it goes. */
export async function checkBackup(id: string): Promise<BackupsView> {
  return backupsOr(await api.POST("/backups/{id}/check", { params: { path: { id } } }));
}

export type ExportFormat = "excel" | "json";

/** Everything the app shows him, as one file (the jobs service makes it). */
export async function downloadExport(format: ExportFormat): Promise<Blob> {
  const { data, error, response } = await api.GET("/jobs/export/{format}", {
    params: { path: { format } },
    parseAs: "blob",
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What Pull could take (phase 72): the server reads the sheet and changes nothing. */
export async function previewSheetPull(): Promise<Schemas["PullView"]> {
  const { data, error, response } = await api.POST("/previews/sheet-pull");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Takes the ticked changes; a refusal says in words why nothing was taken. */
export async function pullSheet(body: Schemas["PullRequest"]) {
  const result = savedOrWhy<Schemas["PullTaken"]>(await api.POST("/sheet/pull", { body }));
  return result.kind === "meanwhile" ? { kind: "refused" as const, words: result.words } : result;
}

/** The app's own log in words; `q` finds words or an error ID. */
export async function fetchAppLog(q: string, problems: boolean): Promise<Schemas["AppLog"]> {
  const { data, error, response } = await api.GET("/app-log", {
    params: { query: { q: q === "" ? undefined : q, problems: problems ? true : undefined } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

// --- Log reading (phase 25) ------------------------------------------------------------------

export type LogView = Schemas["LogView"];
export type LogPreview = Schemas["LogPreview"];
export type LogPreviewRequest = Schemas["LogPreviewRequest"];
export type ReadingSessionSaved = Schemas["ReadingSessionSaved"];
export type ReadingSessionView = Schemas["ReadingSessionView"];
export type ReadingSessionChange = Schemas["ReadingSessionChange"];
export type ReadingSessionChanged = Schemas["ReadingSessionChanged"];

/** The log's opening view; `story` or `volume` (the address's choice) says which item. A 404 is `ApiProblem` with status 404: "not there". */
export async function fetchLogView(story?: string, volume?: string): Promise<LogView> {
  const { data, error, response } = await api.GET("/views/log", {
    params: { query: { story, volume } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** The answer to the form as it stands (every change, and on opening). */
export async function previewLog(body: LogPreviewRequest): Promise<LogPreview> {
  const { data, error, response } = await api.POST("/previews/log", { body });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** A saved session, as the edit page opens it. A 404 is "not there". */
export async function fetchReadingSession(id: string): Promise<ReadingSessionView> {
  const { data, error, response } = await api.GET("/reading-sessions/{id}", {
    params: { path: { id } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Saves a change to a logged session. `conflict` means it changed elsewhere. */
export async function changeReadingSession(
  id: string,
  body: ReadingSessionChange,
): Promise<SaveResult<ReadingSessionChanged>> {
  const { data, error, response } = await api.PATCH("/reading-sessions/{id}", {
    params: { path: { id } },
    body,
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 422) return { kind: "invalid" };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}

// --- The Daily Log (phase 28) ----------------------------------------------------------------

export type DailyLogView = Schemas["DailyLogView"];
export type DiaryPage = Schemas["DlDiaryPage"];
export type SessionDeleted = Schemas["SessionDeleted"];
export type SessionRestored = Schemas["SessionRestored"];

/** The Daily Log's view: the strip, the calendar, the first diary page, the Trash. */
export async function fetchDailyLog(): Promise<DailyLogView> {
  const { data, error, response } = await api.GET("/views/daily-log");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/**
 * A month's diary page: the first 20 reading days, the next 20 after `before` (the cursor the
 * previous page sent), or everything down to `through` ("Show this day in the diary").
 */
export async function fetchDiaryPage(
  month: string,
  from: { before?: string; through?: string } = {},
): Promise<DiaryPage> {
  const { data, error, response } = await api.GET("/views/daily-log/diary", {
    params: { query: { month, before: from.before, through: from.through } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Moves a session to the Trash. `conflict` means it changed elsewhere; a 404 is "not there". */
export async function deleteReadingSession(
  id: string,
  baseVersion: number,
  opId: string,
): Promise<SaveResult<SessionDeleted>> {
  const { data, error, response } = await api.DELETE("/reading-sessions/{id}", {
    params: { path: { id }, query: { baseVersion, opId } },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}

/** Brings a session back from the Trash (never refused for overlapping pages: it warns). */
export async function restoreReadingSession(
  id: string,
  baseVersion: number,
  opId: string,
): Promise<SaveResult<SessionRestored>> {
  const { data, error, response } = await api.POST("/reading-sessions/{id}/restore", {
    params: { path: { id } },
    body: { baseVersion, opId },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return { kind: "conflict" };
  throw problemFrom(response.status, error);
}

// --- A side story's page (phase 34) ------------------------------------------------------------

export type StoryView = Schemas["StoryView"];

/** Everything the Story page shows. A 404 is "not there" (deleted, unknown or not met yet). */
export async function fetchStory(id: string): Promise<StoryView> {
  const { data, error, response } = await api.GET("/views/stories/{id}", {
    params: { path: { id } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/**
 * What became of a change to a story. `refused` carries the server's sentence when something
 * stands in the way (logged sessions, the queue, files, a name since taken); without one the
 * story was changed somewhere else.
 */
export type StoryResult<T> = { kind: "saved"; data: T } | { kind: "refused"; words?: string };

function refused(error: unknown): { kind: "refused"; words?: string } {
  const stands =
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    (error.type === "urn:rezero-db:problem:story-blocked" ||
      error.type === "urn:rezero-db:problem:name-taken");
  const detail =
    stands && "detail" in error && typeof error.detail === "string" ? error.detail : undefined;
  return { kind: "refused", words: detail };
}

export async function confirmStory(
  id: string,
  baseVersion: number,
): Promise<StoryResult<Schemas["StoryConfirmed"]>> {
  const { data, error, response } = await api.POST("/side-stories/{id}/confirm", {
    params: { path: { id } },
    body: { baseVersion },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return refused(error);
  throw problemFrom(response.status, error);
}

/** Moves a story to the Trash. */
export async function deleteStory(
  id: string,
  baseVersion: number,
  opId: string,
): Promise<StoryResult<Schemas["StoryDeleted"]>> {
  const { data, error, response } = await api.DELETE("/side-stories/{id}", {
    params: { path: { id }, query: { baseVersion, opId } },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return refused(error);
  throw problemFrom(response.status, error);
}

/** Takes it back from the Trash. */
export async function restoreStory(
  id: string,
  baseVersion: number,
  opId: string,
): Promise<StoryResult<Schemas["StoryRestored"]>> {
  const { data, error, response } = await api.POST("/side-stories/{id}/restore", {
    params: { path: { id } },
    body: { baseVersion, opId },
  });
  if (data !== undefined) return { kind: "saved", data };
  if (response.status === 409) return refused(error);
  throw problemFrom(response.status, error);
}

// --- Volumes (phase 45) ------------------------------------------------------------------------

export type VolumesView = Schemas["VolumesView"];
export type VolumeView = Schemas["VolumeView"];

export async function fetchVolumes(): Promise<VolumesView> {
  const { data, error, response } = await api.GET("/views/volumes");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export type JourneyView = Schemas["JourneyView"];

export async function fetchJourney(): Promise<JourneyView> {
  const { data, error, response } = await api.GET("/views/journey");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export type StatsView = Schemas["StatsView"];

export async function fetchStats(): Promise<StatsView> {
  const { data, error, response } = await api.GET("/views/stats");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function fetchVolume(number: number): Promise<VolumeView> {
  const { data, error, response } = await api.GET("/views/volumes/{number}", {
    params: { path: { number: String(number) } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/**
 * What became of a save on a volume's page. `meanwhile`: another device was first, and the words
 * say what it did. `invalid`: the server's reason for each field, by the field's name.
 */
export type VolumeResult =
  | { kind: "saved"; data: Schemas["VolumeSaved"] }
  | { kind: "meanwhile"; words: string }
  | { kind: "invalid"; problems: Record<string, string> };

const volumeAt = (number: number) => ({ params: { path: { number: String(number) } } });

/** Saves some of a volume's own values; `start` is what the form opened with. */
export async function changeVolume(
  number: number,
  body: Schemas["VolumeChange"],
): Promise<VolumeResult> {
  return savedOrWhy(await api.PATCH("/volumes/{number}", { ...volumeAt(number), body }));
}

/** Puts a volume at the end of the queue, or takes it out again. */
export async function queueVolume(
  number: number,
  body: Schemas["VolumeQueued"],
): Promise<VolumeResult> {
  return savedOrWhy(await api.PUT("/volumes/{number}/queue", { ...volumeAt(number), body }));
}

/** Sets a volume's cover (a checked file's ID), or takes it off with null. */
export async function setVolumeCover(
  number: number,
  body: Schemas["VolumeCoverChange"],
): Promise<VolumeResult> {
  return savedOrWhy(await api.PUT("/volumes/{number}/cover", { ...volumeAt(number), body }));
}

/** Moves a story from after one volume to after another (or none). */
export async function placeStory(
  number: number,
  body: Schemas["StoryMove"],
): Promise<VolumeResult> {
  return savedOrWhy(await api.POST("/volumes/{number}/stories", { ...volumeAt(number), body }));
}

/** Puts a moved story exactly where it was. */
export async function putStoryBack(
  number: number,
  body: Schemas["StoryPutBack"],
): Promise<VolumeResult> {
  return savedOrWhy(
    await api.POST("/volumes/{number}/stories/undo", { ...volumeAt(number), body }),
  );
}

// --- Characters (phase 54) and Locations (phase 56) -----------------------------------------------

export type NamesView = Schemas["NamesView"];

export async function fetchCharacters(): Promise<NamesView> {
  const { data, error, response } = await api.GET("/views/characters");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export type CampsView = Schemas["CampsView"];
export type GuideView = Schemas["GuideView"];

export type RubricView = Schemas["RubricView"];

/** The Rubric page (phase 60). */
export async function fetchRubric(): Promise<RubricView> {
  const { data, error, response } = await api.GET("/views/rubric");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export type RubricVersionView = Schemas["RubricVersionView"];

/** The page of one version, by its code (phase 63). */
export async function fetchRubricVersion(code: string): Promise<RubricVersionView> {
  const { data, error, response } = await api.GET("/views/rubric/{code}", {
    params: { path: { code } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What became of a save about the rubric; `stamp` is the changed part's, for "Save mine instead". */
export type RubricResult =
  | { kind: "saved"; data: Schemas["RubricSaved"] }
  | { kind: "refused"; words: string; stamp?: string }
  | { kind: "invalid"; problems: Record<string, string> };

function rubricResult(answer: Answer<Schemas["RubricSaved"]>): RubricResult {
  const result = savedOrWhy(answer);
  if (result.kind !== "meanwhile") return result;
  const { stamp } = answer.error as Schemas["RubricRefused"];
  return { kind: "refused", words: result.words, stamp };
}

const versionAt = (code: string) => ({ params: { path: { code } } });

export async function addRubric(body: Schemas["RubricAdd"]): Promise<RubricResult> {
  return rubricResult(await api.POST("/rubric/versions", { body }));
}

export async function renameRubric(
  code: string,
  body: Schemas["RubricRename"],
): Promise<RubricResult> {
  return rubricResult(await api.PUT("/rubric/versions/{code}/name", { ...versionAt(code), body }));
}

/** Since when the Current version is Current (phase 68). */
export async function changeRubricSince(
  code: string,
  body: Schemas["RubricSince"],
): Promise<RubricResult> {
  return rubricResult(await api.PUT("/rubric/versions/{code}/since", { ...versionAt(code), body }));
}

/** Makes another version Current, or puts that back. */
export async function makeRubricCurrent(
  code: string,
  body: Schemas["RubricMakeCurrent"],
): Promise<RubricResult> {
  return rubricResult(
    await api.PUT("/rubric/versions/{code}/current", { ...versionAt(code), body }),
  );
}

/** Deletes a Draft and its ratings, for good. */
export async function deleteRubric(
  code: string,
  query: { stamp: string; opId: string },
): Promise<RubricResult> {
  return rubricResult(
    await api.DELETE("/rubric/versions/{code}", { params: { path: { code }, query } }),
  );
}

export async function changeRubricPart(
  code: string,
  part: string,
  body: Schemas["RubricPartChange"],
): Promise<RubricResult> {
  return rubricResult(
    await api.PUT("/rubric/versions/{code}/parts/{part}", {
      params: { path: { code, part } },
      body,
    }),
  );
}

/** The formula of a Draft while its parts are typed. */
export async function previewRubricDraft(
  parts: Schemas["RubricPartTyped"][],
): Promise<Schemas["RubricDraftFormula"]> {
  const { data, error, response } = await api.POST("/previews/rubric-draft", { body: { parts } });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** Why a story has no score: its rating note, the same one as on its edit page. */
export async function saveReason(
  id: string,
  baseVersion: number,
  ratingNote: string,
): Promise<
  { kind: "saved" } | { kind: "meanwhile" } | { kind: "invalid"; problems: Record<string, string> }
> {
  const answer = await api.PATCH("/side-stories/{id}", {
    params: { path: { id } },
    body: { baseVersion, ratingNote },
  });
  const result = savedOrWhy(answer);
  return result.kind === "invalid" ? result : { kind: result.kind };
}

/** The Camps page (phase 58). */
export async function fetchCamps(): Promise<CampsView> {
  const { data, error, response } = await api.GET("/views/camps");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function fetchGuide(): Promise<GuideView> {
  const { data, error, response } = await api.GET("/views/guide");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function fetchLocations(): Promise<NamesView> {
  const { data, error, response } = await api.GET("/views/locations");
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/**
 * What became of a save on a name. `refused`: nothing was saved, because the name belongs to
 * `other` (taken: offer the merge; hidden: he hid that one himself) or because another device
 * changed it. `invalid`: the server's reason for each field.
 */
export type NameResult =
  | { kind: "saved"; data: Schemas["NameSaved"] }
  | {
      kind: "refused";
      reason: "taken" | "hidden" | "changed";
      words: string;
      other?: Schemas["NameTaker"];
    }
  | { kind: "invalid"; problems: Record<string, string> };

function nameResult(answer: Answer<Schemas["NameSaved"]>): NameResult {
  const result = savedOrWhy(answer);
  if (result.kind !== "meanwhile") return result;
  const { reason, other } = answer.error as Schemas["NameRefused"];
  return { kind: "refused", reason: reason ?? "changed", words: result.words, other };
}

const nameAt = (id: string) => ({ params: { path: { id } } });

export async function addName(body: Schemas["NameAdd"]): Promise<NameResult> {
  return nameResult(await api.POST("/names", { body }));
}

export async function renameName(id: string, body: Schemas["NameRename"]): Promise<NameResult> {
  return nameResult(await api.PUT("/names/{id}/name", { ...nameAt(id), body }));
}

export async function setOtherNames(id: string, body: Schemas["NameOthers"]): Promise<NameResult> {
  return nameResult(await api.PUT("/names/{id}/other-names", { ...nameAt(id), body }));
}

/** Hides a name, or shows it again. */
export async function hideName(id: string, body: Schemas["NameHide"]): Promise<NameResult> {
  return nameResult(await api.PUT("/names/{id}/hidden", { ...nameAt(id), body }));
}

export async function mergeName(id: string, body: Schemas["NameMergeInto"]): Promise<NameResult> {
  return nameResult(await api.POST("/names/{id}/merge", { ...nameAt(id), body }));
}

/** What a merge would make of the two, before anything changes. */
export async function previewMerge(from: string, into: string): Promise<Schemas["NameMerge"]> {
  const { data, error, response } = await api.POST("/previews/name-merge", {
    body: { from, into },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

// --- The chapter map editor (phase 47) -----------------------------------------------------------

export type ChapterEditor = Schemas["ChapterEditor"];

/** Whose chapters: a volume's or a side story's. */
export type ChapterTarget = { volume: number } | { story: string };

const storyAt = (id: string) => ({ params: { path: { id } } });

export async function fetchChapters(target: ChapterTarget): Promise<ChapterEditor> {
  const { data, error, response } =
    "volume" in target
      ? await api.GET("/views/volumes/{number}/chapters", volumeAt(target.volume))
      : await api.GET("/views/stories/{id}/chapters", storyAt(target.story));
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What the server says about the parts as typed; with `line`, that line split into start pages. */
export async function previewChapters(
  target: ChapterTarget,
  body: Schemas["ChapterPreview"],
): Promise<Schemas["ChapterPreviewed"]> {
  const { data, error, response } =
    "volume" in target
      ? await api.POST("/previews/volumes/{number}/chapters", { ...volumeAt(target.volume), body })
      : await api.POST("/previews/stories/{id}/chapters", { ...storyAt(target.story), body });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** What a save became: `differs` is another device's change, `invalid` the first problem's words. */
export type ChaptersResult =
  | { kind: "saved"; message: string }
  | { kind: "differs"; rows: readonly Schemas["ChapterDifference"][]; version: string }
  | { kind: "invalid"; problems: Record<string, string> };

export async function saveChapters(
  target: ChapterTarget,
  { track, ...body }: Schemas["StoryChaptersSave"],
): Promise<ChaptersResult> {
  const answer =
    "volume" in target
      ? await api.PUT("/volumes/{number}/chapters", { ...volumeAt(target.volume), body })
      : await api.PUT("/side-stories/{id}/chapters", {
          ...storyAt(target.story),
          body: { ...body, track },
        });
  if (answer.response.status === 409 && typeof answer.error === "object") {
    const { rows, version } = answer.error as Schemas["ChaptersRefused"];
    if (rows !== undefined && version !== undefined) return { kind: "differs", rows, version };
  }
  const result = savedOrWhy(answer);
  if (result.kind === "saved") return { kind: "saved", message: result.data.message };
  if (result.kind === "invalid") return result;
  throw problemFrom(answer.response.status, answer.error);
}

/** The date one item would have at every place it can go. */
export async function fetchQueuePlaces(item: string): Promise<Schemas["QueuePlaces"]> {
  const { data, error, response } = await api.GET("/views/queue/{item}/places", queueItem(item));
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function tryQueuePace(pace: string): Promise<Schemas["QueuePaceTried"]> {
  const { data, error, response } = await api.POST("/previews/queue-pace", { body: { pace } });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function searchForQueue(text: string): Promise<Schemas["QueueFound"]> {
  const { data, error, response } = await api.POST("/previews/queue-search", { body: { text } });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function addToQueue(body: Schemas["QueueAdd"]): Promise<QueueResult> {
  return savedOrWhy(await api.POST("/queue/items", { body }));
}

export async function removeFromQueue(item: string, opId: string): Promise<QueueResult> {
  return savedOrWhy(
    await api.DELETE("/queue/items/{item}", { params: { path: { item }, query: { opId } } }),
  );
}

export async function setQueuePages(
  item: string,
  body: Schemas["QueuePages"],
): Promise<QueueResult> {
  return savedOrWhy(await api.PUT("/queue/items/{item}/pages", { ...queueItem(item), body }));
}

export async function setQueueLabel(
  item: string,
  body: Schemas["QueueLabel"],
): Promise<QueueResult> {
  return savedOrWhy(await api.PUT("/queue/items/{item}/label", { ...queueItem(item), body }));
}

export async function setQueuePace(body: Schemas["QueuePace"]): Promise<QueueResult> {
  return savedOrWhy(await api.PUT("/queue/pace", { body }));
}

/** Puts back what a save changed; `last` is the last of several moves in a row. */
export async function undoInQueue(body: Schemas["QueueUndo"]): Promise<QueueResult> {
  return savedOrWhy(await api.POST("/queue/undo", { body }));
}

// --- Add entry and Edit story (phase 36) -------------------------------------------------------

/** The form as it opens: the same shape for a new story and a stored one. */
export interface OpenedStoryForm {
  /** Missing for a new story. */
  values?: Schemas["StoryFormValues"];
  toConfirm: boolean;
  choices: Schemas["StoryFormChoices"];
}

export async function fetchNewStoryForm(): Promise<OpenedStoryForm> {
  const { data, error, response } = await api.GET("/views/story-form");
  if (data !== undefined) return { choices: data.choices, toConfirm: false };
  throw problemFrom(response.status, error);
}

/** A 404 is "not there". */
export async function fetchStoryForm(id: string): Promise<OpenedStoryForm> {
  const { data, error, response } = await api.GET("/views/story-form/{id}", {
    params: { path: { id } },
  });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function previewScore(
  body: Schemas["ScorePreviewRequest"],
): Promise<Schemas["ScorePreview"]> {
  const { data, error, response } = await api.POST("/previews/score", { body });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

export async function previewStory(
  body: Schemas["StoryFormPreview"],
): Promise<Schemas["StoryFormCheck"]> {
  const { data, error, response } = await api.POST("/previews/story", { body });
  if (data !== undefined) return data;
  throw problemFrom(response.status, error);
}

/** The library's stories for a name typed on Add entry (phase 39.2). */
export async function suggestFromLibrary(
  name: string,
): Promise<readonly Schemas["LibrarySuggestion"][]> {
  const { data, error, response } = await api.POST("/previews/library", { body: { name } });
  if (data !== undefined) return data.suggestions;
  throw problemFrom(response.status, error);
}

/**
 * What became of the form's save. `invalid` names every problem, `differs` says field by field
 * what was changed elsewhere, `refused` carries a sentence to show.
 */
export type StoryFormResult =
  | { kind: "saved"; id: string }
  | { kind: "invalid"; problems: Schemas["StoryFormProblem"][] }
  | {
      kind: "differs";
      rows: Schemas["StoryFormConflictRow"][];
      current: Schemas["StoryFormValues"];
      toConfirm: boolean;
    }
  | { kind: "refused"; words: string };

function storyFormResult(
  data: Schemas["StoryFormSaved"] | undefined,
  error: unknown,
  status: number,
): StoryFormResult {
  if (data !== undefined) return { kind: "saved", id: data.id };
  if (status === 422) {
    const { errors } = error as Schemas["Problem"];
    return {
      kind: "invalid",
      problems: (errors ?? []).map((e) => ({
        field: e.field as Schemas["StoryFormField"],
        message: e.message,
      })),
    };
  }
  if (status === 409) {
    const refused = error as Schemas["StoryFormRefused"];
    return refused.rows !== undefined && refused.current !== undefined
      ? {
          kind: "differs",
          rows: refused.rows,
          current: refused.current,
          toConfirm: refused.toConfirm === true,
        }
      : { kind: "refused", words: refused.title };
  }
  throw problemFrom(status, error);
}

export async function addStory(body: Schemas["StoryFormAdd"]): Promise<StoryFormResult> {
  const { data, error, response } = await api.POST("/side-stories", { body });
  return storyFormResult(data, error, response.status);
}

export async function saveStory(
  id: string,
  body: Schemas["StoryFormSave"],
): Promise<StoryFormResult> {
  const { data, error, response } = await api.PUT("/side-stories/{id}/form", {
    params: { path: { id } },
    body,
  });
  return storyFormResult(data, error, response.status);
}
