import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FileTrigger } from "react-aria-components/FileTrigger";
import { api, fetchSpines } from "../../api/client";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import { Select } from "../../components/Select";
import { snackbar } from "../../components/Snackbar";
import { formatWhole } from "../../format/format";
import { useOnline } from "../../outbox/connection";
import { failed, MediaRefused, upload } from "../story/media";

const spinesQuery = { queryKey: ["views", "spines"], queryFn: fetchSpines };
// What the picker offers. The server decides what is allowed, by the file's bytes.
const pictures = ["image/jpeg", "image/png", "image/webp"];

async function setSpine(number: string, file: File): Promise<void> {
  const id = await upload("spine", file);
  const { response, error } = await api.PUT("/volumes/{number}/spine", {
    params: { path: { number } },
    body: { file: id },
  });
  if (!response.ok) throw failed(response, error);
}

async function removeSpine(number: string): Promise<void> {
  const { response, error } = await api.DELETE("/volumes/{number}/spine", {
    params: { path: { number } },
  });
  if (!response.ok) throw failed(response, error);
}

/**
 * Real spines (phase 39.1): one picture per volume, for Home's shelf. The server sends a
 * picture's address only for a volume already reached; for a later one it says only that a
 * spine is stored, and so does this.
 */
export function Spines() {
  const client = useQueryClient();
  const online = useOnline();
  const { data, isError } = useQuery(spinesQuery);
  const [number, setNumber] = useState<string | null>(null);
  // The picture that failed to load: a new one gets its own try.
  const [broken, setBroken] = useState<string>();
  const save = useMutation({
    mutationFn: async ({ volume, file }: { volume: string; file?: File }) => {
      if (file === undefined) await removeSpine(volume);
      else await setSpine(volume, file);
    },
    onSuccess: async (_, { file }) => {
      await client.invalidateQueries({ queryKey: ["views"] });
      snackbar.success(file === undefined ? "Spine removed" : "Spine set");
    },
    onError: (error) => {
      snackbar.error(
        error instanceof MediaRefused
          ? error.message
          : "Couldn’t save the spine. Check your connection and try again.",
      );
    },
  });
  const volumes = data?.volumes ?? [];
  const chosen = volumes.find((v) => String(v.number) === number);
  const image = chosen?.image;
  return (
    <Panel heading="Spines">
      <p className="text-label text-muted">
        A picture of a volume’s spine for your shelf. A JPEG, PNG or WebP, taller than wide, up to
        10 MB. A volume without one keeps its drawn spine.
      </p>
      <div className="mt-4 max-w-xs">
        <Select
          label="Volume"
          options={volumes.map((v) => ({
            id: String(v.number),
            label: `Volume ${formatWhole(v.number)}`,
          }))}
          value={number}
          onChange={setNumber}
          isDisabled={data === undefined}
        />
      </div>
      {chosen !== undefined && (
        <>
          <div className="mt-4 flex items-end gap-4">
            {image !== undefined && image !== broken && (
              <img
                src={image}
                alt={`The spine of Volume ${formatWhole(chosen.number)}`}
                className="h-40 w-auto max-w-16 rounded-sm object-contain"
                onError={() => {
                  setBroken(image);
                }}
              />
            )}
            <p>{chosen.stored ? "A spine is stored." : "No spine yet."}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <FileTrigger
              acceptedFileTypes={pictures}
              onSelect={(list) => {
                const file = list?.[0];
                if (file !== undefined) save.mutate({ volume: String(chosen.number), file });
              }}
            >
              <Button isDisabled={!online} isPending={save.isPending}>
                {chosen.stored ? "Replace spine" : "Upload spine"}
              </Button>
            </FileTrigger>
            {chosen.stored && (
              <Button
                variant="quiet"
                isDisabled={!online || save.isPending}
                onPress={() => {
                  save.mutate({ volume: String(chosen.number) });
                }}
              >
                Remove spine
              </Button>
            )}
          </div>
        </>
      )}
      {isError && (
        <p className="mt-3 text-label text-muted">The spines couldn’t be loaded right now.</p>
      )}
    </Panel>
  );
}
