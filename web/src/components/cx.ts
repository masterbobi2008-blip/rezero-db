/** Joins class names, skipping anything that is not a string (a tiny stand-in for clsx). */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((part): part is string => typeof part === "string" && part !== "").join(" ");
}
