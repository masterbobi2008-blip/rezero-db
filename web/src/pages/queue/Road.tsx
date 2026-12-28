import type { CSSProperties } from "react";
import type { Schemas } from "../../api/client";

const at = (place: string, i = 0): CSSProperties =>
  ({ "--at": place, "--rq-i": i }) as CSSProperties;

/**
 * The road under the title (picks 2C): today, a light where each item ends, the last day. All of
 * it is also in the list, so it is decoration for the eye. Its places come from the server.
 */
export function Road({ road, phone }: { road: Schemas["QueueRoad"]; phone: boolean }) {
  const shown = (one: { wide: boolean; phone: boolean }) => (phone ? one.phone : one.wide);
  return (
    <div aria-hidden="true" className="rq-road">
      <span className="rq-road-line rq-road-saved" />
      <span className="rq-road-line" style={at(road.end)} />
      <span className="rq-at" style={at("0")}>
        <span className="rq-light rq-light-today" />
        <span className="rq-road-words rq-road-first">Today</span>
      </span>
      {road.lights.map(
        (light, i) =>
          shown(light) && (
            <span key={`light-${String(i)}`} className="rq-at" style={at(light.at, i + 1)}>
              <span className="rq-light" />
            </span>
          ),
      )}
      {road.words.map(
        (words) =>
          shown(words) && (
            <span key={words.top} className="rq-at" style={at(words.at)}>
              <span className="rq-road-words">
                {words.top}
                <br />
                {words.under}
              </span>
            </span>
          ),
      )}
      <span className="rq-at" style={at(road.end, road.lights.length + 1)}>
        <span className="rq-light rq-light-end" />
        <span className="rq-road-words rq-road-last">
          Done
          <br />
          {road.done}
        </span>
      </span>
    </div>
  );
}
