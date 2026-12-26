// A rating value as the form holds it (phase 37): decimal text, and while it is dragged, whole
// hundredths. Nothing here works out a score: it only reads text, writes it back and says where
// a light sits on the bar.

/** The shared scale every bar is drawn on, in hundredths: −3 to +5. */
const low = -300;
const high = 500;

/** "2.4" → 240; undefined for anything that isn't a value with at most two decimals. */
export function hundredths(text: string): number | undefined {
  const found = /^(-?)(\d{0,3})(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (found === null) return undefined;
  const [, sign, whole = "", part = ""] = found;
  if (whole === "" && part === "") return undefined;
  const size = Number(whole) * 100 + Number(`${part}00`.slice(0, 2));
  return sign === "-" && size !== 0 ? -size : size;
}

/** 240 → "2.40". */
export function asText(value: number): string {
  const size = Math.abs(value);
  const cents = size % 100;
  return `${value < 0 ? "-" : ""}${String((size - cents) / 100)}.${String(cents).padStart(2, "0")}`;
}

/** A comma or a true minus sign typed into the box is read as a point or a minus. */
export const tidy = (typed: string) => typed.replace(",", ".").replace("−", "-");

/** Plus into minus and back, for number keyboards with no minus key. */
export const flip = (text: string) => (text.startsWith("-") ? text.slice(1) : `-${text}`);

/** Where a value sits on the shared scale, in percent: display geometry only. */
export const at = (value: number) => (Math.min(Math.max(value, low), high) - low) / 8;
