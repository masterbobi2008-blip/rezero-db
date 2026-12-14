import { useId, type ReactNode } from "react";

/**
 * A panel (05 section 4): 16 px corners, a thin soft outline, 24 px of padding
 * (18 on a phone). With a heading it is a labelled region.
 */
export function Panel({
  heading,
  level = 2,
  children,
}: {
  heading?: string;
  /** The heading's level in the page's outline. */
  level?: 2 | 3;
  children: ReactNode;
}) {
  const id = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section
      aria-labelledby={heading === undefined ? undefined : id}
      className="rounded-2xl border border-line bg-raised p-6 max-[700px]:p-[18px]"
    >
      {heading !== undefined && (
        <Heading id={id} className="mb-3 font-serif text-section font-medium">
          {heading}
        </Heading>
      )}
      {children}
    </section>
  );
}
