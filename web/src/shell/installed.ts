import { useInstalledPreview } from "./prefs";
import { useMediaQuery } from "./useMediaQuery";

/**
 * Whether the app is running as the installed app (the browser says `display-mode:
 * standalone`), or the installed-app preview switch (a developer aid on
 * `/dev/components`) is on. The shell and pages that change for the installed app ask here.
 */
export function useInstalledApp(): boolean {
  const standalone = useMediaQuery("(display-mode: standalone)");
  const preview = useInstalledPreview();
  return standalone || preview;
}
