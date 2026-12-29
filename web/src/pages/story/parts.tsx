import { useId, type ReactNode } from "react";
import { Button, type ButtonProps } from "../../components/Button";
import { Icon, type IconName } from "../../components/icons";
import { Tooltip } from "../../components/Tooltip";
import "./parts.css";

/**
 * A button that changes something. Offline it stays where it is, unavailable and focusable,
 * with its reason as a tooltip when it has one (the banner says it for all of them).
 */
export function Change({
  offline,
  reason,
  icon,
  children,
  variant = "secondary",
  onPress,
  ...rest
}: {
  offline: boolean;
  reason?: string;
  icon?: IconName;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  onPress?: () => void;
} & Pick<ButtonProps, "aria-describedby" | "aria-label" | "id">) {
  const button = (
    <Button
      {...rest}
      variant={variant}
      aria-disabled={offline ? "true" : undefined}
      onPress={offline ? undefined : onPress}
    >
      {icon !== undefined && <Icon name={icon} />}
      {children}
    </Button>
  );
  if (!offline) return button;
  return (
    <span className="st-off">
      {reason === undefined ? button : <Tooltip text={reason}>{button}</Tooltip>}
    </span>
  );
}

/**
 * The buttons a later phase wires (Bobi's pick 1B): greyed but focusable, with "Comes later"
 * written once beside them. The children name that line with `aria-describedby`.
 */
export function ComesLater({ children }: { children: (describedBy: string) => ReactNode }) {
  const id = useId();
  return (
    <>
      {children(id)}
      <span id={id} className="st-later">
        Comes later
      </span>
    </>
  );
}

/** One of them. */
export function NotYet({
  describedBy,
  icon,
  variant = "secondary",
  children,
}: {
  describedBy: string;
  icon?: IconName;
  variant?: ButtonProps["variant"];
  children: ReactNode;
}) {
  return (
    <span className="st-off">
      <Button variant={variant} aria-disabled="true" aria-describedby={describedBy}>
        {icon !== undefined && <Icon name={icon} />}
        {children}
      </Button>
    </span>
  );
}
