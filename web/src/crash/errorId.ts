// Error IDs (D8, phase 11 pick 4a): the browser makes the ID its crash panel
// shows, in gen 1's format and with the same alphabet as Go's oplog, so the
// panel has an ID at once, even with no connection. The API keeps it in the
// log (or gives a new one in the one-in-887-million case that it's taken).

/** Gen 1's alphabet: no 0, O, 1, I or L, which are easy to misread. */
const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** E- and six characters from the alphabet (the contract's pattern). */
export const errorIdPattern = /^E-[2-9A-HJKMNP-Z]{6}$/;

/** Fills a buffer with random bytes; the browser's crypto by default. */
export type RandomBytes = (buffer: Uint8Array<ArrayBuffer>) => void;

const cryptoBytes: RandomBytes = (buffer) => {
  crypto.getRandomValues(buffer);
};

/** A new error ID, "E-7K2QXM". */
export function newErrorId(random: RandomBytes = cryptoBytes): string {
  let id = "E-";
  const buffer = new Uint8Array(16);
  while (id.length < 8) {
    random(buffer);
    for (const b of buffer) {
      // 248 is the largest multiple of 31 under 256: drawing only below it
      // keeps every character equally likely (as Go's NewErrorID does).
      if (b < 248 && id.length < 8) id += alphabet[b % alphabet.length] ?? "";
    }
  }
  return id;
}
