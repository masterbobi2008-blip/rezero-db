import { createFileRoute, redirect } from "@tanstack/react-router";
import { defaultScene, sceneFrom } from "../scenes/scenes";

// The design concept's pages (phases 14 to 16.1) became Home in phase 29: an old address, from a
// bookmark or the installed app, leads to Home and keeps its `?scene=`.
export const Route = createFileRoute("/concept/$")({
  staticData: { title: "Home" },
  beforeLoad: ({ search }) => {
    const scene = sceneFrom((search as Record<string, unknown>).scene);
    // The router catches a thrown redirect (its documented way); it is not an Error.
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw redirect({ to: "/", search: { scene: scene === defaultScene ? undefined : scene } });
  },
});
