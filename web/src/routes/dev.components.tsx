import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { ComponentsPage } from "../design/ComponentsPage";
import { validateTokensSearch } from "../design/search";

// /dev/components (phase 18): every component, tried in any theme and scene. A
// developer page, in no menu, behind sign-in like every page. The theme and the
// scene live in the address, as on /dev/tokens.
export const Route = createFileRoute("/dev/components")({
  beforeLoad: requireSignIn,
  staticData: { title: "Components" },
  validateSearch: validateTokensSearch,
  component: DevComponents,
});

function DevComponents() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ComponentsPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
