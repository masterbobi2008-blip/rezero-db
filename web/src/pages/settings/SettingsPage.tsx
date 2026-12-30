import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ApiProblem } from "../../api/client";
import { useAsOf } from "../../api/kept";
import { settingsQuery } from "../../api/page-queries";
import { Button } from "../../components/Button";
import { cx } from "../../components/cx";
import { ErrorState } from "../../components/ErrorState";
import { Icon } from "../../components/icons";
import { useOnline } from "../../outbox/connection";
import type { SceneKey } from "../../scenes/scenes";
import { useSceneOnRoot } from "../../scenes/useSceneOnRoot";
import { useInstalledApp } from "../../shell/installed";
import { OfflineBanner } from "../../shell/OfflineBanner";
import { useEffectiveMotion } from "../../shell/prefs";
import { useDocumentTitle } from "../../shell/title";
import { useMediaQuery } from "../../shell/useMediaQuery";
import { Band } from "../log/Band";
import "../log/log.css";
import "../names/names.css";
import { useOpening } from "../names/useOpening";
import "../side-content/side-content.css";
import { BackupsRoom } from "./Backups";
import { CoversRoom } from "./Covers";
import { Display } from "./Display";
import { About, Doing } from "./Quiet";
import { Reading, RubricRoom } from "./Reading";
import { RoomList } from "./RoomList";
import { roomNames, type RoomKey } from "./rooms";
import type { Off } from "./Row";
import { SheetLine, SheetRoom } from "./Sheet";
import "./settings.css";

// Settings (phase 68, Bobi's picks in docs/design/settings-picks.md): a list of rooms with the
// chosen one open beside it; on the phone the list, and each room a page of its own. Everything
// saves at once. What a device keeps for itself works without the server.

/** How long the first opening of a visit lasts. */
const openingTime = 1000;

/** The page around a room or the log: the painting, the offline line and, on the phone, its room. */
export function SettingsFrame({
  scene,
  offline,
  className,
  children,
}: {
  scene: SceneKey;
  offline?: string;
  className?: string | false;
  children: ReactNode;
}) {
  const phone = useMediaQuery("(max-width: 700px)");
  const installed = useInstalledApp() && phone;
  useSceneOnRoot(scene);
  return (
    <div className={cx("lg-page sl-page se-page", installed && "sl-installed", className)}>
      <Band scene={scene} />
      <div className="lg-wrap sl-wrap se-wrap">
        {offline !== undefined && (
          <OfflineBanner force className="se-offline">
            {offline}
          </OfflineBanner>
        )}
        {children}
      </div>
    </div>
  );
}

/** The way back to where a page was opened from: a step back, or by its address alone, to `to`. */
export function useWayBack(to: "/settings" | "/settings/$room", room = "app") {
  const router = useRouter();
  const navigate = useNavigate();
  const stepped = useRouterState({ select: (s) => s.location.state.fromSettings === true });
  return () => {
    if (stepped) router.history.back();
    else void navigate({ to, params: { room } });
  };
}

/** Opening a room puts the focus on its heading; a page loaded by its address keeps it. */
export function useHeadingFocus(heading: RefObject<HTMLElement | null>, key: string) {
  const stepped = useRouterState({ select: (s) => s.location.state.fromSettings === true });
  useEffect(() => {
    if (!stepped) return;
    // After the shell, which gives the focus to the page's main part.
    const frame = window.requestAnimationFrame(() => heading.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [stepped, heading, key]);
}

export function SettingsPage({
  scene,
  room,
  volume,
  onVolume,
}: {
  scene: SceneKey;
  /** The room in the address; none is the list, and beside it Display. */
  room: RoomKey | undefined;
  volume?: number;
  onVolume: (volume: number) => void;
}) {
  const phone = useMediaQuery("(max-width: 700px)");
  const online = useOnline();
  const motion = useEffectiveMotion();
  const query = useQuery(settingsQuery);
  // The kept copy shows after a request that failed on the network, whatever the browser thinks.
  const kept = useAsOf(settingsQuery.queryKey) !== undefined;
  const offline = kept || !online;
  const opening = useOpening("settings", true, openingTime);
  const heading = useRef<HTMLHeadingElement>(null);
  const back = useWayBack("/settings");
  const open = room ?? (phone ? undefined : "display");
  useHeadingFocus(heading, open ?? "");
  useDocumentTitle(room === undefined ? "Settings" : `${roomNames[room]} · Settings`);

  const view = query.data;
  const off: Off = offline ? "offline" : view === undefined ? "loading" : undefined;
  const failed = view === undefined && query.isError;
  // The other rooms need nothing from the server, or ask for their own.
  const fromServer =
    open === "display" || open === "reading" || open === "rubric" || open === "covers";

  const inside = open !== undefined && (
    <>
      {failed && fromServer && (
        <div className="se-lost">
          <ErrorState
            title="Couldn’t load your settings"
            action={{
              label: "Try again",
              onPress: () => void query.refetch(),
              icon: "refresh",
            }}
          >
            Check your connection and try again.
            {query.error instanceof ApiProblem && query.error.errorId !== undefined && (
              <span className="sl-errorid">Error ID: {query.error.errorId}</span>
            )}
          </ErrorState>
        </div>
      )}
      {open === "display" && <Display settings={view?.settings} off={off} />}
      {open === "reading" && <Reading view={view} off={off} />}
      {open === "rubric" && <RubricRoom view={view} off={off} />}
      {open === "covers" && (
        <CoversRoom
          settings={view?.settings}
          off={off}
          phone={phone}
          volume={volume}
          onVolume={onVolume}
        />
      )}
      {open === "sheet" && <SheetRoom offline={offline} phone={phone} />}
      {open === "backups" && <BackupsRoom offline={offline} />}
      {open === "app" && <Doing />}
      {open === "about" && <About />}
    </>
  );

  return (
    <SettingsFrame
      scene={scene}
      offline={
        offline
          ? "You’re offline. You can still change the settings of this device. The rest waits until you’re back."
          : undefined
      }
      className={opening === "full" && motion !== "off" && "se-opening-full"}
    >
      {phone && open !== undefined ? (
        <>
          <WayBack name="Settings" onPress={back} />
          <div className="se-body" key={open}>
            <div className="sl-head-text se-title">
              <h1 ref={heading} tabIndex={-1}>
                {roomNames[open]}
              </h1>
            </div>
            <div className="se-rows">{inside}</div>
          </div>
        </>
      ) : (
        <>
          <div className="sl-head-text se-title">
            <h1>Settings</h1>
          </div>
          <SheetLine phone={phone} />
          <div className="se-columns">
            <RoomList current={open} phone={phone} />
            {open !== undefined && (
              <section aria-labelledby="se-room" className="se-room" key={open}>
                <h2 id="se-room" ref={heading} tabIndex={-1}>
                  {roomNames[open]}
                </h2>
                <div className="se-rows">{inside}</div>
              </section>
            )}
          </div>
        </>
      )}
    </SettingsFrame>
  );
}

export function WayBack({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <div className="se-way">
      <Button variant="secondary" onPress={onPress}>
        <Icon name="arrow-left" />
        {name}
      </Button>
    </div>
  );
}
