import { useState } from "react";
import { saveReason } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { snackbar } from "../../components/Snackbar";
import { TextField } from "../../components/TextField";
import { Note } from "../names/Frame";
import { lost } from "../names/saving";

/** Why a story has no score, written in place. It is the story's rating note, the same one as on
 * its edit page. With several stories, the first one is chosen. */
export function Reason({
  stories,
  offline,
  onRefresh,
  onClose,
}: {
  stories: readonly Schemas["RubricStoryRef"][];
  offline: boolean;
  onRefresh: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [id, setId] = useState(stories[0]?.id);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const story = stories.find((s) => s.id === id) ?? stories[0];
  const off = offline && note !== lost;
  if (story === undefined) return null;

  const save = async () => {
    if (busy || off) return;
    if (reason.trim() === "") {
      setProblem("Write why it has no score.");
      return;
    }
    setBusy(true);
    setNote(undefined);
    try {
      const result = await saveReason(story.id, story.version ?? 0, reason.trim());
      if (result.kind === "saved") {
        snackbar.success("Reason saved");
        await onRefresh();
        onClose();
        return;
      }
      if (result.kind === "meanwhile") {
        await onRefresh();
        setNote(`${story.title} was changed on another device. Look at it and try again.`);
      } else {
        setProblem(Object.values(result.problems)[0] ?? lost);
      }
    } catch {
      setNote(lost);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="rb-reason-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      {stories.length > 1 && (
        <Select
          label="Story"
          options={stories.map((s) => ({ id: s.id, label: s.title }))}
          value={story.id}
          onChange={setId}
        />
      )}
      <div className="rb-reason-line">
        <TextField
          label="Why has it no score?"
          value={reason}
          placeholder="Waiting for the full text"
          autoFocus
          autoComplete="off"
          error={problem}
          onChange={(next) => {
            setReason(next);
            setProblem(undefined);
          }}
        />
        <div className={off ? "nm-win-off" : undefined}>
          <Button variant="secondary" onPress={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isPending={busy}
            pendingLabel="Saving…"
            aria-disabled={off ? "true" : undefined}
          >
            Save reason
          </Button>
        </div>
      </div>
      {note !== undefined && <Note>{note}</Note>}
    </form>
  );
}
