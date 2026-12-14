import { createFileRoute } from "@tanstack/react-router";
import { sampleFrom } from "../pages/concepts/sample";
import { SpiritJourney } from "../pages/concept3/SpiritJourney";
import { sceneFrom } from "../pages/concept3/scenes";

export const Route = createFileRoute("/concept/3/journey")({
  staticData: { title: "Design concept 3 journey" },
  component: Journey,
});

function Journey() {
  const search = Route.useSearch();
  return <SpiritJourney sample={sampleFrom(search.sample)} scene={sceneFrom(search.scene)} />;
}
