import { createFileRoute } from "@tanstack/react-router";
import { sampleFrom, validateSampleSearch } from "../pages/concepts/sample";
import { ObservatoryVolume } from "../pages/concept2/ObservatoryVolume";

export const Route = createFileRoute("/concept/2/volume/$number")({
  validateSearch: validateSampleSearch,
  component: ObservatoryVolumeRoute,
});

function ObservatoryVolumeRoute() {
  const { number } = Route.useParams();
  const sample = sampleFrom(Route.useSearch().sample);
  return <ObservatoryVolume number={Number(number)} sample={sample} />;
}
