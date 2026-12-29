import type { QueryClient } from "@tanstack/react-query";
import { fetchSheet, pushSheet, type SheetView } from "../api/calls";
import { sheetQuery } from "../api/page-queries";
import { isOnline, onReturn } from "../outbox/connection";

// The Google Sheet catches up while the app is open (phase 71). The server starts a push after every
// save by itself; this only asks again when one didn't work: shortly after opening, and a minute
// after a save. With nothing to do it stays quiet, so the database can go to sleep.

const minute = 60_000;

export function startKeepUp(client: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let missed = false;
  let stopped = false;
  const running = () => !stopped; // asked again after every wait

  const keep = (view: SheetView) => {
    client.setQueryData(sheetQuery.queryKey, view);
    return view;
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void look(), minute);
  };
  const look = async () => {
    if (document.visibilityState !== "visible" || !isOnline()) {
      missed = true;
      return;
    }
    missed = false;
    try {
      let view = keep(await fetchSheet());
      if (!running()) return;
      if (view.again) view = keep(await pushSheet());
      if (running() && (view.again || view.state === "pushing")) later();
    } catch {
      missed = true; // asked again when the tab or the connection comes back
    }
  };

  // Every save makes the pages' views ask again, the outbox's too: that is the sign.
  const saves = client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "invalidate") return;
    if ((event.query.queryKey as readonly unknown[])[0] !== "views") return;
    const known = client.getQueryData(sheetQuery.queryKey);
    if (known?.state === "none" || known?.pushAfterSave === false) return;
    later();
  });
  const returned = onReturn(() => {
    if (missed) void look();
  });
  void look();
  return () => {
    stopped = true;
    clearTimeout(timer);
    saves();
    returned();
  };
}
