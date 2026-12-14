import type { ReactNode } from "react";
import { FieldError } from "react-aria-components/FieldError";
import { Text } from "react-aria-components/Text";
import { Icon } from "./icons";

// What every field shares (phase 18): the control's look, the hint under the
// label and the error. A field's outline is the 3:1 `edge`; an invalid one turns
// to `danger` and shows an alert icon and words, so colour is never alone.

/** A text control: 44 px, 12 px corners, an outline that stays visible on every surface. */
export const controlClass =
  "min-h-11 w-full rounded-xl border border-edge bg-raised px-3 text-body text-text outline-none " +
  "placeholder:text-muted transition-shadow duration-(--dur-hover) " +
  "data-hovered:shadow-[inset_0_0_0_1px_var(--edge)] data-focus-visible:outline-3 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus " +
  "data-invalid:border-danger data-invalid:data-hovered:shadow-[inset_0_0_0_1px_var(--danger)] data-disabled:cursor-not-allowed data-disabled:opacity-60";

export const labelClass = "text-body font-medium text-text";

/** The hint under a field (linked to it for screen readers as its description). */
export function Hint({ children }: { children: ReactNode }) {
  return (
    <Text slot="description" className="text-label text-muted">
      {children}
    </Text>
  );
}

/** The error under a field: an icon and words, in the danger text colour. */
export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <FieldError className="flex items-start gap-1.5 text-label text-danger-ink">
      <Icon name="alert" size={16} className="mt-px shrink-0" />
      <span>{children}</span>
    </FieldError>
  );
}
