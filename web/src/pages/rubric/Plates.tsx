import { useEffect, useRef, type CSSProperties } from "react";
import type { Schemas } from "../../api/client";
import { Icon } from "../../components/icons";
import { glideTo } from "../journey/glide";
import { Part, type Editing } from "./Part";

type RubricPart = Schemas["RubricPart"];

/** The parts as plates, and the open one under them: on Rubric and on a version's own page. */
export function Plates({
  parts,
  part,
  phone,
  smooth,
  editing,
  valueAt,
  valueKey,
  gave,
  onChange,
}: {
  parts: readonly RubricPart[];
  /** The open part's code. */
  part: string | undefined;
  phone: boolean;
  /** Scrolling may glide (Motion Full). */
  smooth: boolean;
  /** What changing a part needs; none where nothing can be changed. */
  editing: Editing | undefined;
  /** With a story in the formula: what it gave to a part. */
  valueAt?: ((at: number) => Schemas["RubricStoryPart"] | undefined) | undefined;
  valueKey?: string | undefined;
  gave?: ((at: number) => { title: string; line: string }) | undefined;
  onChange: (next: { part?: string; edit?: "yes" }) => void;
}) {
  const open = parts.findIndex((p) => p.code === part);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pressed = useRef(false);

  useEffect(() => {
    if (open < 0 || !pressed.current) return;
    pressed.current = false;
    if (panel.current !== null) glideTo(panel.current, smooth);
  }, [open, smooth]);

  const press = (at: number) => {
    pressed.current = at !== open;
    onChange({ part: at === open ? undefined : parts[at]?.code, edit: undefined });
  };
  const close = () => {
    const code = parts[open]?.code;
    onChange({ part: undefined, edit: undefined });
    if (code !== undefined) {
      requestAnimationFrame(() => {
        root.current?.querySelector<HTMLElement>(`[data-plate="${code}"]`)?.focus();
      });
    }
  };

  // On the phone two stand side by side, or one when a part holds only its text; the open one
  // unfolds under its own row there, else under all of them.
  const plain = parts.every((p) => p.items.length === 0);
  const columns = phone ? (plain ? 1 : 2) : parts.length === 3 ? 3 : 4;
  const after = phone ? open - (open % columns) + columns - 1 : parts.length - 1;
  const opened = parts[open];
  return (
    <div ref={root} className="rb-plates" style={{ "--rb-columns": columns } as CSSProperties}>
      {parts.map((p, i) => {
        const value = valueAt?.(i);
        return [
          <button
            key={p.id}
            type="button"
            data-plate={p.code}
            aria-expanded={i === open}
            className="rb-plate"
            style={{ "--rb-i": i } as CSSProperties}
            onClick={() => {
              press(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && open >= 0) close();
            }}
          >
            <span className="rb-plate-words">
              <strong data-part={i}>{p.name}</strong> <small>{p.range}</small>
            </span>{" "}
            {value !== undefined && (
              <span key={valueKey} className="rb-plate-value">
                <b>{value.value}</b>
                {value.place !== "" && <small> {value.place}</small>}
              </span>
            )}
            <Icon name={i === open ? "chevron-up" : "chevron-down"} />
          </button>,
          opened !== undefined && i === Math.min(after, parts.length - 1) && (
            <Part
              key="part"
              ref={panel}
              part={opened}
              gave={gave?.(open)}
              at={open % columns}
              of={columns}
              editing={editing}
              onClose={close}
            />
          ),
        ];
      })}
    </div>
  );
}
