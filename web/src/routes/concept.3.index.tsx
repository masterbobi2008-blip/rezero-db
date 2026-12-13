import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { sampleFrom, samples } from "../pages/concepts/sample";
import { SpiritHome } from "../pages/concept3/SpiritHome";
import { sceneFrom, spiritSearch } from "../pages/concept3/scenes";

export const Route = createFileRoute("/concept/3/")({
  component: SpiritHomeRoute,
});

function SpiritHomeRoute() {
  const search = Route.useSearch();
  const sample = sampleFrom(search.sample);
  const scene = sceneFrom(search.scene);
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <SpiritHome
      view={samples[sample]}
      sample={sample}
      scene={scene}
      onSample={(next) => {
        void navigate({ search: spiritSearch(next, scene), replace: true });
      }}
    />
  );
}
