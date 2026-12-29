import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Schemas } from "../../api/client";
import { Form, Frame } from "../names/Frame";
import { Row, Toggle, type Off } from "./Row";
import { saveSetting } from "./saves";
import { Shelf } from "./Shelf";
import { useSaved } from "./useSaved";

/**
 * Covers and spines (phase 68). The cover rule itself stays on the server (phase 39); every view is
 * asked again after a change, since covers come with them. Turning it on asks first.
 */
export function CoversRoom({
  settings,
  off,
  phone,
  volume,
  onVolume,
}: {
  settings: Schemas["Settings"] | undefined;
  off: Off;
  phone: boolean;
  volume: number | undefined;
  onVolume: (volume: number) => void;
}) {
  const client = useQueryClient();
  const [asked, setAsked] = useState(false);
  const covers = useSaved(settings?.showAllCovers ?? false, (to: boolean, from: boolean) =>
    saveSetting(client, "showAllCovers", to, from),
  );
  const close = () => {
    setAsked(false);
  };
  return (
    <>
      <Row
        id="se-covers"
        name="Show all covers"
        info="Off: the cover of a volume you haven’t reached stays hidden. On: every cover shows."
        saved={covers}
        off={off}
        say={(on) => (on ? "On" : "Off")}
      >
        <Toggle
          labelledBy="se-covers-name"
          isOn={covers.value}
          isDisabled={off !== undefined}
          onChange={(on) => {
            if (on) setAsked(true);
            else covers.choose(false);
          }}
        />
      </Row>
      <Shelf off={off} volume={volume} onVolume={onVolume} />
      {asked && (
        <Frame title="Show all covers?" phone={phone} onClose={close}>
          <Form
            phone={phone}
            onClose={close}
            button="Show all covers"
            cancel="Keep them hidden"
            saving={{ busy: false, failed: false }}
            onSubmit={() => {
              close();
              covers.choose(true);
            }}
          >
            <p className="se-ask">
              You’ll also see the covers of volumes you haven’t reached. They can give something
              away.
            </p>
          </Form>
        </Frame>
      )}
    </>
  );
}
