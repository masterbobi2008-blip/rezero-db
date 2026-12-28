import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Schemas } from "../../api/client";
import { Icon } from "../../components/icons";
import { IconButton } from "../../components/IconButton";
import { Sheet } from "../log/Sheet";
import { glideTo } from "./glide";

type Day = Schemas["JourneyDay"];

export interface DayWindowProps {
  day: Day;
  before: Day | undefined;
  after: Day | undefined;
  onStep: (day: number) => void;
  onClose: () => void;
}

/** What a day's window says: each thing read, the way to the Daily Log, the days beside it. */
function Body({ day, before, after, onStep }: Omit<DayWindowProps, "onClose">) {
  return (
    <>
      {day.items.length > 0 ? (
        <>
          <ul className="jn-items">
            {day.items.map((item, i) => (
              <li key={i}>
                <strong>{item.name}</strong>
                <span>{item.line}</span>
              </li>
            ))}
          </ul>
          <Link to="/daily-log" search={{ day: day.date }} className="jn-link">
            Show this day in the Daily Log
          </Link>
        </>
      ) : (
        <p className="jn-nothing">{day.nothing}</p>
      )}
      <div className="jn-steps">
        {before !== undefined && (
          <button
            type="button"
            aria-label={`Day before, ${before.short}`}
            onClick={() => {
              onStep(before.day);
            }}
          >
            <Icon name="chevron-left" size={20} />
            {before.short}
          </button>
        )}
        {after !== undefined && (
          <button
            type="button"
            className="jn-step-after"
            aria-label={`Day after, ${after.short}`}
            onClick={() => {
              onStep(after.day);
            }}
          >
            {after.short}
            <Icon name="chevron-right" size={20} />
          </button>
        )}
      </div>
    </>
  );
}

/** The window on a wide screen: under the line at its day, kept inside the column. */
export function DayPopover({
  anchor,
  motionFull,
  ...rest
}: DayWindowProps & { anchor: () => Element | null; motionFull: boolean }) {
  const { day, onClose } = rest;
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const move = () => {
      const page = box.current?.offsetParent;
      const from = anchor()?.getBoundingClientRect();
      if (box.current === null || page == null || from === undefined) return;
      const column = page.getBoundingClientRect();
      const most = column.width - box.current.offsetWidth;
      setPlace({
        left: Math.max(0, Math.min(from.left + from.width / 2 - column.left - 60, most)),
        top: from.bottom - column.top + 6,
      });
    };
    move();
    window.addEventListener("resize", move);
    return () => {
      window.removeEventListener("resize", move);
    };
  }, [anchor, day.day]);

  // Hanging below the edge of the screen, the page glides down just enough to show it.
  useEffect(() => {
    if (box.current !== null) glideTo(box.current, motionFull);
  }, [place.top, motionFull]);

  // The window takes the focus and gives it back to the day it came from.
  useEffect(() => {
    const from = document.activeElement;
    box.current?.focus({ preventScroll: true });
    return () => {
      // Not when another control was pressed meanwhile: the focus is already there.
      if (document.activeElement !== document.body) return;
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);

  // At the first and the last day the button that was pressed is gone.
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  }, [day.day]);

  useEffect(() => {
    const onPress = (e: MouseEvent) => {
      const at = e.target;
      // A press on another control is that control's own; it says itself whether the window stays.
      if (!(at instanceof Element) || at.closest("a, button, [role='slider'], .jn-pop") !== null)
        return;
      onClose();
    };
    document.addEventListener("click", onPress);
    return () => {
      document.removeEventListener("click", onPress);
    };
  }, [onClose]);

  return (
    <div
      ref={box}
      role="dialog"
      aria-labelledby="jn-day"
      tabIndex={-1}
      className="jn-pop"
      style={place}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="jn-pop-head">
        <div>
          <h2 id="jn-day">{day.title}</h2>
          <p className="jn-meta">{day.meta}</p>
        </div>
        <IconButton icon="close" label="Close the day" onPress={onClose} />
      </div>
      <Body {...rest} />
    </div>
  );
}

/** The same window as a bottom sheet, for a finger. */
export function DaySheet(props: DayWindowProps) {
  return (
    <Sheet
      isOpen
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      title={props.day.title}
      short
      closeLabel="Close the day"
    >
      <p className="jn-meta">{props.day.meta}</p>
      <Body {...props} />
    </Sheet>
  );
}
