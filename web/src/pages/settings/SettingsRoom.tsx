import { useNavigate } from "@tanstack/react-router";
import { defaultScene, type SceneKey } from "../../scenes/scenes";
import { NotFound } from "../NotFound";
import { roomFrom } from "./rooms";
import { SettingsPage } from "./SettingsPage";

/** The address's room, or the page for one that isn't there. */
export function SettingsRoom({
  room,
  scene,
  volume,
}: {
  room?: string;
  scene?: SceneKey;
  volume?: number;
}) {
  const navigate = useNavigate();
  const known = room === undefined ? undefined : roomFrom(room);
  if (room !== undefined && known === undefined) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-10">
        <NotFound />
      </div>
    );
  }
  return (
    <SettingsPage
      scene={scene ?? defaultScene}
      room={known}
      volume={volume}
      onVolume={(n) => {
        void navigate({
          to: "/settings/$room",
          params: { room: "covers" },
          search: { scene, volume: n },
          state: true,
          replace: true,
          resetScroll: false,
        });
      }}
    />
  );
}
