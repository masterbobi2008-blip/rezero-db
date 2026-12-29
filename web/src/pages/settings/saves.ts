import type { QueryClient } from "@tanstack/react-query";
import { changeRubricSince, changeSettings, fetchSettings } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { newOpId } from "../../api/opId";
import { settingsQuery, sideContentQuery } from "../../api/page-queries";
import type { Density } from "../../components/ListRow";
import { SettingRefused, type Outcome } from "./useSaved";

type View = Schemas["SettingsView"];
type Field = "listDensity" | "showAllCovers" | "englishVolumes";

const viewOf = (client: QueryClient) => client.getQueryData<View>(settingsQuery.queryKey);

/** Every page that shows what a setting changes asks again; the answers come in their own time. */
function refresh(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: ["views"] });
}

/**
 * Saves one setting of the account. All of them share one version, so another setting changed
 * elsewhere is no conflict: it is sent again on the new version. Only the same setting asks him.
 */
export async function saveSetting<F extends Field>(
  client: QueryClient,
  field: F,
  to: Schemas["Settings"][F],
  from: Schemas["Settings"][F],
): Promise<Outcome<Schemas["Settings"][F]>> {
  let version = viewOf(client)?.settings.version ?? (await fetchSettings()).version;
  for (;;) {
    const result = await changeSettings({ baseVersion: version, [field]: to });
    if (result.kind === "invalid") throw new SettingRefused(result.words);
    const { settings } = result;
    client.setQueryData<View>(settingsQuery.queryKey, (old) => old && { ...old, settings });
    if (result.kind === "saved" || settings[field] === to) {
      refresh(client);
      return { kind: "saved" };
    }
    if (settings[field] !== from) return { kind: "changed", there: settings[field] };
    version = settings.version;
  }
}

/** The list's own button for the row density: the same setting (phase 68). */
export async function saveDensity(client: QueryClient, density: Density): Promise<void> {
  type List = Schemas["SideContentView"];
  client.setQueryData<List>(sideContentQuery.queryKey, (old) => old && { ...old, density });
  // The last press counts, whatever another device chose meanwhile.
  const first = await saveSetting(client, "listDensity", density, density);
  if (first.kind === "changed") await saveSetting(client, "listDensity", density, first.there);
}

/** Since when the Current version is Current; "" while none is set. */
export async function saveSince(
  client: QueryClient,
  code: string,
  to: string,
  from: string,
): Promise<Outcome<string>> {
  for (;;) {
    const stamp = viewOf(client)?.rubric?.stamp ?? "";
    const result = await changeRubricSince(code, { opId: newOpId(), stamp, since: to });
    if (result.kind === "invalid") {
      throw new SettingRefused(Object.values(result.problems)[0] ?? "");
    }
    const now = await client.query({ ...settingsQuery, staleTime: 0 });
    if (result.kind === "saved") {
      refresh(client);
      return { kind: "saved" };
    }
    // The version changed meanwhile (a new rating counts too): its date decides who asks.
    const there = now.rubric?.code === code ? (now.rubric.since ?? "") : undefined;
    if (there === undefined || now.rubric?.stamp === stamp) throw new Error("not saved");
    if (there === to) return { kind: "saved" };
    if (there !== from) return { kind: "changed", there };
  }
}
