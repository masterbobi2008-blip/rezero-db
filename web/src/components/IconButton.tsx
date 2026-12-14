import { Button, type ButtonProps } from "./Button";
import { Icon, type IconName } from "./icons";
import { Tooltip } from "./Tooltip";

// Its own file so a page that only needs a Button does not also load the tooltip.

export interface IconButtonProps extends Omit<ButtonProps, "children" | "iconOnly" | "fullWidth"> {
  icon: IconName;
  /** Required: the button's name for screen readers, and its tooltip. */
  label: string;
}

/** An icon-only button: 44 × 44, named, with a tooltip on hover and focus. */
export function IconButton({ icon, label, variant = "quiet", ...rest }: IconButtonProps) {
  return (
    <Tooltip text={label}>
      <Button {...rest} variant={variant} aria-label={label} iconOnly>
        <Icon name={icon} />
      </Button>
    </Tooltip>
  );
}
