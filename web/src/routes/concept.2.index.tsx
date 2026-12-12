import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { sampleFrom, samples, searchFor, validateSampleSearch } from "../pages/concepts/sample";
import { ObservatoryHome } from "../pages/concept2/ObservatoryHome";

export const Route = createFileRoute("/concept/2/")({
  validateSearch: validateSampleSearch,
  component: ObservatoryHomeRoute,
});

function ObservatoryHomeRoute() {
  const sample = sampleFrom(Route.useSearch().sample);
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ObservatoryHome
      view={samples[sample]}
      sample={sample}
      onSample={(next) => {
        void navigate({ search: searchFor(next), replace: true });
      }}
    />
  );
}
