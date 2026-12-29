import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import type { WhatsNewItem, WhatsNewPhase } from "../api/calls";
import { whatsNewQuery } from "../api/page-queries";
import { formatDate } from "../format/format";
import { newsWasRead } from "../shell/prefs";
import { LoadFailed } from "./LoadFailed";

/**
 * What's new (phase 13, REL-2, HELP-2): what each finished phase built and
 * changed, newest first, from the phases' notes. The newest is open; the
 * others fold away so the page stays short (and every phase is still one
 * line in the list).
 */
export function WhatsNewPage() {
  const notes = useQuery(whatsNewQuery);
  // Read on this device: the dot on the gear goes until the next version (phase 68).
  useEffect(() => {
    if (notes.isSuccess) newsWasRead();
  }, [notes.isSuccess]);
  return (
    <section aria-labelledby="whats-new-heading" className="space-y-6">
      <h1 id="whats-new-heading" className="text-2xl font-medium">
        What’s new
      </h1>
      {notes.isPending ? (
        <p className="text-muted">Loading…</p>
      ) : notes.isError ? (
        <LoadFailed error={notes.error} retry={() => void notes.refetch()} route="/whats-new" />
      ) : (
        <div className="space-y-3">
          {notes.data.phases.map((phase, i) => (
            <Phase key={phase.number} phase={phase} open={i === 0} />
          ))}
        </div>
      )}
    </section>
  );
}

function Phase({ phase, open }: { phase: WhatsNewPhase; open: boolean }) {
  return (
    <details open={open} className="rounded-lg border border-line bg-raised">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline gap-x-3 px-4 py-2">
        {/* Text, not a heading: a summary's children aren't headings to a screen reader. */}
        <span className="text-lg font-medium">
          Phase {phase.number} · {phase.title}
        </span>
        <span className="text-sm text-muted">
          {formatDate(phase.finished)} · Version {phase.version}
        </span>
      </summary>
      <div className="space-y-5 border-t border-line px-4 py-4">
        {phase.sections.map((section) => (
          <div key={section.title}>
            {/* The name starts with the phase so a screen reader's heading list says which. */}
            <h2 className="font-medium" aria-label={`Phase ${phase.number}: ${section.title}`}>
              {section.title}
            </h2>
            <ul className="mt-2 space-y-1.5">
              {section.items.map((item, i) => (
                <Line key={i} item={item} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

// One class per level, written out so Tailwind finds them.
const indent = ["ml-0", "ml-5", "ml-10", "ml-14", "ml-[4.5rem]", "ml-[5.5rem]"];

/** One list line; a line inside another sits further in (the API sends them flat). */
function Line({ item }: { item: WhatsNewItem }) {
  return (
    <li className={`flex gap-2 ${indent[item.level] ?? "ml-0"}`}>
      <span aria-hidden={item.number === 0} className="shrink-0 text-muted">
        {item.number === 0 ? "•" : `${String(item.number)}.`}
      </span>
      <span className="min-w-0 break-words">
        {item.spans.map((span, i) => {
          switch (span.style) {
            case "bold":
              return <strong key={i}>{span.text}</strong>;
            case "italic":
              return <em key={i}>{span.text}</em>;
            case "code":
              return (
                <code key={i} className="rounded bg-line/40 px-1 font-mono text-[0.9em]">
                  {span.text}
                </code>
              );
            case "plain":
              return <span key={i}>{span.text}</span>;
          }
        })}
      </span>
    </li>
  );
}
