import type { ReactNode } from "react";
import { cx } from "../../components/cx";
import { FilterChip } from "../../components/FilterChip";
import { Select } from "../../components/Select";
import { SuggestField } from "../../components/SuggestField";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { Switch } from "../../components/Switch";
import { bandRanges } from "../../design/tokens";
import { formatWhole } from "../../format/format";
import { matches, type Filters } from "./filter";
import { statusOrder, type SideView } from "./model";

// The status chips and the More filters groups (phase 31), used by the laptop's panel and the
// phone's sheet alike.

const toggled = <T,>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

export interface FilterProps {
  view: SideView;
  filters: Filters;
  onChange: (next: Filters) => void;
}

/** All five statuses, always there; each count is what picking it gives with the other filters. */
export function StatusChips({ view, filters, onChange }: FilterProps) {
  return (
    <div role="group" aria-label="Status" className="sl-statuses">
      {statusOrder.map((status) => (
        <FilterChip
          key={status}
          accent
          collapseTick
          isSelected={filters.statuses.includes(status)}
          onChange={() => {
            onChange({ ...filters, statuses: toggled(filters.statuses, status) });
          }}
        >
          <StatusIcon status={status} decorative />
          {statusWords[status]}
          <span className="sl-n">
            {formatWhole(
              view.stories.filter((s) => s.status === status && matches(s, filters, "status"))
                .length,
            )}
          </span>
        </FilterChip>
      ))}
    </div>
  );
}

function Group({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className="sl-fg">
      <div id={id} className="sl-fg-label">
        {label}
      </div>
      <div className="sl-fg-chips">{children}</div>
    </div>
  );
}

export function FilterGroups({
  view,
  filters,
  onChange,
  idPrefix,
}: FilterProps & { idPrefix: string }) {
  const options = view.filters;
  const picked = options.characters.filter((c) => filters.characters.includes(c.id));
  const chip = (
    key: string,
    values: readonly string[],
    set: (next: string[]) => Filters,
    children: ReactNode,
  ) => (
    <FilterChip
      key={key}
      accent
      collapseTick
      isSelected={values.includes(key)}
      onChange={() => {
        onChange(set(toggled(values, key)));
      }}
    >
      {children}
    </FilterChip>
  );
  const placements = (v: string[]) => ({ ...filters, placements: v });
  const sources = (v: string[]) => ({ ...filters, sources: v });
  const camps = (v: string[]) => ({ ...filters, camps: v });
  const characters = (v: string[]) => ({ ...filters, characters: v });
  const bands = (v: string[]) => ({ ...filters, bands: v });
  return (
    <>
      <div className="sl-fgrid">
        <Group id={`${idPrefix}-placement`} label="Placement, after volume">
          {[...options.placements.map(String), "none"].map((p) =>
            chip(
              p,
              filters.placements,
              placements,
              p === "none" ? "None" : <span className="sl-num">{p}</span>,
            ),
          )}
        </Group>
        <Group id={`${idPrefix}-source`} label="Source">
          {options.sources.map((s) => chip(s, filters.sources, sources, s))}
        </Group>
        <Group id={`${idPrefix}-camp`} label="Camp">
          {options.camps.map((c) => chip(c.id, filters.camps, camps, c.name))}
          {chip("none", filters.camps, camps, "No camp")}
        </Group>
        <Group id={`${idPrefix}-character`} label="Character">
          {/* Far too many for one chip each: type to find one; the chosen ones are chips. */}
          <SuggestField
            label="Character"
            hideLabel
            placeholder="Type a name"
            emptyText="No one by that name"
            options={options.characters
              .filter((c) => !filters.characters.includes(c.id))
              .map((c) => ({ id: c.id, label: c.name }))}
            onPick={(id) => {
              onChange(characters([...filters.characters, id]));
            }}
          />
          {picked.map((c) => chip(c.id, filters.characters, characters, c.name))}
        </Group>
        <Group id={`${idPrefix}-score`} label="Score">
          {bandRanges.map((range, i) =>
            chip(
              String(i + 1),
              filters.bands,
              bands,
              <>
                <span aria-hidden="true" className={cx("sl-dot", `sl-dot-${String(i + 1)}`)} />
                {range}
              </>,
            ),
          )}
          {chip(
            "un",
            filters.bands,
            bands,
            <>
              <span aria-hidden="true" className="sl-dot sl-dot-none" />
              Unscored
            </>,
          )}
        </Group>
        <div className="sl-fg">
          <Select
            label="Place"
            options={[
              { id: "any", label: "Any place" },
              ...options.places.map((p) => ({ id: p.id, label: p.name })),
            ]}
            value={filters.place === "" ? "any" : filters.place}
            onChange={(id) => {
              onChange({ ...filters, place: id === "any" ? "" : id });
            }}
          />
        </div>
      </div>
      <Switch
        isSelected={filters.confirm}
        onChange={(confirm) => {
          onChange({ ...filters, confirm });
        }}
      >
        Only stories to confirm
      </Switch>
    </>
  );
}
