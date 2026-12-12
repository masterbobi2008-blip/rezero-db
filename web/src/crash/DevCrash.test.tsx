import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routeTree } from "../routeTree.gen";
import { fakeServer } from "../test-server";
import { RouteCrash } from "./RouteCrash";
import { errorIdPattern } from "./errorId";
import { flushHeldReports, forgetReports } from "./report";

afterEach(() => {
  cleanup();
  forgetReports();
  sessionStorage.clear();
});

const signedOut = { status: 401, body: { type: "urn:x", title: "Sign in first.", status: 401 } };

function open(path: string) {
  vi.spyOn(console, "error").mockImplementation(() => undefined); // React reports the crash too
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultErrorComponent: RouteCrash,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("/dev/crash", () => {
  it("shows the panel with an ID and reports it, codes only", async () => {
    const sent = fakeServer({
      "GET /api/v1/session": signedOut,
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

  it("holds the report while signed out and sends it after sign-in", async () => {
    const sent = fakeServer({
      "GET /api/v1/session": signedOut,
      "POST /api/v1/crash-reports": signedOut,
    });
    open("/dev/crash");
    expect(await screen.findByText("This ID will be reported once you sign in.")).toBeTruthy();
    const held = JSON.parse(sessionStorage.getItem("rezero.held-crash-reports") ?? "[]") as Record<
      string,
      string
    >[];
    expect(held).toHaveLength(1);
    expect(Object.keys(held[0] ?? {}).sort()).toEqual(["errorId", "errorType", "kind", "page"]);
    // Signed in now: the held report goes out once and is forgotten.
    sent.length = 0;
    fakeServer({ "POST /api/v1/crash-reports": { status: 200, body: { errorId: "E-7K2QXM" } } });
    await flushHeldReports();
    expect(sessionStorage.getItem("rezero.held-crash-reports")).toBeNull();
  });

  it("keeps the ID and says so when the report can't be sent", async () => {
    fakeServer({ "GET /api/v1/session": signedOut, "POST /api/v1/crash-reports": "offline" });
    open("/dev/crash");
    expect(await screen.findByText(/^Not reported/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText(errorIdPattern)).toBeTruthy();
    });
  });
});
