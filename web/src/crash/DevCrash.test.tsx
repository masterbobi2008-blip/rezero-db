import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../routeTree.gen";
import { fakeServer } from "../test-server";
import { RouteCrash } from "./RouteCrash";
import { errorIdPattern } from "./errorId";
import { forgetReports } from "./report";

afterEach(() => {
  cleanup();
  forgetReports();
});

function open(path: string) {
  vi.spyOn(console, "error").mockImplementation(() => undefined); // React reports the crash too
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultErrorComponent: RouteCrash,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("/dev/crash", () => {
  it("shows the panel with an ID and reports it, codes only", async () => {
    const sent = fakeServer({
      "POST /api/v1/crash-reports": { status: 200, body: { errorId: "E-7K2QXM" } },
    });
    open("/dev/crash");
    expect(
      await screen.findByRole("heading", { name: "Something went wrong on this page." }),
    ).toBeTruthy();
    expect(screen.getByText("Your data is safe.")).toBeTruthy();
    expect(await screen.findByText("Reported: this ID is in the log.")).toBeTruthy();
    expect(screen.getByText("E-7K2QXM")).toBeTruthy();
    const reports = sent.filter((s) => s.path === "/api/v1/crash-reports");
    expect(reports).toHaveLength(1);
    const body = reports[0]?.body as Record<string, string>;
    expect(body.errorId).toMatch(errorIdPattern);
    expect(body).toEqual({
      errorId: body.errorId,
      kind: "test",
      errorType: "Error",
      page: "/dev/crash",
      webCommit: __WEB_COMMIT__,
    });
    expect(JSON.stringify(body)).not.toContain("on purpose"); // never the message
  });

  it("keeps the ID and says so when the report can't be sent", async () => {
    fakeServer({ "POST /api/v1/crash-reports": "offline" });
    open("/dev/crash");
    expect(await screen.findByText(/^Not reported/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(errorIdPattern)).toBeTruthy();
    });
  });
});
