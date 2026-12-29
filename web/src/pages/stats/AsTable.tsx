import { useRef, useState } from "react";
import type { StatsView } from "../../api/client";
import type { Chart } from "./address";

/** More rows than this and only the first ten show, with a button for the rest. */
const most = 12;
const firstRows = 10;

interface Row {
  id: string;
  name: string;
  cells: readonly (string | number)[];
}

/** What a chart shows, as a table: the newest first, everything beside volumes and side stories. */
function tableOf(view: StatsView, chart: Chart, phone: boolean): { heads: string[]; rows: Row[] } {
  const side = phone ? "Side" : "Side stories";
  if (chart === "weeks") {
    return {
      heads: ["Week", "Volumes", side, "Total"],
      rows: view.weeks.weeks.toReversed().map((w) => ({
        id: w.monday,
        name: phone ? w.shortDates : w.tipDates,
        cells: [w.volumes.pages, w.side.pages, w.all.pages],
      })),
    };
  }
  if (chart === "total") {
    return {
      heads: ["Month", "Volumes", side, phone ? "In all" : "In all by the end"],
      rows: view.total.months.toReversed().map((m) => ({
        id: m.id,
        name: phone ? m.shortTitle : m.tableTitle,
        cells: [m.volumes.pages, m.side.pages, m.all.total],
      })),
    };
  }
  const { groups, unscoredCount } = view.scores;
  const rows: Row[] = groups.map((g) => ({ id: g.key, name: g.heading, cells: [g.count] }));
  if (unscoredCount !== undefined) {
    rows.push({ id: "none", name: "Without a score", cells: [unscoredCount] });
  }
  return { heads: ["Score", "Stories"], rows };
}

export function AsTable({
  view,
  chart,
  caption,
  phone,
}: {
  view: StatsView;
  chart: Chart;
  caption: string;
  phone: boolean;
}) {
  const [all, setAll] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const { heads, rows } = tableOf(view, chart, phone);
  const cut = rows.length > most && !all;
  return (
    <div className="sa-table">
      <table ref={table} tabIndex={-1}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(cut ? rows.slice(0, firstRows) : rows).map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.name}</th>
              {row.cells.map((cell, i) => (
                <td key={heads[i + 1]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {cut && (
        <button
          type="button"
          className="sa-link"
          onClick={() => {
            setAll(true);
            // The button goes away with the press; the reader stays at the table.
            table.current?.focus({ preventScroll: true });
          }}
        >
          Show all {rows.length} {chart === "weeks" ? "weeks" : "months"}
        </button>
      )}
    </div>
  );
}
