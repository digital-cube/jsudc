import { Tooltip as T } from "radix-ui";
import { type ComponentProps, createContext, type ReactNode, useContext } from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { cn } from "../../lib/utils.js";

/** A `Tip`'s distance from its trigger, in px, when neither `Tip` nor the provider sets one. */
export const TIP_SIDE_OFFSET = 6;

/** The kit-wide offset `TooltipProvider sideOffset` sets; `undefined`: `TIP_SIDE_OFFSET`. */
const TipOffset = createContext<number | undefined>(undefined);

/**
 * Radix's tooltip provider (the delays: `delayDuration`, `skipDelayDuration`), plus
 * `sideOffset` (N7): the distance in px of every `Tip` under it from its trigger, the
 * library's own included, unless a `Tip` sets its own. Unset: 6.
 */
export function TooltipProvider({
  sideOffset,
  children,
  ...props
}: ComponentProps<typeof T.Provider> & { sideOffset?: number | undefined }) {
  return (
    <T.Provider {...props}>
      <TipOffset.Provider value={sideOffset}>{children}</TipOffset.Provider>
    </T.Provider>
  );
}

/*
 * The tooltip's tokens (N7): read with 0.21.0's look as the fallback, so nothing changes until
 * a host sets one (tokens.css, "Tooltip tokens"). They are declared by no sheet of the library,
 * the scoped one included, so a value the host puts on `:root` / `.dark` reaches the portalled
 * content through inheritance. The line (`--udc-tooltip-border`) is an outline drawn 1 px inside
 * the box, over the padding's outer pixel: the box keeps its size whether a line is set or not.
 */
const TIP_LOOK = cn(
  "udc:bg-[color:var(--udc-tooltip-bg,var(--foreground))]",
  "udc:text-[color:var(--udc-tooltip-fg,var(--background))]",
  "udc:[outline:1px_solid_var(--udc-tooltip-border,transparent)] udc:-outline-offset-1",
  "udc:[box-shadow:var(--udc-tooltip-shadow,0_4px_6px_-1px_#0000001a,0_2px_4px_-2px_#0000001a)]",
  "udc:[padding:var(--udc-tooltip-padding,0.25rem_0.5rem)]",
  "udc:text-[length:var(--udc-tooltip-font-size,0.75rem)]",
  "udc:leading-[var(--udc-tooltip-line-height,calc(1/0.75))]",
  "udc:[font-weight:var(--udc-tooltip-font-weight,500)]",
  "udc:rounded-[var(--udc-tooltip-radius,calc(var(--radius)*0.75))]",
);

/**
 * A hover / focus label for an icon button. `sideOffset`: its distance from the trigger in px;
 * unset, the `TooltipProvider`'s, else 6.
 */
export function Tip({
  label,
  children,
  side = "bottom",
  sideOffset,
}: {
  label: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  sideOffset?: number | undefined;
}) {
  const kitOffset = useContext(TipOffset);
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={sideOffset ?? kitOffset ?? TIP_SIDE_OFFSET}
          data-part="tooltip"
          className={cn(
            UDC_SCOPE_CLASS,
            "udc:z-50 udc:data-[state=delayed-open]:animate-in",
            TIP_LOOK,
          )}
        >
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
