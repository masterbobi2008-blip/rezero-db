// Known accessibility exceptions (phase 30, TEST-3). Empty is the goal. An entry says WHICH axe rule,
// the narrowest selector that identifies the element, WHY it is accepted and WHERE the decision is
// recorded (a line in docs/GEN2-DECISIONS.md), and the projects it applies to (all when left out).
// A test fails when an entry matches nothing any more, so a fixed one is removed, not forgotten.
export interface A11yException {
  /** axe's rule id, for example "color-contrast". */
  rule: string;
  /** Part of the element's selector (axe's target), as narrow as possible. */
  selector: string;
  /** Part of the element’s own HTML, when the selector alone is not stable (React Aria’s ids change). */
  html?: string;
  /** Why it is accepted. */
  reason: string;
  /** Where the decision is written, for example "D12, phase 30". */
  decision: string;
  /** Playwright projects it applies to ("laptop", "phone"…); all when left out. */
  projects?: string[];
}

export const exceptions: readonly A11yException[] = [
  {
    rule: "color-contrast",
    selector: ".lg-name",
    reason:
      "Found by this phase: on Log reading in the Light theme the current chapter’s name under the thread is the gold reading colour on a pale panel (about 1.3 to 1, needs 4.5 to 1). The spirit colours are Bobi’s picks, so the fix (an ink-coloured name with the gold as a marker) is his decision, in its own chat.",
    decision: "D12, phase 30 (left over; remove this entry when it is fixed)",
  },
  {
    rule: "label-content-name-mismatch",
    selector: "react-aria",
    html: 'aria-label="One page ',
    reason:
      "Found by this phase: on a phone, Log reading’s step buttons show “−1” and “+1” but are named “One page less” and “One page more”, so speech control (“click minus 1”) does not match (WCAG 2.5.3 Label in Name). A small fix in Fields.tsx, left for its own chat.",
    decision: "D12, phase 30 (left over; remove this entry when it is fixed)",
    projects: ["phone"],
  },
];
