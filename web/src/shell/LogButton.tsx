import { Link } from "@tanstack/react-router";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";

/**
 * The round Log button (phase 19, D10 G4): the only pill besides chips, in the
 * primary button's own look (a deep fill, a cyan edge, a soft glow). It floats
 * at the bottom right of a page, or sits raised in the middle of the bottom bar.
 * Its place is kept clear by the snackbar (higher on a phone) and by scroll padding,
 * and it sits clear of the gesture bar and the camera cut-out (phase 20, PHONE-3).
 */
export function LogButton({ placement }: { placement: "floating" | "bar" }) {
  return (
    <Link
      to="/log"
      className={cx(
        "group flex size-14 flex-col items-center justify-center rounded-full border-(length:--action-edge-width) border-action-edge bg-action-deep text-on-action-deep shadow-glow outline-none",
        "transition-[translate,scale] duration-(--dur-hover) ease-spring",
        "motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95",
        "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus",
        placement === "floating" &&
          "shell-log fixed right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] z-40 sm:right-[max(2rem,env(safe-area-inset-right,0px))]",
        placement === "bar" && "-mt-5",
      )}
    >
      <Icon name="log" size={22} />
      <span className="text-label leading-none">Log</span>
    </Link>
  );
}
