import type { Ref } from "react";
import { Button } from "../../components/Button";
import { Icon, type IconName } from "../../components/icons";
import { Problem } from "./Fields";
import type { Note, SessionPreview } from "./model";

// "This session" (Bobi's pick): the result of what was typed, in words, and Save. On the
// laptop it is a raised panel that stays in view and holds Save and Cancel; on the
// phone it is at the end of the form and the Save bar holds the buttons.

const noteIcons: Record<Note["kind"], { icon: IconName; className: string }> = {
  info: { icon: "info", className: "text-action-ink" },
  flag: { icon: "flag", className: "text-reading" },
  offline: { icon: "wifi-off", className: "text-text-2" },
};

export interface ThisSessionProps {
  preview: SessionPreview;
  phone: boolean;
  onSave: () => void;
  onCancel: () => void;
  onChangePages: (from: number) => void;
  panelRef?: Ref<HTMLElement>;
}

export function ThisSession({
  preview,
  phone,
  onSave,
  onCancel,
  onChangePages,
  panelRef,
}: ThisSessionProps) {
  return (
    <aside ref={panelRef} className="lg-panel" aria-labelledby="lg-session-heading">
      <h2
        id="lg-session-heading"
        className="mb-3.5 font-serif text-section leading-tight font-medium"
      >
        This session
      </h2>
      {preview.complete && preview.liveLine !== undefined ? (
        <>
          <p>{preview.liveLine}</p>
          {preview.chapterLine !== undefined && (
            <p className="mt-1.5 text-text-2">{preview.chapterLine}</p>
          )}
        </>
      ) : (
        <p className="text-muted">{preview.hint}</p>
      )}
      {preview.notes.length > 0 && (
        <ul className="mt-[1.125rem] flex flex-col gap-2.5">
          {preview.notes.map((note) => {
            const { icon, className } = noteIcons[note.kind];
            return (
              <li key={note.text} className="flex items-start gap-2.5 text-[1rem] text-text-2">
                <Icon name={icon} size={20} className={`mt-0.5 shrink-0 ${className}`} />
                <span>{note.text}</span>
              </li>
            );
          })}
        </ul>
      )}
      {preview.warning !== undefined && (
        <div role="alert" className="lg-warn mt-[1.125rem]" data-kind={preview.warning.kind}>
          <p className="flex items-start gap-2.5">
            <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-reading" />
            <span>{preview.warning.text}</span>
          </p>
          <div className="mt-3">
            <Button
              variant="secondary"
              onPress={() => {
                if (preview.warning !== undefined) onChangePages(preview.warning.changeFrom);
              }}
            >
              Change pages
            </Button>
          </div>
        </div>
      )}
      {!phone && preview.problemLine !== undefined && (
        <div className="mt-[1.125rem]">
          <Problem>{preview.problemLine}</Problem>
        </div>
      )}
      {!phone && (
        <div className="mt-6 flex flex-col gap-2">
          <SaveButton preview={preview} onSave={onSave} />
          <Button variant="quiet" onPress={onCancel}>
            Cancel
          </Button>
        </div>
      )}
    </aside>
  );
}

/** Save looks unavailable while there are problems but stays pressable, so pressing it says what is missing. */
export function SaveButton({
  preview,
  onSave,
  fill = true,
}: {
  preview: SessionPreview;
  onSave: () => void;
  fill?: boolean;
}) {
  return (
    <button
      type="button"
      className="lg-primary"
      aria-disabled={!preview.saveAllowed}
      style={fill ? undefined : { flex: 1 }}
      onClick={onSave}
    >
      {preview.saveLabel}
    </button>
  );
}
