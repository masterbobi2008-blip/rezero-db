import { useEffect, useRef, useState } from "react";
import type { QueueView } from "../../api/client";
import { Button } from "../../components/Button";
import { Icon, type IconName } from "../../components/icons";
import { Books } from "./Books";
import { flat, stepTo, type Item } from "./model";

/**
 * The phone's move mode (picks 8B): the item stays lifted in the list, and its buttons stand at the
 * foot until Done. Each press moves it at once.
 */
export function MoveMode({
  view,
  item,
  offline,
  canPutBack,
  onMove,
  onPutBack,
  onDone,
}: {
  view: QueueView;
  item: Item;
  offline: boolean;
  canPutBack: boolean;
  onMove: (after: string) => void;
  onPutBack: () => void;
  onDone: () => void;
}) {
  const [books, setBooks] = useState(false);
  const foot = useRef<HTMLDivElement>(null);
  const list = flat(view);
  const at = list.findIndex((it) => it.id === item.id);
  const up = stepTo(list, item.id, "up");
  const down = stepTo(list, item.id, "down");
  const first = list[0]?.id;
  const last = list.at(-1)?.id;

  useEffect(() => {
    foot.current
      ?.querySelector<HTMLElement>(books ? ".rq-books button:not([aria-disabled])" : "[data-step]")
      ?.focus({ preventScroll: true });
  }, [books]);

  const steps: { icon: IconName; label: string; after: string | undefined }[] = [
    {
      icon: "to-top",
      label: "Next, after the one you’re reading",
      after: at > 1 ? first : undefined,
    },
    { icon: "arrow-up", label: "Up", after: up },
    { icon: "arrow-down", label: "Down", after: down },
    { icon: "to-end", label: "To the end", after: last === item.id ? undefined : last },
  ];
  // Its place and its day, as the row says them.
  const words = [item.name, item.line.split(" ")[0], item.date].filter((w) => w !== undefined);
  return (
    <div
      ref={foot}
      role="group"
      aria-label={`Moving ${item.name}`}
      className="rq-foot"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onDone();
      }}
    >
      <p className="rq-foot-title">Moving {words.join(" · ")}</p>
      {books ? (
        <Books view={view} item={item} offline={offline} onPick={onMove} />
      ) : (
        <div className="rq-foot-steps">
          {steps.map(({ icon, label, after }) => (
            <span key={icon} className={after === undefined ? "st-off" : undefined}>
              <Button
                aria-label={label}
                data-step={icon}
                aria-disabled={after === undefined ? "true" : undefined}
                onPress={
                  after === undefined
                    ? undefined
                    : () => {
                        onMove(after);
                      }
                }
              >
                <Icon name={icon} />
              </Button>
            </span>
          ))}
        </div>
      )}
      <div className="rq-foot-ends">
        <span className={canPutBack ? undefined : "st-off"}>
          <Button
            aria-disabled={canPutBack ? undefined : "true"}
            onPress={canPutBack ? onPutBack : undefined}
          >
            Put back
          </Button>
        </span>
        <Button
          onPress={() => {
            setBooks((b) => !b);
          }}
        >
          {books ? "Steps" : "To a volume"}
        </Button>
        <Button variant="primary" onPress={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
