import type { ReactNode, Ref } from "react";
import {
  Button as RacButton,
  type ButtonProps as RacButtonProps,
} from "react-aria-components/Button";
import { ProgressBar } from "react-aria-components/ProgressBar";
import { cx } from "./cx";
import { Icon } from "./icons";

// Buttons (phase 18, Bobi's design). Corners are 12 px and the height at least
// 44 px. Pills belong to chips and the round Log button. The rule: filled shapes
// are scores, so an action is never filled with a bright colour and a button
// can't be mistaken for a score chip.
//  - primary: a deep fill, a cyan outline and a soft cyan glow (none in High
//    contrast, Black and white or Light's own pairing: the tokens decide);
//  - secondary: an outline; quiet: text only; destructive: a coral outline.
// Hover lifts 2 px and press shrinks to 97%, only where the device allows motion.

export type ButtonVariant = "primary" | "secondary" | "quiet" | "destructive";

const base =
  "group relative inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-xl border px-5 text-body font-medium " +
  "transition-[translate,scale,box-shadow] duration-(--dur-hover) ease-spring " +
  "motion-safe:data-hovered:-translate-y-0.5 motion-safe:data-pressed:scale-[0.97] motion-safe:data-pressed:translate-y-0 " +
  "data-disabled:cursor-not-allowed data-disabled:opacity-60 data-pending:cursor-progress";

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-(length:--action-edge-width) border-action-edge bg-action-deep text-on-action-deep",
  secondary:
    "border-edge bg-transparent text-text data-hovered:shadow-[inset_0_0_0_1px_var(--edge)]",
  quiet:
    "border-transparent bg-transparent text-action-ink underline-offset-4 data-hovered:underline",
  destructive:
    "border-danger bg-transparent text-danger-ink data-hovered:shadow-[inset_0_0_0_1px_var(--danger)]",
};

export interface ButtonProps extends Omit<RacButtonProps, "className" | "style" | "children"> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  children: ReactNode;
  /** What a screen reader hears while it is pending ("Saving…"). */
  pendingLabel?: string;
  /** A square 44 × 44 button for one icon (use `IconButton`, which also names it). */
  iconOnly?: boolean;
  /** Fills the width of its place (a form's submit button). */
  fullWidth?: boolean;
}

/** The glow behind a primary button: a layer whose opacity grows on hover. */
function Glow() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-xl opacity-70 shadow-glow transition-opacity duration-(--dur-hover) group-data-hovered:opacity-100"
    />
  );
}

export function Button({
  variant = "secondary",
  children,
  pendingLabel = "Loading…",
  iconOnly = false,
  fullWidth = false,
  ...rest
}: ButtonProps) {
  return (
    <RacButton
      {...rest}
      className={cx(base, variants[variant], iconOnly && "min-w-11 px-0", fullWidth && "w-full")}
    >
      {({ isPending }) => (
        <>
          {variant === "primary" && <Glow />}
          {/* The label keeps the button's size; while pending it is hidden, not removed. */}
          <span className={cx("inline-flex items-center gap-2", isPending && "invisible")}>
            {children}
          </span>
          {isPending && (
            <ProgressBar
              isIndeterminate
              aria-label={pendingLabel}
              className="absolute inset-0 flex items-center justify-center"
            >
              <Icon name="spinner" />
            </ProgressBar>
          )}
        </>
      )}
    </RacButton>
  );
}
