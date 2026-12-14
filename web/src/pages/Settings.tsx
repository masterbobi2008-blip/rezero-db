import { Link } from "@tanstack/react-router";
import { Panel } from "../components/Panel";
import { RadioGroup, type RadioOption } from "../components/RadioGroup";
import { Switch } from "../components/Switch";
import {
  motionLevels,
  setInstalledPreview,
  setMotionLevel,
  useEffectiveMotion,
  useInstalledPreview,
  useMotionLevel,
  type MotionLevel,
} from "../shell/prefs";

const levelOptions: Record<MotionLevel, RadioOption> = {
  full: {
    id: "full",
    label: "Full",
    description: "Pages slide and settle, sections come in one by one, and buttons lift.",
  },
  reduced: {
    id: "reduced",
    label: "Reduced",
    description: "Pages only fade. Nothing slides, lifts or loops.",
  },
  off: {
    id: "off",
    label: "Off",
    description: "Nothing moves or fades. Pages change at once.",
  },
};

function isMotionLevel(id: string): id is MotionLevel {
  return motionLevels.some((level) => level === id);
}

/**
 * A small Settings page (phase 19, D10 G3 and G4): the motion switch (LOOK-4) and a
 * preview of the installed app's bottom bar. Both are kept on this device only.
 * The full Settings page (themes, density, start page, status) is a later phase.
 */
export function Settings() {
  const chosen = useMotionLevel();
  const effective = useEffectiveMotion();
  const preview = useInstalledPreview();
  const deviceWins = effective === "off" && chosen !== "off";

  return (
    <section aria-labelledby="settings-heading" className="space-y-6">
      <h1 id="settings-heading" className="font-serif text-title font-medium">
        Settings
      </h1>

      <Panel heading="Motion">
        <RadioGroup
          label="How much moves"
          hint="Kept on this device. It applies at once."
          options={motionLevels.map((level) => levelOptions[level])}
          value={chosen}
          onChange={(id) => {
            if (isMotionLevel(id)) setMotionLevel(id);
          }}
        />
        {deviceWins && (
          <p className="mt-3 text-label text-muted">
            Your device’s reduce-motion setting is on, so nothing moves whatever you choose here.
          </p>
        )}
      </Panel>

      <Panel heading="Installed app">
        <Switch isSelected={preview} onChange={setInstalledPreview}>
          Preview the installed app’s bottom bar
        </Switch>
        <p className="text-label text-muted">
          On a narrow screen, the menu becomes a bar along the bottom with Log in the middle. The
          installable app itself comes in a later phase.
        </p>
      </Panel>

      <Panel heading="Account">
        <p>
          <Link
            to="/account"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Go to Account
          </Link>
        </p>
      </Panel>

      <p className="text-label text-muted">The full Settings page comes in a later phase.</p>
    </section>
  );
}
