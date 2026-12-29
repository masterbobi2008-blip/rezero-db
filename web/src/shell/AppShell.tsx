import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useMatches, useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { sessionQuery } from "../api/queries";
import { cx } from "../components/cx";
import { Icon } from "../components/icons";
import { SnackbarRegion } from "../components/Snackbar";
import { startOutbox } from "../outbox/queue";
import { startMoves } from "../pages/queue/moves";
import { BottomBar } from "./BottomBar";
import { LogButton } from "./LogButton";
import { OfflineBanner } from "./OfflineBanner";
import { useInstalledApp } from "./installed";
import { SectionNav } from "./SectionNav";
import { focusMain, SkipLink } from "./SkipLink";
import { useNews } from "./prefs";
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
  const client = useQueryClient();
  // While signed in, sessions saved on this device are sent when the server can be reached
  // (phase 26, D15 N1): on open, when the connection returns, and every half minute.
  useEffect(() => (signedIn ? startOutbox(client) : undefined), [signedIn, client]);
  // The same for moves made in the Reading Queue without a connection (phase 43).
  useEffect(() => (signedIn ? startMoves(client) : undefined), [signedIn, client]);
  // A push into the Google Sheet that didn't work is asked for again while the app is open
  // (phase 71). It isn't in a hurry: the page comes first.
  useEffect(() => {
    if (!signedIn) return undefined;
    let stop: (() => void) | undefined;
    let gone = false;
    const timer = setTimeout(() => {
      void import("./keep-up").then(
        (m) => {
          if (!gone) stop = m.startKeepUp(client);
        },
        () => undefined, // not reached: the next opening tries again
      );
    }, 8000);
    return () => {
      gone = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [signedIn, client]);
  const narrow = useMediaQuery(phoneQuery);
  const installed = useInstalledApp();
  const mode = shellMode(signedIn, narrow, installed);
  const news = useNews();
  // A page that draws its own width and band (Log reading, phase 24; the Daily Log, phase 27)
  // says so in its route.
  const layout = useMatches({
    select: (matches) => matches.find((m) => m.staticData.layout !== undefined)?.staticData.layout,
  });
  // A page with its own Log reading button on a wide screen (the Story page, phase 33).
  const hideWideLog = useMatches({
    select: (matches) => matches.some((m) => m.staticData.hideWideLog === true),
  });
  // A form with its own Save bar (Add and Edit entry, phase 36): no Log button, and the Save bar
  // takes the bottom bar's place.
  const saveBar = useMatches({
    select: (matches) => matches.some((m) => m.staticData.saveBar === true),
  });
  const logPage = layout === "log" && signedIn;
  const bandPage = (layout === "log" || layout === "band") && signedIn;
  // In the installed app Log reading has its own Save bar: no top bar and no bottom bar.
  const bars = !(logPage && mode === "bottom");
  // A band page in the installed app runs its scene behind the camera cut-out: no top bar.
  const topBar = bars && !(bandPage && mode === "bottom");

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
      <SnackbarRegion />
      {topBar && (
        <header
          className={cx(
            "shell-top sticky top-0 z-40 border-b pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]",
            // Over a scene band the bar is see-through, so the painting runs up under it.
            bandPage ? "border-line/55 bg-ground/70" : "border-line bg-ground",
          )}
        >
          <div
            className={cx(
              "mx-auto flex h-14 items-center gap-2",
              bandPage
                ? "w-[min(79rem,calc(100%-4rem))] max-[700px]:w-[calc(100%-2.5rem)]"
                : cx("px-4", width),
            )}
          >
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
                aria-describedby={news ? "shell-news" : undefined}
                className="shell-gear relative flex size-11 items-center justify-center rounded-xl text-text-2 outline-none hover:text-text focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus data-[status=active]:text-text"
              >
                <Icon name="settings" />
                {news && (
                  <span
                    id="shell-news"
                    className="absolute top-2 right-2 size-2.5 rounded-full bg-action-edge"
                  >
                    <span className="sr-only">Something new</span>
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>
      )}
      {/* Log reading and the Daily Log draw their own banner in their header. */}
      {signedIn && !bandPage && (
        <OfflineBanner className={cx("mx-auto mt-4 w-[calc(100%-2rem)]", width)} />
      )}
      <main
        id="main"
        tabIndex={-1}
        className={cx(
          "page mx-auto outline-none",
          // The developer pages draw their own width and spacing.
          wide || bandPage
            ? ""
            : cx(
                "pt-10 pr-[max(1rem,env(safe-area-inset-right,0px))] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))]",
                width,
              ),
        )}
      >
        {children}
      </main>
      {mode === "bottom" && bars && !saveBar && <BottomBar />}
      {(mode === "menu" || (mode === "top" && !hideWideLog)) && !logPage && !saveBar && (
        <LogButton placement="floating" />
      )}
    </div>
  );
}
