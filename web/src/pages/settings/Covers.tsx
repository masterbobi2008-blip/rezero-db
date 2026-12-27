import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeSettings, fetchSettings } from "../../api/client";
import { Panel } from "../../components/Panel";
import { snackbar } from "../../components/Snackbar";
import { Switch } from "../../components/Switch";
import { useOnline } from "../../outbox/connection";

export const settingsQuery = { queryKey: ["settings"], queryFn: fetchSettings };

/**
 * "Show all covers" (phase 39): saved on the server, where the cover rule stays. It changes
 * covers and spines only. Every view is asked again after a change, since covers come with them.
 */
export function Covers() {
  const client = useQueryClient();
  const online = useOnline();
  const { data, isError } = useQuery(settingsQuery);
  const save = useMutation({
    mutationFn: async (showAllCovers: boolean) => {
      if (data === undefined) return;
      const result = await changeSettings({ baseVersion: data.version, showAllCovers });
      client.setQueryData(settingsQuery.queryKey, result.settings);
      if (result.kind === "conflict") {
        snackbar.error("The settings were changed somewhere else. Try again.");
        return;
      }
      await client.invalidateQueries({ queryKey: ["views"] });
    },
    onError: () => {
      snackbar.error("Couldn't save the setting. Check your connection and try again.");
    },
  });
  return (
    <Panel heading="Covers">
      <Switch
        isSelected={data?.showAllCovers ?? false}
        isDisabled={data === undefined || !online || save.isPending}
        onChange={(on) => {
          save.mutate(on);
        }}
      >
        Show all covers
      </Switch>
      <p className="mt-1 text-label text-muted">
        Covers of volumes you haven’t reached can spoil. Titles and names stay hidden either way.
      </p>
      {isError && (
        <p className="mt-3 text-label text-muted">This setting couldn’t be loaded right now.</p>
      )}
    </Panel>
  );
}
