import { useState, type ReactNode } from "react";
import { Button } from "../components/Button";
import { Checkbox } from "../components/Checkbox";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { FilterChip } from "../components/FilterChip";
import { Icon, iconList } from "../components/icons";
import { IconButton } from "../components/IconButton";
import { ListRow, RowList, type Density } from "../components/ListRow";
import { Panel } from "../components/Panel";
import { RadioGroup } from "../components/RadioGroup";
import { Ribbon } from "../components/Ribbon";
import { sampleRows, sampleScores } from "../components/sample";
import { ScoreChip } from "../components/ScoreChip";
import { SearchField } from "../components/SearchField";
import { Select } from "../components/Select";
import { Loading, SkeletonRows, SkeletonText } from "../components/Skeleton";
import { snackbar, SnackbarRegion } from "../components/Snackbar";
import { StatusChip } from "../components/StatusChip";
import { StatusIcon, statusWords } from "../components/StatusIcon";
import { Switch } from "../components/Switch";
import { TextField } from "../components/TextField";
import { ToConfirmTag } from "../components/ToConfirmTag";
import { ToggleButton } from "../components/ToggleButton";
import { formatCount, formatWhole } from "../format/format";
import { setInstalledPreview, useInstalledPreview } from "../shell/prefs";
import { PreviewPickers, usePreview } from "./preview";
import type { TokensSearch } from "./search";

// /dev/components (phase 18): every component of the design system, tried live
// in any theme and scene. A developer page, in no menu, behind sign-in. It uses
// made-up data only (`components/sample.ts`). Hover, press and focus are never
// faked: use the mouse, a finger or Tab to see them.

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="font-serif text-section font-medium">
        {title}
      </h2>
      <div className="mt-4 space-y-6">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-label font-medium text-muted">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const statuses = ["completed", "reading", "upcoming", "bypassed", "dropped"] as const;

export function ComponentsPage({
  search,
  onSearch,
}: {
  search: TokensSearch;
  onSearch: (next: TokensSearch) => void;
}) {
  const preview = usePreview(search);
  const [density, setDensity] = useState<Density>("comfortable");
  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 pb-32 font-sans">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <h1 className="font-serif text-title">Components</h1>
        <a href="/" className="flex min-h-11 items-center px-2 underline underline-offset-4">
          Back to Home
        </a>
      </header>
      <p className="max-w-prose text-body text-text-2">
        Every part of the design system, built on React Aria Components and the design tokens.
        Change the theme or the scene (kept in the address), then try each part with the mouse, a
        finger, and the Tab, arrow, Enter, Space and Escape keys. The data is made up.
      </p>
      <div className="mt-4">
        <PreviewPickers search={search} onSearch={onSearch} preview={preview} />
      </div>

      <ButtonsSection />
      <FieldsSection />
      <ChipsSection />
      <RibbonSection />
      <RowsSection density={density} setDensity={setDensity} />
      <PanelsSection />
      <StatesSection />
      <SnackbarSection />
      <ShellSection />
      <IconsSection />
      <SnackbarRegion />
    </div>
  );
}

// ------------------------------------------------------------------- buttons

function ButtonsSection() {
  const [saving, setSaving] = useState(false);
  const [on, setOn] = useState(false);
  return (
    <Section id="buttons" title="Buttons">
      <p className="max-w-prose text-body text-text-2">
        Filled shapes are scores, so a button is never filled with a bright colour: the primary is a
        deep fill with a cyan edge and a soft glow. All are at least 44 px tall with 12 px corners.
        Hover lifts a button and press shrinks it, unless the device asks for no motion.
      </p>
      <Row label="Primary, secondary, quiet, destructive">
        <Button variant="primary">Log reading</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="quiet">Skip for now</Button>
        <Button variant="destructive">Delete session</Button>
      </Row>
      <Row label="Disabled">
        <Button variant="primary" isDisabled>
          Log reading
        </Button>
        <Button variant="secondary" isDisabled>
          Cancel
        </Button>
        <Button variant="quiet" isDisabled>
          Skip for now
        </Button>
        <Button variant="destructive" isDisabled>
          Delete session
        </Button>
      </Row>
      <Row label="Pending: a spinner, the same size, presses ignored">
        <Button variant="primary" isPending pendingLabel="Saving…">
          Save changes
        </Button>
        <Button variant="secondary" isPending pendingLabel="Saving…">
          Save changes
        </Button>
      </Row>
      <Row label="Try it: press to save for two seconds">
        <Button
          variant="primary"
          isPending={saving}
          pendingLabel="Saving…"
          onPress={() => {
            setSaving(true);
            window.setTimeout(() => {
              setSaving(false);
              snackbar.success("Saved");
            }, 2000);
          }}
        >
          Save changes
        </Button>
      </Row>
      <Row label="Icon only: named, with a tooltip on hover and on focus">
        <IconButton icon="plus" label="Add a story" variant="secondary" />
        <IconButton icon="search" label="Search" />
        <IconButton icon="close" label="Close" />
      </Row>
      <Row label="A button that stays pressed">
        <ToggleButton isSelected={on} onChange={setOn}>
          {on ? "Hide" : "Show"}
        </ToggleButton>
      </Row>
    </Section>
  );
}

// -------------------------------------------------------------------- fields

function FieldsSection() {
  const [name, setName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [shown, setShown] = useState(false);
  const [pages, setPages] = useState("24");
  const [notes, setNotes] = useState("");
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<string | null>("dark");
  const [setAside, setSetAside] = useState(false);
  const [compact, setCompact] = useState(false);
  const [choice, setChoice] = useState("one");
  const [invalid, setInvalid] = useState("");
  return (
    <Section id="fields" title="Fields">
      <p className="max-w-prose text-body text-text-2">
        Each has a visible label, an optional hint and, when something is wrong, a message with an
        alert icon that says what to do. The outline is the 3:1 edge colour; an error turns it to
        the danger colour.
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        <TextField
          label="Name"
          hint="As it appears on your account"
          value={name}
          onChange={setName}
        />
        <TextField
          label="Name (with an error)"
          error="Fill in your name."
          value={invalid}
          onChange={setInvalid}
        />
        <TextField label="Name (disabled)" isDisabled value="Marigold" onChange={() => undefined} />
        <TextField
          label="Passphrase"
          type={shown ? "text" : "password"}
          autoComplete="current-password"
          value={passphrase}
          onChange={setPassphrase}
          trailing={
            <ToggleButton isSelected={shown} onChange={setShown}>
              {shown ? "Hide" : "Show"}
            </ToggleButton>
          }
        />
        <TextField
          label="Pages"
          hint="A whole number; the server checks it"
          inputMode="numeric"
          value={pages}
          onChange={setPages}
        />
        <TextField label="Notes" multiline rows={3} value={notes} onChange={setNotes} />
        <SearchField
          label="Search side stories"
          placeholder="A title…"
          value={query}
          onChange={setQuery}
        />
        <Select
          label="Theme"
          hint="Arrow keys move, Enter chooses, Escape closes"
          options={[
            { id: "dark", label: "Dark" },
            { id: "light", label: "Light" },
            { id: "contrast", label: "High contrast" },
            { id: "mono", label: "Black and white" },
          ]}
          value={theme}
          onChange={setTheme}
        />
        <Select
          label="Camp (with an error)"
          error="Choose one."
          options={[{ id: "one", label: "A made-up camp" }]}
          value={null}
          onChange={() => undefined}
        />
        <div className="space-y-1">
          <Checkbox isSelected={setAside} onChange={setSetAside} hint="It won’t show in your lists">
            Set aside
          </Checkbox>
          <Checkbox isSelected={false} onChange={() => undefined} isDisabled>
            A disabled box
          </Checkbox>
          <Checkbox isSelected isIndeterminate onChange={() => undefined}>
            Some of them
          </Checkbox>
        </div>
        <div className="space-y-1">
          <Switch isSelected={compact} onChange={setCompact}>
            Compact rows
          </Switch>
          <Switch isSelected onChange={() => undefined} isDisabled>
            A disabled switch
          </Switch>
        </div>
        <RadioGroup
          label="Radio group (arrow keys choose)"
          hint="One choice out of a few, applied at once."
          options={[
            { id: "one", label: "First choice", description: "What the first choice does." },
            { id: "two", label: "Second choice", description: "What the second choice does." },
            { id: "three", label: "Third choice" },
          ]}
          value={choice}
          onChange={setChoice}
        />
      </div>
    </Section>
  );
}

// --------------------------------------------------------------------- chips

function ChipsSection() {
  const [chosen, setChosen] = useState<readonly string[]>(["reading"]);
  return (
    <Section id="chips" title="Chips, tags and status">
      <p className="max-w-prose text-body text-text-2">
        A score chip always shows its number; the band’s name, "Score band 5–5.99", is what a screen
        reader hears and what the laptop’s hover label says. A band is never named by a colour.
      </p>
      <Row label="The seven score bands">
        {sampleScores.map((score) => (
          <ScoreChip key={score.shown} score={score} />
        ))}
      </Row>
      <Row label="Compact">
        {sampleScores.map((score) => (
          <ScoreChip key={score.shown} score={score} size="compact" />
        ))}
      </Row>
      <Row label="Filter chips: choose any">
        {statuses.map((status) => (
          <FilterChip
            key={status}
            isSelected={chosen.includes(status)}
            onChange={(selected) => {
              setChosen((was) =>
                selected ? [...was, status] : was.filter((existing) => existing !== status),
              );
            }}
          >
            {statusWords[status]}
          </FilterChip>
        ))}
      </Row>
      <Row label="Status icons: a shape for each, with the word as a label">
        {statuses.map((status) => (
          <StatusIcon key={status} status={status} />
        ))}
      </Row>
      <Row label="Status chips">
        {statuses.map((status) => (
          <StatusChip key={status} status={status} />
        ))}
      </Row>
      <Row label="To confirm">
        <ToConfirmTag />
      </Row>
    </Section>
  );
}

// -------------------------------------------------------------------- ribbon

function RibbonSection() {
  const [again, setAgain] = useState(0);
  return (
    <Section id="ribbon" title="Ribbons">
      <p className="max-w-prose text-body text-text-2">
        The ribbon is scaled by CSS from the two numbers the API sends. It fills from empty when it
        appears; press the button to see that again (it is instant when the device asks for no
        motion).
      </p>
      <div className="max-w-xl space-y-5" key={again}>
        <Ribbon
          done={40}
          total={180}
          label="Reading progress"
          valueText={`${formatWhole(40)} of ${formatCount(180, "page")}`}
          showValue
        />
        <Ribbon
          done={180}
          total={180}
          label="Finished"
          valueText={`${formatWhole(180)} of ${formatCount(180, "page")}`}
          showValue
        />
        <Ribbon done={0} total={0} label="Not started" valueText="Not started" showValue />
        <Ribbon
          done={7}
          total={20}
          size="chapter"
          label="Chapter progress"
          valueText={`${formatWhole(7)} of ${formatCount(20, "page")}`}
          showValue
        />
      </div>
      <Button
        variant="secondary"
        onPress={() => {
          setAgain((n) => n + 1);
        }}
      >
        Fill again
      </Button>
    </Section>
  );
}

// ---------------------------------------------------------------------- rows

function RowsSection({
  density,
  setDensity,
}: {
  density: Density;
  setDensity: (d: Density) => void;
}) {
  return (
    <Section id="rows" title="List rows and phone cards">
      <p className="max-w-prose text-body text-text-2">
        One style for every list: 12 px corners, 6 px apart. 56 px tall, or 44 px when compact. On a
        phone (700 px or less) a row becomes a two-line card. The first row opens something: press
        it with Enter.
      </p>
      <Switch
        isSelected={density === "compact"}
        onChange={(on) => {
          setDensity(on ? "compact" : "comfortable");
        }}
      >
        Compact rows
      </Switch>
      <RowList label="Made-up side stories">
        {sampleRows.map((row, i) => (
          <ListRow
            key={row.id}
            density={density}
            status={<StatusIcon status={row.status} />}
            name={row.title}
            details={row.details}
            chip={row.score === null ? undefined : <ScoreChip score={row.score} size="compact" />}
            onPress={
              i === 0
                ? () => {
                    snackbar.success(`Opened “${row.title}”`);
                  }
                : undefined
            }
          />
        ))}
      </RowList>
    </Section>
  );
}

// -------------------------------------------------------------------- panels

function PanelsSection() {
  return (
    <Section id="panels" title="Panels">
      <div className="grid gap-4 md:grid-cols-2">
        <Panel heading="Now reading">
          <p className="text-body text-text-2">
            A panel has 16 px corners and 24 px of padding (18 on a phone), with a thin soft
            outline. Its heading is a level-2 heading of a labelled region.
          </p>
        </Panel>
        <Panel heading="This week" level={3}>
          <Ribbon
            done={3}
            total={7}
            label="Days read this week"
            valueText={`${formatWhole(3)} of ${formatWhole(7)} days`}
            showValue
          />
        </Panel>
      </div>
    </Section>
  );
}

// -------------------------------------------------------------------- states

function StatesSection() {
  const [loading, setLoading] = useState(true);
  return (
    <Section id="states" title="Empty, error and loading states">
      <EmptyState
        title="Your queue is empty"
        action={{
          label: "Add to queue",
          onPress: () => {
            snackbar.success("Added to your queue");
          },
        }}
      >
        Add a story to read next.
      </EmptyState>
      <ErrorState
        title="Couldn’t reach your Google Sheet"
        action={{
          label: "Try again",
          onPress: () => {
            snackbar.error("Still can’t reach it. Your changes are saved and will sync later.");
          },
        }}
      >
        Your changes are saved and will sync when it’s back.
      </ErrorState>
      <div className="space-y-3">
        <Switch isSelected={loading} onChange={setLoading}>
          Show the loading state
        </Switch>
        {loading ? (
          <Loading>
            <div className="space-y-4">
              <SkeletonRows count={3} />
              <SkeletonText lines={3} />
            </div>
          </Loading>
        ) : (
          <p className="text-body text-text-2">The content would be here.</p>
        )}
      </div>
    </Section>
  );
}

// ------------------------------------------------------------------ snackbar

function SnackbarSection() {
  return (
    <Section id="snackbar" title="Snackbar">
      <p className="max-w-prose text-body text-text-2">
        One at a time. A success is short and goes away by itself after five seconds; an error stays
        until you close it and says what to do. Press F6 to move to it with the keyboard. On a phone
        it floats higher, to leave room for the Log button.
      </p>
      <Row label="Show one">
        <Button
          variant="secondary"
          onPress={() => {
            snackbar.success("Session saved");
          }}
        >
          Success
        </Button>
        <Button
          variant="secondary"
          onPress={() => {
            snackbar.error("Couldn’t save. Check the connection, then try again.");
          }}
        >
          Error
        </Button>
        <Button
          variant="secondary"
          onPress={() => {
            snackbar.success("Session deleted", {
              label: "Undo",
              onPress: () => {
                snackbar.success("Brought back");
              },
            });
          }}
        >
          With an action
        </Button>
      </Row>
    </Section>
  );
}

// ------------------------------------------------------------------ the shell

function ShellSection() {
  const preview = useInstalledPreview();
  return (
    <Section id="shell" title="App shell">
      <p className="max-w-prose text-body text-text-2">
        A developer aid (phase 20). The installed app on a phone shows a bar along the bottom; a
        browser tab shows a Menu button instead. This switch shows the bar in a tab, so it can be
        looked at without installing. It is kept on this device only.
      </p>
      <Switch isSelected={preview} onChange={setInstalledPreview}>
        Preview the installed app’s bottom bar
      </Switch>
    </Section>
  );
}

// --------------------------------------------------------------------- icons

function IconsSection() {
  return (
    <Section id="icons" title="Icons">
      <p className="max-w-prose text-body text-text-2">
        One thin line style on a 24 grid, round caps, shown at 20 to 22 px. Lucide gives the general
        icons; the app draws its own status symbols and the spinner. Pages use{" "}
        <code className="font-mono">Icon</code> and never import Lucide.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {iconList.map((icon) => (
          <li
            key={icon.name}
            className="flex items-center gap-3 rounded-xl border border-line bg-raised p-3"
          >
            <Icon name={icon.name} size={22} />
            <span className="min-w-0">
              <span className="block truncate text-body">{icon.name}</span>
              <span className="block text-label text-muted">{icon.source}</span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
