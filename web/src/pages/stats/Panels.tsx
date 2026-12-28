import { Link } from "@tanstack/react-router";
import { useId, type CSSProperties, type ReactNode, type Ref } from "react";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Icon, type IconName } from "../../components/icons";
import { ScoreChip } from "../../components/ScoreChip";
import type { Kind } from "./address";
import type { Week } from "./Weeks";

// What a pressed week or score group opens (6B, 11B): beside the chart on the laptop, under it
// on a tablet and the phone.

function PanelButton({
  icon,
  label,
  off = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  /** At the first or last week: it stays, so the focus has somewhere to be. */
  off?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-disabled={off || undefined}
      className="st-panel-button"
      onClick={off ? undefined : onPress}
    >
      <Icon name={icon} />
    </button>
  );
}

function Panel({
  ref,
  heading,
  line,
  buttons,
  onClose,
  children,
}: {
  ref: Ref<HTMLElement>;
  heading: string;
  line: string;
  buttons?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section ref={ref} aria-labelledby={id} className="st-panel">
      <header>
        <h3 id={id}>{heading}</h3>
        <span className="st-panel-buttons">
          {buttons}
          <PanelButton icon="close" label="Close" onPress={onClose} />
        </span>
      </header>
      <p className="st-panel-line">{line}</p>
      {children}
    </section>
  );
}

/** An opened week: its seven days, where its pages came from, and the way to the Daily Log. */
export function WeekPanel({
  ref,
  week,
  kind,
  onGo,
  onClose,
}: {
  ref: Ref<HTMLElement>;
  week: Week;
  kind: Kind;
  /** To the week before or after; unset where there is none. */
  onGo: { before?: () => void; after?: () => void };
  onClose: () => void;
}) {
  const words = week[kind];
  const sources = week.sources.filter(
    (s) => kind === "all" || s.kind === (kind === "side" ? "side" : "volume"),
  );
  return (
    <Panel
      ref={ref}
      heading={week.dates}
      line={words.line}
      onClose={onClose}
      buttons={
        <>
          <PanelButton
            icon="chevron-left"
            label="The week before"
            off={onGo.before === undefined}
            onPress={() => onGo.before?.()}
          />
          <PanelButton
            icon="chevron-right"
            label="The week after"
            off={onGo.after === undefined}
            onPress={() => onGo.after?.()}
          />
        </>
      }
    >
      <div
        key={week.monday}
        role="img"
        aria-label={words.daysLabel}
        className={cx("st-days", kind === "side" && "st-of-side")}
      >
        {week.days.map((day, i) => {
          const { pages, height } = day[kind];
          const rest = pages === "0";
          return (
            <span
              key={day.name}
              aria-hidden="true"
              style={{ "--st-i": i, "--st-share": height } as CSSProperties}
            >
              {day.counted && (
                <>
                  <b className={cx(rest && "st-rest")}>{rest ? "rest" : pages}</b>
                  <i className={cx(rest && "st-flat")} />
                </>
              )}
              <span className="st-day">{day.name}</span>
            </span>
          );
        })}
      </div>
      {sources.length > 0 && (
        <ul className="st-sources">
          {sources.map((s) => (
            <li key={s.name}>
              <span>{s.name}</span> <span>{s.pages}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/daily-log" search={{ day: week.logDay }} className="st-link">
        Open in the Daily Log
      </Link>
    </Panel>
  );
}

/** An opened score group: its stories, the best first. */
export function GroupPanel({
  ref,
  group,
  onClose,
}: {
  ref: Ref<HTMLElement>;
  group: Schemas["StatsGroup"];
  onClose: () => void;
}) {
  return (
    <Panel ref={ref} heading={group.heading} line={group.words} onClose={onClose}>
      <ul className="st-stories">
        {group.stories.map((story) => (
          <li key={story.id}>
            <Link to="/side-content/$id" params={{ id: story.id }}>
              <ScoreChip score={story.score} size="compact" />
              <span>{story.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/rankings" search={{ group: group.key }} className="st-link">
        {group.link}
      </Link>
    </Panel>
  );
}
