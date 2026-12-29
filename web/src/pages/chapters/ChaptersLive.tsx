import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { previewChapters, saveChapters, type ChapterTarget } from "../../api/calls";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { newOpId } from "../../api/opId";
import { chaptersQuery, storyQuery, volumeQuery } from "../../api/page-queries";
import { snackbar } from "../../components/Snackbar";
import { isNetworkFailure, useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { NoVolume } from "../volumes/VolumeLive";
import { ChaptersPage, type ChaptersPageProps } from "./ChaptersPage";
import {
  bodyOf,
  rowOf,
  typedOf,
  type Checked,
  type Difference,
  type Editor,
  type Row,
  type SaveState,
} from "./model";
import { returnToChapters, stayInEditor } from "./visit";

/** How long after the last change the server is asked about the parts. */
export const previewDelay = 150;
/** How often the server is tried again after a request that never got through. */
const pingEvery = 5000;

/** The answer the page stands on: what it opened with, so a change can be told from it. */
interface Opened {
  from: Editor;
  body: string;
  track: boolean;
}

/**
 * The chapter map editor on the server's answers (phase 47): it opens from `GET /views/…/chapters`,
 * asks `POST /previews/…/chapters` about every change, and saves the whole list at once.
 */
export function ChaptersLive({ target, scene }: { target: ChapterTarget; scene: SceneKey }) {
  useSceneOnRoot(scene);
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const options = chaptersQuery(target);
  const query = useQuery(options);
  const asOf = useAsOf(options.queryKey);
  const openedFor = useLocation({ select: (l) => l.state.chapters });

  const [opened, setOpened] = useState<Opened>();
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [track, setTrack] = useState(false);
  const [checked, setChecked] = useState<Checked>();
  const [save, setSave] = useState<SaveState>("idle");
  const [differs, setDiffers] = useState<{ rows: readonly Difference[]; version: string }>();
  const [gone, setGone] = useState(false);
  /** Goes up when a refused save should show every problem and go to the first. */
  const [refused, setRefused] = useState(0);
  const allowLeave = useRef(false);
  // One ID per set of details: a retry counts once, a changed page gets a new one.
  const operation = useRef<{ body: string; opId: string }>(undefined);

  const body = bodyOf(rows);
  const dirty = opened !== undefined && (body !== opened.body || track !== opened.track);

  const open = (from: Editor, first: boolean) => {
    const next = from.parts.map(rowOf);
    const on =
      from.story !== undefined && (from.story.track || (first && openedFor?.track === true));
    setRows(next);
    setTrack(on);
    setOpened({ from, body: bodyOf(next), track: on });
    setChecked({ check: from.check, keys: next.map((r) => r.key), asked: bodyOf(next) });
  };
  // A newer answer is taken over by itself while nothing is typed; else the save tells.
  const data = query.data;
  if (data !== undefined && data !== opened?.from) {
    if (opened === undefined) open(data, true);
    else if (!dirty && save === "idle") open(data, false);
  }
  const version = opened?.from.version;
  const seen = useRef<string>(undefined);
  useEffect(() => {
    if (version === undefined) return;
    const before = seen.current;
    seen.current = version;
    if (before !== undefined && before !== version && !allowLeave.current) {
      snackbar.success("The pages were changed on another device.");
    }
  }, [version]);

  // Until the server can be reached again, it is asked every few seconds.
  const { refetch } = query;
  useEffect(() => {
    if (online) return;
    const timer = window.setInterval(() => void refetch(), pingEvery);
    return () => {
      window.clearInterval(timer);
    };
  }, [online, refetch]);

  const key = "volume" in target ? target.volume : target.story;
  // The same volume or story, as one object for the effects below.
  const [whose] = useState(target);
  const asked = checked?.asked;
  useEffect(() => {
    if (asked === undefined || asked === body) return;
    let late = false;
    const keys = rows.map((r) => r.key);
    const timer = window.setTimeout(() => {
      previewChapters(whose, { parts: rows.map(typedOf) }).then(
        ({ check }) => {
          if (!late) setChecked({ check, keys, asked: body });
        },
        () => {
          // The save itself checks everything again, so nothing is lost by saying nothing.
        },
      );
    }, previewDelay);
    return () => {
      late = true;
      window.clearTimeout(timer);
    };
    // `online`: what couldn't be asked is asked again when the server is back.
  }, [rows, body, asked, whose, online]);

  /** Back to the volume or the story, at its chapters. */
  const leave = () => {
    returnToChapters();
    if (openedFor !== undefined && router.history.canGoBack()) {
      router.history.back();
    } else if ("volume" in target) {
      void router.navigate({
        to: "/volumes/$number",
        params: { number: String(target.volume) },
        replace: true,
      });
    } else {
      void router.navigate({
        to: "/side-content/$id",
        params: { id: target.story },
        replace: true,
      });
    }
  };

  const send = async (from: string) => {
    const now = { version: from, parts: rows.map(typedOf), track };
    const text = JSON.stringify(now);
    if (operation.current?.body !== text) operation.current = { body: text, opId: newOpId() };
    setSave("saving");
    try {
      const result = await saveChapters(target, { opId: operation.current.opId, ...now });
      if (result.kind === "saved") {
        allowLeave.current = true;
        await client.invalidateQueries({ queryKey: ["views"], refetchType: "none" });
        // The chapters are the new ones before the page is shown. Offline by now: the old copy.
        await ("volume" in target
          ? client.query(volumeQuery(target.volume))
          : client.query(storyQuery(target.story)));
        snackbar.success(result.message);
        leave();
        return;
      }
      if (result.kind === "differs") {
        setDiffers(result);
      } else {
        const [field, words] = Object.entries(result.problems)[0] ?? [];
        if (field?.endsWith(".start") === true) {
          setChecked((c) => c && { ...c, asked: "" });
          setRefused((n) => n + 1);
        } else {
          snackbar.error(words ?? "Couldn’t save your changes.");
        }
      }
      setSave("idle");
    } catch (error) {
      if (error instanceof ApiProblem && error.status === 404) {
        allowLeave.current = true;
        setGone(true);
        return;
      }
      setSave("failed");
    }
  };

  const takeTheirs = async () => {
    const answer = await query.refetch();
    if (answer.data === undefined || answer.isError) {
      snackbar.error(
        "Couldn’t load the other device’s pages. Check your connection and try again.",
      );
      return;
    }
    setDiffers(undefined);
    // They were just shown to him: nothing more to say about the change.
    seen.current = answer.data.version;
    open(answer.data, false);
  };

  const fill = useCallback(
    async (line: string): Promise<string | undefined> => {
      const keys = rows.map((r) => r.key);
      try {
        const answer = await previewChapters(whose, { parts: rows.map(typedOf), line });
        if (answer.lineProblem !== undefined) return answer.lineProblem;
        const starts = answer.starts ?? [];
        const next = rows.map((row, i) => ({ ...row, start: starts[i] ?? "" }));
        setRows(next);
        setChecked({ check: answer.check, keys, asked: bodyOf(next) });
        return undefined;
      } catch {
        return "Couldn’t fill in the pages. Check your connection and try again.";
      }
    },
    [rows, whose],
  );

  const missing = query.error instanceof ApiProblem && query.error.status === 404;
  if (gone || missing) return <NoVolume />;

  let status: ChaptersPageProps["status"] = "loading";
  if (opened !== undefined) status = "ready";
  else if (query.isError) status = isNetworkFailure(query.error) ? "no-copy" : "failed";

  return (
    <ChaptersPage
      key={key}
      scene={scene}
      target={target}
      status={status}
      editor={opened?.from}
      rows={rows}
      onRows={setRows}
      track={track}
      onTrack={setTrack}
      checked={checked}
      stale={asked !== body}
      dirty={dirty}
      openedFor={openedFor}
      // A save that didn't get through says so on the bar, and what is typed stays open.
      offline={save !== "failed" && (!online || asOf !== undefined)}
      asOf={asOf}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      save={save}
      refused={refused}
      onSave={() => {
        if (opened !== undefined) void send(opened.from.version);
      }}
      onFill={fill}
      differs={differs?.rows}
      onKeepMine={() => {
        if (differs === undefined) return;
        setDiffers(undefined);
        void send(differs.version);
      }}
      onTakeTheirs={() => void takeTheirs()}
      onCloseDiffers={() => {
        setDiffers(undefined);
      }}
      allowLeave={allowLeave}
      onLeave={leave}
      onStay={stayInEditor}
      onRetry={() => void query.refetch()}
    />
  );
}
