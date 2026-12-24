import type { ReactNode } from "react";
import { Button, type ButtonProps } from "../../components/Button";
import { Icon, type IconName } from "../../components/icons";
import { Tooltip } from "../../components/Tooltip";

/**
 * A button that changes something. Offline it stays where it is, unavailable and focusable,
 * with its reason as a tooltip when it has one (the banner says it for all of them). Without
 * `onPress` it does nothing yet: its own phase wires it.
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
} & Pick<ButtonProps, "aria-describedby">) {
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
