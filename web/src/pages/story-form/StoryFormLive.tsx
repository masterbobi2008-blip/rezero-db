import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  addStory,
  previewScore,
  previewStory,
  saveStory,
  suggestFromLibrary,
} from "../../api/calls";
import { ApiProblem } from "../../api/client";
import { newOpId } from "../../api/opId";
import { sideContentQuery, storyFormQuery, storyQuery } from "../../api/page-queries";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { arriveWith } from "../side-content/comingBack";
import type { SaveState } from "./Bar";
import {
  draftValues,
  emptyValues,
  ratingOf,
  scoreKey,
  type Check,
  type Choices,
  type ConflictRow,
  type FieldKey,
  type Scored,
  type Side,
  type Values,
} from "./model";
import { StoryForm } from "./StoryForm";

/** How long after the last change the server is asked about the form. */
export const previewDelay = 150;
/** How often the server is tried again after a request that never got through. */
const pingEvery = 5000;

const noChoices: Choices = {
  arcs: [],
  statuses: [],
  placements: [],
  periods: [],
  sources: [],
  books: [],
  people: [],
  places: [],
  camps: [],
};

/** What the form was opened with. `n` goes up when it has to start again from new values. */
interface Opened {
  start: Values;
  typed?: Values;
  toConfirm: boolean;
  n: number;
}

interface Differs {
  rows: ConflictRow[];
  current: Values;
  toConfirm: boolean;
  values: Values;
  confirm: boolean;
}

/**
 * Add entry (no `id`) and Edit story on the server's answers (phase 36): the form opens once
 * from `GET /views/story-form`, `POST /previews/story` says what is wrong with it as it is
 * typed, and a save goes to the list with the story's row glowing.
 */
export function StoryFormLive({
  id,
  scene,
  rate,
}: {
  id?: string;
  scene: SceneKey;
  /** The Draft to rate with, when its page opened this one. */
  rate?: string | undefined;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  useSceneOnRoot(scene);
  const query = useQuery(storyFormQuery(id));

  // The first answer is kept: a later one must never move what is being typed over.
  const [opened, setOpened] = useState<Opened>();
  if (opened === undefined && query.data !== undefined) {
    setOpened({
      start: query.data.values ?? emptyValues,
      toConfirm: query.data.toConfirm,
      n: 0,
    });
  }

  const [values, setValues] = useState<Values>();
  const [check, setCheck] = useState<Check>({ problems: [] });
  // The values the check's answer is about: an older one says nothing about what is typed now.
  const [checked, setChecked] = useState<Values>();
  const [refused, setRefused] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");
  const [differs, setDiffers] = useState<Differs>();
  const [gone, setGone] = useState(false);
  const allowLeave = useRef(false);
  // One ID per set of details: a retry counts once, a changed form gets a new one.
  const operation = useRef<{ body: string; opId: string }>(undefined);
  // Goes up with every save, so an answer to an older question never covers the save's own.
  const saves = useRef(0);

  // A save that never got through makes the page say it is offline: the same question, asked
  // again every few seconds, is how it learns the server is back.
  const [ping, setPing] = useState(0);
  useEffect(() => {
    if (online) return;
    const timer = window.setInterval(() => {
      setPing((n) => n + 1);
    }, pingEvery);
    return () => {
      window.clearInterval(timer);
    };
  }, [online]);

  const typed = values ?? opened?.typed ?? opened?.start;
  useEffect(() => {
    if (typed === undefined) return;
    let late = false;
    const asked = saves.current;
    const timer = window.setTimeout(() => {
      previewStory({ id, values: typed }).then(
        (answer) => {
          if (late || asked !== saves.current) return;
          setCheck(answer);
          setChecked(typed);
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
  }, [typed, id, ping]);

  // The live line: one question per rubric version whose values changed. An answer is used
  // only if it was asked later than the one on screen, so a late one never goes back.
  const [scores, setScores] = useState<Record<string, Scored>>({});
  const asking = useRef(0);
  const answered = useRef<Record<string, number>>({});
  const choices = query.data?.choices;
  useEffect(() => {
    if (typed === undefined || choices?.rating === undefined) return;
    const current = choices.rating.version;
    const wanted = [
      [current, ratingOf(typed).values] as const,
      ...(choices.drafts ?? []).map((d) => [d.version, draftValues(typed, d.version)] as const),
    ].filter(([version, values]) => scores[version]?.key !== scoreKey(values));
    if (wanted.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const [version, values] of wanted) {
        const asked = ++asking.current;
        // An empty box is a value not given yet.
        const given = Object.entries(values).filter(([, text]) => text.trim() !== "");
        previewScore({ rubric: version, values: Object.fromEntries(given) }).then(
          (answer) => {
            if (asked < (answered.current[version] ?? 0)) return;
            answered.current[version] = asked;
            setScores((all) => ({ ...all, [version]: { key: scoreKey(values), answer } }));
          },
          () => {
            // Offline, the panel says so; the save checks everything again.
          },
        );
      }
    }, previewDelay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [typed, choices, scores, ping]);

  const toList = () => void router.navigate({ to: "/side-content" });

  const send = async (start: Values, now: Values, confirm: boolean) => {
    const body = JSON.stringify([start, now, confirm]);
    if (operation.current?.body !== body) operation.current = { body, opId: newOpId() };
    const { opId } = operation.current;
    saves.current += 1;
    setSave("saving");
    try {
      const result =
        id === undefined
          ? await addStory({ opId, values: now })
          : await saveStory(id, { opId, start, values: now, confirm });
      switch (result.kind) {
        case "saved": {
          allowLeave.current = true;
          // The list and the story's page are asked for again, never shown as they were.
          client.removeQueries({ queryKey: sideContentQuery.queryKey });
          client.removeQueries({ queryKey: storyQuery(result.id).queryKey });
          const words =
            id === undefined ? "Entry added" : confirm ? "Saved and confirmed" : "Changes saved";
          if (rate === undefined) {
            router.history.push(arriveWith(result.id, words));
          } else {
            // Back on the Draft's page, which now shows this story and the next one to rate.
            snackbar.success(words);
            if (router.history.canGoBack()) router.history.back();
            else
              void router.navigate({ to: "/rubric/$code", params: { code: rate }, replace: true });
          }
          void client.invalidateQueries({ queryKey: ["views"] });
          return;
        }
        case "invalid":
          setCheck((c) => ({ ...c, problems: result.problems }));
          setChecked(now);
          setRefused((n) => n + 1);
          break;
        case "differs":
          setDiffers({ ...result, values: now, confirm });
          break;
        case "refused":
          snackbar.error(result.words);
          break;
      }
      setSave("idle");
    } catch (error) {
      if (error instanceof ApiProblem && error.status === 404) {
        allowLeave.current = true;
        setGone(true);
        setSave("idle");
        return;
      }
      setSave("failed");
    }
  };

  const resolve = (picks: Partial<Record<FieldKey, Side>>) => {
    if (differs === undefined || opened === undefined) return;
    const { current, rows, values: mine, confirm, toConfirm } = differs;
    const merged = rows.reduce<Values>(
      (out, row) => (picks[row.field] === "yours" ? { ...out, [row.field]: mine[row.field] } : out),
      current,
    );
    setDiffers(undefined);
    // The form now stands on what the other device saved, with the chosen values typed over it.
    setOpened({ start: current, typed: merged, toConfirm, n: opened.n + 1 });
    setValues(merged);
    void send(current, merged, confirm);
  };

  const notFound = gone || (query.error instanceof ApiProblem && query.error.status === 404);
  const status = notFound
    ? "not-found"
    : opened !== undefined
      ? "ready"
      : query.isError
        ? "failed"
        : "loading";

  return (
    <StoryForm
      // The form keeps what is typed, so it starts again once its values arrive.
      key={opened?.n ?? "loading"}
      mode={id === undefined ? "add" : "edit"}
      scene={scene}
      status={status}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      start={opened?.start ?? emptyValues}
      typed={opened?.typed}
      toConfirm={opened?.toConfirm === true}
      choices={query.data?.choices ?? noChoices}
      rate={rate}
      check={check}
      suggest={id === undefined && online ? suggestFromLibrary : undefined}
      stale={checked !== typed}
      scores={scores}
      refused={refused}
      offline={!online}
      save={save}
      allowLeave={allowLeave}
      onValues={(next) => {
        setValues(next);
        setSave((s) => (s === "failed" ? "idle" : s));
      }}
      onSave={(now, confirm) => {
        if (opened !== undefined) void send(opened.start, now, confirm);
      }}
      conflict={differs?.rows}
      onResolve={resolve}
      onCloseConflict={() => {
        setDiffers(undefined);
      }}
      onBack={() => {
        if (router.history.canGoBack()) router.history.back();
        else toList();
      }}
      onList={toList}
      onRetry={() => void query.refetch()}
    />
  );
}

/** The scene sets the deck's colours, as on the Story page. */
function useSceneOnRoot(scene: SceneKey) {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-scene");
    root.setAttribute("data-scene", scene);
    return () => {
      if (before === null) root.removeAttribute("data-scene");
      else root.setAttribute("data-scene", before);
    };
  }, [scene]);
}
