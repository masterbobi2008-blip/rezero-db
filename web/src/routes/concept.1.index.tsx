import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AtlasHome } from "../pages/concept1/AtlasHome";
import { sampleFrom, samples, searchFor, validateSampleSearch } from "../pages/concepts/sample";

export const Route = createFileRoute("/concept/1/")({
  validateSearch: validateSampleSearch,
  component: AtlasHomeRoute,
});

function AtlasHomeRoute() {
  const sample = sampleFrom(Route.useSearch().sample);
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AtlasHome
      view={samples[sample]}
      sample={sample}
      onSample={(next) => {
        void navigate({ search: searchFor(next), replace: true });
      }}
    />
  );
}
