import { formatWhole } from "../../format/format";
import type { LogForm, Thread } from "./model";

/**
 * The thread with its light on the page just chosen, before the server's answer (phase 78, Part 3).
 * The server sent where the slider begins and how wide it is; every page between is one equal step,
 * so this only places the light and the stretch behind it (Go's own test holds its answers to the
 * same line: `TestTheThreadIsOneStepPerPage`). Every word stays the server's and follows with its
 * answer. A page off the slider, another item or another "Pages from" waits for the answer.
 */
export function placed(thread: Thread, form: LogForm, answeredFor: string): Thread {
  const to = form.to.trim();
  if (form.work !== answeredFor || form.from.trim() !== String(thread.min)) return thread;
  if (!/^\d{1,5}$/.test(to)) return thread;
  const page = Number(to);
  if (thread.lightSet && page === thread.value) return thread;
  if (page < thread.min || page > thread.max || thread.min >= thread.max) return thread;
  const step = Number(thread.sliderWidth) / (thread.max - thread.min);
  const begin = Number(thread.sliderStart) - step;
  const stretch = step * (page - thread.min + 1);
  return {
    ...thread,
    value: page,
    lightSet: true,
    light: String(begin + stretch),
    stretchStart: String(begin),
    stretchScale: String(stretch / 100),
    valueText: `page ${formatWhole(page)}`,
    bubbleChapter: "", // a word: it comes with the answer
  };
}
