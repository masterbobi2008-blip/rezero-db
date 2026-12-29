import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Label } from "react-aria-components/Label";
import { RadioButton, RadioField, RadioGroup } from "react-aria-components/RadioGroup";
import { addRubric, previewRubricDraft, type RubricResult, type RubricView } from "../../api/calls";
import { ApiProblem, type Schemas } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { rubricQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Loading, Skeleton } from "../../components/Skeleton";
import { snackbar } from "../../components/Snackbar";
import { useOnline } from "../../outbox/connection";
import { sceneFrom, type SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import { Note } from "../names/Frame";
import "../names/names.css";
import { lost, useSaving } from "../names/saving";
import "../side-content/side-content.css";
import { Cell, Problem } from "./Cell";
import { Formula } from "./Rules";
import "./rubric.css";
import { refresh } from "./saves";
import { useUnsaved } from "./unsaved";

// Add Draft (phase 61, pick 13C) at /rubric/new: a page of its own, where the formula grows while
// the parts are typed. The server reads every number and writes the formula.

type Typed = Schemas["RubricPartTyped"];
type Row = Typed & { key: number };
type Saved = Schemas["RubricSaved"];
type Refused = Extract<RubricResult, { kind: "refused" }>;

const mostParts = 12;
const typingPause = 150;

export function AddDraftLive({ scene: wanted }: { scene?: SceneKey }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const scene = sceneFrom(wanted);
  useSceneOnRoot(scene);
  const online = useOnline();
  const query = useQuery(rubricQuery);
  const asOf = useAsOf(rubricQuery.queryKey);
  const toVersions = (replace = false) => {
    void navigate({ to: "/rubric", search: { show: "versions" }, replace });
  };
  return (
    <AddDraft
      scene={scene}
      status={query.data !== undefined ? "ready" : query.isError ? "failed" : "loading"}
      like={query.data?.like}
      offline={!online || asOf !== undefined}
      errorId={query.error instanceof ApiProblem ? query.error.errorId : undefined}
      onRetry={() => void query.refetch()}
      onBack={toVersions}
      onAdded={async (saved) => {
        snackbar.success(saved.message);
        await refresh(client);
        void navigate({ to: "/rubric/$code", params: { code: saved.code }, replace: true });
      }}
    />
  );
}

export interface AddDraftProps {
  scene: SceneKey;
  status: "ready" | "loading" | "failed";
  /** What a Draft like v3 starts with; missing without a v3. */
  like: RubricView["like"];
  offline: boolean;
  errorId?: string;
  onRetry: () => void;
  onBack: () => void;
  onAdded: (saved: Saved) => Promise<void>;
}

export function AddDraft(props: AddDraftProps) {
  const { scene, status, offline, errorId, onRetry, onBack } = props;
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  return (
    <div className={cx("lg-page sl-page rb-page rb-new", installed && "sl-installed")}>
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap rb-wrap">
        <Button variant="secondary" onPress={onBack}>
          <Icon name="arrow-left" />
          Rubric
        </Button>
        {offline && (
          <OfflineBanner force className="rb-offline">
            You’re offline. You can add a Draft when you’re back. What you type stays here.
          </OfflineBanner>
        )}
        <div className="sl-head-text rb-title">
          <h1>Add Draft</h1>
        </div>
        {status === "loading" && (
          <Loading>
            <div className="rb-new-columns">
              <Skeleton className="rb-waiting-form" />
              <Skeleton className="rb-waiting-panel" />
            </div>
          </Loading>
        )}
        {status === "failed" && (
          <div className="sl-state">
            <ErrorState
              title="Couldn't load your rubric"
              action={{ label: "Try again", onPress: onRetry, icon: "refresh" }}
            >
              Check your connection and try again.
              {errorId !== undefined && <span className="sl-errorid">Error ID: {errorId}</span>}
            </ErrorState>
          </div>
        )}
        {status === "ready" && <DraftForm {...props} phone={phone} />}
      </div>
    </div>
  );
}

const choices = [
  { id: "v3", label: "Like v3", says: "Starts with " },
  {
    id: "sum",
    label: "The sum of the parts",
    says: "Any parts you like, each with a name and a range",
  },
] as const;

type Kind = (typeof choices)[number]["id"];

const listed = (names: readonly string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

const send = ({ name, from, to }: Typed): Typed => ({ name, from, to });

function DraftForm({
  like,
  offline,
  phone,
  onBack,
  onAdded,
}: Pick<AddDraftProps, "like" | "offline" | "onBack" | "onAdded"> & { phone: boolean }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>(like === undefined ? "sum" : "v3");
  // Each formula keeps its own rows, so looking at the other one loses nothing.
  const [alike, setAlike] = useState<Row[]>(
    () => like?.parts.map((part, key) => ({ ...part, key })) ?? [],
  );
  const [summed, setSummed] = useState<Row[]>([
    { key: 0, name: "", from: "", to: "" },
    { key: 1, name: "", from: "", to: "" },
  ]);
  const next = useRef(2);
  const wanted = useRef<string>(undefined);
  const form = useRef<HTMLFormElement>(null);
  const saving = useSaving<Saved, Refused>();
  const { problems, refused } = saving;
  const rows = kind === "v3" ? alike : summed;
  const draft = useDraftFormula(summed);
  const changed =
    code !== "" ||
    name !== "" ||
    summed.some((r) => r.name + r.from + r.to !== "") ||
    JSON.stringify(alike.map(send)) !== JSON.stringify(like?.parts.map(send) ?? []);
  const unsaved = useUnsaved(changed, phone);

  useEffect(() => {
    if (wanted.current === undefined) return;
    form.current?.querySelector<HTMLElement>(wanted.current)?.focus();
    wanted.current = undefined;
  });

  const forget = (field: string) => {
    if (problems[field] === undefined) return;
    saving.say(Object.fromEntries(Object.entries(problems).filter(([f]) => f !== field)));
  };
  const change = (key: number, value: Partial<Typed>) => {
    const put = (was: Row[]) => was.map((r) => (r.key === key ? { ...r, ...value } : r));
    if (kind === "v3") setAlike(put);
    else setSummed(put);
    forget("parts");
  };
  // A save that didn't get through makes the app count as offline; it may be tried again at once.
  const off = offline && !saving.failed;
  const save = async () => {
    if (saving.busy || off) return;
    const saved = await saving.send(
      { code, name, formula: kind, parts: rows.map(send) },
      addRubric,
    );
    if (saved === undefined) {
      // The first field with a problem takes the focus.
      wanted.current = "[data-invalid] input, input[aria-invalid]";
      return;
    }
    unsaved.leave();
    await onAdded(saved);
  };

  const formula = (
    <aside aria-label="This is your formula" className="rb-new-formula">
      <p>This is your formula</p>
      {kind === "v3" && like !== undefined ? (
        <>
          <Formula view={like} story={undefined} />
          <p className="rb-new-says">
            It starts with v3’s four parts and their texts. You can change those on the Draft.
          </p>
        </>
      ) : (
        <div role="status">
          <p className="rb-new-line">{draft.line === "" ? "Score = …" : draft.line}</p>
          <p className="rb-new-says">
            {draft.range === "" ? "It grows while you type the parts." : draft.range}
          </p>
        </div>
      )}
    </aside>
  );

  return (
    <div className="rb-new-columns">
      {formula}
      <form
        ref={form}
        noValidate
        className="rb-new-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="rb-new-names">
          <Cell
            label="Code"
            value={code}
            most={40}
            invalid={problems.code !== undefined}
            describedBy={problems.code === undefined ? undefined : "rb-problem-code"}
            onChange={(value) => {
              setCode(value);
              forget("code");
            }}
          />
          <Cell
            label="Name"
            value={name}
            most={200}
            invalid={problems.name !== undefined}
            describedBy={problems.name === undefined ? undefined : "rb-problem-name"}
            onChange={(value) => {
              setName(value);
              forget("name");
            }}
          />
        </div>
        {problems.code !== undefined && <Problem id="rb-problem-code">{problems.code}</Problem>}
        {problems.name !== undefined && <Problem id="rb-problem-name">{problems.name}</Problem>}
        {like !== undefined && (
          <RadioGroup
            value={kind}
            onChange={(value) => {
              setKind(value as Kind);
              saving.say();
            }}
            className="rb-choices"
          >
            <Label className="rb-label">Formula</Label>
            {choices.map((c) => (
              <RadioField key={c.id} value={c.id}>
                <RadioButton className="rb-choice">
                  <i aria-hidden="true" />
                  <span>
                    <b>{c.label}</b>{" "}
                    <small>
                      {c.says}
                      {c.id === "v3" && listed(like.parts.map((p) => p.name))}
                    </small>
                  </span>
                </RadioButton>
              </RadioField>
            ))}
          </RadioGroup>
        )}
        <div
          role="group"
          aria-label="The parts"
          aria-describedby={problems.parts === undefined ? undefined : "rb-problem-parts"}
          className="rb-new-parts"
        >
          <p aria-hidden="true" className="rb-new-part rb-label">
            <span>Part</span>
            <span>From</span>
            <span>To</span>
          </p>
          {rows.map((row, i) => {
            const called = row.name.trim() === "" ? `Part ${String(i + 1)}` : row.name.trim();
            return (
              <div key={`${kind}-${String(row.key)}`} data-part={row.key} className="rb-new-part">
                {kind === "v3" ? (
                  <span className="rb-locked">{row.name}</span>
                ) : (
                  <Cell
                    label={`Part ${String(i + 1)}`}
                    quiet
                    value={row.name}
                    most={80}
                    onChange={(value) => {
                      change(row.key, { name: value });
                    }}
                  />
                )}
                <Cell
                  label={`${called}, from`}
                  quiet
                  number
                  value={row.from}
                  most={12}
                  onChange={(value) => {
                    change(row.key, { from: value });
                  }}
                />
                <Cell
                  label={`${called}, to`}
                  quiet
                  number
                  value={row.to}
                  most={12}
                  onChange={(value) => {
                    change(row.key, { to: value });
                  }}
                />
                {kind === "sum" && rows.length > 1 && (
                  <IconButton
                    icon="bin"
                    label={`Remove ${called}`}
                    onPress={() => {
                      const beside = rows[i + 1] ?? rows[i - 1];
                      wanted.current = `[data-part="${String(beside?.key)}"] input`;
                      setSummed(summed.filter((r) => r.key !== row.key));
                      forget("parts");
                    }}
                  />
                )}
              </div>
            );
          })}
          {kind === "sum" && rows.length < mostParts && (
            <Button
              variant="secondary"
              onPress={() => {
                const key = next.current++;
                wanted.current = `[data-part="${String(key)}"] input`;
                setSummed([...summed, { key, name: "", from: "", to: "" }]);
              }}
            >
              <Icon name="plus" />
              Add part
            </Button>
          )}
        </div>
        {problems.parts !== undefined && <Problem id="rb-problem-parts">{problems.parts}</Problem>}
        <p className="rb-new-fixed">The code and the formula can’t change later.</p>
        {refused !== undefined && <Note>{refused.words}</Note>}
        {saving.failed && <Note>{lost}</Note>}
        <div className={cx("rb-edit-buttons", off && "nm-win-off")}>
          <Button variant="secondary" onPress={onBack}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isPending={saving.busy}
            pendingLabel="Saving…"
            aria-disabled={off ? "true" : undefined}
          >
            Add Draft
          </Button>
        </div>
        {unsaved.window}
      </form>
    </div>
  );
}

const nothing: Schemas["RubricDraftFormula"] = { line: "", range: "" };

/** The formula of the typed parts, asked a moment after the last letter; the last answer stays
 * while the next one is on its way. */
function useDraftFormula(rows: readonly Row[]): Schemas["RubricDraftFormula"] {
  const [answer, setAnswer] = useState(nothing);
  const typed = JSON.stringify(rows.map(send));
  useEffect(() => {
    let here = true;
    const parts = JSON.parse(typed) as Typed[];
    const empty = parts.every((p) => p.name + p.from + p.to === "");
    const timer = setTimeout(
      () => {
        (empty ? Promise.resolve(nothing) : previewRubricDraft(parts))
          .then((said) => {
            if (here) setAnswer(said);
          })
          .catch(() => undefined); // offline: the formula stays as it was
      },
      empty ? 0 : typingPause,
    );
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [typed]);
  return answer;
}
