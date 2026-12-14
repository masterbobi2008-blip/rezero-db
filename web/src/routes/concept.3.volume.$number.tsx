import { createFileRoute } from "@tanstack/react-router";
import { sampleFrom } from "../pages/concepts/sample";
import { SpiritVolume } from "../pages/concept3/SpiritVolume";
import { sceneFrom } from "../pages/concept3/scenes";

export const Route = createFileRoute("/concept/3/volume/$number")({
  staticData: { title: "Design concept 3 volume" },
  component: SpiritVolumeRoute,
});

function SpiritVolumeRoute() {
  const { number } = Route.useParams();
  const search = Route.useSearch();
  return (
    <SpiritVolume
      number={Number(number)}
      sample={sampleFrom(search.sample)}
      scene={sceneFrom(search.scene)}
    />
  );
}
