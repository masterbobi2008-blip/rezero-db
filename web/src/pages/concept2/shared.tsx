import { m, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";

/** The page transition's shared name for a finished volume's star. */
export function starName(volume: number): CSSProperties {
  return { viewTransitionName: `obs-vol-${String(volume)}` };
}

/**
 * Before stepping into a volume: tells the page transition where the star is,
 * so the whole sky zooms toward it (the CSS reads `--obs-zx` and friends from
 * the page's root and finds the star's middle itself).
 */
export function zoomFrom(el: Element) {
  const box = el.getBoundingClientRect();
  const root = document.documentElement.style;
  root.setProperty("--obs-zx", `${String(box.left)}px`);
  root.setProperty("--obs-zy", `${String(box.top)}px`);
  root.setProperty("--obs-zw", `${String(box.width)}px`);
  root.setProperty("--obs-zh", `${String(box.height)}px`);
}

/** A four-pointed star: a finished volume, or a day with pages. */
export function StarGlyph() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M24 1C25.6 17 31 22.4 47 24 31 25.6 25.6 31 24 47 22.4 31 17 25.6 1 24 17 22.4 22.4 17 24 1Z" />
    </svg>
  );
}

// How the springy stars feel: quick, with a little wobble.
const spring = { type: "spring", stiffness: 420, damping: 11 } as const;
const pull = { stiffness: 260, damping: 14 };

/**
 * A star that springs under the pointer and the finger (the Motion module):
 * it grows when hovered, squashes when pressed, and leans toward the pointer.
 * With the device's reduce-motion on, it stays still.
 */
export function SpringStar({ children, className }: { children: ReactNode; className?: string }) {
  const still = useReducedMotion() === true;
  const lean = { x: useMotionValue(0), y: useMotionValue(0) };
  const x = useSpring(lean.x, pull);
  const y = useSpring(lean.y, pull);

  const follow = (e: PointerEvent<HTMLSpanElement>) => {
    if (still || e.pointerType === "touch") return;
    const box = e.currentTarget.getBoundingClientRect();
    lean.x.set((e.clientX - box.left - box.width / 2) * 0.3);
    lean.y.set((e.clientY - box.top - box.height / 2) * 0.3);
  };
  const letGo = () => {
    lean.x.set(0);
    lean.y.set(0);
  };

  return (
    <m.span
      className={className}
      style={{ x, y }}
      whileHover={still ? undefined : { scale: 1.25 }}
      whileTap={still ? undefined : { scale: 0.82 }}
      transition={spring}
      onPointerMove={follow}
      onPointerLeave={letGo}
    >
      {children}
    </m.span>
  );
}
