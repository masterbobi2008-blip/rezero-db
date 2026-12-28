import { useEffect, useState, type ReactNode } from "react";
import { Sheet } from "../log/Sheet";

// Where an opened name or camp stands: a panel on the laptop, a sheet elsewhere (phases 54, 56, 58).

/** The panel beside the plates or the shelves: as tall as fits on the screen, so its foot is always in view. */
export function Panel({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (el === null) return;
    const fit = () => {
      const left = window.innerHeight - el.getBoundingClientRect().top - 20;
      el.style.setProperty("--nm-tall", `${String(left)}px`);
    };
    fit();
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [el]);
  return (
    <section ref={setEl} aria-labelledby="nm-open-name" className="nm-panel">
      {children}
    </section>
  );
}

/** The same as a sheet, on the phone and the tablet. It keeps its words while it slides away. */
export function NameSheet<T extends { id: string; name: string }>({
  card,
  onClose,
  content,
}: {
  card: T | undefined;
  onClose: () => void;
  content: (card: T) => ReactNode;
}) {
  const [shown, setShown] = useState(card);
  if (card !== undefined && card !== shown) setShown(card);
  return (
    <Sheet
      isOpen={card !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={shown?.name ?? ""}
      heading={false}
      short
      className="nm-sheet"
    >
      {shown !== undefined && content(shown)}
    </Sheet>
  );
}
