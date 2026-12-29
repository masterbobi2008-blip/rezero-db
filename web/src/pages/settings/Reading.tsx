import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Group } from "react-aria-components/Group";
import type { Schemas } from "../../api/client";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { formatDate, formatWhole } from "../../format/format";
import { Row, type Off } from "./Row";
import { saveSetting, saveSince } from "./saves";
import { useSaved } from "./useSaved";

type View = Schemas["SettingsView"];

/** How many volumes are out in English, never below the one he is reading. */
export function Reading({ view, off }: { view: View | undefined; off: Off }) {
  const client = useQueryClient();
  const saved = useSaved(view?.settings.englishVolumes ?? 0, (to: number, from: number) =>
    saveSetting(client, "englishVolumes", to, from),
  );
  const { value, choose } = saved;
  const unknown = off !== undefined || view === undefined;
  // At an end the button stays reachable, so the focus isn't lost under his finger.
  const lowest = view !== undefined && value <= view.englishLowest;
  const most = view !== undefined && value >= view.englishMost;
  return (
    <Row
      id="se-english"
      name="Volumes out in English"
      info="How many volumes you can buy in English. Raise it when a new one comes out."
      saved={saved}
      off={off}
      say={formatWhole}
    >
      <Group aria-labelledby="se-english-name" className="se-count">
        <IconButton
          icon="minus"
          label="One fewer"
          variant="secondary"
          isDisabled={unknown}
          aria-disabled={lowest ? "true" : undefined}
          onPress={() => {
            if (!lowest) choose(value - 1);
          }}
        />
        <output aria-live="polite">{view === undefined ? "–" : formatWhole(value)}</output>
        <IconButton
          icon="plus"
          label="One more"
          variant="secondary"
          isDisabled={unknown}
          aria-disabled={most ? "true" : undefined}
          onPress={() => {
            if (!most) choose(value + 1);
          }}
        />
      </Group>
    </Row>
  );
}

/** The rubric's one setting: since when the Current version is Current. It changes no score. */
export function RubricRoom({ view, off }: { view: View | undefined; off: Off }) {
  const rubric = view?.rubric;
  return (
    <>
      {rubric !== undefined && <Since key={rubric.code} rubric={rubric} off={off} />}
      <Link to="/rubric" className="se-row se-open">
        <span>Open Rubric</span>
        <Icon name="chevron-right" />
      </Link>
    </>
  );
}

/** A whole date has been typed: while the year is still being typed it starts with zeros. */
const whole = (text: string) => /^[1-9]\d{3}-/.test(text);

function Since({ rubric, off }: { rubric: Schemas["SettingsRubric"]; off: Off }) {
  const client = useQueryClient();
  const saved = useSaved(rubric.since ?? "", (to: string, from: string) =>
    saveSince(client, rubric.code, to, from),
  );
  const [typed, setTyped] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const name = `${rubric.code} is Current since`;
  const wrong = problem ?? saved.refused;
  const send = () => {
    if (typed === undefined) return;
    if (!whole(typed)) {
      setProblem("Type a date, for example 28 Nov 2026.");
      return;
    }
    setProblem(undefined);
    setTyped(undefined);
    if (typed !== saved.value) saved.choose(typed);
  };
  return (
    <Row
      id="se-since"
      name={name}
      info="Rubric shows this date under its name. It changes no score."
      saved={saved}
      off={off}
      problem={problem}
      say={(date) => (date === "" ? "no date" : formatDate(date))}
    >
      <input
        type="date"
        aria-labelledby="se-since-name"
        aria-invalid={wrong !== undefined}
        aria-describedby={wrong === undefined ? undefined : "se-since-wrong"}
        className="lg-field se-date"
        disabled={off !== undefined}
        value={typed ?? saved.value}
        onChange={(e) => {
          setTyped(e.target.value);
          setProblem(undefined);
        }}
        onBlur={send}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
      />
    </Row>
  );
}
