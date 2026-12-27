import { Link } from "@tanstack/react-router";
import { Covers } from "./settings/Covers";
import { Spines } from "./settings/Spines";
import { Panel } from "../components/Panel";
import { RadioGroup, type RadioOption } from "../components/RadioGroup";
import {
  motionLevels,
  setMotionLevel,
  useEffectiveMotion,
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
 * A small Settings page (phase 19, D10 G3): the motion switch (LOOK-4), kept on this
 * device only. The preview of the installed app's bottom bar moved to /dev/components
 * in phase 20, now that the app can really be installed. The full Settings page
 * (themes, density, start page, status) is a later phase.
 */
export function Settings() {
  const chosen = useMotionLevel();
  const effective = useEffectiveMotion();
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

      <Covers />

      <Spines />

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
