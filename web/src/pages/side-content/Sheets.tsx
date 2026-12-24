import { Button } from "../../components/Button";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { RadioGroup } from "../../components/RadioGroup";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { Switch } from "../../components/Switch";
import { ToggleButton } from "../../components/ToggleButton";
import { ToConfirmTag } from "../../components/ToConfirmTag";
import { formatCount } from "../../format/format";
import { Heading } from "react-aria-components/Heading";
import { Sheet } from "../log/Sheet";
import { firstDir, isNumeric, sortKeys, sortWords, type SortDir, type SortKey } from "./filter";
import { FilterGroups, type FilterProps } from "./Filters";
import { campWords, charactersWords, placementWords } from "./groups";
import type { Story } from "./model";
import { CoverBox, Score, Spirit } from "./Rows";

// The phone's three bottom sheets (phase 31, picks 7A, 15A, 17B).

export function FilterSheet({
  isOpen,
  onClose,
  shown,
  onClear,
  ...filters
}: FilterProps & { isOpen: boolean; onClose: () => void; shown: number; onClear: () => void }) {
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="More filters"
      short
      className="sl-sheet"
      closeLabel="Close"
    >
      <div className="sl-sheet-body">
        <FilterGroups {...filters} idPrefix="sl-sheet" />
      </div>
      <div className="sl-sheet-foot">
        <Button variant="quiet" onPress={onClear}>
          Clear all
        </Button>
        <Button variant="primary" fullWidth onPress={onClose}>
          Show {formatCount(shown, "story", "stories")}
        </Button>
      </div>
    </Sheet>
  );
}

export function SortSheet({
  isOpen,
  onClose,
  sort,
  onSort,
  together,
  onTogether,
}: {
  isOpen: boolean;
  onClose: () => void;
  sort: { key: SortKey; dir: SortDir };
  onSort: (key: SortKey, dir: SortDir) => void;
  together: boolean;
  onTogether: (together: boolean) => void;
}) {
  const numeric = isNumeric(sort.key);
  const directions: [SortDir, string][] = numeric
    ? [
        ["desc", "High to low"],
        ["asc", "Low to high"],
      ]
    : [
        ["asc", "A to Z"],
        ["desc", "Z to A"],
      ];
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Sort"
      short
      className="sl-sheet"
      closeLabel="Close"
    >
      <div className="sl-sheet-body">
        <RadioGroup
          label="Sort by"
          options={sortKeys.map((key) => ({ id: key, label: sortWords[key] }))}
          value={sort.key}
          onChange={(id) => {
            const key = sortKeys.find((k) => k === id) ?? "arc";
            onSort(key, firstDir(key));
          }}
        />
        {sort.key !== "arc" && (
          <div role="group" aria-label="Direction" className="sl-direction">
            {directions.map(([dir, words]) => (
              <ToggleButton
                key={dir}
                isSelected={sort.dir === dir}
                onChange={() => {
                  onSort(sort.key, dir);
                }}
              >
                {words}
              </ToggleButton>
            ))}
          </div>
        )}
        <Switch isSelected={together} onChange={onTogether}>
          Keep arcs together
        </Switch>
      </div>
    </Sheet>
  );
}

export function PeekSheet({
  story,
  onClose,
  onLog,
  onOpenStory,
}: {
  story: Story | undefined;
  onClose: () => void;
  onLog: (story: Story) => void;
  onOpenStory: (story: Story) => void;
}) {
  if (story === undefined) return null;
  const who = story.mainCharacters.length === 0 ? "No main characters" : charactersWords(story);
  const camp = story.camp === undefined ? "No camp" : campWords(story);
  return (
    <Sheet
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={story.title}
      heading={false}
      short
      className="sl-sheet"
    >
      <div className="sl-sheet-body">
        <div className="sl-peek-top">
          <span className="sl-peek-cover">
            <CoverBox story={story} />
          </span>
          <div className="sl-peek-words">
            <Heading slot="title" level={2} className="sl-peek-title">
              {story.title}
            </Heading>
            <div className="sl-peek-score">
              <Score story={story} />
              {story.toConfirm && <ToConfirmTag>to confirm</ToConfirmTag>}
            </div>
          </div>
          <IconButton icon="close" label="Close" onPress={onClose} />
        </div>
        <p className="sl-peek-line">
          <StatusIcon status={story.status} decorative />
          {story.status === "reading" && story.progress !== undefined ? (
            <span>
              Reading · {story.progress.words}
              <span aria-hidden="true" className="sl-ember" />
            </span>
          ) : (
            <span>
              {statusWords[story.status]}
              {story.placement !== undefined && ` · ${placementWords(story)}`}
            </span>
          )}
        </p>
        <Spirit story={story} />
        <p className="sl-peek-line">
          <Icon name="people" size={20} />
          <span>
            {who} · {camp}
          </span>
        </p>
      </div>
      <div className="sl-sheet-foot">
        {(story.status === "reading" || story.status === "upcoming") && (
          <Button
            variant="secondary"
            onPress={() => {
              onLog(story);
            }}
          >
            <Icon name="plus" />
            Log reading
          </Button>
        )}
        <Button
          variant="primary"
          fullWidth
          onPress={() => {
            onOpenStory(story);
          }}
        >
          Open story
        </Button>
      </div>
    </Sheet>
  );
}
