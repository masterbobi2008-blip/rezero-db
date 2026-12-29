import { useBlocker, useNavigate } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import type { RubricView } from "../../api/calls";
import type { Schemas } from "../../api/client";
import { cx } from "../../components/cx";
import { Dots, type DotsItem } from "../names/Menus";
import { Change } from "../story/parts";
import type { Change as ChangeAddress } from "./address";
import { VersionWindow, type Asked } from "./Windows";

type Card = Schemas["RubricVersionCard"];

const tags: Record<Card["status"], string> = {
  current: "Current",
  draft: "Draft",
  archived: "Archived",
};

/** What a version's three dots hold: a Draft can also be deleted. */
export function dotsOf(card: Card, off: boolean): DotsItem[] {
  const items: DotsItem[] = [{ id: "rename", label: "Rename", icon: "pencil", off }];
  if (card.status !== "current") {
    items.push({ id: "current", label: "Make Current", icon: "repeat", off });
  }
  if (card.status === "draft") {
    items.push({ id: "delete", label: "Delete Draft", icon: "bin", off, danger: true });
  }
  return items;
}

/** Every version (12B): the Current one as a large plate, the others small beside it. */
export function Versions({
  view,
  phone,
  offline,
  onChange,
  onSaved,
  onRefresh,
}: {
  view: RubricView;
  phone: boolean;
  offline: boolean;
  onChange: ChangeAddress;
  onSaved: (saved: Schemas["RubricSaved"], what: Asked["kind"]) => Promise<void>;
  onRefresh: () => Promise<RubricView | undefined>;
}) {
  const navigate = useNavigate();
  const [asked, setAsked] = useState<Asked>();
  // Back closes the window first; it isn't in the address.
  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (asked === undefined || action !== "BACK") return false;
      setAsked(undefined);
      return true;
    },
    enableBeforeUnload: false,
  });
  const [first, ...rest] = view.versions;
  const card = view.versions.find((v) => v.code === asked?.code);
  const onAction = (code: string) => (kind: string) => {
    setAsked({ code, kind: kind as Asked["kind"] });
  };
  return (
    <>
      <div className="rb-versions-head">
        <h2>Versions</h2>
        <Change
          offline={offline}
          reason="You can add a Draft when you’re back online"
          icon="plus"
          onPress={() => void navigate({ to: "/rubric/new" })}
        >
          Add Draft
        </Change>
      </div>
      <div className="rb-versions">
        {first !== undefined && (
          <Plate
            card={first}
            at={0}
            large
            offline={offline}
            onAction={onAction(first.code)}
            onOpen={() => {
              onChange({ show: undefined }, true);
            }}
          />
        )}
        <div className="rb-others">
          {rest.map((other, i) => (
            <Plate
              key={other.code}
              card={other}
              at={i + 1}
              offline={offline}
              onAction={onAction(other.code)}
            />
          ))}
        </div>
      </div>
      {asked !== undefined && card !== undefined && (
        <VersionWindow
          asked={asked}
          card={card}
          now={view.code}
          phone={phone}
          offline={offline}
          onClose={() => {
            setAsked(undefined);
          }}
          onRefresh={onRefresh}
          onSaved={async (saved) => {
            setAsked(undefined);
            await onSaved(saved, asked.kind);
          }}
        />
      )}
    </>
  );
}

function Plate({
  card,
  at,
  large = false,
  offline,
  onOpen,
  onAction,
}: {
  card: Card;
  at: number;
  large?: boolean;
  offline: boolean;
  onOpen?: () => void;
  onAction: (kind: string) => void;
}) {
  return (
    <article
      className={cx("rb-version", large && "rb-version-large")}
      style={{ "--rb-i": at } as CSSProperties}
    >
      <div className="rb-version-top">
        <b>{card.code}</b>{" "}
        <span className={`rb-pill rb-pill-${card.status}`}>{tags[card.status]}</span>
        <Dots
          quiet
          label={`More for ${card.code}`}
          items={dotsOf(card, offline)}
          onAction={onAction}
        />
      </div>
      <h3>
        {onOpen === undefined ? (
          card.name
        ) : (
          <button type="button" onClick={onOpen}>
            {card.name}
          </button>
        )}
      </h3>
      <p className="rb-version-line">{card.line}</p>
      <p className="rb-version-formula">{card.formula}</p>
    </article>
  );
}
