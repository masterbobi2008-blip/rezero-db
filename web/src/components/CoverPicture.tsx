import { useState, type ReactNode } from "react";

/**
 * A cover's small picture where a list has a place for one (phase 38). The server sends an
 * address only for a cover the rule allows; with none, or when the picture can't be loaded
 * (offline, a missing file), the place shows what it showed before.
 */
export function CoverPicture({ src, fallback }: { src: string | undefined; fallback: ReactNode }) {
  const [broken, setBroken] = useState<string>();
  if (src === undefined || broken === src) return fallback;
  return (
    <img
      className="size-full object-cover"
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => {
        setBroken(src);
      }}
    />
  );
}
