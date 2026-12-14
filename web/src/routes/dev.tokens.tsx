import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { validateTokensSearch } from "../design/search";
import { TokensPage } from "../design/TokensPage";

// /dev/tokens (phase 17): the design tokens and their contrast report. A
// developer page, in no menu, behind sign-in like every page. The theme and the
// scene live in the address.
export const Route = createFileRoute("/dev/tokens")({
  beforeLoad: requireSignIn,
  staticData: { title: "Design tokens" },
  validateSearch: validateTokensSearch,
  component: DevTokens,
});

function DevTokens() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <TokensPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
