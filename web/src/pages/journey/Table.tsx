import { useState } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon } from "../../components/icons";

/** The picture as a table (picks 16C and 18B), folded at first: each arc, then its own total. */
export function InNumbers({
  rows,
  onOpen,
}: {
  rows: readonly Schemas["JourneyRow"][];
  onOpen: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="jn-numbers" data-rise="">
      <h2>
        <button
          type="button"
          className="jn-fold"
          aria-expanded={open}
          aria-controls="jn-table"
          onClick={() => {
            setOpen(!open);
          }}
        >
          Everything in numbers
          <Icon name={open ? "chevron-up" : "chevron-down"} size={20} />
        </button>
      </h2>
      <div id="jn-table" hidden={!open}>
        {open && (
          <table className="jn-table">
            <caption className="sr-only">
              Every volume and every stretch of side stories, with the days and pages of each arc
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">What</span>
                </th>
                <th scope="col" className="jn-wide jn-dates">
                  Dates
                </th>
                <th scope="col">Days</th>
                <th scope="col">Read</th>
                <th scope="col" className="jn-wide">
                  Not read
                </th>
                <th scope="col">Pages</th>
                <th scope="col" className="jn-wide">
                  Pages a day
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={cx(row.total && "jn-total")}>
                  <th scope="row">
                    {row.total ? (
                      <button
                        type="button"
                        className="jn-row-link"
                        onClick={() => {
                          onOpen(row.id);
                        }}
                      >
                        {row.name}
                      </button>
                    ) : (
                      <span className="jn-row-name">{row.name}</span>
                    )}
                    <span className="jn-small">{row.dates}</span>
                  </th>
                  <td className="jn-wide jn-dates">{row.dates}</td>
                  <td>{row.days}</td>
                  <td>{row.read}</td>
                  <td className="jn-wide">{row.notRead}</td>
                  <td>{row.pages}</td>
                  <td className="jn-wide">{row.perDay}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
