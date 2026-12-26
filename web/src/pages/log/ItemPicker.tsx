import { useState } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { Header } from "react-aria-components/Header";
import { ListBox, ListBoxItem, ListBoxSection } from "react-aria-components/ListBox";
import { Popover } from "react-aria-components/Popover";
import { Button } from "../../components/Button";
import { CoverPicture } from "../../components/CoverPicture";
import { SearchField } from "../../components/SearchField";
import type { ItemLines, ListGroup } from "./model";
import { Sheet } from "./Sheet";

// The item at the top of the page and its "Change" button (Bobi's pick 6): the cover
// stand-in, the title, the status and the lines, then a list with search, grouped in
// the fixed order, with each item's progress. A popover on the laptop, a bottom sheet
// on the phone. What each group holds comes from the server (`itemList`), narrowed by
// the words typed in the search box.

export interface ItemRowProps {
  lines: ItemLines;
  phone: boolean;
  currentId: string;
  /** An edit keeps its item: the Change button is left out. */
  canChange?: boolean;
  /** The list for what is typed in the search box (the server's answer). */
  list: (search: string) => readonly ListGroup[];
  onPick: (id: string) => void;
}

export function ItemRow({ lines, phone, currentId, canChange = true, list, onPick }: ItemRowProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const groups = list(search);

  function pick(id: string) {
    setOpen(false);
    setSearch("");
    onPick(id);
  }

  const picker = (
    <PickerBody
      groups={groups}
      search={search}
      onSearch={setSearch}
      currentId={currentId}
      onPick={pick}
      focusSearch={!phone}
    />
  );

  return (
    <div className="relative">
      <div className="flex items-start gap-[1.125rem] max-[700px]:gap-3.5">
        <Cover reading={lines.reading} image={lines.cover?.image} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="font-serif text-[1.5rem] leading-tight font-medium max-[700px]:text-[1.25rem]">
              {lines.title}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-label font-medium text-text-2">
              <span
                aria-hidden="true"
                className={
                  lines.reading ? "size-2 rounded-full bg-reading" : "size-2 rounded-full bg-muted"
                }
              />
              {lines.statusText}
            </span>
          </div>
          {!phone && <Lines lines={lines} />}
        </div>
        {!canChange ? null : phone ? (
          <Button
            variant="secondary"
            aria-haspopup="dialog"
            aria-expanded={open}
            onPress={() => {
              setOpen(true);
            }}
          >
            Change
          </Button>
        ) : (
          <DialogTrigger isOpen={open} onOpenChange={setOpen}>
            <Button variant="secondary">Change</Button>
            <Popover placement="bottom end" offset={8} className="lg-popover">
              <Dialog aria-label="Pick what you read" className="outline-none">
                {picker}
              </Dialog>
            </Popover>
          </DialogTrigger>
        )}
      </div>
      {phone && (
        <div className="mt-3">
          <Lines lines={lines} />
        </div>
      )}
      {phone && (
        <Sheet
          isOpen={open}
          onOpenChange={setOpen}
          title="Pick what you read"
          closeLabel="Close the list"
        >
          {picker}
        </Sheet>
      )}
    </div>
  );
}

function Lines({ lines }: { lines: ItemLines }) {
  return (
    <>
      {lines.ribbon !== undefined && (
        <p className="mt-1.5 text-text-2 max-[700px]:text-[0.9375rem]">{lines.ribbon}</p>
      )}
      {lines.chapter !== undefined && (
        <p className="mt-0.5 text-[1rem] text-muted max-[700px]:text-label">{lines.chapter}</p>
      )}
    </>
  );
}

/** The cover, or a book stand-in: a raised spine with a ring (ember while it is being read). */
function Cover({ reading, image }: { reading: boolean; image: string | undefined }) {
  const ring = (
    <span
      className={
        reading
          ? "size-3.5 rounded-full border-[1.5px] border-reading"
          : "size-3.5 rounded-full border-[1.5px] border-muted"
      }
    />
  );
  return (
    <div
      aria-hidden="true"
      className="grid h-[4.375rem] w-12 flex-none place-items-center overflow-hidden rounded bg-raised shadow-[inset_0_0_0_1px_var(--line),inset_7px_0_0_color-mix(in_srgb,black_20%,transparent)] max-[700px]:h-[3.625rem] max-[700px]:w-10"
    >
      <CoverPicture src={image} fallback={ring} />
    </div>
  );
}

interface PickerBodyProps {
  groups: readonly ListGroup[];
  search: string;
  onSearch: (value: string) => void;
  currentId: string;
  /** An edit keeps its item: the Change button is left out. */
  canChange?: boolean;
  onPick: (id: string) => void;
  /** On the laptop the cursor goes to the search at once; on the phone it would raise the keyboard over the list. */
  focusSearch: boolean;
}

function PickerBody({ groups, search, onSearch, currentId, onPick, focusSearch }: PickerBodyProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SearchField
        label="Search volumes and stories"
        hideLabel
        autoFocus={focusSearch}
        placeholder="Search volumes and stories"
        value={search}
        onChange={onSearch}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        {groups.length === 0 ? (
          <p className="mx-3 my-3 text-muted">Nothing matches “{search.trim()}”.</p>
        ) : (
          <ListBox
            aria-label="Volumes and stories"
            onAction={(key) => {
              onPick(String(key));
            }}
            className="outline-none"
          >
            {groups.map((group) => (
              <ListBoxSection key={group.name} className="mt-3 first:mt-0">
                <Header className="px-3 py-1 text-label font-medium text-muted">
                  {group.name}
                </Header>
                {group.entries.map((entry) => (
                  <ListBoxItem
                    key={entry.id}
                    id={entry.id}
                    textValue={entry.title}
                    className="lg-row"
                    data-current={entry.id === currentId ? "" : undefined}
                    aria-current={entry.id === currentId ? "true" : undefined}
                  >
                    <span className="inline-flex items-center gap-2">
                      {entry.reading && (
                        <span
                          aria-hidden="true"
                          className="size-[0.4375rem] rounded-full bg-reading"
                        />
                      )}
                      {entry.title}
                    </span>
                    <span className="text-[0.9375rem] whitespace-nowrap text-muted">
                      {entry.meta}
                    </span>
                  </ListBoxItem>
                ))}
              </ListBoxSection>
            ))}
          </ListBox>
        )}
      </div>
    </div>
  );
}
