import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent } from "react";
import { FileTrigger } from "react-aria-components/FileTrigger";
import { api, type Schemas } from "../../api/client";
import { spinesQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";
import { Picture } from "../../components/Picture";
import { snackbar } from "../../components/Snackbar";
import { formatWhole } from "../../format/format";
import { failed, MediaRefused, upload } from "../story/media";
import type { Off } from "./Row";

type Slot = Schemas["SpineSlot"];

// What the picker offers. The server decides what is allowed, by the file's bytes.
const pictures = ["image/jpeg", "image/png", "image/webp"];
const lost = "Couldn’t save the picture. Check your connection and try again.";

const at = (volume: number) => ({ params: { path: { number: String(volume) } } });

async function setSpine(volume: number, file: File): Promise<void> {
  const id = await upload("spine", file);
  const { response, error } = await api.PUT("/volumes/{number}/spine", {
    ...at(volume),
    body: { file: id },
  });
  if (!response.ok) throw failed(response, error);
}

async function removeSpine(volume: number): Promise<void> {
  const { response, error } = await api.DELETE("/volumes/{number}/spine", at(volume));
  if (!response.ok) throw failed(response, error);
}

async function restoreSpine(volume: number): Promise<void> {
  const { response, error } = await api.POST("/volumes/{number}/spine/restore", at(volume));
  if (!response.ok) throw failed(response, error);
}

/**
 * The spines on a shelf (8A of the picks): the volumes he has reached, a missing one a dashed gap.
 * For a later volume the server says only that a picture is stored, and so does this.
 */
export function Shelf({
  off,
  volume,
  onVolume,
}: {
  off: Off;
  /** The chosen one, from the address. */
  volume: number | undefined;
  onVolume: (volume: number) => void;
}) {
  const client = useQueryClient();
  const { data, isError } = useQuery(spinesQuery);
  const slots = data?.volumes ?? [];
  const reached = slots.filter((s) => s.reached);
  const later = slots.filter((s) => !s.reached);
  const chosen = slots.find((s) => s.number === volume) ?? reached.at(-1);
  const [all, setAll] = useState(chosen?.reached === false);
  const [refused, setRefused] = useState<{ volume: number; words: string }>();
  // The volume whose picture just came: its book drops onto the shelf.
  const [fresh, setFresh] = useState<number>();
  const box = useRef<HTMLDivElement>(null);

  const done = async (n: number) => {
    setFresh(n);
    await client.invalidateQueries({ queryKey: ["views"] });
  };
  const putBack = async (n: number) => {
    try {
      await restoreSpine(n);
      await done(n);
    } catch {
      snackbar.error(lost);
    }
  };
  const save = useMutation({
    mutationFn: ({ slot, file }: { slot: Slot; file?: File }) =>
      file === undefined ? removeSpine(slot.number) : setSpine(slot.number, file),
    onSuccess: async (_, { slot, file }) => {
      const name = `Picture of Volume ${formatWhole(slot.number)}`;
      if (file === undefined) {
        snackbar.success(`${name} removed`, {
          label: "Undo",
          onPress: () => void putBack(slot.number),
        });
        // Its button is gone with the picture: the focus goes to the volume's place.
        box.current?.querySelector<HTMLElement>(`[data-volume="${String(slot.number)}"]`)?.focus();
        await client.invalidateQueries({ queryKey: ["views"] });
      } else {
        snackbar.success(`${name} ${slot.stored ? "replaced" : "added"}`);
        await done(slot.number);
      }
    },
    onError: (error, { slot }) => {
      if (error instanceof MediaRefused) {
        setRefused({ volume: slot.number, words: error.message });
      } else snackbar.error(lost);
    },
  });

  const choose = (n: number) => {
    setRefused(undefined);
    onVolume(n);
  };
  const book = (slot: Slot, i: number, shelf: readonly Slot[]) => (
    <Book
      key={slot.number}
      slot={slot}
      chosen={slot.number === chosen?.number}
      fresh={slot.number === fresh}
      stop={
        shelf.some((s) => s.number === chosen?.number) ? slot.number === chosen?.number : i === 0
      }
      onChoose={() => {
        choose(slot.number);
      }}
    />
  );
  const locked = off !== undefined || data === undefined;
  return (
    <section aria-labelledby="se-spines" className="se-spines" ref={box}>
      <h3 id="se-spines">Spines</h3>
      {isError && <p className="se-hint">The spines couldn’t be loaded right now.</p>}
      {reached.length > 0 && (
        <div role="group" aria-label="The shelf" className="se-shelf" onKeyDown={along}>
          {reached.map(book)}
        </div>
      )}
      {chosen !== undefined && (
        <div className="se-acts" data-off={off}>
          <p>
            Volume {formatWhole(chosen.number)}
            {!chosen.reached && chosen.stored && <span> Picture stored</span>}
          </p>
          <FileTrigger
            acceptedFileTypes={pictures}
            onSelect={(list) => {
              const file = list?.[0];
              if (file === undefined) return;
              setRefused(undefined);
              save.mutate({ slot: chosen, file });
            }}
          >
            <Button isDisabled={locked} isPending={save.isPending} pendingLabel="Saving…">
              {!chosen.stored && <Icon name="plus" />}
              {chosen.stored ? "Replace picture" : "Add picture"}
            </Button>
          </FileTrigger>
          {chosen.stored && (
            <Button
              variant="quiet"
              isDisabled={locked || save.isPending}
              onPress={() => {
                save.mutate({ slot: chosen });
              }}
            >
              Remove
            </Button>
          )}
        </div>
      )}
      {refused !== undefined && refused.volume === chosen?.number && (
        <p role="alert" className="se-wrong">
          <Icon name="alert" size={18} />
          {refused.words}
        </p>
      )}
      {slots.length > 0 && (
        <p className="se-hint">
          A photo of the book’s back, taller than it’s wide. JPEG, PNG or WebP, up to 10 MB.
        </p>
      )}
      {later.length > 0 && (
        <>
          {all && (
            <div
              id="se-later"
              role="group"
              aria-label="Volumes you haven’t reached"
              className="se-shelf se-small"
              onKeyDown={along}
            >
              {later.map(book)}
            </div>
          )}
          <Button
            variant="quiet"
            aria-expanded={all}
            onPress={() => {
              setAll(!all);
            }}
          >
            {all ? "Show fewer volumes" : `Show all ${formatWhole(slots.length)} volumes`}
          </Button>
        </>
      )}
    </section>
  );
}

/** Left and right move along a shelf; each shelf is one stop for the keyboard. */
function along(e: KeyboardEvent<HTMLElement>) {
  const books = [...e.currentTarget.querySelectorAll("button")];
  const here = books.indexOf(document.activeElement as HTMLButtonElement);
  const to = {
    ArrowRight: books[here + 1],
    ArrowLeft: books[here - 1],
    Home: books[0],
    End: books.at(-1),
  }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  to.focus();
}

function Book({
  slot,
  chosen,
  fresh,
  stop,
  onChoose,
}: {
  slot: Slot;
  chosen: boolean;
  fresh: boolean;
  /** The one the Tab key stops at. */
  stop: boolean;
  onChoose: () => void;
}) {
  const name = `Volume ${formatWhole(slot.number)}`;
  const words = !slot.stored
    ? `${name}, no picture yet`
    : slot.reached
      ? `${name}, with its picture`
      : `${name}, picture stored`;
  return (
    <button
      type="button"
      data-volume={slot.number}
      aria-label={words}
      aria-pressed={chosen}
      tabIndex={stop ? 0 : -1}
      className={cx("se-book", slot.stored && slot.reached && "se-full", fresh && "se-fresh")}
      onClick={onChoose}
    >
      <Picture
        src={slot.image}
        fallback={<span aria-hidden="true">{formatWhole(slot.number)}</span>}
      />
      {slot.stored && !slot.reached && (
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      )}
    </button>
  );
}
