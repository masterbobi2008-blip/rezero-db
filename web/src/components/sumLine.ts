/** A line of maths that wraps only between its parts: a date and the answer stay in one piece. */
export const sumLine = (line: string): string =>
  line
    .replaceAll("= ", "=\u00a0")
    .replace(/(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/g, "$1\u00a0$2\u00a0$3");
