import type { ReactNode } from "react";
import { FilterChip } from "../../components/FilterChip";
import { StatusIcon, statusWords } from "../../components/StatusIcon";
import { ToggleButton } from "../../components/ToggleButton";
import { formatWhole } from "../../format/format";
import { statusOrder } from "../side-content/model";
import { passes, type RankFilters, type RankingsView } from "./rank";

// The arc tabs and the two groups of More filters (phase 41): the Side content list's own chips.
// Every count is what picking it gives with the other filters.

export interface RankFilterProps {
  view: RankingsView;
  filters: RankFilters;
  onChange: (next: RankFilters) => void;
}

const toggled = <T,>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

export function ArcTabs({ view, filters, onChange }: RankFilterProps) {
  const inArc = (arc: number) =>
    view.stories.filter((s) => (arc === 0 || s.arc === arc) && passes(s, filters, "arc")).length;
  return (
    <div role="group" aria-label="Arc" className="sl-arcs rk-arcs">
      {[{ number: 0, label: "All" }, ...view.arcs].map(({ number, label }) => (
        <ToggleButton
          key={number}
          isSelected={filters.arc === number}
          onChange={() => {
            onChange({ ...filters, arc: number });
          }}
        >
          {label}
          <span className="sl-n">{formatWhole(inArc(number))}</span>
        </ToggleButton>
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

export function RankFilterGroups({
  view,
  filters,
  onChange,
  idPrefix,
}: RankFilterProps & { idPrefix: string }) {
  const camps = [...view.camps, { id: "none", name: "No camp" }];
  return (
    <>
      <Group id={`${idPrefix}-status`} label="Status">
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
                view.stories.filter((s) => s.status === status && passes(s, filters, "statuses"))
                  .length,
              )}
            </span>
          </FilterChip>
        ))}
      </Group>
      <Group id={`${idPrefix}-camp`} label="Camp">
        {camps.map(({ id, name }) => (
          <FilterChip
            key={id}
            accent
            collapseTick
            isSelected={filters.camps.includes(id)}
            onChange={() => {
              onChange({ ...filters, camps: toggled(filters.camps, id) });
            }}
          >
            {name}
            <span className="sl-n">
              {formatWhole(
                view.stories.filter(
                  (s) => (s.campId ?? "none") === id && passes(s, filters, "camps"),
                ).length,
              )}
            </span>
          </FilterChip>
        ))}
      </Group>
    </>
  );
}
