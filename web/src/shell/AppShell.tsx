import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { sessionQuery } from "../api/queries";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";
import { BottomBar } from "./BottomBar";
import { LogButton } from "./LogButton";
import { useInstalledPreview } from "./prefs";
import { SectionNav } from "./SectionNav";
import { focusMain, SkipLink } from "./SkipLink";
import { useMediaQuery } from "./useMediaQuery";

// The phone menu and its pop-up load only on a phone in a browser tab.
const MenuButton = lazy(() => import("./MenuButton"));

/** The phone's width: the same line as the type sizes and the snackbar use. */
const phoneQuery = "(max-width: 700px)";

/**
 * How the app's navigation is laid out (D10 G4):
 *  - `plain`: signed out, only the name;
 *  - `top`: a laptop or a wide window: the sections in the top bar;
 *  - `menu`: a phone in a browser tab: a Menu button in the top bar;
 *  - `bottom`: a phone in the installed app: the bottom bar.
 */
export type ShellMode = "plain" | "top" | "menu" | "bottom";

export function shellMode(signedIn: boolean, narrow: boolean, installed: boolean): ShellMode {
  if (!signedIn) return "plain";
  if (!narrow) return "top";
  return installed ? "bottom" : "menu";
}

/**
 * The frame every page sits in (phase 19): skip link, top bar, the page's `main`,
 * and the bottom bar or the round Log button. `wide` gives the developer pages
 * the room their tables need.
 */
export function AppShell({ children, wide }: { children: ReactNode; wide: boolean }) {
  const router = useRouter();
  const session = useQuery(sessionQuery);
  const signedIn = session.data != null;
  const narrow = useMediaQuery(phoneQuery);
  const installedApp = useMediaQuery("(display-mode: standalone)");
  const preview = useInstalledPreview();
  const mode = shellMode(signedIn, narrow, installedApp || preview);

  // After a page change the focus goes to the new page, so a keyboard or a screen
  // reader starts there and not at the link that was pressed (not on first load).
  useEffect(
    () =>
      router.subscribe("onResolved", (change) => {
        if (change.pathChanged && change.fromLocation !== undefined) focusMain(false);
      }),
    [router],
  );

  const width = wide ? "max-w-5xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className="shell-top sticky top-0 z-40 border-b border-line bg-ground pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
        <div className={cx("mx-auto flex h-14 items-center gap-2 px-4", width)}>
          <Link
            to="/"
            className="mr-auto flex min-h-11 items-center rounded-xl text-lg font-medium outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Re:Zero DB
          </Link>
          {mode === "top" && <SectionNav />}
          {mode === "menu" && (
            <Suspense fallback={null}>
              <MenuButton />
            </Suspense>
          )}
          {mode !== "plain" && (
            <Link
              to="/settings"
              aria-label="Settings"
              className="flex size-11 items-center justify-center rounded-xl text-text-2 outline-none hover:text-text focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus data-[status=active]:text-text"
            >
              <Icon name="settings" />
            </Link>
          )}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className={cx(
          "page mx-auto outline-none",
          // The developer pages draw their own width and spacing.
          wide
            ? ""
            : cx(
                "pt-10 pr-[max(1rem,env(safe-area-inset-right,0px))] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))]",
                width,
              ),
        )}
      >
        {children}
      </main>
      {mode === "bottom" && <BottomBar />}
      {(mode === "top" || mode === "menu") && <LogButton placement="floating" />}
    </div>
  );
}
