import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Schemas } from "../../api/client";
import type { Density } from "../../components/ListRow";
import {
  applyTextSize,
  setMotionLevel,
  setStartPage,
  setTextSize,
  useEffectiveMotion,
  useMotionLevel,
  useStartPage,
  useTextSize,
  type MotionLevel,
  type StartPage,
  type TextSize,
} from "../../shell/prefs";
import { followAccount } from "../side-content/prefs";
import { Choice, Later, Row, type Off } from "./Row";
import { saveSetting } from "./saves";
import { useSaved } from "./useSaved";

const densities = [
  ["comfortable", "Comfortable"],
  ["compact", "Compact"],
] as const satisfies readonly (readonly [Density, string])[];
const sizes = [
  ["90", "90%"],
  ["100", "100%"],
  ["115", "115%"],
  ["130", "130%"],
] as const satisfies readonly (readonly [TextSize, string])[];
const starts = [
  ["/", "Home"],
  ["/daily-log", "Daily Log"],
  ["/side-content", "Side content"],
] as const satisfies readonly (readonly [StartPage, string])[];
const levels = [
  ["full", "Full"],
  ["reduced", "Reduced"],
  ["off", "Off"],
] as const satisfies readonly (readonly [MotionLevel, string])[];

const wordFor = (options: readonly (readonly [string, string])[]) => (value: string) =>
  options.find(([key]) => key === value)?.[1] ?? value;

/** A choice of this device: kept in the browser, so it is saved at once. */
function useDevice<T extends string>(stored: T, keep: (value: T) => void) {
  return useSaved(stored, (to: T) => {
    keep(to);
    return Promise.resolve({ kind: "saved" as const });
  });
}

/** How the app looks and moves (phase 68). Only the row density is the account's. */
export function Display({
  settings,
  off,
}: {
  settings: Schemas["Settings"] | undefined;
  off: Off;
}) {
  const client = useQueryClient();
  const density = useSaved<Density>(settings?.listDensity ?? "comfortable", async (to, from) => {
    const outcome = await saveSetting(client, "listDensity", to, from);
    if (outcome.kind === "saved") followAccount();
    return outcome;
  });
  const size = useDevice(useTextSize(), setTextSize);
  const start = useDevice(useStartPage(), setStartPage);
  const chosen = useMotionLevel();
  const motion = useDevice(chosen, setMotionLevel);
  const deviceWins = useEffectiveMotion() === "off" && chosen !== "off";

  // The app's words follow once this room is left (7B): while he chooses, only the sample does.
  useEffect(() => applyTextSize, []);

  return (
    <>
      <Row
        id="se-density"
        name="Row density"
        info="How close the rows stand in your lists. It’s the same setting as the button on the lists."
        saved={density}
        off={off}
        say={wordFor(densities)}
      >
        <Choice
          labelledBy="se-density-name"
          options={densities}
          value={density.value}
          onChoose={density.choose}
          isDisabled={off !== undefined}
        />
      </Row>
      <Row
        id="se-size"
        name="Text size"
        info="Makes all words larger or smaller."
        device
        saved={size}
        say={wordFor(sizes)}
        below={<Sample size={size.value} density={density.value} />}
      >
        <Choice
          labelledBy="se-size-name"
          options={sizes}
          value={size.value}
          onChoose={size.choose}
        />
      </Row>
      <Row
        id="se-start"
        name="The app opens on"
        info="The page you see first when you open the app."
        device
        saved={start}
        say={wordFor(starts)}
      >
        <Choice
          labelledBy="se-start-name"
          options={starts}
          value={start.value}
          onChoose={start.choose}
        />
      </Row>
      <Row
        id="se-motion"
        name="How much moves"
        info="Full: pages slide and pictures build themselves. Reduced: things only fade. Off: nothing moves."
        device
        saved={motion}
        say={wordFor(levels)}
        below={
          deviceWins && (
            <p className="se-hint">
              Your device’s reduce-motion setting is on, so nothing moves whatever you choose here.
            </p>
          )
        }
      >
        <Choice
          labelledBy="se-motion-name"
          options={levels}
          value={motion.value}
          onChoose={motion.choose}
        />
      </Row>
      <Later name="Theme" className="se-row" />
    </>
  );
}

const rows = [
  { name: "A Walk Before Breakfast", about: "42 pages, read", score: "5.08", band: "se-band-4" },
  { name: "The Borrowed Umbrella", about: "61 pages, upcoming", score: "8.70", band: "se-band-6" },
];

/** Two made-up rows in the chosen size and density: what the lists will look like. */
function Sample({ size, density }: { size: TextSize; density: Density }) {
  return (
    <div aria-hidden="true" className="se-sample">
      <ul className={density} style={{ fontSize: `${size}%` }}>
        {rows.map((row) => (
          <li key={row.name}>
            <span>
              <b>{row.name}</b>
              {density === "comfortable" && <span>{row.about}</span>}
            </span>
            <i className={row.band}>{row.score}</i>
          </li>
        ))}
      </ul>
    </div>
  );
}
