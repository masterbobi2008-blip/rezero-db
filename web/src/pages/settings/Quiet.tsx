import { Link } from "@tanstack/react-router";
import { Icon } from "../../components/icons";
import { Plates } from "./Sheet";

// The two rooms that only tell (phase 68). What they say comes from the build itself.

/** How the app is doing: its log and its version. The backups' plate comes later. */
export function Doing() {
  return (
    <>
      <Plates />
      <Link to="/settings/log" state={{ fromSettings: true }} className="se-row se-open">
        <span>Open the log</span>
        <span className="se-aside">Last 30 days</span>
        <Icon name="chevron-right" />
      </Link>
      <dl className="se-row se-fact">
        <dt>Version</dt>
        <dd>{__APP_VERSION__}</dd>
      </dl>
    </>
  );
}

const facts = [
  ["Version", __APP_VERSION__],
  ["Made by", "Bobi, for his own reading journey"],
  ["Fonts", "Alegreya, Alegreya Sans and Bodoni Moda, all under the SIL Open Font License"],
  ["Icons", "Lucide, under the ISC License, and a few drawn for this app"],
  ["Built with", __BUILT_WITH__],
] as const;

export function About() {
  return (
    <dl className="se-about">
      {facts.map(([name, words]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{words}</dd>
        </div>
      ))}
    </dl>
  );
}
