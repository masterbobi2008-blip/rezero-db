import { useRef, useState } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Popover } from "react-aria-components/Popover";
import { Icon } from "../../components/icons";
import { Sheet } from "../log/Sheet";
import { LinkForm, pictures } from "../story/CoverLink";
import { MenuButton } from "./parts";

/** What the page can do with the volume's own cover (phase 76). */
export interface CoverChanges {
  onSet: (file: File) => Promise<void>;
  /** Resolves to what is wrong with the link, or to nothing when the cover is set. */
  onLink: (url: string) => Promise<string | undefined>;
  onRemove: () => Promise<void>;
}

/**
 * The volume's ⋮: Change cover, then the same three ways as on a story's page. Only a volume whose
 * cover may be shown has it (the cover rule), so it says nothing about a later one.
 */
export function CoverMenu({
  name,
  has,
  offline,
  phone,
  cover,
}: {
  name: string;
  /** There is a cover to remove. */
  has: boolean;
  offline: boolean;
  phone: boolean;
  cover: CoverChanges;
}) {
  const [step, setStep] = useState<"closed" | "menu" | "cover" | "link">("closed");
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const open = step !== "closed";
  const close = () => {
    setStep("closed");
  };
  const run = async (work: Promise<void>) => {
    setBusy(true);
    await work;
    setBusy(false);
  };
  const title = step === "link" ? "Cover from a link" : step === "cover" ? "Change cover" : name;
  const body =
    step === "link" ? (
      <LinkForm onCoverLink={cover.onLink} onDone={close} />
    ) : step === "cover" ? (
      <ul key="cover" className="vl-menu">
        <li>
          <MenuButton
            icon="upload"
            autoFocus
            onPress={() => {
              picker.current?.click();
              close();
            }}
          >
            Set cover
          </MenuButton>
        </li>
        <li>
          <MenuButton
            icon="link"
            onPress={() => {
              setStep("link");
            }}
          >
            From a link
          </MenuButton>
        </li>
        {has && (
          <li>
            <MenuButton
              icon="no-picture"
              onPress={() => {
                close();
                void run(cover.onRemove());
              }}
            >
              Remove cover
            </MenuButton>
          </li>
        )}
      </ul>
    ) : (
      <ul key="menu" className="vl-menu">
        <li>
          <MenuButton
            icon="picture"
            autoFocus
            off={offline}
            why={offline ? "when you’re back online" : undefined}
            onPress={() => {
              setStep("cover");
            }}
          >
            Change cover
          </MenuButton>
        </li>
      </ul>
    );
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={`More for ${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={busy ? "true" : undefined}
        className="vl-more"
        onClick={() => {
          if (!busy) setStep(open ? "closed" : "menu");
        }}
      >
        <Icon name={busy ? "spinner" : "more"} />
      </button>
      <span role="status" className="sr-only">
        {busy ? "Changing the cover…" : ""}
      </span>
      {/* It stays outside the menu, which is closed by the time a picture is chosen. */}
      <input
        ref={picker}
        type="file"
        hidden
        accept={pictures.join(",")}
        data-testid="cover-picker"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // the same picture can be chosen again
          if (file !== undefined) void run(cover.onSet(file));
        }}
      />
      {phone ? (
        <Sheet
          isOpen={open}
          onOpenChange={(o) => {
            if (!o) close();
          }}
          title={title}
          short
          className="sl-sheet"
          closeLabel="Close the sheet"
        >
          {step === "link" ? <div className="sl-sheet-body">{body}</div> : body}
        </Sheet>
      ) : (
        <Popover
          isOpen={open}
          onOpenChange={(o) => {
            if (!o) close();
          }}
          triggerRef={trigger}
          placement="bottom start"
          offset={4}
          className="lg-popover vl-popover"
        >
          <Dialog aria-label={title} className="outline-none">
            {body}
          </Dialog>
        </Popover>
      )}
    </>
  );
}
