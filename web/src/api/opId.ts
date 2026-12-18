// An operation's ID (D6, D15 N1): a UUIDv7 made on the device, so a save sent twice (a retry,
// a double tap, later the outbox) counts once. The first 48 bits are the clock's milliseconds
// (only to keep IDs in order; no rule reads them), the rest is random.

/** A new UUIDv7. `now` and `random` can be given, for tests. */
export function newOpId(
  now: number = Date.now(),
  random: () => Uint8Array = () => crypto.getRandomValues(new Uint8Array(10)),
): string {
  const bytes = random();
  const hex = (n: number, width: number) => n.toString(16).padStart(width, "0");
  const time = hex(now, 12);
  const part = (from: number, to: number) =>
    Array.from(bytes.slice(from, to), (b) => hex(b, 2)).join("");
  // version 7, then 12 random bits; variant 10, then 14 random bits; then 48 random bits
  const rand12 = ((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0);
  const variant = ((bytes[2] ?? 0) & 0x3f) | 0x80;
  return [
    time.slice(0, 8),
    time.slice(8, 12),
    "7" + hex(rand12 & 0x0fff, 3),
    hex(variant, 2) + hex(bytes[3] ?? 0, 2),
    part(4, 10),
  ].join("-");
}
