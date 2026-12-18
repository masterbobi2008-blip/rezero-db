import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";
import { Text } from "react-aria-components/Text";
import { Button } from "../../components/Button";
import { Sheet } from "./Sheet";

// "Set Completed?" (Bobi's pick): a dialog on the laptop and a bottom sheet on the
// phone, with a small celebration: the bar inside it is full and eight spirit lights
// burst at its tip (they pop in at Full, fade at Reduced and stay still at Off). The
// app only asks: it never sets Completed by itself. Escape means "Not now".

/** The eight lights: where each sits at the bar's tip, its size, colour, glow and delay. */
const lights = [
  { x: "calc(100% - 8px)", y: "20px", size: 12, spirit: 7, glow: 14, delay: 0 },
  { x: "calc(100% + 10px)", y: "8px", size: 6, spirit: 6, glow: 8, delay: 90 },
  { x: "calc(100% - 28px)", y: "2px", size: 7, spirit: 2, glow: 8, delay: 160 },
  { x: "calc(100% + 14px)", y: "34px", size: 5, spirit: 5, glow: 8, delay: 220 },
  { x: "calc(100% - 44px)", y: "42px", size: 5, spirit: 4, glow: 6, delay: 280 },
  { x: "calc(100% - 14px)", y: "-6px", size: 4, spirit: 3, glow: 6, delay: 340 },
  { x: "calc(100% + 2px)", y: "46px", size: 4, spirit: 1, glow: 6, delay: 400 },
  { x: "calc(100% - 62px)", y: "8px", size: 3, spirit: 2, glow: 5, delay: 460 },
] as const;

export interface SetCompletedProps {
  isOpen: boolean;
  phone: boolean;
  pagesLine: string;
  text: string;
  onNotNow: () => void;
  onSet: () => void;
}

function Body({ pagesLine, text, onNotNow, onSet, phone }: Omit<SetCompletedProps, "isOpen">) {
  return (
    <>
      <div aria-hidden="true" className="relative pt-6">
        <div className="lg-full-bar" />
        {lights.map((l) => (
          <span
            key={l.delay}
            className="lg-burst"
            style={{
              left: l.x,
              top: l.y,
              width: l.size,
              height: l.size,
              background: `var(--spirit-${String(l.spirit)})`,
              boxShadow: `0 0 ${String(l.glow)}px var(--spirit-${String(l.spirit)})`,
              animationDelay: `${String(l.delay)}ms`,
            }}
          />
        ))}
        <p className="mt-3 text-[0.9375rem] text-text-2">{pagesLine}</p>
      </div>
      <Heading
        slot="title"
        level={2}
        className="mt-3.5 font-serif text-[1.5rem] leading-tight font-medium max-[700px]:text-[1.375rem]"
      >
        Set as completed?
      </Heading>
      <Text slot="description" className="mt-2 block text-text-2">
        {text}
      </Text>
      <div
        className={phone ? "mt-6 flex flex-col gap-2" : "mt-6 flex flex-wrap justify-end gap-2.5"}
      >
        {phone ? (
          <>
            <Button variant="primary" fullWidth autoFocus onPress={onSet}>
              Set completed
            </Button>
            <Button variant="quiet" fullWidth onPress={onNotNow}>
              Not now
            </Button>
          </>
        ) : (
          <>
            <Button variant="quiet" onPress={onNotNow}>
              Not now
            </Button>
            <Button variant="primary" autoFocus onPress={onSet}>
              Set completed
            </Button>
          </>
        )}
      </div>
    </>
  );
}

export function SetCompleted({ isOpen, phone, ...rest }: SetCompletedProps) {
  if (phone) {
    return (
      <Sheet
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) rest.onNotNow();
        }}
        title="Set as completed?"
        heading={false}
        short
        isDismissable={false}
      >
        <Body {...rest} phone />
      </Sheet>
    );
  }
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) rest.onNotNow();
      }}
      isDismissable={false}
      className="lg-scrim lg-scrim-center"
    >
      <Modal className="lg-dialog">
        <Dialog className="outline-none">
          <Body {...rest} phone={false} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
