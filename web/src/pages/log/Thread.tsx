import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Slider, SliderThumb, SliderTrack } from "react-aria-components/Slider";
import { formatWhole } from "../../format/format";
import type { Thread as ThreadData } from "./model";
import { settle } from "./snap";

// The thread (Bobi's pick): the item's progress bar, which is also the control for
// "Pages to". The track is the seven spirit colours with a cover over the unread part;
// this session's stretch is cyan from "Pages from" to "Pages to"; a chapter's end is a
// tick; the light is the handle. The slider is React Aria's, laid exactly over the
// track (from the end of the "Pages from" page to the end of the track), so the light
// sits at the end of the page it names. Everything it needs, in percent, comes from
// the server's answer (`model.ts`); the page moves things by CSS transform and scale.

export interface ThreadProps {
  thread: ThreadData;
  /** The phone: only the current chapter is named, and a bubble follows the thumb. */
  phone: boolean;
  /** "Pages to" was moved to this page by the thread. */
  onPage: (page: number) => void;
}

export function Thread({ thread: t, phone, onPage }: ThreadProps) {
  const [dragging, setDragging] = useState(false);
  const pointer = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  // A pointer drag settles on chapter ends; the keyboard doesn't (the picks).
  useEffect(() => {
    const up = () => {
      pointer.current = false;
      setDragging(false);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  // The slider reads its value aloud as a number; ours says the page, or that it isn't set.
  useEffect(() => {
    input.current?.setAttribute("aria-valuetext", t.valueText);
  });

  function onKeyDownCapture(e: KeyboardEvent<HTMLDivElement>) {
    pointer.current = false;
    // Shift with an arrow moves ten pages (the server says where that lands).
    if (e.shiftKey && /^Arrow/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      onPage(e.key === "ArrowRight" || e.key === "ArrowUp" ? t.forward10 : t.back10);
    }
  }

  const flat = t.min >= t.max;
  const style = {
    "--lg-light": `${t.light}%`,
    "--lg-progress": `${t.progress}%`,
    "--lg-stretch-start": `${t.stretchStart}%`,
    "--lg-stretch-scale": t.stretchScale,
    "--lg-stretch-opacity": t.stretchOpacity,
  } as CSSProperties;
  const showBubble = phone && dragging && t.lightSet;

  return (
    <div
      className="lg-thread"
      data-dragging={dragging ? "" : undefined}
      onPointerDownCapture={() => {
        pointer.current = true;
        setDragging(true);
      }}
      onKeyDownCapture={onKeyDownCapture}
      style={style}
    >
      <div className="lg-track-wrap">
        <div className="lg-track">
          <div className="lg-cover" />
          <div className="lg-stretch" />
          {t.overlap !== undefined && (
            <div
              className="lg-hatch"
              data-testid="overlap-hatch"
              style={{ left: `${t.overlap.start}%`, width: `${t.overlap.width}%` }}
            />
          )}
          {t.ticks.map((x) => (
            <span key={x} className="lg-tick" style={{ left: `${x}%` }} />
          ))}
        </div>
        <div className="lg-light-layer" aria-hidden="true">
          <span className={t.lightSet ? "lg-light-hold" : "lg-light-hold lg-nudge"}>
            <span className={t.lightSet ? "lg-dot" : "lg-dot lg-dot-idle"} />
          </span>
          {t.lightSet && <span className="lg-tip">{formatWhole(t.value)}</span>}
          {showBubble && (
            <span
              className="lg-bubble"
              data-testid="drag-bubble"
              style={{ transform: `translateX(${t.bubbleShift}%)` }}
            >
              <span className="lg-bubble-page">{formatWhole(t.value)}</span>
              <span className="lg-bubble-chapter">{t.bubbleChapter}</span>
            </span>
          )}
        </div>
        <Slider
          aria-label="Pages to, on the thread"
          minValue={t.min}
          maxValue={t.max}
          step={1}
          value={t.value}
          isDisabled={flat}
          onChange={(v) => {
            if (typeof v !== "number") return;
            onPage(pointer.current ? settle(t, v) : v);
          }}
          className="lg-slider"
        >
          <SliderTrack
            className="lg-hit"
            style={{ left: `${t.sliderStart}%`, width: `${t.sliderWidth}%` }}
          >
            <SliderThumb className="lg-thumb" inputRef={input} />
          </SliderTrack>
        </Slider>
      </div>
      <div className="lg-names" aria-hidden="true">
        {t.labels
          .filter((l) => !phone || l.current)
          .map((l) => (
            <span
              key={l.name}
              className={l.current ? "lg-name lg-name-current" : "lg-name"}
              style={{ left: `${l.centre}%` }}
            >
              {l.name}
            </span>
          ))}
      </div>
      <p className="mt-3 text-label text-muted">{t.hint}</p>
    </div>
  );
}

/** No thread: the last page isn't known yet, or "Something else" has no page count. */
export function OpenEnded({ text, stretch }: { text: string; stretch: boolean }) {
  return (
    <div className="lg-open">
      <div className="lg-open-line" aria-hidden="true">
        {stretch && <span className="lg-open-stretch" />}
      </div>
      <p className="mt-3 text-label text-muted">{text}</p>
    </div>
  );
}
