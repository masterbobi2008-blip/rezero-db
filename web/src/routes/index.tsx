import { createFileRoute } from "@tanstack/react-router";
import { requireSignIn } from "../auth/guard";
import { Home } from "../pages/Home";

export const Route = createFileRoute("/")({
  beforeLoad: requireSignIn,
  staticData: { title: "Home" },
  component: Home,
});
