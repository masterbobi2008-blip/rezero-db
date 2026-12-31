import type { ReactNode } from "react";
import { knownAddress, rememberAddress } from "./addresses";
import { usePicture } from "./usePicture";

/**
 * Every cover and spine in the app (phase 45.1): the picture, or its stand-in when the server
 * sent no address or the picture can't be loaded. One that failed is tried again by itself
 * (`usePicture`), and one that this device has is shown
 * from it (`addresses.ts`). `fallback` may be left out where nothing stands in for it.
 */
export function Picture({
  src,
  alt = "",
  className,
  lazy = false,
  fallback = null,
}: {
  src: string | undefined;
  alt?: string;
  className?: string;
  /** In a long list: only asked for when it comes near the screen. */
  lazy?: boolean;
  fallback?: ReactNode;
}) {
  const address = knownAddress(src);
  const { failed, onError } = usePicture(address);
  if (address === undefined || failed) return fallback;
  return (
    <img
      className={className}
      src={address}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      decoding={lazy ? "async" : undefined}
      onLoad={() => {
        rememberAddress(address);
      }}
      onError={onError}
    />
  );
}
