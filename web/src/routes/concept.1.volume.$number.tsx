import { createFileRoute } from "@tanstack/react-router";
import { AtlasVolume } from "../pages/concept1/AtlasVolume";
import { sampleFrom, validateSampleSearch } from "../pages/concepts/sample";

export const Route = createFileRoute("/concept/1/volume/$number")({
  validateSearch: validateSampleSearch,
  component: AtlasVolumeRoute,
});

function AtlasVolumeRoute() {
  const { number } = Route.useParams();
  const sample = sampleFrom(Route.useSearch().sample);
  return <AtlasVolume number={Number(number)} sample={sample} />;
}
