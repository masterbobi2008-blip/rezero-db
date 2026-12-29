import { useState } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { Popover } from "react-aria-components/Popover";
import type { Schemas } from "../../api/client";
import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { ScoreChip } from "../../components/ScoreChip";
import { SearchField } from "../../components/SearchField";

type Story = Schemas["RubricStory"];

/** The story in the formula: its name is the button that changes it. A list under it, a sheet on
 * the phone. */
export function ChooseStory({
  stories,
  story,
  phone,
  onPick,
}: {
  stories: readonly Story[];
  story: Story;
  phone: boolean;
  onPick: (id: string) => void;
}) {
  const list = (close: () => void) => (
    <List
      stories={stories}
      chosen={story.id}
      phone={phone}
      onPick={(id) => {
        onPick(id);
        close();
      }}
    />
  );
  return (
    <div className="rb-pick">
      <DialogTrigger>
        <Button aria-label={`Story: ${story.title}. Choose another`}>
          <span className="rb-pick-name">{story.title}</span>
          <Icon name="chevron-down" />
        </Button>
        {phone ? (
          <ModalOverlay isDismissable className="lg-scrim">
            <Modal className="lg-sheet rb-sheet">
              <Dialog className="rb-choose">
                {({ close }) => (
                  <>
                    <div className="rb-choose-head">
                      <Heading slot="title" level={2}>
                        Choose a story
                      </Heading>
                      <IconButton icon="close" label="Close" onPress={close} />
                    </div>
                    {list(close)}
                  </>
                )}
              </Dialog>
            </Modal>
          </ModalOverlay>
        ) : (
          <Popover placement="bottom end" offset={6} className="lg-popover rb-popover">
            <Dialog aria-label="Choose a story" className="rb-choose">
              {({ close }) => list(close)}
            </Dialog>
          </Popover>
        )}
      </DialogTrigger>
    </div>
  );
}

function List({
  stories,
  chosen,
  phone,
  onPick,
}: {
  stories: readonly Story[];
  chosen: string;
  phone: boolean;
  onPick: (id: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const looked = typed.trim().toLowerCase();
  const found = stories.filter((s) => s.title.toLowerCase().includes(looked));
  return (
    <>
      <SearchField
        label="Search your rated stories"
        placeholder="Search your rated stories"
        hideLabel
        autoFocus={!phone}
        value={typed}
        onChange={setTyped}
      />
      {found.length === 0 ? (
        <p role="status" className="rb-choose-none">
          No rated story has “{typed.trim()}” in its name.
        </p>
      ) : (
        <ul className="rb-choose-list">
          {found.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={s.id === chosen}
                onClick={() => {
                  onPick(s.id);
                }}
              >
                <span>{s.title}</span> <ScoreChip score={s.score} size="compact" hint={false} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
